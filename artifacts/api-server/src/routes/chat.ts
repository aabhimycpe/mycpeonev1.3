import { Router, type IRouter } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { getActiveCredential } from "../lib/aiClient";
import { decryptSecret } from "../lib/crypto";
import { logger } from "../lib/logger";
import {
  db,
  chatThreadsTable,
  chatMessagesTable,
  candidateShortlistsTable,
  candidateShortlistItemsTable,
  candidatesTable,
  type ChatToolCallRecord,
  type ChatToolResultRecord,
  type ChatUiBlockRecord,
} from "@workspace/db";
import { and, eq, desc, inArray } from "drizzle-orm";
import { runAgentById, type AgentStreamEvent } from "../lib/agentRunner";
import { businessAgentsTable } from "@workspace/db";

const router: IRouter = Router();

// Map an agent's `department` to the module entitlement key required to
// access it. `general` is intentionally ungated; `learning` is a legacy
// alias kept for backward compatibility with rows created before the dept
// key was standardised on `ld`.
const DEPARTMENT_MODULE: Record<string, string | null> = {
  recruitment: "recruitment",
  hr: "hr",
  ld: "ld",
  learning: "ld",
  finance: "finance",
  it: "it",
  general: null,
};
// Departments that are intentionally ungated (do not require a module
// entitlement). Anything else unknown is treated as denied for
// non-admin callers (secure-by-default).
const UNGATED_DEPARTMENTS = new Set(["general"]);

async function assertAgentModuleAccess(
  req: import("express").Request,
  res: import("express").Response,
  agentId: number,
  businessId: number,
): Promise<boolean> {
  const [agent] = await db
    .select({ id: businessAgentsTable.id, department: businessAgentsTable.department })
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.id, agentId),
        eq(businessAgentsTable.businessId, businessId),
      ),
    )
    .limit(1);
  if (!agent) {
    res.status(404).json({ message: "Agent not found" });
    return false;
  }
  const dept = agent.department;
  const required = DEPARTMENT_MODULE[dept];
  const isAdmin =
    req.user?.role === "business_admin" || req.user?.role === "superadmin";
  // Unknown department: secure-by-default for non-admins (deny). Business
  // admins may still chat with legacy/custom-dept agents they own so they
  // can manage them.
  if (required === undefined && !UNGATED_DEPARTMENTS.has(dept) && !isAdmin) {
    res.status(403).json({ message: `Agent department '${dept}' is not allowed` });
    return false;
  }
  if (required && !isAdmin && !(req.user?.allowedModules ?? []).includes(required)) {
    res.status(403).json({ message: `Module '${required}' not enabled for your account` });
    return false;
  }
  return true;
}

type IncomingMessage = { role: "user" | "assistant"; content: string };

// Build OpenAI-style chat history from persisted messages.
// Includes prior tool_calls / tool_results so the agent has continuity for
// follow-ups like "more like Hiren".
type OpenAiChatMessage =
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

async function loadHistoryForAgent(
  threadId: number,
  budgetMessages = 12,
): Promise<OpenAiChatMessage[]> {
  const rows = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.threadId, threadId))
    .orderBy(desc(chatMessagesTable.id))
    .limit(budgetMessages * 3); // user + assistant + possible tool results
  rows.reverse();

  const out: OpenAiChatMessage[] = [];
  for (const m of rows) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      const toolCalls = (m.toolCallsJson ?? []) as ChatToolCallRecord[];
      const toolResults = (m.toolResultsJson ?? []) as ChatToolResultRecord[];
      if (toolCalls.length === 0) {
        out.push({ role: "assistant", content: m.content });
      } else {
        out.push({
          role: "assistant",
          content: m.content || null,
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: "function" as const,
            function: { name: tc.name, arguments: JSON.stringify(tc.args ?? {}) },
          })),
        });
        for (const tr of toolResults) {
          let result: unknown = tr.error ? { error: tr.error } : tr.result;
          // Strip full email content from outreach tool results when replaying
          // history. Both old DB records (pre-fix) and edge cases need this:
          // the model should only see "draft was rendered in UI", never the
          // subject/body — otherwise it echoes the email in its prose reply.
          if (
            tr.name === "draft_outreach_email" &&
            !tr.error &&
            result &&
            typeof result === "object"
          ) {
            const { subject: _s, body: _b, candidateEmail: _e, jobTitle: _jt, ...minimal } =
              result as Record<string, unknown>;
            result = { ...minimal, status: "outreach_draft_rendered_in_ui" };
          }
          out.push({
            role: "tool",
            tool_call_id: tr.id,
            content: JSON.stringify(result).slice(0, 16000),
          });
        }
      }
    }
  }
  return out;
}

export function deriveTitleFromUserMessage(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= 60) return trimmed;
  return trimmed.slice(0, 57) + "…";
}

// ────────────────────────────────────────────────────────────────────────
// Thread CRUD
// ────────────────────────────────────────────────────────────────────────

router.get(
  "/chat/threads",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const rows = await db
      .select({
        id: chatThreadsTable.id,
        title: chatThreadsTable.title,
        agentId: chatThreadsTable.agentId,
        createdAt: chatThreadsTable.createdAt,
        updatedAt: chatThreadsTable.updatedAt,
        agentDepartment: businessAgentsTable.department,
      })
      .from(chatThreadsTable)
      .leftJoin(
        businessAgentsTable,
        eq(businessAgentsTable.id, chatThreadsTable.agentId),
      )
      .where(
        and(eq(chatThreadsTable.businessId, businessId), eq(chatThreadsTable.userId, userId)),
      )
      .orderBy(desc(chatThreadsTable.updatedAt))
      .limit(50);
    // Hide threads whose agent's department maps to a module the caller
    // is not entitled to use. Admins still see everything they own.
    const isAdmin =
      req.user?.role === "business_admin" || req.user?.role === "superadmin";
    const allowed = new Set(req.user?.allowedModules ?? []);
    const visible = isAdmin
      ? rows
      : rows.filter((t) => {
          if (!t.agentDepartment) return true; // legacy/unattached
          const required = DEPARTMENT_MODULE[t.agentDepartment];
          if (required === undefined) {
            return UNGATED_DEPARTMENTS.has(t.agentDepartment);
          }
          return required === null || allowed.has(required);
        });
    res.json({
      threads: visible.map((t) => ({
        id: t.id,
        title: t.title,
        agentId: t.agentId,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  }),
);

router.post(
  "/chat/threads",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const body = (req.body ?? {}) as { agentId?: number | null };
    const agentId =
      typeof body.agentId === "number" && Number.isFinite(body.agentId) ? body.agentId : null;
    if (agentId !== null) {
      const ok = await assertAgentModuleAccess(req, res, agentId, businessId);
      if (!ok) return;
    }
    const [t] = await db
      .insert(chatThreadsTable)
      .values({ businessId, userId, agentId, title: "New conversation" })
      .returning();
    res.json({
      thread: {
        id: t.id,
        title: t.title,
        agentId: t.agentId,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      },
    });
  }),
);

router.get(
  "/chat/threads/:id/messages",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const threadId = Number(req.params.id);
    if (!Number.isFinite(threadId)) {
      res.status(400).json({ message: "Invalid thread id" });
      return;
    }
    const [thread] = await db
      .select()
      .from(chatThreadsTable)
      .where(
        and(
          eq(chatThreadsTable.id, threadId),
          eq(chatThreadsTable.businessId, businessId),
          eq(chatThreadsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!thread) {
      res.status(404).json({ message: "Thread not found" });
      return;
    }
    // Re-validate module entitlement on every read so revoked users
    // cannot view historical department-scoped conversation content.
    if (thread.agentId !== null) {
      const ok = await assertAgentModuleAccess(req, res, thread.agentId, businessId);
      if (!ok) return;
    }
    const msgs = await db
      .select()
      .from(chatMessagesTable)
      .where(eq(chatMessagesTable.threadId, threadId))
      .orderBy(chatMessagesTable.id);
    res.json({
      thread: {
        id: thread.id,
        title: thread.title,
        agentId: thread.agentId,
        createdAt: thread.createdAt.toISOString(),
        updatedAt: thread.updatedAt.toISOString(),
      },
      messages: msgs.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        steps: m.stepsJson ?? [],
        uiBlocks: m.uiBlocksJson ?? [],
        source: m.metadataJson?.source ?? null,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  }),
);

router.delete(
  "/chat/threads/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const threadId = Number(req.params.id);
    if (!Number.isFinite(threadId)) {
      res.status(400).json({ message: "Invalid thread id" });
      return;
    }
    // Verify ownership BEFORE deleting any messages.
    const [owned] = await db
      .select({ id: chatThreadsTable.id })
      .from(chatThreadsTable)
      .where(
        and(
          eq(chatThreadsTable.id, threadId),
          eq(chatThreadsTable.businessId, businessId),
          eq(chatThreadsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!owned) {
      res.status(404).json({ message: "Thread not found" });
      return;
    }
    await db
      .delete(chatMessagesTable)
      .where(
        and(
          eq(chatMessagesTable.threadId, threadId),
          eq(chatMessagesTable.businessId, businessId),
        ),
      );
    await db
      .delete(chatThreadsTable)
      .where(
        and(
          eq(chatThreadsTable.id, threadId),
          eq(chatThreadsTable.businessId, businessId),
          eq(chatThreadsTable.userId, userId),
        ),
      );
    res.json({ ok: true });
  }),
);

// ────────────────────────────────────────────────────────────────────────
// Shortlists (read endpoint for the UI to render the chip strip)
// ────────────────────────────────────────────────────────────────────────

router.get(
  "/shortlists",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    if (!businessId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const lists = await db
      .select()
      .from(candidateShortlistsTable)
      .where(eq(candidateShortlistsTable.businessId, businessId))
      .orderBy(desc(candidateShortlistsTable.createdAt))
      .limit(20);

    const ids = lists.map((l) => l.id);
    if (ids.length === 0) {
      res.json({ shortlists: [] });
      return;
    }

    const items = await db
      .select({
        shortlistId: candidateShortlistItemsTable.shortlistId,
        candidateId: candidateShortlistItemsTable.candidateId,
        candidateName: candidatesTable.name,
      })
      .from(candidateShortlistItemsTable)
      .leftJoin(candidatesTable, eq(candidatesTable.id, candidateShortlistItemsTable.candidateId))
      .where(inArray(candidateShortlistItemsTable.shortlistId, ids));

    const grouped = new Map<number, { id: number; name: string }[]>();
    for (const it of items) {
      if (!grouped.has(it.shortlistId)) grouped.set(it.shortlistId, []);
      grouped.get(it.shortlistId)!.push({
        id: it.candidateId,
        name: it.candidateName ?? `#${it.candidateId}`,
      });
    }

    res.json({
      shortlists: lists.map((l) => ({
        id: l.id,
        name: l.name,
        createdAt: l.createdAt.toISOString(),
        candidates: grouped.get(l.id) ?? [],
      })),
    });
  }),
);

// ────────────────────────────────────────────────────────────────────────
// Agent turn — POST a user message, stream the agent's work back as SSE.
// ────────────────────────────────────────────────────────────────────────

router.post(
  "/chat/threads/:id/messages",
  asyncHandler(async (req, res) => {
    await runAgentTurn({
      req,
      res,
      threadIdRaw: req.params.id,
    });
  }),
);

// Compatibility shim: the existing /api/chat endpoint creates an ephemeral
// thread and runs the agent. The new dashboard hook should use
// /chat/threads/:id/messages, but this keeps the old client working.
router.post(
  "/chat",
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const body = req.body as
      | { messages?: IncomingMessage[]; threadId?: number; agentId?: number | null }
      | undefined;

    let threadId = body?.threadId;
    if (!threadId) {
      const agentId =
        typeof body?.agentId === "number" && Number.isFinite(body.agentId) ? body.agentId : null;
      if (agentId !== null) {
        const ok = await assertAgentModuleAccess(req, res, agentId, businessId);
        if (!ok) return;
      }
      const [t] = await db
        .insert(chatThreadsTable)
        .values({ businessId, userId, agentId, title: "New conversation" })
        .returning();
      threadId = t.id;
    }

    await runAgentTurn({
      req,
      res,
      threadIdRaw: String(threadId),
      legacyMessages: body?.messages,
    });
  }),
);

// ────────────────────────────────────────────────────────────────────────
// Core: run one agent turn over SSE
// ────────────────────────────────────────────────────────────────────────

async function runAgentTurn(opts: {
  req: import("express").Request;
  res: import("express").Response;
  threadIdRaw: string;
  legacyMessages?: IncomingMessage[];
}) {
  const { req, res } = opts;
  const businessId = req.user?.businessId;
  const userId = req.user?.id;
  if (!businessId || !userId) {
    res.status(403).json({ message: "No business context" });
    return;
  }
  const threadId = Number(opts.threadIdRaw);
  if (!Number.isFinite(threadId)) {
    res.status(400).json({ message: "Invalid thread id" });
    return;
  }

  // Verify thread ownership
  const [thread] = await db
    .select()
    .from(chatThreadsTable)
    .where(
      and(
        eq(chatThreadsTable.id, threadId),
        eq(chatThreadsTable.businessId, businessId),
        eq(chatThreadsTable.userId, userId),
      ),
    )
    .limit(1);
  if (!thread) {
    res.status(404).json({ message: "Thread not found" });
    return;
  }

  // Re-validate module entitlement on every turn — entitlements may have
  // been revoked since the thread was created.
  if (thread.agentId !== null) {
    const ok = await assertAgentModuleAccess(req, res, thread.agentId, businessId);
    if (!ok) return;
  }

  // Determine the new user message for this turn
  let userText = "";
  const body = req.body as { content?: string; message?: string } | undefined;
  if (typeof body?.content === "string" && body.content.trim()) {
    userText = body.content.trim();
  } else if (typeof body?.message === "string" && body.message.trim()) {
    userText = body.message.trim();
  } else if (opts.legacyMessages && opts.legacyMessages.length > 0) {
    const last = opts.legacyMessages[opts.legacyMessages.length - 1];
    if (last.role === "user" && typeof last.content === "string") {
      userText = last.content.trim();
    }
  }
  if (!userText) {
    res.status(400).json({ message: "Empty user message" });
    return;
  }

  const cred = await getActiveCredential(businessId);
  if (!cred) {
    res.status(412).json({
      code: "ai_not_configured",
      message:
        "No AI provider is configured for this workspace. Ask an admin to add an API key in Settings.",
    });
    return;
  }
  if (cred.provider !== "openai") {
    res.status(412).json({
      code: "provider_not_supported",
      message:
        "Chat currently requires an OpenAI key. Switch the active provider in Settings.",
    });
    return;
  }
  const apiKey = decryptSecret(cred.encryptedApiKey);
  const model = cred.model || "gpt-4o-mini";

  // Persist user message before streaming
  await db.insert(chatMessagesTable).values({
    threadId,
    businessId,
    role: "user",
    content: userText,
  });

  // Auto-title the thread if it's still the default
  if (thread.title === "New conversation") {
    await db
      .update(chatThreadsTable)
      .set({ title: deriveTitleFromUserMessage(userText) })
      .where(eq(chatThreadsTable.id, threadId));
  }

  // Open SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Disable Nagle's algorithm so each small SSE frame is sent on the wire
  // immediately instead of being coalesced.
  req.socket?.setNoDelay?.(true);

  // Padding preamble: intermediary proxies (including the public edge in front
  // of *.replit.dev / published deployments) buffer the first several KB of a
  // response before committing to stream it. A ~2KB preamble was enough for the
  // internal shared proxy but the public edge held events for the whole turn, so
  // the user saw only "Thinking…" ~20s into a 2-minute crawl. A larger one-off
  // ~16KB comment line pushes past that edge buffer so the very first real
  // events (e.g. the "Crawling…" step) reach the browser within ~1s instead of
  // being held until the whole turn completes.
  res.write(`:${" ".repeat(16384)}\n\n`);

  const send = (event: string, data: Record<string, unknown>) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    // Flush past any compression middleware (no-op when none is installed).
    (res as unknown as { flush?: () => void }).flush?.();
  };

  send("thread", { id: threadId });

  const abort = new AbortController();
  req.on("close", () => abort.abort());

  // Build history (includes the user message we just inserted)
  const history = await loadHistoryForAgent(threadId);

  // Heartbeat comment so the connection (and any proxy buffer) stays warm during
  // long-running tool calls like a multi-page crawl, which can run for over a
  // minute between visible events. Started only after history loads so a load
  // failure above can't leak the timer (cleared on close + in done/error paths).
  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
      (res as unknown as { flush?: () => void }).flush?.();
    } catch {
      // socket closed
    }
  }, 10_000);
  req.on("close", () => clearInterval(heartbeat));

  try {
    // Phase 1: chat resolves to the business's default agent (auto-healed
    // if missing). The engine itself loads the row from `business_agents`
    // so route code stays decoupled from the agent table. A future
    // multi-agent UI can pass `agentId` here to target a specific agent.
    const result = await runAgentById({
      ctx: {
        businessId,
        userId,
        threadId,
        apiKey,
        model,
        signal: abort.signal,
      },
      agentId: thread.agentId,
      history,
      emit: (e: AgentStreamEvent) => {
        if (e.type === "step") {
          send("step", { id: e.id, label: e.label, status: e.status, tool: e.tool });
        } else if (e.type === "ui_block") {
          send("ui_block", { kind: e.kind, payload: e.payload });
        } else if (e.type === "delta") {
          send("delta", { text: e.text });
        } else if (e.type === "error") {
          send("error", { message: e.message });
        } else if (e.type === "done") {
          send("done", { finishReason: e.finishReason });
        }
      },
    });

    // Persist assistant turn
    const toolCallRecords: ChatToolCallRecord[] = result.toolCalls.map((tc) => ({
      id: tc.id,
      name: tc.name,
      args: tc.args,
    }));
    const toolResultRecords: ChatToolResultRecord[] = result.toolResults.map((tr) => ({
      id: tr.id,
      name: tr.name,
      result: tr.result,
      error: tr.error,
    }));
    const uiBlockRecords: ChatUiBlockRecord[] = result.uiBlocks.map((u) => ({
      kind: u.kind as ChatUiBlockRecord["kind"],
      payload: u.payload,
    }));

    await db.insert(chatMessagesTable).values({
      threadId,
      businessId,
      role: "assistant",
      content: result.finalContent,
      toolCallsJson: toolCallRecords.length > 0 ? toolCallRecords : null,
      toolResultsJson: toolResultRecords.length > 0 ? toolResultRecords : null,
      uiBlocksJson: uiBlockRecords.length > 0 ? uiBlockRecords : null,
      stepsJson: result.steps,
    });
    // Bump thread updatedAt
    await db
      .update(chatThreadsTable)
      .set({ updatedAt: new Date() })
      .where(eq(chatThreadsTable.id, threadId));

    send("done", { finishReason: result.finishReason });
    clearInterval(heartbeat);
    res.end();
  } catch (err) {
    logger.warn({ err: String(err), businessId, threadId }, "agent turn failed");
    try {
      send("error", { message: err instanceof Error ? err.message : String(err) });
    } catch {
      // socket closed
    }
    clearInterval(heartbeat);
    res.end();
  }
}

export default router;

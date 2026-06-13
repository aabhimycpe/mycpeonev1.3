import { ALL_TOOLS, TOOLS_BY_NAME, type ToolContext, type ToolDefinition } from "./agentTools";
import { db, chatToolCallsTable, businessAgentsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { logger } from "./logger";
import { AGENT_SYSTEM_PROMPT } from "./agentSystemPrompt";
import {
  ensureDefaultAgentForBusiness,
  getDefaultAgentForBusiness,
} from "./agentRegistry";
import {
  getMicrosoftIntegration,
  getSharedMicrosoftIntegrationForBusiness,
} from "./microsoftGraph";

const MICROSOFT_TOOL_NAMES = new Set([
  "read_emails",
  "send_email",
  "search_emails_by_contact",
  "read_teams_messages",
  "send_teams_message",
  "broadcast_teams_message",
]);

async function buildMicrosoft365StatusMessage(
  userId: number,
  businessId: number,
): Promise<string> {
  try {
    const [userIntg, sharedIntg] = await Promise.all([
      getMicrosoftIntegration(userId, businessId, "user"),
      getSharedMicrosoftIntegrationForBusiness(businessId),
    ]);
    const lines: string[] = [
      "LIVE MICROSOFT 365 CONNECTION STATUS (do NOT ask the user to confirm — this is the ground truth):",
    ];
    if (userIntg) {
      lines.push(
        `- User account: CONNECTED as ${userIntg.accountEmail ?? "(unknown email)"}${
          userIntg.accountName ? ` (${userIntg.accountName})` : ""
        }. Outlook + Teams tools using the user's identity will work.`,
      );
    } else {
      lines.push(
        "- User account: NOT CONNECTED. read_emails / send_email / search_emails_by_contact / read_teams_messages / send_teams_message will fail until the user connects on /agents/integrations. Tell them to connect; do not pretend to send.",
      );
    }
    if (sharedIntg) {
      lines.push(
        `- Shared service account: CONNECTED as ${sharedIntg.accountEmail ?? "(unknown email)"}. broadcast_teams_message will use it.`,
      );
    } else {
      lines.push(
        "- Shared service account: not configured. broadcast_teams_message will fall back to the user's account (if connected).",
      );
    }
    return lines.join("\n");
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "Failed to resolve Microsoft 365 status for agent system prompt",
    );
    return "";
  }
}

export const DEFAULT_MAX_AGENT_STEPS = 6;
export const MAX_AGENT_STEPS = DEFAULT_MAX_AGENT_STEPS;

export { AGENT_SYSTEM_PROMPT };

// Resolved configuration for one agent run. Built by the caller from a
// `business_agents` row so the runner stays decoupled from the DB.
export type AgentConfig = {
  systemPrompt: string;
  enabledToolNames: string[];
  maxSteps: number;
};

export type AgentStreamEvent =
  | { type: "step"; id: number; label: string; status: "running" | "done"; tool?: string }
  | { type: "ui_block"; kind: string; payload: unknown }
  | { type: "delta"; text: string }
  | { type: "error"; message: string }
  | { type: "done"; finishReason: "stop" | "max_steps" | "error" };

type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OpenAiToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type OpenAiToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type AgentRunResult = {
  finalContent: string;
  toolCalls: { id: string; name: string; args: unknown }[];
  toolResults: { id: string; name: string; result: unknown; error?: string }[];
  uiBlocks: { kind: string; payload: unknown }[];
  steps: { id: number; label: string; status: "running" | "done" }[];
  finishReason: "stop" | "max_steps" | "error";
};

function openAiToolSpecs(tools: ToolDefinition[]) {
  return tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

// Tools that are always available to every agent regardless of the
// per-agent `enabledTools` allowlist. These are platform built-ins.
const ALWAYS_ON_TOOL_NAMES = new Set<string>([
  "handoff_to_agent",
  "generate_csv",
  "generate_excel",
  "generate_pdf",
]);

function resolveEnabledTools(enabledToolNames: string[]): ToolDefinition[] {
  const enabled = new Set(enabledToolNames);
  return ALL_TOOLS.filter((t) => enabled.has(t.name) || ALWAYS_ON_TOOL_NAMES.has(t.name));
}

async function callOpenAiChat(opts: {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  signal: AbortSignal;
  withTools: boolean;
  toolSpecs: ReturnType<typeof openAiToolSpecs>;
}): Promise<{
  content: string;
  toolCalls: OpenAiToolCall[];
  finishReason: string;
}> {
  const body: Record<string, unknown> = {
    model: opts.model,
    messages: opts.messages,
    temperature: 0.3,
    max_tokens: 1200,
  };
  if (opts.withTools && opts.toolSpecs.length > 0) {
    body.tools = opts.toolSpecs;
    body.tool_choice = "auto";
    body.parallel_tool_calls = false;
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI ${res.status}: ${t.slice(0, 240)}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{
      finish_reason?: string;
      message?: { content?: string | null; tool_calls?: OpenAiToolCall[] };
    }>;
  };
  const choice = data.choices?.[0];
  return {
    content: choice?.message?.content ?? "",
    toolCalls: choice?.message?.tool_calls ?? [],
    finishReason: choice?.finish_reason ?? "stop",
  };
}

function parseToolArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw);
    return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function logToolCall(
  ctx: ToolContext,
  toolName: string,
  args: unknown,
  result: unknown,
  errorMessage: string | null,
  latencyMs: number,
) {
  try {
    await db.insert(chatToolCallsTable).values({
      threadId: ctx.threadId,
      businessId: ctx.businessId,
      toolName,
      argsJson: args as object,
      resultJson: errorMessage ? null : (result as object),
      errorMessage,
      latencyMs,
    });
  } catch (err) {
    logger.warn({ err: String(err) }, "Failed to log tool call");
  }
}

// Deterministic resume-file intent router. Matches narrow, unambiguous
// "view-the-file" phrases (verb + file noun) and intentionally skips wording
// like "summarize his resume" or "what's on her CV" which are profile/summary
// intents, not file-view intents. When this matches AND the conversation
// already has a resolved candidate ID from a candidate-resolving tool, we
// SYNTHESIZE the tool call directly (locking both the function name AND the
// candidateId) so gpt-4o-mini can't fall back to get_candidate_detail or
// drift to the wrong candidate.
// Note: `\b` in JS is ASCII-only, so we match `résumé` with a separate
// alternative (its trailing `é` is non-word and breaks the trailing `\b`).
const RESUME_VIEW_REGEX =
  /\b(show|open|view|see|display|fetch|grab|pull\s*up|let\s*me\s*see)\b[^.?!]{0,40}(?:\b(?:resume|cv|pdf)\b|résumés?)/i;

// Strong pronouns refer unambiguously to the most recently discussed person —
// safe to fire even when several candidates appear in history.
const RESUME_PRONOUN_STRONG_REGEX = /\b(his|her|their|its)\b/i;
// Weak referents (articles / demonstratives) are ambiguous when multiple
// candidates are in play — fire only if exactly one candidate is in context.
const RESUME_PRONOUN_WEAK_REGEX = /\b(the|this|that)\b/i;

// Only these tools produce results that resolve to a single, unambiguous
// candidate id we can trust to feed the resume tool.
const CANDIDATE_RESOLVING_TOOLS = new Set([
  "get_candidate_detail",
  "get_candidate_resume",
  "summarize_candidate_notes",
  "draft_outreach_email",
]);

// Tools that return a ranked list of candidates. We trust only the TOP
// result (rank 1) as an in-context candidate — that's the one the
// assistant's reply leads with, so a strong pronoun ("his"/"her") right
// after a search naturally refers to it. Lower-ranked items are NOT
// counted: doing so would let "the resume" wrongly fire on a list of 8.
const CANDIDATE_LIST_TOOLS = new Set(["search_candidates"]);

type ForcedDecision = { toolName: "get_candidate_resume"; candidateId: number };

function findLastUserMessage(history: ChatMessage[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.role === "user") return typeof m.content === "string" ? m.content : null;
  }
  return null;
}

type CandidateContext = {
  // Strong-pronoun referent pool: distinct ids in mention-recency order.
  // Re-mention of an id MOVES it to the end so the last item is always the
  // most-recently discussed candidate (handles A → B → A correctly).
  // Top-of-search ids ARE included here — strong pronouns ("his"/"her")
  // unambiguously refer to whoever the assistant just led with.
  strongOrdered: number[];
  // Weak-referent referent pool: distinct ids that are unambiguously in
  // context. Top-of-search ids are EXCLUDED unless the search returned
  // exactly one candidate — otherwise "the CV" with a multi-result list
  // would wrongly fire on a guess.
  weakDistinct: Set<number>;
};

function collectCandidateContext(history: ChatMessage[]): CandidateContext {
  // Walks the tool-result history. Trusts ids from CANDIDATE_RESOLVING_TOOLS
  // (single-candidate results) and the top of CANDIDATE_LIST_TOOLS results
  // (search). Never reads from get_job_detail / list_open_jobs etc., so a
  // job id can't be confused for a candidate id.
  const toolNameById = new Map<string, string>();
  for (const m of history) {
    if (m.role === "assistant" && Array.isArray(m.tool_calls)) {
      for (const tc of m.tool_calls) {
        if (tc?.id && tc?.function?.name) {
          toolNameById.set(tc.id, tc.function.name);
        }
      }
    }
  }
  const strongOrdered: number[] = [];
  const weakDistinct = new Set<number>();

  const pushStrong = (id: unknown) => {
    if (typeof id !== "number" || !Number.isFinite(id)) return;
    const idx = strongOrdered.indexOf(id);
    if (idx !== -1) strongOrdered.splice(idx, 1);
    strongOrdered.push(id);
  };
  const addWeak = (id: unknown) => {
    if (typeof id === "number" && Number.isFinite(id)) weakDistinct.add(id);
  };

  for (const msg of history) {
    if (msg.role !== "tool") continue;
    const toolName = toolNameById.get(msg.tool_call_id);
    if (!toolName) continue;
    if (
      !CANDIDATE_RESOLVING_TOOLS.has(toolName) &&
      !CANDIDATE_LIST_TOOLS.has(toolName)
    ) {
      continue;
    }
    try {
      const parsed = JSON.parse(msg.content) as Record<string, unknown>;
      if (CANDIDATE_RESOLVING_TOOLS.has(toolName)) {
        const id = parsed?.candidateId ?? parsed?.id;
        pushStrong(id);
        addWeak(id);
      } else if (CANDIDATE_LIST_TOOLS.has(toolName)) {
        const candidates = parsed?.candidates;
        if (Array.isArray(candidates) && candidates.length > 0) {
          const topId = (candidates[0] as Record<string, unknown> | undefined)?.id;
          // Strong pronoun pool: top is a safe referent (assistant leads with it).
          pushStrong(topId);
          // Weak pool: only safe if the search returned exactly one result;
          // otherwise "the resume" is genuinely ambiguous and should fall through.
          if (candidates.length === 1) addWeak(topId);
        }
      }
    } catch {
      // skip non-JSON tool messages
    }
  }
  return { strongOrdered, weakDistinct };
}

function detectForcedDecision(history: ChatMessage[]): ForcedDecision | null {
  const lastUser = findLastUserMessage(history);
  if (!lastUser) return null;
  if (!RESUME_VIEW_REGEX.test(lastUser)) return null;

  const ctx = collectCandidateContext(history);
  if (ctx.strongOrdered.length === 0) return null;

  const hasStrong = RESUME_PRONOUN_STRONG_REGEX.test(lastUser);
  const hasWeak = RESUME_PRONOUN_WEAK_REGEX.test(lastUser);
  // No pronoun / referent at all (e.g. "show me Vikram's resume") → fall
  // through and let the model search/disambiguate the named candidate.
  if (!hasStrong && !hasWeak) return null;

  // Strong pronoun (his/her/their/its) → use the most-recently mentioned
  // candidate; re-mention reordering above guarantees this is correct
  // even when the same candidate appears multiple times in history.
  if (hasStrong) {
    return {
      toolName: "get_candidate_resume",
      candidateId: ctx.strongOrdered[ctx.strongOrdered.length - 1],
    };
  }
  // Weak referent only (the/this/that) → only fire when exactly one
  // unambiguously-in-context candidate exists. Multi-result searches do
  // NOT contribute to this pool, so "the CV" after a search with 8
  // candidates falls through to the model.
  if (ctx.weakDistinct.size === 1) {
    const [only] = ctx.weakDistinct;
    return { toolName: "get_candidate_resume", candidateId: only };
  }
  return null;
}

export async function runAgent(opts: {
  ctx: ToolContext;
  agent: AgentConfig;
  history: ChatMessage[];
  emit: (event: AgentStreamEvent) => void;
}): Promise<AgentRunResult> {
  const { ctx, agent, history, emit } = opts;
  // Built-in tools from the per-agent allowlist.
  const enabledTools = resolveEnabledTools(agent.enabledToolNames);
  const enabledToolsByName: Record<string, ToolDefinition> = Object.fromEntries(
    enabledTools.map((t) => [t.name, t]),
  );
  const toolSpecs = openAiToolSpecs(enabledTools);
  const maxSteps = Math.max(1, Math.min(20, agent.maxSteps || DEFAULT_MAX_AGENT_STEPS));

  const hasMsTool = enabledTools.some((t) => MICROSOFT_TOOL_NAMES.has(t.name));
  const msStatus = hasMsTool
    ? await buildMicrosoft365StatusMessage(ctx.userId, ctx.businessId)
    : "";

  const messages: ChatMessage[] = [
    { role: "system", content: agent.systemPrompt },
    ...(msStatus ? [{ role: "system" as const, content: msStatus }] : []),
    ...history,
  ];

  // Compute the forced decision once, based on the user's incoming intent.
  // When set, we skip OpenAI entirely on the first turn and synthesize the
  // tool call ourselves with the resolved candidateId — strongest possible
  // guarantee that the right card renders. After the tool runs, the agent
  // short-circuits via the get_candidate_resume special case below.
  // Only fires if the agent actually has the resume tool enabled.
  const forced =
    "get_candidate_resume" in enabledToolsByName
      ? detectForcedDecision(history)
      : null;

  let stepCounter = 0;
  const allToolCalls: AgentRunResult["toolCalls"] = [];
  const allToolResults: AgentRunResult["toolResults"] = [];
  const allUiBlocks: AgentRunResult["uiBlocks"] = [];
  const allSteps: AgentRunResult["steps"] = [];
  let finalContent = "";
  let finishReason: AgentRunResult["finishReason"] = "stop";

  for (let iter = 0; iter < maxSteps; iter++) {
    if (ctx.signal.aborted) {
      finishReason = "error";
      break;
    }

    const stepId = ++stepCounter;
    const thinkingLabel = iter === 0 ? "Reading your request" : "Deciding next step";
    emit({ type: "step", id: stepId, label: thinkingLabel, status: "running" });
    allSteps.push({ id: stepId, label: thinkingLabel, status: "running" });

    let resp: Awaited<ReturnType<typeof callOpenAiChat>>;
    if (iter === 0 && forced) {
      // Deterministic fast path: bypass the model and synthesize the tool call
      // with our resolved candidateId. Locks both the function name AND the
      // arguments so the model cannot drift to a different tool or invent an
      // id from a stale conversation entity.
      resp = {
        content: "",
        toolCalls: [
          {
            id: `forced_${Date.now()}`,
            type: "function",
            function: {
              name: forced.toolName,
              arguments: JSON.stringify({ candidateId: forced.candidateId }),
            },
          },
        ],
        finishReason: "tool_calls",
      };
    } else {
      try {
        resp = await callOpenAiChat({
          apiKey: ctx.apiKey,
          model: ctx.model,
          messages,
          signal: ctx.signal,
          withTools: true,
          toolSpecs,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        emit({ type: "step", id: stepId, label: thinkingLabel, status: "done" });
        emit({ type: "error", message: msg });
        finishReason = "error";
        break;
      }
    }

    emit({ type: "step", id: stepId, label: thinkingLabel, status: "done" });
    const finishedStep = allSteps.find((s) => s.id === stepId);
    if (finishedStep) finishedStep.status = "done";

    if (resp.toolCalls.length === 0) {
      finalContent = resp.content || "";
      // Stream the final reply as deltas (chunked) so the UI feels responsive
      if (finalContent) {
        const chunks = chunkText(finalContent, 18);
        for (const ch of chunks) {
          if (ctx.signal.aborted) break;
          emit({ type: "delta", text: ch });
          await sleep(12);
        }
      }
      finishReason = "stop";
      break;
    }

    // We had at least one tool call. Add the assistant turn to history so OpenAI
    // sees the tool_calls reference, then execute each.
    messages.push({
      role: "assistant",
      content: resp.content || null,
      tool_calls: resp.toolCalls,
    });

    for (const tc of resp.toolCalls) {
      // Only allow tools the agent has explicitly enabled. TOOLS_BY_NAME
      // contains every implementation, but this agent's allowlist may be a
      // subset — block anything outside it so the model can't reach for a
      // tool the admin disabled.
      const tool = enabledToolsByName[tc.function.name] ?? null;
      const args = parseToolArgs(tc.function.arguments);

      const toolStepId = ++stepCounter;
      const label = tool
        ? tool.humanLabel(args)
        : `Calling ${tc.function.name}`;
      emit({ type: "step", id: toolStepId, label, status: "running", tool: tc.function.name });
      allSteps.push({ id: toolStepId, label, status: "running" });
      allToolCalls.push({ id: tc.id, name: tc.function.name, args });

      if (!tool) {
        const knownButDisabled = tc.function.name in TOOLS_BY_NAME;
        const err = knownButDisabled
          ? `Tool "${tc.function.name}" is not enabled for this agent.`
          : `Unknown tool: ${tc.function.name}`;
        emit({ type: "step", id: toolStepId, label, status: "done" });
        const stepRef = allSteps.find((s) => s.id === toolStepId);
        if (stepRef) stepRef.status = "done";
        messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify({ error: err }) });
        allToolResults.push({ id: tc.id, name: tc.function.name, result: null, error: err });
        continue;
      }

      const t0 = Date.now();
      try {
        const out = await tool.execute(ctx, args);
        const latency = Date.now() - t0;
        await logToolCall(ctx, tool.name, args, out.modelJson, null, latency);

        if (out.uiBlock) {
          emit({ type: "ui_block", kind: out.uiBlock.kind, payload: out.uiBlock.payload });
          allUiBlocks.push(out.uiBlock);
        }
        emit({ type: "step", id: toolStepId, label, status: "done" });
        const stepRef = allSteps.find((s) => s.id === toolStepId);
        if (stepRef) stepRef.status = "done";

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(out.modelJson).slice(0, 16000),
        });
        allToolResults.push({ id: tc.id, name: tool.name, result: out.modelJson });

        // Special case: clarify_with_user means we're done this turn — don't loop
        // back to the model, the recruiter needs to answer.
        if (tool.name === "clarify_with_user") {
          finishReason = "stop";
          finalContent = String((out.modelJson as { question?: string })?.question ?? "");
          // Don't stream as delta — the clarify ui_block already shows the question
          return {
            finalContent,
            toolCalls: allToolCalls,
            toolResults: allToolResults,
            uiBlocks: allUiBlocks,
            steps: allSteps,
            finishReason,
          };
        }

        // Special case: get_candidate_resume renders a clickable card that
        // opens the actual PDF. There is nothing useful for the model to add
        // in prose — and worse, a follow-up OpenAI call would invent or recite
        // resume content. Short-circuit with a fixed one-liner.
        if (tool.name === "get_candidate_resume") {
          finishReason = "stop";
          const r = out.modelJson as { candidateName?: string; hasFile?: boolean; error?: string };
          if (r?.error) {
            // Tool couldn't resolve the candidate — don't pretend a card
            // rendered. Tell the recruiter so they can re-ask.
            finalContent =
              "I couldn't find that candidate's resume in this workspace. Could you tell me which candidate you mean?";
          } else {
            const name = r?.candidateName ?? "the candidate";
            finalContent = r?.hasFile === false
              ? `No resume file is on record for ${name}.`
              : `Here's the resume for ${name} — click the card to open it.`;
          }
          const chunks = chunkText(finalContent, 18);
          for (const ch of chunks) {
            if (ctx.signal.aborted) break;
            emit({ type: "delta", text: ch });
            await sleep(12);
          }
          return {
            finalContent,
            toolCalls: allToolCalls,
            toolResults: allToolResults,
            uiBlocks: allUiBlocks,
            steps: allSteps,
            finishReason,
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const latency = Date.now() - t0;
        await logToolCall(ctx, tool.name, args, null, msg, latency);
        emit({ type: "step", id: toolStepId, label, status: "done" });
        const stepRef = allSteps.find((s) => s.id === toolStepId);
        if (stepRef) stepRef.status = "done";
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify({ error: msg.slice(0, 500) }),
        });
        allToolResults.push({ id: tc.id, name: tool.name, result: null, error: msg });
      }
    }
  }

  if (!finalContent && finishReason === "stop") {
    // Hit max steps without a final content — model wanted to keep tooling
    finishReason = "max_steps";
    finalContent =
      `I had to stop after ${maxSteps} step${maxSteps === 1 ? "" : "s"}. Could you narrow this down a bit (specific role, location, or seniority)?`;
    const chunks = chunkText(finalContent, 18);
    for (const ch of chunks) {
      if (ctx.signal.aborted) break;
      emit({ type: "delta", text: ch });
      await sleep(12);
    }
  }

  return {
    finalContent,
    toolCalls: allToolCalls,
    toolResults: allToolResults,
    uiBlocks: allUiBlocks,
    steps: allSteps,
    finishReason,
  };
}

function chunkText(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    out.push(text.slice(i, i + size));
  }
  return out;
}

// ────────────────────────────────────────────────────────────────────────
// DB-driven entrypoints. These keep agent loading inside the engine so
// callers don't have to know about the `business_agents` table.
// ────────────────────────────────────────────────────────────────────────

/**
 * Load an agent row by id (scoped to the business that owns it) and return
 * its runtime configuration. Throws if not found, inactive, or owned by a
 * different business.
 */
export async function loadAgentConfigById(params: {
  agentId: number;
  businessId: number;
}): Promise<{ agent: AgentConfig; llmModel: string; llmProvider: string }> {
  const [row] = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.id, params.agentId),
        eq(businessAgentsTable.businessId, params.businessId),
      ),
    )
    .limit(1);
  if (!row) throw new Error(`Agent ${params.agentId} not found in business ${params.businessId}`);
  if (!row.isActive) throw new Error(`Agent ${params.agentId} is disabled`);
  return {
    agent: {
      systemPrompt: row.systemPromptTemplate,
      enabledToolNames: row.enabledTools ?? [],
      maxSteps: row.maxSteps,
    },
    llmModel: row.llmModel,
    llmProvider: row.llmProvider,
  };
}

/** Resolve the agent to use for a run: explicit id wins, else the business default. */
export async function resolveAgentForBusiness(params: {
  businessId: number;
  agentId?: number | null;
}): Promise<{ agent: AgentConfig; llmModel: string; llmProvider: string; agentId: number }> {
  if (params.agentId != null) {
    const cfg = await loadAgentConfigById({ agentId: params.agentId, businessId: params.businessId });
    return { ...cfg, agentId: params.agentId };
  }
  let row = await getDefaultAgentForBusiness(params.businessId);
  if (!row) row = await ensureDefaultAgentForBusiness(params.businessId);
  return {
    agent: {
      systemPrompt: row.systemPromptTemplate,
      enabledToolNames: row.enabledTools ?? [],
      maxSteps: row.maxSteps,
    },
    llmModel: row.llmModel,
    llmProvider: row.llmProvider,
    agentId: row.id,
  };
}

/**
 * High-level engine entrypoint. Loads the agent (by explicit id or by
 * resolving the business default), then runs it. The caller no longer
 * needs to know about `business_agents` rows directly.
 */
export async function runAgentById(params: {
  ctx: Omit<ToolContext, "model"> & { model?: string };
  agentId?: number | null;
  history: ChatMessage[];
  emit: (e: AgentStreamEvent) => void;
}): Promise<AgentRunResult & { agentId: number; llmModel: string; llmProvider: string }> {
  const resolved = await resolveAgentForBusiness({
    businessId: params.ctx.businessId,
    agentId: params.agentId ?? null,
  });
  // Agent-row model is authoritative for the run. The credential's default
  // model (passed in via ctx.model) is only used as a fallback when the
  // agent row doesn't specify one.
  const result = await runAgent({
    ctx: { ...params.ctx, model: resolved.llmModel || params.ctx.model || "" },
    agent: resolved.agent,
    history: params.history,
    emit: params.emit,
  });
  return {
    ...result,
    agentId: resolved.agentId,
    llmModel: resolved.llmModel,
    llmProvider: resolved.llmProvider,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

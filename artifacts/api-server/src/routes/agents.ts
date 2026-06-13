import { Router, type IRouter } from "express";
import {
  db,
  businessAgentsTable,
  agentToolDefinitionsTable,
  agentTemplatesTable,
  agentArtifactsTable,
  type BusinessAgent,
  type AgentTemplateRow,
} from "@workspace/db";
import {
  getR2Config,
  getSignedArtifactUrl,
  ARTIFACT_URL_TTL_SEC,
} from "../lib/r2Storage";
import { and, eq, asc } from "drizzle-orm";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth, requireBusinessAdmin } from "../lib/auth";
import { getActiveCredential } from "../lib/aiClient";
import { decryptSecret } from "../lib/crypto";
import {
  runDraftTurn,
  checkAndRecordRate,
  MAX_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  type DraftMessage,
} from "../lib/agentAiDraft";

// Runtime currently only supports OpenAI. We accept the field on agents so the
// data model is forward-compatible (Anthropic/Gemini are listed in the OpenAPI
// enum and the schema), but until provider-specific execution paths exist, we
// reject create/update with a non-openai provider so admins aren't misled into
// thinking another provider will work.
const RUNTIME_SUPPORTED_PROVIDERS = new Set(["openai"]);
import { logger } from "../lib/logger";

const router: IRouter = Router();

const DEPARTMENTS = new Set([
  "recruitment",
  "hr",
  "ld",
  "finance",
  "it",
  "general",
]);
const PROVIDERS = new Set(["openai", "anthropic", "gemini"]);

function serializeAgent(a: BusinessAgent) {
  return {
    id: a.id,
    businessId: a.businessId,
    name: a.name,
    department: a.department,
    description: a.description ?? "",
    systemPromptTemplate: a.systemPromptTemplate,
    enabledTools: a.enabledTools ?? [],
    llmProvider: a.llmProvider,
    llmModel: a.llmModel,
    maxSteps: a.maxSteps,
    isActive: a.isActive,
    isSystem: a.isSystem,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

// ────────────────────────────────────────────────────────────────────────
// Tool catalog (read-only) — any authenticated user may read so the UI can
// render tool pickers without admin privileges.
// ────────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────────
// Agent template library (read-only) — curated catalog admins can browse
// from the AI Agentic World → Library tab.
// ────────────────────────────────────────────────────────────────────────

function serializeTemplate(t: AgentTemplateRow) {
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    department: t.department,
    description: t.description ?? "",
    systemPromptTemplate: t.systemPromptTemplate,
    enabledTools: t.enabledTools ?? [],
    llmProvider: t.llmProvider,
    llmModel: t.llmModel,
    maxSteps: t.maxSteps,
    sortOrder: t.sortOrder,
  };
}

router.post(
  "/agents/ai-draft/turn",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;

    const rate = checkAndRecordRate(businessId);
    if (!rate.ok) {
      res.setHeader("Retry-After", String(rate.retryAfterSec));
      res.status(429).json({
        message: `Too many AI draft requests. Try again in ${rate.retryAfterSec}s.`,
      });
      return;
    }

    const body = (req.body ?? {}) as { messages?: unknown };
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ message: "messages must be a non-empty array" });
      return;
    }
    if (body.messages.length > MAX_HISTORY_MESSAGES) {
      res.status(400).json({
        message: `messages cannot exceed ${MAX_HISTORY_MESSAGES} entries`,
      });
      return;
    }
    const history: DraftMessage[] = [];
    for (const m of body.messages as Array<{ role?: unknown; content?: unknown }>) {
      const role = m.role === "assistant" ? "assistant" : m.role === "user" ? "user" : null;
      if (!role) {
        res.status(400).json({ message: "each message must have role 'user' or 'assistant'" });
        return;
      }
      const content = typeof m.content === "string" ? m.content : "";
      if (!content.trim()) {
        res.status(400).json({ message: "message content cannot be empty" });
        return;
      }
      if (content.length > MAX_MESSAGE_CHARS) {
        res.status(400).json({
          message: `message content cannot exceed ${MAX_MESSAGE_CHARS} characters`,
        });
        return;
      }
      history.push({ role, content });
    }

    const out = await runDraftTurn(businessId, history);
    if (!out.ok) {
      if (out.error.code === "rate_limited") {
        res.setHeader("Retry-After", String(out.error.retryAfterSec));
      }
      res.status(out.error.status).json({ message: out.error.message, code: out.error.code });
      return;
    }
    const r = out.result;
    if (r.kind === "question") {
      res.json({
        kind: "question",
        question: r.question,
        remainingQuestions: r.remainingQuestions,
        remainingTurns: r.remainingTurns,
        warnings: [],
      });
      return;
    }
    res.json({
      kind: "proposal",
      summary: r.summary,
      draft: r.draft,
      warnings: r.warnings,
    });
  }),
);

router.get(
  "/agent-templates",
  requireBusinessAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select()
      .from(agentTemplatesTable)
      .orderBy(
        asc(agentTemplatesTable.department),
        asc(agentTemplatesTable.sortOrder),
        asc(agentTemplatesTable.name),
      );
    res.json({ templates: rows.map(serializeTemplate) });
  }),
);

// Re-issue a fresh, short-lived signed download URL for a previously
// generated agent artifact (CSV/Excel/PDF/DOCX). Scoped to the artifact's
// owning business AND the original requesting user, with an admin escape
// hatch (business_admin/superadmin in the same business). Prevents a
// leaked artifactId from being re-signed by a teammate who never had
// access to the source chat thread.
router.get(
  "/agents/artifacts/:artifactId/download",
  requireAuth,
  asyncHandler(async (req, res) => {
    const businessId = req.user?.businessId;
    const userId = req.user?.id;
    const role = req.user?.role;
    if (!businessId || !userId) {
      res.status(403).json({ message: "No business context" });
      return;
    }
    const artifactId = String(req.params.artifactId || "").trim();
    // UUID guard so we don't hit the DB on garbage input.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(artifactId)) {
      res.status(400).json({ message: "Invalid artifact id" });
      return;
    }
    const [row] = await db
      .select()
      .from(agentArtifactsTable)
      .where(
        and(
          eq(agentArtifactsTable.id, artifactId),
          eq(agentArtifactsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!row) {
      res.status(404).json({ message: "Artifact not found" });
      return;
    }
    const isAdmin = role === "business_admin" || role === "superadmin";
    if (row.userId !== userId && !isAdmin) {
      // Treat as not-found to avoid leaking the existence of other users'
      // artifacts via a 403/404 oracle.
      res.status(404).json({ message: "Artifact not found" });
      return;
    }
    if (row.expiresAt.getTime() < Date.now()) {
      res.status(410).json({ message: "This file has expired and is no longer available." });
      return;
    }
    const r2 = await getR2Config();
    if (!r2) {
      res.status(412).json({ message: "File storage is not configured." });
      return;
    }
    try {
      const url = await getSignedArtifactUrl(r2, row.objectKey, {
        fileName: row.filename,
        contentType: row.mimeType,
      });
      res.json({
        artifactId: row.id,
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        downloadUrl: url,
        urlExpiresAt: new Date(Date.now() + ARTIFACT_URL_TTL_SEC * 1000).toISOString(),
      });
    } catch (err) {
      logger.warn({ err: String(err), artifactId }, "artifact: sign failed");
      res.status(500).json({ message: "Could not generate a download link." });
    }
  }),
);

router.get(
  "/agent-tools",
  requireAuth,
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select()
      .from(agentToolDefinitionsTable)
      .orderBy(asc(agentToolDefinitionsTable.category), asc(agentToolDefinitionsTable.name));
    res.json({
      tools: rows.map((t) => ({
        key: t.key,
        name: t.name,
        description: t.description,
        category: t.category,
        requiredIntegration: t.requiredIntegration,
      })),
    });
  }),
);

// ────────────────────────────────────────────────────────────────────────
// Agent CRUD — business-scoped; writes require business_admin.
// ────────────────────────────────────────────────────────────────────────

router.get(
  "/agents",
  requireAuth,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId;
    if (!businessId) {
      res.json({ agents: [] });
      return;
    }
    const isAdmin = req.user!.role === "business_admin";
    const baseWhere = isAdmin
      ? eq(businessAgentsTable.businessId, businessId)
      : and(
          eq(businessAgentsTable.businessId, businessId),
          eq(businessAgentsTable.isActive, true),
        );
    const rows = await db
      .select()
      .from(businessAgentsTable)
      .where(baseWhere)
      .orderBy(asc(businessAgentsTable.department), asc(businessAgentsTable.name));
    // Filter by module entitlement: hide agents whose department maps to a
    // module the caller is not entitled to use. Admins still see everything
    // they own so they can manage all agents.
    const allowed = new Set(req.user!.allowedModules ?? []);
    // `learning` is a legacy alias for `ld`. Unknown departments are
    // hidden from non-admins (secure-by-default).
    const DEPT_MOD: Record<string, string | null> = {
      recruitment: "recruitment", hr: "hr", ld: "ld", learning: "ld",
      finance: "finance", it: "it", general: null,
    };
    const visible = isAdmin
      ? rows
      : rows.filter((a) => {
          if (!(a.department in DEPT_MOD)) return false;
          const m = DEPT_MOD[a.department];
          return m === null || allowed.has(m);
        });
    res.json({ agents: visible.map(serializeAgent) });
  }),
);

router.get(
  "/agents/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ message: "Invalid agent id" });
      return;
    }
    const [agent] = await db
      .select()
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.id, id),
          eq(businessAgentsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!agent) {
      res.status(404).json({ message: "Agent not found" });
      return;
    }
    res.json({ agent: serializeAgent(agent) });
  }),
);

type CreateAgentBody = {
  name?: string;
  department?: string;
  description?: string;
  systemPromptTemplate?: string;
  enabledTools?: string[];
  llmProvider?: string;
  llmModel?: string;
  maxSteps?: number;
  isActive?: boolean;
};

async function validateToolKeys(
  keys: string[],
  businessId: number,
): Promise<{ ok: true } | { ok: false; bad: string[] }> {
  if (keys.length === 0) return { ok: true };
  const rows = await db
    .select({ key: agentToolDefinitionsTable.key })
    .from(agentToolDefinitionsTable);
  const known = new Set(rows.map((r) => r.key));
  const bad = keys.filter((k) => !known.has(k));
  return bad.length === 0 ? { ok: true } : { ok: false, bad };
}

router.post(
  "/agents",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = (req.body ?? {}) as CreateAgentBody;

    const name = (body.name ?? "").trim();
    const department = (body.department ?? "").trim().toLowerCase();
    const systemPromptTemplate = (body.systemPromptTemplate ?? "").trim();
    if (!name) {
      res.status(400).json({ message: "name is required" });
      return;
    }
    if (!DEPARTMENTS.has(department)) {
      res.status(400).json({
        message: `department must be one of: ${[...DEPARTMENTS].join(", ")}`,
      });
      return;
    }
    if (!systemPromptTemplate) {
      res.status(400).json({ message: "systemPromptTemplate is required" });
      return;
    }
    const provider = (body.llmProvider ?? "openai").trim();
    if (!PROVIDERS.has(provider)) {
      res.status(400).json({
        message: `llmProvider must be one of: ${[...PROVIDERS].join(", ")}`,
      });
      return;
    }
    if (!RUNTIME_SUPPORTED_PROVIDERS.has(provider)) {
      res.status(400).json({
        message: `llmProvider "${provider}" is not yet supported at runtime. Only "openai" is currently executable; Anthropic and Gemini support is coming in a later phase.`,
      });
      return;
    }
    const enabledTools = Array.isArray(body.enabledTools) ? body.enabledTools.map(String) : [];
    const check = await validateToolKeys(enabledTools, businessId);
    if (!check.ok) {
      res.status(400).json({ message: `Unknown tool keys: ${check.bad.join(", ")}` });
      return;
    }
    const maxSteps = Number.isFinite(body.maxSteps) ? Math.max(1, Math.min(20, body.maxSteps as number)) : 6;

    try {
      const [created] = await db
        .insert(businessAgentsTable)
        .values({
          businessId,
          name,
          department,
          description: (body.description ?? "").toString(),
          systemPromptTemplate,
          enabledTools,
          llmProvider: provider,
          llmModel: (body.llmModel ?? "gpt-4o-mini").toString(),
          maxSteps,
          isActive: body.isActive ?? true,
          isSystem: false,
        })
        .returning();
      res.status(201).json({ agent: serializeAgent(created) });
    } catch (err) {
      logger.warn({ err: String(err) }, "create agent failed");
      res
        .status(409)
        .json({ message: "An agent with that name already exists in this business." });
    }
  }),
);

type UpdateAgentBody = Partial<CreateAgentBody>;

router.patch(
  "/agents/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ message: "Invalid agent id" });
      return;
    }
    const [existing] = await db
      .select()
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.id, id),
          eq(businessAgentsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Agent not found" });
      return;
    }

    const body = (req.body ?? {}) as UpdateAgentBody;
    const patch: Partial<typeof businessAgentsTable.$inferInsert> = {};

    if (typeof body.name === "string") patch.name = body.name.trim();
    if (typeof body.description === "string") patch.description = body.description;
    if (typeof body.systemPromptTemplate === "string") patch.systemPromptTemplate = body.systemPromptTemplate;
    if (typeof body.department === "string") {
      const d = body.department.trim().toLowerCase();
      if (!DEPARTMENTS.has(d)) {
        res.status(400).json({ message: `department must be one of: ${[...DEPARTMENTS].join(", ")}` });
        return;
      }
      patch.department = d;
    }
    if (typeof body.llmProvider === "string") {
      if (!PROVIDERS.has(body.llmProvider)) {
        res.status(400).json({ message: `llmProvider must be one of: ${[...PROVIDERS].join(", ")}` });
        return;
      }
      if (!RUNTIME_SUPPORTED_PROVIDERS.has(body.llmProvider)) {
        res.status(400).json({
          message: `llmProvider "${body.llmProvider}" is not yet supported at runtime. Only "openai" is currently executable; Anthropic and Gemini support is coming in a later phase.`,
        });
        return;
      }
      patch.llmProvider = body.llmProvider;
    }
    if (typeof body.llmModel === "string") patch.llmModel = body.llmModel;
    if (Array.isArray(body.enabledTools)) {
      const tools = body.enabledTools.map(String);
      const check = await validateToolKeys(tools, businessId);
      if (!check.ok) {
        res.status(400).json({ message: `Unknown tool keys: ${check.bad.join(", ")}` });
        return;
      }
      patch.enabledTools = tools;
    }
    if (Number.isFinite(body.maxSteps)) {
      patch.maxSteps = Math.max(1, Math.min(20, body.maxSteps as number));
    }
    if (typeof body.isActive === "boolean") patch.isActive = body.isActive;

    if (Object.keys(patch).length === 0) {
      res.json({ agent: serializeAgent(existing) });
      return;
    }

    try {
      const [updated] = await db
        .update(businessAgentsTable)
        .set(patch)
        .where(
          and(
            eq(businessAgentsTable.id, id),
            eq(businessAgentsTable.businessId, businessId),
          ),
        )
        .returning();
      res.json({ agent: serializeAgent(updated) });
    } catch (err) {
      logger.warn({ err: String(err) }, "update agent failed");
      res
        .status(409)
        .json({ message: "An agent with that name already exists in this business." });
    }
  }),
);

// ────────────────────────────────────────────────────────────────────────
// Preview: run an ephemeral, non-streaming, no-tools chat against the
// agent draft so admins can sanity-check the system prompt + model in
// the create/edit dialog before saving.
// ────────────────────────────────────────────────────────────────────────
router.post(
  "/agents/preview",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = (req.body ?? {}) as {
      systemPromptTemplate?: string;
      llmProvider?: string;
      llmModel?: string;
      messages?: Array<{ role: "user" | "assistant"; content: string }>;
    };
    const systemPrompt = (body.systemPromptTemplate ?? "").trim();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!systemPrompt || messages.length === 0) {
      res.status(400).json({ message: "systemPromptTemplate and messages are required" });
      return;
    }
    const cred = await getActiveCredential(businessId);
    if (!cred) {
      res.status(412).json({
        code: "ai_not_configured",
        message: "No AI provider is configured. Add an API key in Settings first.",
      });
      return;
    }
    if (cred.provider !== "openai") {
      res.status(412).json({
        code: "provider_not_supported",
        message: "Preview currently requires an OpenAI key.",
      });
      return;
    }
    const apiKey = decryptSecret(cred.encryptedApiKey);
    const model = (body.llmModel ?? "").trim() || cred.model || "gpt-4o-mini";
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages,
          ],
          max_tokens: 800,
        }),
      });
      if (!r.ok) {
        const t = await r.text();
        res.status(502).json({
          message: `Model error (${r.status}): ${t.slice(0, 200)}`,
        });
        return;
      }
      const data = (await r.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const reply = data.choices?.[0]?.message?.content ?? "";
      res.json({ reply, model });
    } catch (err) {
      logger.error({ err }, "agent preview failed");
      res.status(500).json({
        message: err instanceof Error ? err.message : "Preview failed",
      });
    }
  }),
);

router.delete(
  "/agents/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ message: "Invalid agent id" });
      return;
    }
    const [existing] = await db
      .select()
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.id, id),
          eq(businessAgentsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Agent not found" });
      return;
    }
    if (existing.isSystem) {
      res.status(400).json({
        message: "System agents cannot be deleted. Disable it instead via PATCH isActive=false.",
      });
      return;
    }
    await db
      .delete(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.id, id),
          eq(businessAgentsTable.businessId, businessId),
        ),
      );
    res.json({ ok: true });
  }),
);

export default router;

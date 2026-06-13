import { Router, type IRouter } from "express";
import {
  db,
  agentWorkflowsTable,
  workflowStepsTable,
  workflowEdgesTable,
  workflowRunsTable,
  businessAgentsTable,
  type WorkflowEdgeCondition,
} from "@workspace/db";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth, requireBusinessAdmin } from "../lib/auth";
import { runWorkflow, approveAndResumeWorkflow } from "../lib/workflowRunner";
import { logger } from "../lib/logger";
import { aiGenerateWorkflow, getActiveCredential } from "../lib/aiClient";
import { generateWorkflowDraft } from "../lib/mockAI";
import { GenerateWorkflowBody, GenerateWorkflowResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const VALID_TRIGGER_TYPES = new Set(["manual", "scheduled", "event"]);
const VALID_OPS = new Set(["always", "equals", "not_equals", "contains"]);

type StepInput = {
  // `clientId` is a stable client-side identifier the builder uses so it
  // can reference steps in `edges` BEFORE the server has assigned db IDs.
  clientId?: string;
  id?: number;
  agentId: number;
  approvalRequired?: boolean;
  conditionJson?: WorkflowEdgeCondition;
  instruction?: string;
  positionX?: number;
  positionY?: number;
};

type EdgeInput = {
  // refs to client-side step ids (or null for "start" edge)
  fromClientId: string | null;
  toClientId: string;
  conditionJson?: WorkflowEdgeCondition;
  priority?: number;
};

function parseCondition(raw: unknown, where: string): WorkflowEdgeCondition {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<NonNullable<WorkflowEdgeCondition>>;
  const op = String(c.op ?? "always");
  if (!VALID_OPS.has(op)) {
    throw new Error(`${where}.op must be one of ${[...VALID_OPS].join(", ")}`);
  }
  if (op === "always") return null;
  return {
    op: op as Exclude<NonNullable<WorkflowEdgeCondition>["op"], "always">,
    field: typeof c.field === "string" ? c.field : undefined,
    value: typeof c.value === "string" ? c.value : undefined,
  };
}

function validateEdges(edges: unknown, stepClientIds: Set<string>): EdgeInput[] {
  if (edges == null) return [];
  if (!Array.isArray(edges)) {
    throw new Error("edges must be an array");
  }
  return edges.map((raw, i) => {
    const e = raw as Partial<EdgeInput>;
    const from = e.fromClientId == null ? null : String(e.fromClientId);
    const to = String(e.toClientId ?? "");
    if (!to) throw new Error(`edges[${i}].toClientId is required`);
    if (from !== null && !stepClientIds.has(from)) {
      throw new Error(`edges[${i}].fromClientId references unknown step "${from}"`);
    }
    if (!stepClientIds.has(to)) {
      throw new Error(`edges[${i}].toClientId references unknown step "${to}"`);
    }
    return {
      fromClientId: from,
      toClientId: to,
      conditionJson: parseCondition(e.conditionJson, `edges[${i}].conditionJson`),
      priority: typeof e.priority === "number" ? e.priority : i,
    };
  });
}

function validateSteps(steps: unknown): StepInput[] {
  if (!Array.isArray(steps)) {
    throw new Error("steps must be an array");
  }
  return steps.map((raw, i) => {
    const s = raw as Partial<StepInput>;
    if (typeof s?.agentId !== "number" || !Number.isFinite(s.agentId)) {
      throw new Error(`steps[${i}].agentId is required`);
    }
    return {
      clientId: typeof s.clientId === "string" ? s.clientId : `s${i}`,
      id: typeof s.id === "number" ? s.id : undefined,
      agentId: s.agentId,
      approvalRequired: !!s.approvalRequired,
      conditionJson: parseCondition(s.conditionJson, `steps[${i}].conditionJson`),
      instruction: typeof s.instruction === "string" ? s.instruction : "",
      positionX: typeof s.positionX === "number" ? s.positionX : i * 220,
      positionY: typeof s.positionY === "number" ? s.positionY : 80,
    };
  });
}

async function ensureAgentsBelongToBusiness(
  businessId: number,
  agentIds: number[],
): Promise<void> {
  if (agentIds.length === 0) return;
  const rows = await db
    .select({ id: businessAgentsTable.id })
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.businessId, businessId),
        inArray(businessAgentsTable.id, agentIds),
      ),
    );
  const found = new Set(rows.map((r) => r.id));
  for (const id of agentIds) {
    if (!found.has(id)) throw new Error(`Agent ${id} does not belong to this workspace`);
  }
}

async function loadWorkflowDetail(workflowId: number, businessId: number) {
  const [wf] = await db
    .select()
    .from(agentWorkflowsTable)
    .where(
      and(
        eq(agentWorkflowsTable.id, workflowId),
        eq(agentWorkflowsTable.businessId, businessId),
      ),
    )
    .limit(1);
  if (!wf) return null;
  const steps = await db
    .select()
    .from(workflowStepsTable)
    .where(eq(workflowStepsTable.workflowId, workflowId))
    .orderBy(asc(workflowStepsTable.stepOrder));
  const edges = await db
    .select()
    .from(workflowEdgesTable)
    .where(eq(workflowEdgesTable.workflowId, workflowId))
    .orderBy(asc(workflowEdgesTable.priority), asc(workflowEdgesTable.id));
  return {
    id: wf.id,
    businessId: wf.businessId,
    name: wf.name,
    description: wf.description,
    triggerType: wf.triggerType,
    triggerConfig: wf.triggerConfig,
    isActive: wf.isActive,
    lastRunAt: wf.lastRunAt ? wf.lastRunAt.toISOString() : null,
    createdAt: wf.createdAt.toISOString(),
    updatedAt: wf.updatedAt.toISOString(),
    steps: steps.map((s) => ({
      id: s.id,
      stepOrder: s.stepOrder,
      agentId: s.agentId,
      approvalRequired: s.approvalRequired,
      conditionJson: s.conditionJson,
      instruction: s.instruction,
      positionX: s.positionX,
      positionY: s.positionY,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      fromStepId: e.fromStepId,
      toStepId: e.toStepId,
      conditionJson: e.conditionJson,
      priority: e.priority,
    })),
  };
}

// Insert steps + edges for a workflow. Maps clientIds -> assigned db IDs
// so the builder can reference them across the boundary.
async function persistStepsAndEdges(
  workflowId: number,
  steps: StepInput[],
  edges: EdgeInput[],
): Promise<void> {
  if (steps.length === 0) return;
  const inserted = await db
    .insert(workflowStepsTable)
    .values(
      steps.map((s, i) => ({
        workflowId,
        stepOrder: i,
        agentId: s.agentId,
        approvalRequired: !!s.approvalRequired,
        conditionJson: s.conditionJson,
        instruction: s.instruction ?? "",
        positionX: s.positionX ?? i * 220,
        positionY: s.positionY ?? 80,
      })),
    )
    .returning({ id: workflowStepsTable.id });
  const clientToDbId = new Map<string, number>();
  steps.forEach((s, i) => {
    if (s.clientId) clientToDbId.set(s.clientId, inserted[i].id);
  });
  if (edges.length > 0) {
    await db.insert(workflowEdgesTable).values(
      edges.map((e, i) => ({
        workflowId,
        fromStepId: e.fromClientId == null ? null : clientToDbId.get(e.fromClientId)!,
        toStepId: clientToDbId.get(e.toClientId)!,
        conditionJson: e.conditionJson,
        priority: e.priority ?? i,
      })),
    );
  }
}

// ────────────────────────────────────────────────────────────────────
// LIST + CREATE
// ────────────────────────────────────────────────────────────────────

router.get(
  "/workflows",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ workflows: [] });
    const rows = await db
      .select()
      .from(agentWorkflowsTable)
      .where(eq(agentWorkflowsTable.businessId, user.businessId))
      .orderBy(desc(agentWorkflowsTable.updatedAt));
    res.json({
      workflows: rows.map((w) => ({
        id: w.id,
        businessId: w.businessId,
        name: w.name,
        description: w.description,
        triggerType: w.triggerType,
        triggerConfig: w.triggerConfig,
        isActive: w.isActive,
        lastRunAt: w.lastRunAt ? w.lastRunAt.toISOString() : null,
        createdAt: w.createdAt.toISOString(),
        updatedAt: w.updatedAt.toISOString(),
      })),
    });
  }),
);

router.post(
  "/workflows",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const body = req.body ?? {};
    const name = String(body.name ?? "").trim();
    if (!name) return res.status(400).json({ message: "name is required" });
    const triggerType = String(body.triggerType ?? "manual");
    if (!VALID_TRIGGER_TYPES.has(triggerType)) {
      return res.status(400).json({ message: "Invalid triggerType" });
    }
    let steps: StepInput[];
    let edges: EdgeInput[];
    try {
      steps = validateSteps(body.steps ?? []);
      const clientIds = new Set(steps.map((s) => s.clientId!).filter(Boolean));
      edges = validateEdges(body.edges, clientIds);
      await ensureAgentsBelongToBusiness(
        user.businessId!,
        steps.map((s) => s.agentId),
      );
    } catch (err) {
      return res.status(400).json({ message: (err as Error).message });
    }

    try {
      const [created] = await db
        .insert(agentWorkflowsTable)
        .values({
          businessId: user.businessId!,
          name,
          description: typeof body.description === "string" ? body.description : "",
          triggerType,
          triggerConfig:
            body.triggerConfig && typeof body.triggerConfig === "object"
              ? body.triggerConfig
              : {},
          isActive: body.isActive !== false,
        })
        .returning();
      await persistStepsAndEdges(created.id, steps, edges);
      const detail = await loadWorkflowDetail(created.id, user.businessId!);
      res.status(201).json({ workflow: detail });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("duplicate") || msg.includes("unique")) {
        return res.status(409).json({ message: "A workflow with that name already exists" });
      }
      throw err;
    }
  }),
);

// ────────────────────────────────────────────────────────────────────
// GENERATE (AI draft from a plain-language description)
// Registered before "/workflows/:id" so the literal path is matched first.
// ────────────────────────────────────────────────────────────────────

router.post(
  "/workflows/generate",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const parsed = GenerateWorkflowBody.safeParse(req.body);
    const prompt = parsed.success ? parsed.data.prompt.trim() : "";
    if (!prompt) {
      return res
        .status(400)
        .json({ message: "Describe what the workflow should do." });
    }

    // Only EXISTING active agents may be used; the generator never invents agents.
    const agents = await db
      .select({
        id: businessAgentsTable.id,
        name: businessAgentsTable.name,
        department: businessAgentsTable.department,
        description: businessAgentsTable.description,
      })
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.businessId, user.businessId!),
          eq(businessAgentsTable.isActive, true),
        ),
      );

    if (agents.length === 0) {
      return res.status(400).json({
        message:
          "You don't have any active agents yet. Create at least one agent before generating a workflow.",
      });
    }

    const aiDraft = await aiGenerateWorkflow(user.businessId!, { prompt, agents });
    if (aiDraft) {
      return res.json(
        GenerateWorkflowResponse.parse({ workflow: aiDraft, source: "ai" }),
      );
    }

    const draft = generateWorkflowDraft({ prompt, agents });
    if (!draft) {
      return res.status(422).json({
        message:
          "Couldn't map your description to any of your agents. Try describing tasks your agents can do.",
      });
    }

    const cred = await getActiveCredential(user.businessId!);
    const message = cred
      ? "AI generation was unavailable, so we built a starter workflow from your agents. Review and adjust each step before saving."
      : "No AI provider is configured, so we built a starter workflow from your agents. Review and adjust each step before saving.";
    return res.json(
      GenerateWorkflowResponse.parse({ workflow: draft, source: "mock", message }),
    );
  }),
);

router.get(
  "/workflows/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const detail = await loadWorkflowDetail(id, user.businessId);
    if (!detail) return res.status(404).json({ message: "Not found" });
    res.json({ workflow: detail });
  }),
);

router.patch(
  "/workflows/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(agentWorkflowsTable)
      .where(
        and(
          eq(agentWorkflowsTable.id, id),
          eq(agentWorkflowsTable.businessId, user.businessId!),
        ),
      )
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Not found" });
    const body = req.body ?? {};
    const updates: Partial<typeof agentWorkflowsTable.$inferInsert> = {};
    if (typeof body.name === "string" && body.name.trim()) updates.name = body.name.trim();
    if (typeof body.description === "string") updates.description = body.description;
    if (typeof body.triggerType === "string") {
      if (!VALID_TRIGGER_TYPES.has(body.triggerType)) {
        return res.status(400).json({ message: "Invalid triggerType" });
      }
      updates.triggerType = body.triggerType;
    }
    if (body.triggerConfig && typeof body.triggerConfig === "object") {
      updates.triggerConfig = body.triggerConfig;
    }
    if (typeof body.isActive === "boolean") updates.isActive = body.isActive;

    if (Object.keys(updates).length > 0) {
      await db
        .update(agentWorkflowsTable)
        .set(updates)
        .where(eq(agentWorkflowsTable.id, id));
    }

    if (Array.isArray(body.steps)) {
      let steps: StepInput[];
      let edges: EdgeInput[];
      try {
        steps = validateSteps(body.steps);
        const clientIds = new Set(steps.map((s) => s.clientId!).filter(Boolean));
        edges = validateEdges(body.edges, clientIds);
        await ensureAgentsBelongToBusiness(
          user.businessId!,
          steps.map((s) => s.agentId),
        );
      } catch (err) {
        return res.status(400).json({ message: (err as Error).message });
      }
      // Replace-all strategy. Cascade on workflow_steps will drop
      // edges automatically.
      await db.delete(workflowEdgesTable).where(eq(workflowEdgesTable.workflowId, id));
      await db.delete(workflowStepsTable).where(eq(workflowStepsTable.workflowId, id));
      await persistStepsAndEdges(id, steps, edges);
    }

    const detail = await loadWorkflowDetail(id, user.businessId!);
    res.json({ workflow: detail });
  }),
);

router.delete(
  "/workflows/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const result = await db
      .delete(agentWorkflowsTable)
      .where(
        and(
          eq(agentWorkflowsTable.id, id),
          eq(agentWorkflowsTable.businessId, user.businessId!),
        ),
      )
      .returning();
    if (result.length === 0) return res.status(404).json({ message: "Not found" });
    res.json({ ok: true });
  }),
);

// ────────────────────────────────────────────────────────────────────
// RUN + RUNS LIST + APPROVE
// ────────────────────────────────────────────────────────────────────

router.post(
  "/workflows/:id/run",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.status(403).json({ message: "No business context" });
    const id = Number(req.params.id);
    const triggerInput = String((req.body ?? {}).triggerInput ?? "");
    try {
      const result = await runWorkflow({
        workflowId: id,
        businessId: user.businessId,
        triggeredByUserId: user.id ?? null,
        triggerInput,
        threadId:
          typeof (req.body ?? {}).threadId === "number" ? (req.body as { threadId: number }).threadId : null,
      });
      res.status(202).json({ run: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn({ err: msg, workflowId: id }, "Workflow run failed to start");
      res.status(400).json({ message: msg });
    }
  }),
);

router.get(
  "/workflows/:id/runs",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ runs: [] });
    const id = Number(req.params.id);
    const rows = await db
      .select()
      .from(workflowRunsTable)
      .where(
        and(
          eq(workflowRunsTable.workflowId, id),
          eq(workflowRunsTable.businessId, user.businessId),
        ),
      )
      .orderBy(desc(workflowRunsTable.startedAt))
      .limit(50);
    res.json({
      runs: rows.map((r) => ({
        id: r.id,
        workflowId: r.workflowId,
        status: r.status,
        triggeredByUserId: r.triggeredByUserId,
        triggerInput: r.triggerInput,
        threadId: r.threadId,
        currentStepIndex: r.currentStepIndex,
        stepsLog: r.stepsLog,
        startedAt: r.startedAt.toISOString(),
        completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      })),
    });
  }),
);

router.get(
  "/workflows/:id/runs/:runId",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const runId = Number(req.params.runId);
    const [r] = await db
      .select()
      .from(workflowRunsTable)
      .where(
        and(
          eq(workflowRunsTable.id, runId),
          eq(workflowRunsTable.workflowId, id),
          eq(workflowRunsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!r) return res.status(404).json({ message: "Not found" });
    res.json({
      run: {
        id: r.id,
        workflowId: r.workflowId,
        status: r.status,
        triggeredByUserId: r.triggeredByUserId,
        triggerInput: r.triggerInput,
        threadId: r.threadId,
        currentStepIndex: r.currentStepIndex,
        stepsLog: r.stepsLog,
        startedAt: r.startedAt.toISOString(),
        completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      },
    });
  }),
);

router.post(
  "/workflows/:id/runs/:runId/approve",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const runId = Number(req.params.runId);
    // Verify the run belongs to this workflow + business before resuming
    const [existing] = await db
      .select({ id: workflowRunsTable.id })
      .from(workflowRunsTable)
      .where(
        and(
          eq(workflowRunsTable.id, runId),
          eq(workflowRunsTable.workflowId, id),
          eq(workflowRunsTable.businessId, user.businessId!),
        ),
      )
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Not found" });
    try {
      const result = await approveAndResumeWorkflow({
        runId,
        businessId: user.businessId!,
        approverUserId: user.id!,
      });
      res.json({ run: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ message: msg });
    }
  }),
);

export default router;

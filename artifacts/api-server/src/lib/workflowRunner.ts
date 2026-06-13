import {
  db,
  agentWorkflowsTable,
  workflowStepsTable,
  workflowEdgesTable,
  workflowRunsTable,
  businessAgentsTable,
  chatThreadsTable,
  chatMessagesTable,
  type AgentWorkflow,
  type WorkflowStep,
  type WorkflowEdge,
  type WorkflowRun,
  type WorkflowRunStepLog,
  type WorkflowEdgeCondition,
} from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import { runAgentById } from "./agentRunner";
import { getActiveCredential } from "./aiClient";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";

export type WorkflowRunResult = {
  id: number;
  workflowId: number;
  status: WorkflowRun["status"];
  triggeredByUserId: number | null;
  triggerInput: string;
  threadId: number | null;
  currentStepIndex: number;
  stepsLog: WorkflowRunStepLog[];
  startedAt: string;
  completedAt: string | null;
};

function serializeRun(r: WorkflowRun): WorkflowRunResult {
  return {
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
  };
}

async function loadRunOrThrow(runId: number): Promise<WorkflowRun> {
  const [r] = await db
    .select()
    .from(workflowRunsTable)
    .where(eq(workflowRunsTable.id, runId))
    .limit(1);
  if (!r) throw new Error("Run vanished");
  return r;
}

function evaluateCondition(
  condition: WorkflowEdgeCondition | undefined,
  priorOutput: string,
): boolean {
  if (!condition || !condition.op || condition.op === "always") return true;
  let lookup: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(priorOutput);
    if (parsed && typeof parsed === "object") lookup = parsed as Record<string, unknown>;
  } catch {
    // not JSON
  }
  const fieldVal = condition.field
    ? lookup
      ? String(lookup[condition.field] ?? "")
      : priorOutput
    : priorOutput;
  const target = String(condition.value ?? "");
  switch (condition.op) {
    case "equals":
      return fieldVal.trim().toLowerCase() === target.trim().toLowerCase();
    case "not_equals":
      return fieldVal.trim().toLowerCase() !== target.trim().toLowerCase();
    case "contains":
      return fieldVal.toLowerCase().includes(target.toLowerCase());
    default:
      return true;
  }
}

type LoadedStep = WorkflowStep & { agentName: string; agentActive: boolean };

async function loadStepsWithAgents(workflowId: number): Promise<LoadedStep[]> {
  const rows = await db
    .select({
      step: workflowStepsTable,
      agentName: businessAgentsTable.name,
      agentActive: businessAgentsTable.isActive,
    })
    .from(workflowStepsTable)
    .leftJoin(businessAgentsTable, eq(businessAgentsTable.id, workflowStepsTable.agentId))
    .where(eq(workflowStepsTable.workflowId, workflowId))
    .orderBy(asc(workflowStepsTable.stepOrder));
  return rows.map((r) => ({
    ...r.step,
    agentName: r.agentName ?? `Agent #${r.step.agentId}`,
    agentActive: r.agentActive ?? false,
  }));
}

async function loadEdges(workflowId: number): Promise<WorkflowEdge[]> {
  return db
    .select()
    .from(workflowEdgesTable)
    .where(eq(workflowEdgesTable.workflowId, workflowId))
    .orderBy(asc(workflowEdgesTable.priority), asc(workflowEdgesTable.id));
}

// When a workflow has no explicit edges (legacy / freshly created with
// only a step list), synthesize a linear chain so existing behavior keeps
// working. Each step's per-step `conditionJson` becomes the inbound edge
// condition.
function synthesizeSequentialEdges(steps: LoadedStep[]): WorkflowEdge[] {
  const out: WorkflowEdge[] = [];
  if (steps.length === 0) return out;
  let id = -1;
  out.push({
    id: id--,
    workflowId: steps[0].workflowId,
    fromStepId: null,
    toStepId: steps[0].id,
    conditionJson: null,
    priority: 0,
    createdAt: new Date(),
  });
  for (let i = 1; i < steps.length; i++) {
    out.push({
      id: id--,
      workflowId: steps[i].workflowId,
      fromStepId: steps[i - 1].id,
      toStepId: steps[i].id,
      conditionJson: (steps[i].conditionJson ?? null) as WorkflowEdgeCondition,
      priority: 0,
      createdAt: new Date(),
    });
  }
  return out;
}

function pickEdge(
  edges: WorkflowEdge[],
  fromStepId: number | null,
  priorOutput: string,
): WorkflowEdge | null {
  const candidates = edges.filter((e) => (e.fromStepId ?? null) === fromStepId);
  for (const e of candidates) {
    if (evaluateCondition(e.conditionJson as WorkflowEdgeCondition | undefined, priorOutput)) {
      return e;
    }
  }
  return null;
}

async function ensureRunThread(opts: {
  businessId: number;
  userId: number | null;
  workflow: AgentWorkflow;
  existingThreadId: number | null;
}): Promise<number> {
  if (opts.existingThreadId) {
    const [thread] = await db
      .select()
      .from(chatThreadsTable)
      .where(eq(chatThreadsTable.id, opts.existingThreadId))
      .limit(1);
    if (!thread) throw new Error("Thread not found");
    if (thread.businessId !== opts.businessId) {
      throw new Error("Thread does not belong to this workspace");
    }
    if (opts.userId != null && thread.userId !== opts.userId) {
      throw new Error("Thread does not belong to the current user");
    }
    return thread.id;
  }
  const [thread] = await db
    .insert(chatThreadsTable)
    .values({
      businessId: opts.businessId,
      userId: opts.userId ?? 0,
      agentId: null,
      title: `Workflow: ${opts.workflow.name}`,
    })
    .returning();
  return thread.id;
}

async function persistAssistantMessage(opts: {
  threadId: number;
  businessId: number;
  content: string;
  source: string;
}) {
  try {
    await db.insert(chatMessagesTable).values({
      threadId: opts.threadId,
      businessId: opts.businessId,
      role: "assistant",
      content: opts.content,
      metadataJson: { source: opts.source },
    });
  } catch (err) {
    logger.warn({ err: String(err) }, "Workflow: failed to persist assistant message");
  }
}

async function getApiKeyForBusiness(
  businessId: number,
): Promise<{ apiKey: string; model: string } | null> {
  const cred = await getActiveCredential(businessId);
  if (!cred || cred.provider !== "openai") return null;
  return { apiKey: decryptSecret(cred.encryptedApiKey), model: cred.model || "gpt-4o-mini" };
}

export async function runWorkflow(opts: {
  workflowId: number;
  businessId: number;
  triggeredByUserId: number | null;
  triggerInput: string;
  threadId?: number | null;
}): Promise<WorkflowRunResult> {
  const [workflow] = await db
    .select()
    .from(agentWorkflowsTable)
    .where(
      and(
        eq(agentWorkflowsTable.id, opts.workflowId),
        eq(agentWorkflowsTable.businessId, opts.businessId),
      ),
    )
    .limit(1);
  if (!workflow) throw new Error("Workflow not found");
  if (!workflow.isActive) throw new Error("Workflow is disabled");

  const steps = await loadStepsWithAgents(opts.workflowId);
  if (steps.length === 0) throw new Error("Workflow has no steps");

  const initialLog: WorkflowRunStepLog[] = steps.map((s) => ({
    stepId: s.id,
    stepOrder: s.stepOrder,
    agentId: s.agentId,
    agentName: s.agentName,
    status: "pending",
    output: "",
    approvalRequired: s.approvalRequired,
  }));

  const threadId = await ensureRunThread({
    businessId: opts.businessId,
    userId: opts.triggeredByUserId,
    workflow,
    existingThreadId: opts.threadId ?? null,
  });

  const [run] = await db
    .insert(workflowRunsTable)
    .values({
      workflowId: opts.workflowId,
      businessId: opts.businessId,
      triggeredByUserId: opts.triggeredByUserId,
      triggerInput: opts.triggerInput,
      threadId,
      status: "running",
      currentStepIndex: 0,
      stepsLog: initialLog,
    })
    .returning();

  await db
    .update(agentWorkflowsTable)
    .set({ lastRunAt: new Date() })
    .where(eq(agentWorkflowsTable.id, opts.workflowId));

  await executeFromStep({
    runId: run.id,
    businessId: opts.businessId,
    threadId,
    triggerInput: opts.triggerInput,
    resumeStepId: null,
    actingUserId: opts.triggeredByUserId,
  });
  return serializeRun(await loadRunOrThrow(run.id));
}

export async function approveAndResumeWorkflow(opts: {
  runId: number;
  businessId: number;
  approverUserId: number;
}): Promise<WorkflowRunResult> {
  const [run] = await db
    .select()
    .from(workflowRunsTable)
    .where(
      and(
        eq(workflowRunsTable.id, opts.runId),
        eq(workflowRunsTable.businessId, opts.businessId),
      ),
    )
    .limit(1);
  if (!run) throw new Error("Run not found");
  if (run.status !== "waiting_approval") {
    throw new Error(`Run is not awaiting approval (current status: ${run.status})`);
  }

  let resumeStepId: number | null = null;
  const updated = run.stepsLog.map((entry) => {
    if (entry.status === "waiting_approval") {
      resumeStepId = entry.stepId;
      return {
        ...entry,
        status: "pending" as const,
        approvedBy: opts.approverUserId,
        approvedAt: new Date().toISOString(),
      };
    }
    return entry;
  });
  await db
    .update(workflowRunsTable)
    .set({ status: "running", stepsLog: updated })
    .where(eq(workflowRunsTable.id, opts.runId));

  await executeFromStep({
    runId: opts.runId,
    businessId: opts.businessId,
    threadId: run.threadId ?? 0,
    triggerInput: run.triggerInput,
    resumeStepId,
    // Resume runs as the original trigger user so per-user integrations
    // (e.g. Microsoft 365) keep working; fall back to the approver if
    // the run was triggered by a system event with no user.
    actingUserId: run.triggeredByUserId ?? opts.approverUserId,
  });
  return serializeRun(await loadRunOrThrow(opts.runId));
}

const MAX_HOPS = 50;

async function executeFromStep(opts: {
  runId: number;
  businessId: number;
  threadId: number;
  triggerInput: string;
  // null = walk start edges; non-null = resume by re-entering this step
  resumeStepId: number | null;
  // Identity passed to runAgentById so per-user tools (Microsoft 365,
  // user-scoped integrations) work inside workflow steps. May be null
  // for scheduled/event-triggered runs with no human initiator.
  actingUserId: number | null;
}): Promise<void> {
  const [run] = await db
    .select()
    .from(workflowRunsTable)
    .where(eq(workflowRunsTable.id, opts.runId))
    .limit(1);
  if (!run) throw new Error("Run vanished");

  const steps = await loadStepsWithAgents(run.workflowId);
  const stepById = new Map<number, LoadedStep>();
  steps.forEach((s) => stepById.set(s.id, s));
  const stepIndexById = new Map<number, number>();
  steps.forEach((s, i) => stepIndexById.set(s.id, i));

  let edges = await loadEdges(run.workflowId);
  if (edges.length === 0) {
    edges = synthesizeSequentialEdges(steps);
  }

  const stepsLog: WorkflowRunStepLog[] = [...run.stepsLog];

  const cred = await getApiKeyForBusiness(opts.businessId);
  if (!cred) {
    const failed: WorkflowRunStepLog[] = stepsLog.map((s) =>
      s.status === "pending" || s.status === "waiting_approval"
        ? { ...s, status: "failed" as const, error: "No active OpenAI key configured" }
        : s,
    );
    await db
      .update(workflowRunsTable)
      .set({ status: "failed", stepsLog: failed, completedAt: new Date(), currentStepIndex: -1 })
      .where(eq(workflowRunsTable.id, opts.runId));
    return;
  }

  // Reconstruct the most recent prior output (for condition eval) by
  // scanning completed log entries in their stepOrder.
  let priorOutput = opts.triggerInput;
  for (const entry of stepsLog) {
    if (entry.status === "completed" && entry.output) priorOutput = entry.output;
  }

  let currentStepId: number | null = opts.resumeStepId;
  const visited = new Set<number>();
  let hops = 0;

  while (hops++ < MAX_HOPS) {
    if (currentStepId === null) {
      const startEdge = pickEdge(edges, null, priorOutput);
      if (!startEdge) {
        // No start edge defined — fall back to first step by stepOrder
        if (steps.length === 0) break;
        currentStepId = steps[0].id;
      } else {
        currentStepId = startEdge.toStepId;
      }
    }
    if (visited.has(currentStepId)) break; // cycle guard
    visited.add(currentStepId);

    const step = stepById.get(currentStepId);
    if (!step) break;
    const idx = stepIndexById.get(currentStepId)!;
    const logEntry = stepsLog[idx];

    // Approval gate (skipped once approved — log carries approvedAt)
    if (step.approvalRequired && !logEntry.approvedAt) {
      stepsLog[idx] = {
        ...logEntry,
        status: "waiting_approval",
        startedAt: logEntry.startedAt ?? new Date().toISOString(),
      };
      await db
        .update(workflowRunsTable)
        .set({ status: "waiting_approval", stepsLog, currentStepIndex: idx })
        .where(eq(workflowRunsTable.id, opts.runId));
      return;
    }

    if (!step.agentActive) {
      stepsLog[idx] = {
        ...logEntry,
        status: "failed",
        error: `Agent "${step.agentName}" is disabled`,
        completedAt: new Date().toISOString(),
      };
      await db
        .update(workflowRunsTable)
        .set({ status: "failed", stepsLog, completedAt: new Date(), currentStepIndex: -1 })
        .where(eq(workflowRunsTable.id, opts.runId));
      return;
    }

    stepsLog[idx] = {
      ...logEntry,
      status: "running",
      startedAt: logEntry.startedAt ?? new Date().toISOString(),
    };
    await db
      .update(workflowRunsTable)
      .set({ stepsLog, currentStepIndex: idx })
      .where(eq(workflowRunsTable.id, opts.runId));

    const userPrompt = [
      step.instruction
        ? `INSTRUCTION FOR THIS STEP:\n${step.instruction}`
        : "Continue the workflow.",
      `\n\nINPUT FROM PREVIOUS STEP:\n${priorOutput || opts.triggerInput || "(no input)"}`,
    ].join("");

    const abort = new AbortController();
    let finalContent = "";
    try {
      const result = await runAgentById({
        ctx: {
          businessId: opts.businessId,
          userId: opts.actingUserId ?? 0,
          threadId: opts.threadId,
          apiKey: cred.apiKey,
          model: cred.model,
          signal: abort.signal,
        },
        agentId: step.agentId,
        history: [{ role: "user", content: userPrompt }],
        emit: () => {},
      });
      finalContent = (result.finalContent ?? "").trim();
      stepsLog[idx] = {
        ...stepsLog[idx],
        status: "completed",
        output: finalContent.slice(0, 8000),
        completedAt: new Date().toISOString(),
      };
      priorOutput = finalContent;

      await persistAssistantMessage({
        threadId: opts.threadId,
        businessId: opts.businessId,
        content: `**${step.agentName}** (step ${step.stepOrder + 1}):\n\n${finalContent || "(no reply)"}`,
        source: "workflow",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      stepsLog[idx] = {
        ...stepsLog[idx],
        status: "failed",
        error: msg.slice(0, 500),
        completedAt: new Date().toISOString(),
      };
      await db
        .update(workflowRunsTable)
        .set({ status: "failed", stepsLog, completedAt: new Date(), currentStepIndex: -1 })
        .where(eq(workflowRunsTable.id, opts.runId));
      return;
    }

    await db
      .update(workflowRunsTable)
      .set({ stepsLog, currentStepIndex: idx })
      .where(eq(workflowRunsTable.id, opts.runId));

    // Pick next edge from this step
    const nextEdge = pickEdge(edges, currentStepId, priorOutput);
    if (!nextEdge) break;
    currentStepId = nextEdge.toStepId;
  }

  // Mark any still-pending steps as skipped (graph branch didn't reach them)
  const finalLog = stepsLog.map((s) =>
    s.status === "pending" ? { ...s, status: "skipped" as const } : s,
  );

  await db
    .update(workflowRunsTable)
    .set({
      status: "completed",
      stepsLog: finalLog,
      completedAt: new Date(),
      currentStepIndex: -1,
    })
    .where(eq(workflowRunsTable.id, opts.runId));
}

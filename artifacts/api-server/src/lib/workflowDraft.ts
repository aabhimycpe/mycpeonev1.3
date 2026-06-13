import type { WorkflowEdgeCondition } from "@workspace/db";

/**
 * Minimal description of an EXISTING active agent that a generated workflow may
 * reference. The generator never invents agents — it can only chain agents from
 * this list, referenced by `id`.
 */
export type WorkflowAgentSummary = {
  id: number;
  name: string;
  department: string;
  description: string;
};

export type GeneratedWorkflowStepDraft = {
  /** Stable client-side id edges reference (no db id is assigned yet). */
  clientId: string;
  agentId: number;
  instruction: string;
  approvalRequired: boolean;
  conditionJson: WorkflowEdgeCondition;
};

export type GeneratedWorkflowEdgeDraft = {
  fromClientId: string | null; // null = start edge
  toClientId: string;
  conditionJson: WorkflowEdgeCondition;
  priority: number;
};

export type GeneratedWorkflowDraft = {
  name: string;
  description: string;
  triggerType: "manual" | "scheduled" | "event";
  triggerConfig: Record<string, unknown>;
  steps: GeneratedWorkflowStepDraft[];
  edges: GeneratedWorkflowEdgeDraft[];
};

let _draftCid = 0;
function draftClientId(): string {
  return `g${Date.now().toString(36)}_${(++_draftCid).toString(36)}`;
}

function normalizeTrigger(v: unknown): "manual" | "scheduled" | "event" {
  return v === "scheduled" || v === "event" ? v : "manual";
}

/**
 * Turn a loosely-shaped (model- or mock-produced) workflow object into a clean,
 * validated draft. This is the single place that guarantees the invariants the
 * builder and the upsert endpoint expect:
 *
 *  - every step references an agentId from `agents` (others are dropped);
 *  - edges only connect surviving steps (others are dropped);
 *  - there is exactly one start edge (synthesised to the first step if missing);
 *  - if no usable inter-step edges were given, steps are chained sequentially.
 *
 * Returns null when not a single step could be mapped to an available agent.
 */
export function buildWorkflowDraft(
  raw: {
    name?: unknown;
    description?: unknown;
    triggerType?: unknown;
    triggerConfig?: unknown;
    steps?: unknown;
    edges?: unknown;
  },
  agents: WorkflowAgentSummary[],
  fallbackName: string,
): GeneratedWorkflowDraft | null {
  const validIds = new Set(agents.map((a) => a.id));
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const refToClientId = new Map<string, string>();
  const steps: GeneratedWorkflowStepDraft[] = [];

  for (const rs of rawSteps) {
    if (!rs || typeof rs !== "object") continue;
    const o = rs as Record<string, unknown>;
    const agentId = Number(o.agentId);
    if (!Number.isFinite(agentId) || !validIds.has(agentId)) continue;
    const clientId = draftClientId();
    const ref =
      typeof o.ref === "string"
        ? o.ref
        : typeof o.clientId === "string"
          ? o.clientId
          : null;
    if (ref) refToClientId.set(ref, clientId);
    steps.push({
      clientId,
      agentId,
      instruction:
        typeof o.instruction === "string" ? o.instruction.trim().slice(0, 2000) : "",
      approvalRequired: o.approvalRequired === true,
      conditionJson: null,
    });
  }

  if (steps.length === 0) return null;

  const stepClientIds = new Set(steps.map((s) => s.clientId));
  // Resolve a raw edge endpoint to a real clientId.
  //  - null/undefined endpoint => null (start edge)
  //  - a known ref or a known clientId => that clientId
  //  - anything else => undefined (drop the edge)
  const resolveRef = (v: unknown): string | null | undefined => {
    if (v == null) return null;
    const key = String(v);
    if (refToClientId.has(key)) return refToClientId.get(key)!;
    if (stepClientIds.has(key)) return key;
    return undefined;
  };

  const rawEdges = Array.isArray(raw.edges) ? raw.edges : [];
  const edges: GeneratedWorkflowEdgeDraft[] = [];
  const seen = new Set<string>();
  for (const re of rawEdges) {
    if (!re || typeof re !== "object") continue;
    const o = re as Record<string, unknown>;
    const fromV = "from" in o ? o.from : o.fromClientId;
    const toV = "to" in o ? o.to : o.toClientId;
    const from = resolveRef(fromV);
    const to = resolveRef(toV);
    if (from === undefined) continue; // unknown source
    if (to === undefined || to === null) continue; // edges must target a step
    if (from === to) continue; // no self loops
    const dedupeKey = `${from ?? "START"}->${to}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    edges.push({
      fromClientId: from,
      toClientId: to,
      conditionJson: null,
      priority: edges.length,
    });
  }

  // Canonicalize start edges: keep EXACTLY one. Prefer the first model-provided
  // start edge; otherwise synthesise an entry into the first step. Any extra
  // start edges (multiple entry points) are dropped.
  const startEdges = edges.filter((e) => e.fromClientId === null);
  let interStepEdges = edges.filter((e) => e.fromClientId !== null);
  const startEdge: GeneratedWorkflowEdgeDraft = startEdges[0] ?? {
    fromClientId: null,
    toClientId: steps[0].clientId,
    conditionJson: null,
    priority: 0,
  };

  // If the model gave us no real inter-step connections, chain sequentially so
  // the draft is a runnable graph rather than a pile of disconnected nodes.
  if (interStepEdges.length === 0 && steps.length > 1) {
    interStepEdges = [];
    for (let i = 1; i < steps.length; i++) {
      interStepEdges.push({
        fromClientId: steps[i - 1].clientId,
        toClientId: steps[i].clientId,
        conditionJson: null,
        priority: i,
      });
    }
  }

  // Single start edge first, then inter-step edges, with priorities recomputed.
  const finalEdges = [startEdge, ...interStepEdges].map((e, i) => ({
    ...e,
    priority: i,
  }));

  const name =
    typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim().slice(0, 120)
      : fallbackName;
  const description =
    typeof raw.description === "string" ? raw.description.trim().slice(0, 1000) : "";
  const triggerConfig =
    raw.triggerConfig &&
    typeof raw.triggerConfig === "object" &&
    !Array.isArray(raw.triggerConfig)
      ? (raw.triggerConfig as Record<string, unknown>)
      : {};

  return {
    name,
    description,
    triggerType: normalizeTrigger(raw.triggerType),
    triggerConfig,
    steps,
    edges: finalEdges,
  };
}

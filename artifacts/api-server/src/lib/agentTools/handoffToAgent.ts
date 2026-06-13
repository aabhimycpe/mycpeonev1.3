import { db, businessAgentsTable, chatMessagesTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import type { ToolContext, ToolDefinition } from "./types";

// `handoff_to_agent` — built-in tool available to every agent.
// Resolves the target agent (must be in the same business and active),
// runs it once with a synthesized handoff prompt that includes the
// caller's summary, and returns the target's reply for the calling agent
// to use in its own response. The target's reply is also persisted as
// an assistant message in the same thread so the user sees the handoff.
//
// We import runAgentById lazily inside execute() to avoid a circular
// import (agentRunner -> agentTools -> handoff -> agentRunner).

export const handoffToAgentTool: ToolDefinition = {
  name: "handoff_to_agent",
  description:
    "Hand the current conversation off to another AI agent in this workspace. Use this when the request is better answered by an agent specialised in a different department (HR, Finance, Recruitment, etc.). Pass a concise summary of what's been discussed and what you need the target agent to do.",
  parameters: {
    type: "object",
    properties: {
      targetAgentId: {
        type: "integer",
        description: "ID of the agent to hand off to.",
      },
      handoffSummary: {
        type: "string",
        description:
          "A short summary of the conversation so far and the specific task you want the target agent to complete.",
      },
    },
    required: ["targetAgentId", "handoffSummary"],
    additionalProperties: false,
  },
  humanLabel: (args) => {
    const id = args?.targetAgentId;
    return `Handing off to agent #${typeof id === "number" ? id : "?"}`;
  },
  async execute(ctx: ToolContext, args) {
    const targetAgentId = Number(args?.targetAgentId);
    const handoffSummary = String(args?.handoffSummary ?? "").trim();
    if (!Number.isFinite(targetAgentId) || targetAgentId <= 0) {
      return { modelJson: { error: "targetAgentId is required." } };
    }
    if (!handoffSummary) {
      return { modelJson: { error: "handoffSummary is required." } };
    }

    const [target] = await db
      .select()
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.id, targetAgentId),
          eq(businessAgentsTable.businessId, ctx.businessId),
        ),
      )
      .limit(1);
    if (!target) {
      return { modelJson: { error: "Target agent not found in this workspace." } };
    }
    if (!target.isActive) {
      return { modelJson: { error: `Agent "${target.name}" is disabled.` } };
    }

    // Load bounded prior conversation context (last 20 messages) so the
    // target agent inherits the full discussion, not just the summary.
    const priorRows = await db
      .select({
        role: chatMessagesTable.role,
        content: chatMessagesTable.content,
      })
      .from(chatMessagesTable)
      .where(eq(chatMessagesTable.threadId, ctx.threadId))
      .orderBy(desc(chatMessagesTable.id))
      .limit(20);
    const priorHistory = priorRows
      .reverse()
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

    const { runAgentById } = await import("../agentRunner");
    const collected: string[] = [];
    let result;
    try {
      result = await runAgentById({
        ctx: { ...ctx, model: undefined },
        agentId: targetAgentId,
        history: [
          ...priorHistory,
          {
            role: "user",
            content: `[SYSTEM HANDOFF] You are receiving a handoff from another agent in this same conversation. The prior messages above are the full conversation context. Continue the work described below.\n\nHANDOFF SUMMARY FROM PRIOR AGENT:\n${handoffSummary}`,
          },
        ],
        emit: (e) => {
          if (e.type === "delta" && typeof e.text === "string") collected.push(e.text);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { modelJson: { error: `Handoff failed: ${msg}` } };
    }

    const reply = (result.finalContent || collected.join("")).trim();

    // Persist the handoff reply as an assistant message in the same thread
    // so the recruiter sees it. Best-effort.
    try {
      await db.insert(chatMessagesTable).values({
        threadId: ctx.threadId,
        businessId: ctx.businessId,
        role: "assistant",
        content: reply || "(empty reply)",
        metadataJson: { source: "handoff", fromAgentId: null, toAgentId: targetAgentId },
      });
    } catch {
      // ignore — chat continuity is nice-to-have
    }

    return {
      modelJson: {
        targetAgentId,
        targetAgentName: target.name,
        reply: reply.slice(0, 4000),
        finishReason: result.finishReason,
      },
    };
  },
};

// Build a handoff catalog (id + name + description) the calling agent can
// reference. Returned as a system-style hint by the route layer if needed;
// we keep it here so the tool registration stays self-contained.
export async function listHandoffTargetsForBusiness(
  businessId: number,
  excludeAgentId: number | null,
): Promise<Array<{ id: number; name: string; department: string; description: string }>> {
  const rows = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.businessId, businessId),
        eq(businessAgentsTable.isActive, true),
      ),
    )
    .orderBy(desc(businessAgentsTable.id));
  return rows
    .filter((r) => r.id !== excludeAgentId)
    .map((r) => ({
      id: r.id,
      name: r.name,
      department: r.department,
      description: r.description,
    }));
}

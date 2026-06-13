import type { ToolDefinition } from "./types";
import { db, notesTable, callsTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

export const summarizeCandidateNotesTool: ToolDefinition = {
  name: "summarize_candidate_notes",
  description:
    "Pull a candidate's recruiter notes and call summaries. Use when the user wants the recent history on someone (e.g. 'what's the latest with Hiren', 'remind me where we left off'). Returns raw notes — you summarise them in your own reply.",
  parameters: {
    type: "object",
    properties: {
      candidateId: { type: "number" },
      limit: { type: "number", description: "Max notes/calls to return per type. Default 5." },
    },
    required: ["candidateId"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Reading notes for candidate #${args.candidateId}`,
  execute: async (ctx, args) => {
    const candidateId = Number(args.candidateId);
    const limit = Math.min(20, Math.max(1, Number(args.limit ?? 5)));

    const [notes, calls] = await Promise.all([
      db
        .select()
        .from(notesTable)
        .where(
          and(eq(notesTable.candidateId, candidateId), eq(notesTable.businessId, ctx.businessId)),
        )
        .orderBy(desc(notesTable.createdAt))
        .limit(limit),
      db
        .select()
        .from(callsTable)
        .where(
          and(eq(callsTable.candidateId, candidateId), eq(callsTable.businessId, ctx.businessId)),
        )
        .orderBy(desc(callsTable.createdAt))
        .limit(limit),
    ]);

    return {
      modelJson: {
        candidateId,
        notes: notes.map((n) => ({
          author: n.author,
          body: n.body.slice(0, 800),
          createdAt: n.createdAt.toISOString(),
        })),
        calls: calls.map((c) => ({
          title: c.title,
          summary: c.summary,
          sentiment: c.sentiment,
          keyPoints: c.keyPoints,
          createdAt: c.createdAt.toISOString(),
        })),
      },
    };
  },
};

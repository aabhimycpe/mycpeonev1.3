import type { ToolDefinition } from "./types";
import {
  db,
  candidateShortlistsTable,
  candidateShortlistItemsTable,
  candidatesTable,
} from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";

export const saveShortlistTool: ToolDefinition = {
  name: "save_shortlist",
  description:
    "Save a list of candidates to a named shortlist that the recruiter can return to later. If a shortlist with the given name already exists in this workspace, candidates are appended to it; otherwise a new one is created. Use when the user says 'shortlist these', 'save these for the manager review', or similar.",
  parameters: {
    type: "object",
    properties: {
      name: {
        type: "string",
        description:
          "Short, descriptive name for the shortlist (e.g. 'Senior Tax Manager – first round'). 3-60 chars.",
      },
      candidateIds: {
        type: "array",
        items: { type: "number" },
        minItems: 1,
        description: "Candidate IDs to add to the shortlist.",
      },
    },
    required: ["name", "candidateIds"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Saving shortlist '${String(args.name ?? "")}'`,
  execute: async (ctx, args) => {
    const name = String(args.name ?? "").trim().slice(0, 60);
    const candidateIds = Array.isArray(args.candidateIds)
      ? args.candidateIds.map((n) => Number(n)).filter((n) => Number.isFinite(n))
      : [];

    if (!name || candidateIds.length === 0) {
      return { modelJson: { error: "Need a name and at least one candidateId." } };
    }

    // Validate candidates belong to this business
    const validRows = await db
      .select({ id: candidatesTable.id, name: candidatesTable.name })
      .from(candidatesTable)
      .where(
        and(
          inArray(candidatesTable.id, candidateIds),
          eq(candidatesTable.businessId, ctx.businessId),
        ),
      );
    const validIds = new Set(validRows.map((r) => r.id));
    if (validIds.size === 0) {
      return { modelJson: { error: "None of the candidate IDs exist in this workspace." } };
    }

    // Find or create shortlist
    const [existing] = await db
      .select()
      .from(candidateShortlistsTable)
      .where(
        and(
          eq(candidateShortlistsTable.businessId, ctx.businessId),
          eq(candidateShortlistsTable.name, name),
        ),
      )
      .limit(1);

    let shortlistId: number;
    let created = false;
    if (existing) {
      shortlistId = existing.id;
    } else {
      const [ins] = await db
        .insert(candidateShortlistsTable)
        .values({
          businessId: ctx.businessId,
          createdByUserId: ctx.userId,
          name,
          createdFromThreadId: ctx.threadId,
        })
        .returning();
      shortlistId = ins.id;
      created = true;
    }

    // Skip duplicates
    const existingItems = await db
      .select()
      .from(candidateShortlistItemsTable)
      .where(
        and(
          eq(candidateShortlistItemsTable.shortlistId, shortlistId),
          eq(candidateShortlistItemsTable.businessId, ctx.businessId),
        ),
      );
    const already = new Set(existingItems.map((i) => i.candidateId));

    const toInsert = Array.from(validIds)
      .filter((id) => !already.has(id))
      .map((candidateId) => ({
        shortlistId,
        candidateId,
        businessId: ctx.businessId,
      }));

    if (toInsert.length > 0) {
      await db.insert(candidateShortlistItemsTable).values(toInsert);
    }

    return {
      modelJson: {
        shortlistId,
        name,
        created,
        addedCount: toInsert.length,
        skippedDuplicates: validIds.size - toInsert.length,
        totalInList: existingItems.length + toInsert.length,
      },
    };
  },
};

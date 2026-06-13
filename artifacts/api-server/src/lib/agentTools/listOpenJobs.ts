import type { ToolDefinition } from "./types";
import { db, jobsTable } from "@workspace/db";
import { and, eq, desc, inArray } from "drizzle-orm";

export const listOpenJobsTool: ToolDefinition = {
  name: "list_open_jobs",
  description:
    "List the firm's open job requisitions (published or draft, not closed). Use this when the user asks 'what roles are we hiring for' or wants to find candidates 'for any of our open jobs'.",
  parameters: {
    type: "object",
    properties: {
      includeDrafts: {
        type: "boolean",
        description: "If true, include draft jobs as well as published. Default true.",
      },
    },
    additionalProperties: false,
  },
  humanLabel: () => "Looking up open requisitions",
  execute: async (ctx, args) => {
    const includeDrafts = args.includeDrafts !== false;
    const statuses = includeDrafts ? ["published", "draft"] : ["published"];
    const rows = await db
      .select()
      .from(jobsTable)
      .where(and(eq(jobsTable.businessId, ctx.businessId), inArray(jobsTable.status, statuses)))
      .orderBy(desc(jobsTable.createdAt));

    return {
      modelJson: {
        count: rows.length,
        jobs: rows.map((j) => ({
          id: j.id,
          title: j.title,
          department: j.department,
          location: j.location,
          status: j.status,
          experienceMin: j.experienceMin,
          experienceMax: j.experienceMax,
          skills: j.skills,
        })),
      },
    };
  },
};

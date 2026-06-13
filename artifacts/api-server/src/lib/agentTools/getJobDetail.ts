import type { ToolDefinition } from "./types";
import { db, jobsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

export const getJobDetailTool: ToolDefinition = {
  name: "get_job_detail",
  description:
    "Fetch full details of a single job requisition (description, required skills, experience range, location). Use before searching candidates for a specific open role.",
  parameters: {
    type: "object",
    properties: {
      jobId: { type: "number" },
    },
    required: ["jobId"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Loading job #${args.jobId}`,
  execute: async (ctx, args) => {
    const jobId = Number(args.jobId);
    const [j] = await db
      .select()
      .from(jobsTable)
      .where(and(eq(jobsTable.id, jobId), eq(jobsTable.businessId, ctx.businessId)))
      .limit(1);
    if (!j) return { modelJson: { error: "Job not found" } };
    return {
      modelJson: {
        id: j.id,
        title: j.title,
        department: j.department,
        location: j.location,
        employmentType: j.employmentType,
        experienceMin: j.experienceMin,
        experienceMax: j.experienceMax,
        skills: j.skills,
        description: j.description.slice(0, 4000),
        status: j.status,
      },
    };
  },
};

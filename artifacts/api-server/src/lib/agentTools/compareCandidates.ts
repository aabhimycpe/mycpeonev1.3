import type { ToolDefinition } from "./types";
import { db, candidatesTable, jobsTable } from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";

export const compareCandidatesTool: ToolDefinition = {
  name: "compare_candidates",
  description:
    "Compare 2-4 candidates side-by-side, optionally against a specific job. Returns a structured comparison covering YoE, skills overlap, location, education and notable differences. Use this when the user says 'compare X and Y' or 'who is stronger between A and B'.",
  parameters: {
    type: "object",
    properties: {
      candidateIds: {
        type: "array",
        items: { type: "number" },
        description: "Array of 2 to 4 candidate IDs to compare.",
        minItems: 2,
        maxItems: 4,
      },
      jobId: {
        type: ["number", "null"],
        description: "Optional job ID to compare them against; null if no specific role.",
      },
      focus: {
        type: ["string", "null"],
        description:
          "What the user most cares about (e.g. 'leadership experience', 'tax provision skills'). Null if not specified.",
      },
    },
    required: ["candidateIds"],
    additionalProperties: false,
  },
  humanLabel: (args) => {
    const ids = Array.isArray(args.candidateIds) ? args.candidateIds : [];
    return `Comparing ${ids.length} candidates`;
  },
  execute: async (ctx, args) => {
    const candidateIds = Array.isArray(args.candidateIds)
      ? args.candidateIds.map((n) => Number(n)).filter((n) => Number.isFinite(n))
      : [];
    const jobId = typeof args.jobId === "number" ? args.jobId : null;
    const focus = typeof args.focus === "string" ? args.focus : null;

    if (candidateIds.length < 2) {
      return { modelJson: { error: "Need at least 2 candidate IDs to compare." } };
    }

    const cands = await db
      .select()
      .from(candidatesTable)
      .where(
        and(
          inArray(candidatesTable.id, candidateIds),
          eq(candidatesTable.businessId, ctx.businessId),
        ),
      );

    let job: typeof jobsTable.$inferSelect | undefined;
    if (jobId != null) {
      const [j] = await db
        .select()
        .from(jobsTable)
        .where(and(eq(jobsTable.id, jobId), eq(jobsTable.businessId, ctx.businessId)))
        .limit(1);
      job = j;
    }

    const requiredSkills = new Set(
      (job?.skills ?? []).map((s) => s.toLowerCase()),
    );

    const rows = cands.map((c) => {
      const skills = (c.parsedResume?.skills ?? []).map((s) => s);
      const skillSet = new Set(skills.map((s) => s.toLowerCase()));
      const matched = job
        ? Array.from(requiredSkills).filter((s) => skillSet.has(s))
        : [];
      const missing = job
        ? Array.from(requiredSkills).filter((s) => !skillSet.has(s))
        : [];
      const tenureYears = (c.parsedResume?.workHistory ?? [])
        .map((w) => (w.endYear ?? new Date().getFullYear()) - w.startYear)
        .reduce((a, b) => a + b, 0);
      return {
        id: c.id,
        name: c.name,
        currentTitle: c.currentTitle,
        currentCompany: c.currentCompany,
        location: c.location,
        yearsOfExperience: c.yearsOfExperience,
        totalTenureYears: tenureYears,
        skills,
        topEducation:
          (c.parsedResume?.education ?? [])[0] ?? null,
        recentRoles: (c.parsedResume?.workHistory ?? []).slice(0, 3),
        matchedRequiredSkills: matched,
        missingRequiredSkills: missing,
      };
    });

    return {
      modelJson: {
        focus,
        job: job ? { id: job.id, title: job.title, requiredSkills: job.skills } : null,
        candidates: rows,
      },
      uiBlock: {
        kind: "comparison",
        payload: {
          focus,
          job: job ? { id: job.id, title: job.title } : null,
          candidates: rows,
        },
      },
    };
  },
};

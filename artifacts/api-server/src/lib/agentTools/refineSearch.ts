import type { ToolDefinition } from "./types";
import { searchCandidatesTool } from "./searchCandidates";

export const refineSearchTool: ToolDefinition = {
  name: "refine_search",
  description:
    "Re-run a candidate search with additional or modified constraints, building on the previous query. Use this for follow-up requests like 'more like that but with Big 4 background', 'narrow to US-only', or 'show juniors instead'. Combine the prior query with the new constraints into a single revised query before calling.",
  parameters: {
    type: "object",
    properties: {
      revisedQuery: {
        type: "string",
        description:
          "The full revised semantic query, including both the prior intent and the new constraint. Don't reference 'previous search' — write it as a complete standalone query.",
      },
      roleTitle: {
        type: "string",
        description: "Short job title for display.",
      },
      excludeCandidateIds: {
        type: "array",
        items: { type: "number" },
        description: "Optional list of candidate IDs to exclude (e.g. ones already shown).",
      },
      minYearsExperience: { type: ["number", "null"] },
      location: { type: ["string", "null"] },
      limit: { type: "number" },
    },
    required: ["revisedQuery", "roleTitle"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Refining search: ${String(args.roleTitle ?? "role")}`,
  execute: async (ctx, args) => {
    const exclude = new Set<number>(
      Array.isArray(args.excludeCandidateIds)
        ? args.excludeCandidateIds.map((n) => Number(n))
        : [],
    );
    const result = await searchCandidatesTool.execute(ctx, {
      query: args.revisedQuery,
      roleTitle: args.roleTitle,
      keySkills: [],
      minYearsExperience: args.minYearsExperience ?? null,
      location: args.location ?? null,
      limit: args.limit ?? 8,
    });

    if (exclude.size === 0) return result;

    // Filter excluded IDs from both modelJson and uiBlock payload
    const mj = result.modelJson as {
      query: string;
      roleTitle: string;
      count: number;
      candidates: Array<{ id: number }>;
    };
    const filteredModel = mj.candidates.filter((c) => !exclude.has(c.id));
    const ui = result.uiBlock?.payload as { items: Array<{ id: number }>; query: string; roleTitle: string };
    const filteredUi = ui?.items?.filter((c) => !exclude.has(c.id)) ?? [];

    return {
      modelJson: {
        ...mj,
        count: filteredModel.length,
        candidates: filteredModel,
      },
      uiBlock: {
        kind: "candidates",
        payload: { items: filteredUi, query: ui?.query, roleTitle: ui?.roleTitle },
      },
    };
  },
};

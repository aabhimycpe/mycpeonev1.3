import type { ToolDefinition } from "./types";
import { runCandidateSearch } from "../candidateSearch";

export const searchCandidatesTool: ToolDefinition = {
  name: "search_candidates",
  description:
    "Hybrid (vector + keyword) search across the firm's internal candidate database. Use this when the user wants to find candidates for a role or describes a job description. Returns ranked candidates with the top resume snippets that matched, so you can write a 'Why this match' justification per candidate.",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "1-3 sentence semantic search query optimised for matching against resume text. Include role, key skills, seniority, and domain. Do NOT include filters like years or location — pass those separately.",
      },
      roleTitle: {
        type: "string",
        description:
          "Short job title for display (e.g. 'Senior Tax Manager'). 2-5 words.",
      },
      keySkills: {
        type: "array",
        items: { type: "string" },
        description: "3-8 key skills or requirements you extracted.",
      },
      minYearsExperience: {
        type: ["number", "null"],
        description: "Minimum years of experience filter, or null if not specified.",
      },
      location: {
        type: ["string", "null"],
        description:
          "Location filter (city, region, or country), or null. Use a substring match.",
      },
      limit: {
        type: "number",
        description: "Max candidates to return (default 8, max 20).",
      },
    },
    required: ["query", "roleTitle"],
    additionalProperties: false,
  },
  humanLabel: (args) =>
    `Searching candidates for ${String(args.roleTitle ?? "role")}`,
  execute: async (ctx, args) => {
    const query = String(args.query ?? "").trim();
    const roleTitle = String(args.roleTitle ?? "Candidate").trim();
    const limit = Math.min(20, Math.max(1, Number(args.limit ?? 8)));

    const filters: { yoeMin?: number; location?: string } = {};
    if (typeof args.minYearsExperience === "number" && args.minYearsExperience > 0) {
      filters.yoeMin = args.minYearsExperience;
    }
    if (typeof args.location === "string" && args.location.trim()) {
      filters.location = args.location.trim();
    }

    const result = await runCandidateSearch({
      businessId: ctx.businessId,
      query,
      limit,
      filters,
    });

    const items = result.results.map((c) => ({
      id: c.candidate.id,
      name: c.candidate.name,
      title: c.candidate.currentTitle,
      company: c.candidate.currentCompany,
      location: c.candidate.location,
      avatarUrl: c.candidate.avatarUrl,
      score: c.score,
      matchPct: Math.round(c.score * 100),
      yearsOfExperience: c.yearsOfExperience,
      // top 2 evidence snippets the model can cite
      evidence: c.matchedSections.slice(0, 2).map((s) => ({
        section: s.section,
        snippet: s.snippet,
      })),
    }));

    // For the UI (cards), include the top snippet/section like the old API
    const uiItems = items.map((it) => ({
      id: it.id,
      name: it.name,
      title: it.title,
      company: it.company,
      location: it.location,
      avatarUrl: it.avatarUrl,
      score: it.score,
      matchPct: it.matchPct,
      yearsOfExperience: it.yearsOfExperience,
      topSnippet: it.evidence[0]?.snippet ?? null,
      topSection: it.evidence[0]?.section ?? null,
      evidence: it.evidence,
    }));

    return {
      modelJson: {
        query,
        roleTitle,
        count: items.length,
        candidates: items,
      },
      uiBlock: {
        kind: "candidates",
        payload: { items: uiItems, query, roleTitle },
      },
    };
  },
};

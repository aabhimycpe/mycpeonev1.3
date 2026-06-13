import type { ToolDefinition } from "./types";

export const clarifyWithUserTool: ToolDefinition = {
  name: "clarify_with_user",
  description:
    "Ask the recruiter a single, focused clarifying question BEFORE running a search, when the request is too vague (e.g. 'find me a tax person' with no level / location / certifications). Provide 3-5 quick-reply chip options. Do NOT use this once the recruiter has provided enough detail or has pasted a job description.",
  parameters: {
    type: "object",
    properties: {
      question: {
        type: "string",
        description:
          "The clarifying question, written conversationally. One sentence. Be specific about what you need.",
      },
      suggestions: {
        type: "array",
        items: { type: "string" },
        description: "3-5 short quick-reply suggestions (each <40 chars).",
        minItems: 2,
        maxItems: 5,
      },
    },
    required: ["question", "suggestions"],
    additionalProperties: false,
  },
  humanLabel: () => "Asking for clarification",
  execute: async (_ctx, args) => {
    const question = String(args.question ?? "").trim();
    const suggestions = Array.isArray(args.suggestions)
      ? args.suggestions
          .map((s) => String(s).trim())
          .filter((s) => s.length > 0 && s.length <= 60)
          .slice(0, 5)
      : [];
    return {
      modelJson: { question, suggestions, status: "asked_user" },
      uiBlock: { kind: "clarify", payload: { question, suggestions } },
    };
  },
};

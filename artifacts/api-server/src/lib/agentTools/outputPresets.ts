// ────────────────────────────────────────────────────────────────────────
// Output presets: the config-over-code core for crawl-and-extract tools.
//
// One generic crawl-extract engine (crawlExtractCore.ts) crawls a website and
// runs schema-driven AI extraction. WHAT it pulls out + HOW it renders is
// described entirely by an OutputPreset here — so adding a new output type
// (e.g. "company locations", "product prices") is a small data change, not a
// new bespoke tool or a new agent.
// ────────────────────────────────────────────────────────────────────────

export type ExtractField = {
  /** Machine key used in the AI response, the model payload, and the UI column. */
  key: string;
  /** Human label shown as the column header in the generic results card. */
  label: string;
  /** Plain-language hint passed to the model so it knows what to pull. */
  description: string;
  /** Hard cap on the extracted string length. */
  maxLen?: number;
  /**
   * Long free-text fields (e.g. a summary). Omitted from the lightweight model
   * payload so the LLM context stays small; still shown in the UI card.
   */
  long?: boolean;
};

export type OutputPreset = {
  /** Stable preset id. */
  key: string;
  /** Singular/plural noun used in prompts + user-facing copy ("job postings"). */
  noun: string;
  /** JSON array key the model returns and the key used in the model payload. */
  arrayKey: string;
  /** Fields to extract per row. `sourceUrl` is always appended automatically. */
  fields: ExtractField[];
  /** A row is kept only if at least one of these field keys is non-empty. */
  requiredAnyOf: string[];
  /** Field keys (in priority order) used to dedupe rows across pages. */
  dedupeKeys: string[];
  /**
   * Dedupe keys whose value must be compared case-sensitively (i.e. NOT
   * lowercased when building the dedupe signature). All other dedupe keys are
   * lowercased. Defaults to none.
   */
  dedupeCaseSensitiveKeys?: string[];
  /** Model/user-facing message used when the crawler service is unreachable. */
  crawlerUnavailableMessage: string;
  /**
   * Which frontend renderer the emitted ui_block targets. `job_postings` keeps
   * the bespoke card (with "Save as draft"); `extraction` uses the generic
   * schema-driven results table that needs no per-preset frontend code.
   */
  uiKind: "job_postings" | "extraction";
};

export const JOB_POSTINGS_PRESET: OutputPreset = {
  key: "job_postings",
  noun: "job postings",
  arrayKey: "postings",
  requiredAnyOf: ["title"],
  dedupeKeys: ["sourceUrl", "title"],
  dedupeCaseSensitiveKeys: ["sourceUrl"],
  crawlerUnavailableMessage:
    "The web crawler service is currently unavailable. Let the recruiter know it could not be reached.",
  uiKind: "job_postings",
  fields: [
    {
      key: "title",
      label: "Title",
      description: "The job title / role name.",
      maxLen: 200,
    },
    {
      key: "location",
      label: "Location",
      description: "City, Country or Remote, or null if unknown.",
      maxLen: 160,
    },
    {
      key: "employmentType",
      label: "Type",
      description:
        "Full-time | Part-time | Contract | Internship | Temporary, or null if unknown.",
      maxLen: 60,
    },
    {
      key: "summary",
      label: "Summary",
      description:
        "2-4 sentence plain-text summary of the role and key requirements.",
      maxLen: 1500,
      long: true,
    },
  ],
};

/**
 * Build an ad-hoc OutputPreset from an agent-supplied list of fields. This is
 * the heart of the agent-driven `crawl_extract` tool: WHAT to pull out is
 * decided at call time (from the agent's output definition or the user's
 * request) rather than from a fixed preset catalog. Always renders with the
 * generic schema-driven results table.
 */
export function buildCustomPreset(
  noun: string,
  fields: ExtractField[],
): OutputPreset {
  const keys = fields.map((f) => f.key);
  return {
    key: "custom",
    noun,
    arrayKey: "items",
    fields,
    // Keep a row if it has any value at all.
    requiredAnyOf: keys,
    // Dedupe on the full row signature so genuinely distinct rows survive.
    dedupeKeys: keys,
    crawlerUnavailableMessage:
      "The web crawler service is currently unavailable. Let the user know it could not be reached.",
    uiKind: "extraction",
  };
}

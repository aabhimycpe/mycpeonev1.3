import type { ToolDefinition } from "./types";
import { aiExtractStructured } from "../aiClient";
import { buildCustomPreset, type ExtractField } from "./outputPresets";
import { runCrawlExtract } from "./crawlExtractCore";

type RawField = { name?: unknown; key?: unknown; description?: unknown };

function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

/**
 * Normalize the model-supplied `fields` argument into ExtractField[]. Accepts
 * either an array of objects ({name|key, description}) or an array of plain
 * strings. Keys are slugified and de-duplicated so the output shape stays
 * stable and valid for the extractor + UI.
 */
export function normalizeFields(input: unknown): ExtractField[] {
  if (!Array.isArray(input)) return [];
  const out: ExtractField[] = [];
  const usedKeys = new Set<string>();
  for (const raw of input) {
    let label = "";
    let description = "";
    if (typeof raw === "string") {
      label = raw.trim();
    } else if (raw && typeof raw === "object") {
      const r = raw as RawField;
      label = String(r.name ?? r.key ?? "").trim();
      description = String(r.description ?? "").trim();
    }
    if (!label) continue;
    let key = slugify(label);
    if (!key) continue;
    if (usedKeys.has(key)) {
      let i = 2;
      while (usedKeys.has(`${key}_${i}`)) i += 1;
      key = `${key}_${i}`;
    }
    usedKeys.add(key);
    out.push({
      key,
      label,
      description: description || `The ${label} for each item.`,
      maxLen: 500,
    });
    if (out.length >= 12) break;
  }
  return out;
}

export const crawlExtractTool: ToolDefinition = {
  name: "crawl_extract",
  description:
    "Crawl a website (following links across several pages of the same site) and extract a CUSTOM set of fields that YOU define. Use this whenever the user gives you a URL and wants particular details pulled into a list — prices, products, people, events, speakers, anything. " +
    "Decide the `fields` to extract from your own configured output definition (your instructions / Behaviour) when one is given, otherwise from the user's request. Keep the field names short and stable so the output is consistent across runs. " +
    "Returns rows for each item found (your chosen fields plus a source link) that the user can review and export to CSV.",
  parameters: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The website URL to crawl (e.g. https://acme.com/pricing).",
      },
      fields: {
        type: "array",
        description:
          "The columns to extract for each item. Each field has a short `name` and a `description` of what to pull. Derive these from your configured output definition when present, otherwise from the user's request.",
        items: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description:
                "Short field name, e.g. 'plan_name', 'price', 'speaker'.",
            },
            description: {
              type: "string",
              description:
                "Plain-language hint describing what to extract for this field.",
            },
          },
          required: ["name"],
          additionalProperties: false,
        },
      },
      outputName: {
        type: "string",
        description:
          "Optional plural noun for what each row represents, e.g. 'products', 'speakers', 'pricing tiers'. Defaults to 'items'.",
      },
      maxPages: {
        type: "number",
        description:
          "Maximum number of pages to crawl while following links (default 8, max 20).",
      },
    },
    required: ["url", "fields"],
    additionalProperties: false,
  },
  humanLabel: (args) => {
    const noun = String(args.outputName ?? "").trim() || "details";
    return `Crawling ${String(args.url ?? "site")} for ${noun}`;
  },
  execute: (ctx, args) => {
    const fields = normalizeFields(args.fields);
    if (fields.length === 0) {
      return Promise.resolve({
        modelJson: {
          error:
            "No fields were provided to extract. Decide the list of fields to pull (from your output definition or the user's request) and call this tool again with a non-empty `fields` array.",
        },
      });
    }
    const noun = String(args.outputName ?? "").trim() || "items";
    const preset = buildCustomPreset(noun, fields);
    return runCrawlExtract(ctx, args, preset, (businessId, page) =>
      aiExtractStructured(businessId, page, {
        noun: preset.noun,
        arrayKey: preset.arrayKey,
        fields: preset.fields,
        requiredAnyOf: preset.requiredAnyOf,
      }),
    );
  },
};

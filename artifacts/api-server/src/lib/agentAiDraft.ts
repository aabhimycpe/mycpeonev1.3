import { z } from "zod/v4";
import {
  db,
  agentToolDefinitionsTable,
  userIntegrationsTable,
} from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import {
  getActiveCredential,
  PROVIDER_DEFAULT_MODELS,
  PROVIDER_MODEL_OPTIONS,
  type AiProvider,
} from "./aiClient";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";

export const MAX_TURNS = 5;
export const MAX_QUESTIONS = 3;
export const MAX_HISTORY_MESSAGES = 10;
export const MAX_MESSAGE_CHARS = 2000;

const DEPARTMENT_VALUES = ["recruitment", "hr", "ld", "finance", "it", "general"] as const;

const ALLOWED_DRAFT_PROVIDER: AiProvider = "openai";

const draftSchema = z.object({
  name: z.string().min(1).max(120),
  department: z.enum(DEPARTMENT_VALUES),
  description: z.string().max(500).default(""),
  systemPromptTemplate: z.string().min(20).max(4000),
  enabledTools: z.array(z.string()).max(50).default([]),
  llmProvider: z.enum(["openai", "anthropic", "gemini"]).default(ALLOWED_DRAFT_PROVIDER),
  llmModel: z.string().min(1).max(80),
  maxSteps: z.number().int().min(1).max(20).default(6),
  isActive: z.boolean().default(true),
});

const turnPayloadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("question"),
    question: z.string().min(1).max(500),
  }),
  z.object({
    kind: z.literal("proposal"),
    summary: z.string().min(1).max(500),
    draft: draftSchema,
  }),
]);

export type DraftMessage = { role: "user" | "assistant"; content: string };

export type AgentDraft = z.infer<typeof draftSchema>;

export type DraftTurnResult =
  | {
      kind: "question";
      question: string;
      remainingQuestions: number;
      remainingTurns: number;
    }
  | {
      kind: "proposal";
      summary: string;
      draft: AgentDraft;
      warnings: string[];
    };

// ─────────────────────────────────────────────────────────────────────
// In-memory per-business sliding-window rate limiter (6 req/min default).
// ─────────────────────────────────────────────────────────────────────
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 6;
const rateBuckets = new Map<number, number[]>();

export function checkAndRecordRate(businessId: number): {
  ok: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const bucket = (rateBuckets.get(businessId) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS,
  );
  if (bucket.length >= RATE_LIMIT) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((bucket[0] + RATE_WINDOW_MS - now) / 1000),
    );
    rateBuckets.set(businessId, bucket);
    return { ok: false, retryAfterSec };
  }
  bucket.push(now);
  rateBuckets.set(businessId, bucket);
  return { ok: true, retryAfterSec: 0 };
}

// ─────────────────────────────────────────────────────────────────────
// Eligible tools — tools whose required integration is null or
// already connected (per-user or shared) for this business.
// ─────────────────────────────────────────────────────────────────────
export type ToolCatalogEntry = {
  key: string;
  name: string;
  description: string;
  category: string;
  requiredIntegration: string | null;
};

export async function loadToolCatalog(
  businessId: number,
): Promise<{ eligible: ToolCatalogEntry[]; ineligible: ToolCatalogEntry[] }> {
  const allRows = await db
    .select()
    .from(agentToolDefinitionsTable)
    .orderBy(asc(agentToolDefinitionsTable.category), asc(agentToolDefinitionsTable.name));

  const integrationRows = await db
    .select({ provider: userIntegrationsTable.provider })
    .from(userIntegrationsTable)
    .where(
      and(
        eq(userIntegrationsTable.businessId, businessId),
        eq(userIntegrationsTable.isActive, true),
      ),
    );
  const connected = new Set(integrationRows.map((r) => r.provider));

  const eligible: ToolCatalogEntry[] = [];
  const ineligible: ToolCatalogEntry[] = [];
  for (const t of allRows) {
    const entry: ToolCatalogEntry = {
      key: t.key,
      name: t.name,
      description: t.description,
      category: t.category,
      requiredIntegration: t.requiredIntegration ?? null,
    };
    if (!entry.requiredIntegration || connected.has(entry.requiredIntegration)) {
      eligible.push(entry);
    } else {
      ineligible.push(entry);
    }
  }
  return { eligible, ineligible };
}

// ─────────────────────────────────────────────────────────────────────
// Prompt builder
// ─────────────────────────────────────────────────────────────────────
function buildSystemPrompt(opts: {
  eligible: ToolCatalogEntry[];
  ineligible: ToolCatalogEntry[];
  assistantQuestionCount: number;
  turnCount: number;
}): string {
  const remainingQuestions = Math.max(0, MAX_QUESTIONS - opts.assistantQuestionCount);
  const remainingTurns = Math.max(0, MAX_TURNS - opts.turnCount);
  const eligibleList = opts.eligible
    .map((t) => `- ${t.key} — ${t.name}: ${t.description}`)
    .join("\n");
  const ineligibleList =
    opts.ineligible.length > 0
      ? opts.ineligible
          .map(
            (t) =>
              `- ${t.key} (requires ${t.requiredIntegration} — NOT connected, do not propose)`,
          )
          .join("\n")
      : "(none)";
  const allowedModels = PROVIDER_MODEL_OPTIONS[ALLOWED_DRAFT_PROVIDER]
    .map((m) => `"${m}"`)
    .join(", ");
  const defaultModel = PROVIDER_DEFAULT_MODELS[ALLOWED_DRAFT_PROVIDER];

  return `You are MyCPE Agent Architect. Your job is to design a deployable AI agent for a MyCPE business based on what an admin tells you in chat.

RULES:
- Ask AT MOST ONE clarifying question per turn, and no more than ${MAX_QUESTIONS} total clarifying questions across the whole conversation. You have ${remainingQuestions} clarifying question(s) left.
- This conversation will not exceed ${MAX_TURNS} turns; you have ${remainingTurns} turn(s) left. On your final turn you MUST return a proposal.
- As soon as you have enough information (purpose, target users, required actions), return a proposal — do not ask more questions than necessary.
- OUTPUT FORMAT: STRICT JSON only. No markdown, no code fences, no commentary. Exactly one JSON object, one of these two shapes:

  Question:
    {"kind":"question","question":"..."}

  Proposal:
    {"kind":"proposal","summary":"<one-sentence summary for the admin>","draft":{
      "name": "<short human name>",
      "department": "<one of: ${DEPARTMENT_VALUES.join(", ")}>",
      "description": "<one-paragraph summary the admin will see in the agent list>",
      "systemPromptTemplate": "<full system prompt for the agent, multi-paragraph allowed>",
      "enabledTools": ["<tool-key>", "..."],
      "llmProvider": "openai",
      "llmModel": "${defaultModel}",
      "maxSteps": 6,
      "isActive": true
    }}

CONSTRAINTS FOR PROPOSALS:
- "department" MUST be exactly one of: ${DEPARTMENT_VALUES.join(", ")}.
- "llmProvider" MUST be "openai" (other providers are not executable at runtime yet).
- "llmModel" MUST be one of: ${allowedModels}. Default to "${defaultModel}" unless the user asks for something specific.
- "maxSteps" should be 4–10.
- "enabledTools" MUST be a subset of the ELIGIBLE tools below. Never include a tool not in that list. Pick only tools that are clearly relevant to the agent's purpose.
- The "systemPromptTemplate" should tell the agent its role, what tools it has, when to use them, and how to behave (concise, cite IDs, never invent data, etc.).

ELIGIBLE TOOLS (you may use these tool keys):
${eligibleList || "(no tools available — propose enabledTools: [] )"}

UNAVAILABLE TOOLS (do NOT propose these — the business has not connected the required integration):
${ineligibleList}

Remember: output ONLY the JSON object. No prose before or after.`;
}

// ─────────────────────────────────────────────────────────────────────
// Parse defensively — strip code fences, find outer JSON object.
// ─────────────────────────────────────────────────────────────────────
function extractJsonObject(raw: string): unknown {
  let s = raw.trim();
  // Strip ```json … ``` or ``` … ``` fences if present
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  }
  // Try direct parse
  try {
    return JSON.parse(s);
  } catch {
    // Fall through to bracket extraction
  }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) {
    throw new Error("no JSON object found in model output");
  }
  return JSON.parse(s.slice(first, last + 1));
}

// ─────────────────────────────────────────────────────────────────────
// Call the LLM. OpenAI uses native JSON mode; other providers get a
// "JSON only" instruction and we parse defensively.
// ─────────────────────────────────────────────────────────────────────
async function callModelJson(
  provider: AiProvider,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: DraftMessage[],
): Promise<string> {
  // Build a single user message that embeds the full conversation, because
  // callProviderText only takes one system + one user message. We label
  // turns so the model can follow them.
  const conv = history
    .map((m) => `${m.role === "user" ? "ADMIN" : "ARCHITECT"}: ${m.content}`)
    .join("\n\n");

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...history.map((m) => ({ role: m.role, content: m.content })),
        ],
        max_tokens: 1400,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OpenAI ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const out = data.choices?.[0]?.message?.content ?? "";
    if (!out) throw new Error("OpenAI returned empty content");
    return out;
  }

  // Fallback path for anthropic/gemini — instruct JSON-only and parse defensively.
  // We use the existing low-level providers via aiClient's callProviderText
  // is not exported here; replicate the minimal HTTPS shape inline.
  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        system: systemPrompt + "\n\nReturn ONLY a valid JSON object. No prose.",
        max_tokens: 1400,
        messages: [{ role: "user", content: conv }],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Anthropic ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const out = data.content?.find((c) => c.type === "text")?.text ?? "";
    if (!out) throw new Error("Anthropic returned empty content");
    return out;
  }

  // gemini
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt + "\n\nReturn ONLY a valid JSON object. No prose." }] },
        contents: [{ role: "user", parts: [{ text: conv }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1400 },
      }),
    },
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const out =
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!out) throw new Error("Gemini returned empty content");
  return out;
}

// ─────────────────────────────────────────────────────────────────────
// Public entry — run one turn
// ─────────────────────────────────────────────────────────────────────
export type DraftTurnError =
  | { code: "ai_not_configured"; status: 412; message: string }
  | { code: "rate_limited"; status: 429; message: string; retryAfterSec: number }
  | { code: "invalid_ai_output"; status: 422; message: string }
  | { code: "model_failure"; status: 502; message: string };

export async function runDraftTurn(
  businessId: number,
  history: DraftMessage[],
): Promise<{ ok: true; result: DraftTurnResult } | { ok: false; error: DraftTurnError }> {
  // Normalize & bound history
  const trimmed = history
    .slice(-MAX_HISTORY_MESSAGES)
    .map((m) => ({
      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: m.content.slice(0, MAX_MESSAGE_CHARS),
    }));
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: {
        code: "invalid_ai_output",
        status: 422,
        message: "At least one user message is required.",
      },
    };
  }

  // Counts derived from the conversation so far
  const turnCount = trimmed.filter((m) => m.role === "assistant").length; // previous AI turns
  const assistantQuestionCount = turnCount; // every prior assistant turn was a question (proposals end the conversation)

  // Provider credential
  const cred = await getActiveCredential(businessId);
  if (!cred) {
    return {
      ok: false,
      error: {
        code: "ai_not_configured",
        status: 412,
        message:
          "No AI provider configured for this business. Ask your admin to add an AI key in Settings → AI Keys.",
      },
    };
  }
  const apiKey = decryptSecret(cred.encryptedApiKey);
  const provider = cred.provider as AiProvider;
  const model = cred.model || PROVIDER_DEFAULT_MODELS[provider];

  // Load tool catalog
  const { eligible, ineligible } = await loadToolCatalog(businessId);
  const eligibleKeys = new Set(eligible.map((t) => t.key));

  // Force a proposal if we've hit the question or turn cap
  const mustPropose =
    assistantQuestionCount >= MAX_QUESTIONS || turnCount + 1 >= MAX_TURNS;

  let systemPrompt = buildSystemPrompt({
    eligible,
    ineligible,
    assistantQuestionCount,
    turnCount,
  });
  if (mustPropose) {
    systemPrompt +=
      "\n\nIMPORTANT: This is your final turn — you MUST return a proposal now, even if some details are uncertain. Do NOT return a question.";
  }

  // Try once, retry once on validation failure with an error nudge.
  let lastErrorText = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: string;
    try {
      const sys =
        attempt === 0
          ? systemPrompt
          : systemPrompt +
            `\n\nYour previous response was invalid: ${lastErrorText}\nReturn ONLY valid JSON matching the spec.`;
      raw = await callModelJson(provider, apiKey, model, sys, trimmed);
    } catch (err) {
      logger.warn({ err: String(err), provider, model }, "agent ai-draft model call failed");
      return {
        ok: false,
        error: {
          code: "model_failure",
          status: 502,
          message: "The AI provider could not be reached. Please try again.",
        },
      };
    }

    let parsed: unknown;
    try {
      parsed = extractJsonObject(raw);
    } catch (err) {
      lastErrorText = `output was not valid JSON (${String(err)})`;
      continue;
    }

    const validated = turnPayloadSchema.safeParse(parsed);
    if (!validated.success) {
      lastErrorText = validated.error.message.slice(0, 400);
      continue;
    }
    const payload = validated.data;

    if (payload.kind === "question" && mustPropose) {
      lastErrorText =
        "You returned a question but this is the final turn — return a proposal instead.";
      continue;
    }

    if (payload.kind === "question") {
      return {
        ok: true,
        result: {
          kind: "question",
          question: payload.question,
          remainingQuestions: Math.max(0, MAX_QUESTIONS - (assistantQuestionCount + 1)),
          remainingTurns: Math.max(0, MAX_TURNS - (turnCount + 1)),
        },
      };
    }

    // Proposal — filter tools to eligible + force runtime-supported provider
    const warnings: string[] = [];
    const beforeTools = payload.draft.enabledTools;
    const filteredTools = beforeTools.filter((k) => eligibleKeys.has(k));
    const dropped = beforeTools.length - filteredTools.length;
    if (dropped > 0) {
      warnings.push(
        `Removed ${dropped} suggested tool${dropped === 1 ? "" : "s"} that ${dropped === 1 ? "isn't" : "aren't"} available to this business yet.`,
      );
    }
    const finalProvider = ALLOWED_DRAFT_PROVIDER;
    const allowedModels = PROVIDER_MODEL_OPTIONS[finalProvider];
    const finalModel = allowedModels.includes(payload.draft.llmModel)
      ? payload.draft.llmModel
      : PROVIDER_DEFAULT_MODELS[finalProvider];
    if (finalProvider !== payload.draft.llmProvider) {
      warnings.push("Forced provider to OpenAI (only executable provider at runtime).");
    }

    const draft: AgentDraft = {
      ...payload.draft,
      enabledTools: filteredTools,
      llmProvider: finalProvider,
      llmModel: finalModel,
    };

    return {
      ok: true,
      result: {
        kind: "proposal",
        summary: payload.summary,
        draft,
        warnings,
      },
    };
  }

  return {
    ok: false,
    error: {
      code: "invalid_ai_output",
      status: 422,
      message:
        "The AI returned an unexpected response twice in a row. Please rephrase and try again.",
    },
  };
}

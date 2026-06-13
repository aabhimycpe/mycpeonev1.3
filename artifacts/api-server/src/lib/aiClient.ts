import { db, businessAiCredentialsTable, type BusinessAiCredential } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import type { ParsedResumeData, QuizQuestion } from "@workspace/db";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";
import {
  buildWorkflowDraft,
  type GeneratedWorkflowDraft,
  type WorkflowAgentSummary,
} from "./workflowDraft";

export type AiProvider = "openai" | "anthropic" | "gemini";

export const PROVIDER_DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
};

export const PROVIDER_MODEL_OPTIONS: Record<AiProvider, string[]> = {
  openai: ["gpt-4o", "gpt-4o-mini", "gpt-4.1-mini"],
  anthropic: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
  gemini: ["gemini-2.0-flash", "gemini-1.5-pro", "gemini-1.5-flash"],
};

export async function getActiveCredential(
  businessId: number,
): Promise<BusinessAiCredential | null> {
  const rows = await db
    .select()
    .from(businessAiCredentialsTable)
    .where(
      and(
        eq(businessAiCredentialsTable.businessId, businessId),
        eq(businessAiCredentialsTable.isActive, true),
      ),
    );
  if (rows.length === 0) return null;
  const def = rows.find((r) => r.isDefault);
  return def ?? rows[0];
}

async function callProviderText(
  provider: AiProvider,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  options?: { json?: boolean; maxTokens?: number },
): Promise<string> {
  const maxTokens = options?.maxTokens ?? 1500;
  const json = options?.json ?? false;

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
          { role: "user", content: userPrompt },
        ],
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {}),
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
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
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

  if (provider === "gemini") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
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
    const out = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!out) throw new Error("Gemini returned empty content");
    return out;
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

export async function runProviderText(
  cred: BusinessAiCredential,
  systemPrompt: string,
  userPrompt: string,
  options?: { json?: boolean; maxTokens?: number },
): Promise<string> {
  const apiKey = decryptSecret(cred.encryptedApiKey);
  return callProviderText(
    cred.provider as AiProvider,
    apiKey,
    cred.model,
    systemPrompt,
    userPrompt,
    options,
  );
}

/**
 * Vision models for OCR on image-based resumes.
 * gpt-4o-mini supports vision and is cost-effective.
 */
const VISION_MODELS: Record<AiProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
};

/**
 * Send an image (or PDF for Gemini) to the provider's vision model and
 * return the extracted text. `imageBuffer` is the raw file bytes.
 * `mimeType` should be e.g. "image/png", "image/jpeg", or "application/pdf"
 * (PDF only supported by Gemini).
 */
export async function callProviderVision(
  provider: AiProvider,
  apiKey: string,
  imageBuffer: Buffer,
  mimeType: string,
): Promise<string> {
  const b64 = imageBuffer.toString("base64");
  const model = VISION_MODELS[provider];
  const prompt = "Extract all text from this resume image exactly as written. Return only the raw text, no commentary.";

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType};base64,${b64}`, detail: "high" },
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OpenAI vision ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? "";
  }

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
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: mimeType, data: b64 },
              },
              { type: "text", text: prompt },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Anthropic vision ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    return data.content?.find((c) => c.type === "text")?.text ?? "";
  }

  if (provider === "gemini") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inline_data: { mime_type: mimeType, data: b64 } },
                { text: prompt },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 4096 },
        }),
      },
    );
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Gemini vision ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  }

  throw new Error(`Unsupported provider for vision: ${provider}`);
}

export async function runProviderVision(
  cred: BusinessAiCredential,
  imageBuffer: Buffer,
  mimeType: string,
): Promise<string> {
  const apiKey = decryptSecret(cred.encryptedApiKey);
  return callProviderVision(cred.provider as AiProvider, apiKey, imageBuffer, mimeType);
}

export async function testProviderCredential(
  cred: BusinessAiCredential,
): Promise<{ ok: true; sample: string } | { ok: false; error: string }> {
  try {
    const out = await runProviderText(
      cred,
      "You are a connectivity test. Reply with one short sentence.",
      "Reply with: OK",
      { maxTokens: 32 },
    );
    return { ok: true, sample: out.trim().slice(0, 200) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function tryParseJson<T>(s: string): T | null {
  const trimmed = s.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export async function aiGenerateJobDescription(
  businessId: number | null,
  input: { title: string; seniority?: string | null; skills: string[] },
): Promise<{
  description: string;
  skills: string[];
  experienceMin: number;
  experienceMax: number;
} | null> {
  if (businessId == null) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys =
      "You write concise, well-structured job descriptions for hiring managers. Always respond with valid JSON only, no markdown.";
    const user = `Write a job description for this role and return strict JSON:\n\nTitle: ${input.title}\nSeniority: ${input.seniority ?? "mid"}\nKey skills: ${input.skills.join(", ") || "n/a"}\n\nReturn JSON with this exact shape:\n{\n  "description": "Markdown-style multi-paragraph job description (about role, responsibilities, requirements, why join us)",\n  "skills": ["array", "of", "10-15", "key technical skills"],\n  "experienceMin": <integer years>,\n  "experienceMax": <integer years>\n}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 1500 });
    const parsed = tryParseJson<{
      description?: string;
      skills?: string[];
      experienceMin?: number;
      experienceMax?: number;
    }>(out);
    if (!parsed?.description || !Array.isArray(parsed.skills)) return null;
    return {
      description: parsed.description,
      skills: parsed.skills.filter((s) => typeof s === "string").slice(0, 25),
      experienceMin: Math.max(0, Math.min(40, Number(parsed.experienceMin ?? 3))),
      experienceMax: Math.max(0, Math.min(40, Number(parsed.experienceMax ?? 7))),
    };
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "aiGenerateJobDescription failed; falling back to mock");
    return null;
  }
}

export type BulkCandidateProfile = {
  name: string;
  email: string;
  phone: string;
  currentTitle: string | null;
  currentCompany: string | null;
  location: string | null;
};

/**
 * Extract the candidate's top-level profile fields (name, email, phone, title,
 * company, location) from raw resume text. Used in bulk import so each file gets
 * a properly named profile rather than the filename as a placeholder.
 */
export async function aiExtractCandidateProfile(
  businessId: number | null,
  resumeText: string,
): Promise<BulkCandidateProfile | null> {
  if (businessId == null) return null;
  if (!resumeText || resumeText.trim().length < 20) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys =
      "You extract candidate contact information from resumes. Respond with valid JSON only, no markdown.";
    const user = `Extract the candidate's personal details from this resume text and return strict JSON:\n\n${resumeText.slice(0, 3000)}\n\nReturn JSON with this exact shape:\n{\n  "name": "Full Name",\n  "email": "email@example.com",\n  "phone": "+1 555 000 0000",\n  "currentTitle": "Job Title or null",\n  "currentCompany": "Company or null",\n  "location": "City, Country or null"\n}\n\nIf a field is not found, use null for optional fields or an empty string for required fields.`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 400 });
    const parsed = tryParseJson<Partial<BulkCandidateProfile>>(out);
    if (!parsed || typeof parsed.name !== "string") return null;
    return {
      name: parsed.name || "",
      email: typeof parsed.email === "string" ? parsed.email.toLowerCase() : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      currentTitle: parsed.currentTitle ?? null,
      currentCompany: parsed.currentCompany ?? null,
      location: parsed.location ?? null,
    };
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "aiExtractCandidateProfile failed");
    return null;
  }
}

export type ExtractedJobPosting = {
  title: string;
  location: string | null;
  employmentType: string | null;
  summary: string;
  sourceUrl: string;
};

/**
 * Extract job postings from the markdown of a single crawled web page using the
 * business's configured AI credential. A page may be a single job-detail page or
 * a listing of several roles, so this returns an array. Returns null when no AI
 * credential is configured (so the caller can tell the user), or [] when the
 * page contains no recognisable job postings.
 */
export async function aiExtractJobPostings(
  businessId: number | null,
  page: { url: string; markdown: string },
): Promise<ExtractedJobPosting[] | null> {
  if (businessId == null) return null;
  const content = (page.markdown ?? "").trim();
  if (content.length < 60) return [];
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys =
      "You extract ONLY genuine, currently-open job vacancies from raw web page text. Respond with valid JSON only, no markdown. A 'job posting' is a specific role the company is actively hiring for that a candidate could apply to right now. Be strict and conservative: when in doubt, exclude.";
    const user = `From the web page content below, extract ONLY real, currently-open job postings — specific roles this company is actively hiring for that a candidate could apply to.

STRICT RULES:
- INCLUDE a role only if the page presents it as an actual open position (e.g. it appears in a list of current openings, has an "Apply" / "View role" action, or a job-detail section with responsibilities / requirements / location).
- DO NOT invent or infer roles from marketing or services copy (e.g. "we provide offshore accountants"), descriptions of what the company does or sells, team-member bios, leadership pages, testimonials, awards, blog / news posts, or navigation menus. These are NOT job postings.
- DO NOT fabricate any field. Use null for location / employmentType when the page does not state them. The summary must be grounded in the page's actual text — never guessed or generalised from what the company does.
- If the page contains no real, current openings, return {"postings": []}. Returning an empty list is correct and expected for marketing, services, about, or team pages.

PAGE URL: ${page.url}

PAGE CONTENT:
${content.slice(0, 6000)}

Return JSON with this exact shape:
{
  "postings": [
    {
      "title": "Exact role title as written on the page",
      "location": "City, Country or Remote, or null if not stated",
      "employmentType": "Full-time | Part-time | Contract | Internship | Temporary, or null if not stated",
      "summary": "2-4 sentence plain-text summary grounded in the page text"
    }
  ]
}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 1200 });
    const parsed = tryParseJson<{ postings?: Array<Record<string, unknown>> }>(out);
    if (!parsed || !Array.isArray(parsed.postings)) return [];
    return parsed.postings
      .map((p): ExtractedJobPosting | null => {
        const title = typeof p.title === "string" ? p.title.trim() : "";
        if (!title) return null;
        const summary = typeof p.summary === "string" ? p.summary.trim() : "";
        return {
          title: title.slice(0, 200),
          location:
            typeof p.location === "string" && p.location.trim()
              ? p.location.trim().slice(0, 160)
              : null,
          employmentType:
            typeof p.employmentType === "string" && p.employmentType.trim()
              ? p.employmentType.trim().slice(0, 60)
              : null,
          summary: summary.slice(0, 1500),
          sourceUrl: page.url,
        };
      })
      .filter((p): p is ExtractedJobPosting => p !== null);
  } catch (err) {
    logger.warn(
      { err: String(err), businessId, url: page.url },
      "aiExtractJobPostings failed",
    );
    return [];
  }
}

export type StructuredExtractField = {
  key: string;
  description: string;
  maxLen?: number;
};

export type StructuredExtractSchema = {
  /** Plural noun describing the rows ("contact details"). */
  noun: string;
  /** JSON array key the model returns. */
  arrayKey: string;
  fields: StructuredExtractField[];
  /** A row is kept only if at least one of these field keys is non-empty. */
  requiredAnyOf: string[];
};

/**
 * Generic, schema-driven sibling of `aiExtractJobPostings`. Extracts arbitrary
 * structured rows from the markdown of a single crawled page using the
 * business's configured AI credential — the fields to pull come from `schema`,
 * so new output types need no new extraction code. Returns null when no AI
 * credential is configured (so the caller can tell the user), or [] when the
 * page contains nothing matching the schema. Each row includes `sourceUrl`.
 */
export async function aiExtractStructured(
  businessId: number | null,
  page: { url: string; markdown: string },
  schema: StructuredExtractSchema,
): Promise<Record<string, string | null>[] | null> {
  if (businessId == null) return null;
  const content = (page.markdown ?? "").trim();
  if (content.length < 60) return [];
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const fieldLines = schema.fields
      .map((f) => `      ${JSON.stringify(f.key)}: ${JSON.stringify(f.description)}`)
      .join(",\n");
    const sys = `You extract structured ${schema.noun} from raw web page text. Respond with valid JSON only, no markdown. Only include genuine ${schema.noun} actually present on the page — ignore navigation, boilerplate, and marketing copy. Use null for any field you cannot find.`;
    const user = `From the following web page content, extract every distinct entry of ${schema.noun} you can find and return strict JSON.\n\nPAGE URL: ${page.url}\n\nPAGE CONTENT:\n${content.slice(0, 6000)}\n\nReturn JSON with this exact shape:\n{\n  ${JSON.stringify(schema.arrayKey)}: [\n    {\n${fieldLines}\n    }\n  ]\n}\n\nIf the page contains none, return {${JSON.stringify(schema.arrayKey)}: []}.`;
    const out = await runProviderText(cred, sys, user, {
      json: true,
      maxTokens: 1500,
    });
    const parsed = tryParseJson<Record<string, unknown>>(out);
    const arr =
      parsed && Array.isArray(parsed[schema.arrayKey])
        ? (parsed[schema.arrayKey] as Array<Record<string, unknown>>)
        : null;
    if (!arr) return [];
    const rows: Record<string, string | null>[] = [];
    for (const raw of arr) {
      const row: Record<string, string | null> = {};
      for (const f of schema.fields) {
        const v = raw[f.key];
        const s =
          typeof v === "string"
            ? v.trim()
            : typeof v === "number"
              ? String(v)
              : "";
        row[f.key] = s ? s.slice(0, f.maxLen ?? 500) : null;
      }
      const hasRequired = schema.requiredAnyOf.some(
        (k) => row[k] && String(row[k]).length > 0,
      );
      if (!hasRequired) continue;
      row.sourceUrl = page.url;
      rows.push(row);
    }
    return rows;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId, url: page.url },
      "aiExtractStructured failed",
    );
    return [];
  }
}

export async function aiParseResume(
  businessId: number | null,
  input: { resumeText?: string | null; currentTitle?: string | null; currentCompany?: string | null },
): Promise<ParsedResumeData | null> {
  if (businessId == null) return null;
  if (!input.resumeText || input.resumeText.trim().length < 30) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys =
      "You are a resume parser. Extract structured data and respond with valid JSON only, no markdown.";
    const user = `Parse this resume and return strict JSON:\n\n${input.resumeText.slice(0, 6000)}\n\nReturn JSON with this exact shape:\n{\n  "skills": ["array of technical skills"],\n  "yearsOfExperience": <integer>,\n  "education": [{ "degree": "string", "institution": "string", "year": <integer> }],\n  "workHistory": [{ "title": "string", "company": "string", "startYear": <integer>, "endYear": <integer or null> }]\n}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 1500 });
    const parsed = tryParseJson<ParsedResumeData>(out);
    if (!parsed || !Array.isArray(parsed.skills)) return null;
    return {
      skills: parsed.skills.filter((s) => typeof s === "string").slice(0, 30),
      yearsOfExperience: Math.max(0, Math.min(50, Number(parsed.yearsOfExperience ?? 3))),
      education: Array.isArray(parsed.education) ? parsed.education.slice(0, 6) : [],
      workHistory: Array.isArray(parsed.workHistory) ? parsed.workHistory.slice(0, 10) : [],
    };
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "aiParseResume failed; falling back to mock");
    return null;
  }
}

export async function aiSummarizeCall(
  businessId: number | null,
  input: { title: string; transcript?: string | null },
): Promise<{ summary: string; keyPoints: string[]; sentiment: "positive" | "neutral" | "negative" } | null> {
  if (businessId == null) return null;
  if (!input.transcript || input.transcript.trim().length < 30) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys =
      "You summarize recruiter call transcripts. Respond with valid JSON only, no markdown.";
    const user = `Summarize this call titled "${input.title}" and return strict JSON:\n\n${input.transcript.slice(0, 6000)}\n\nReturn JSON with this exact shape:\n{\n  "summary": "1-3 sentence summary",\n  "keyPoints": ["3-5 short bullet points"],\n  "sentiment": "positive" | "neutral" | "negative"\n}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 600 });
    const parsed = tryParseJson<{
      summary?: string;
      keyPoints?: string[];
      sentiment?: string;
    }>(out);
    if (!parsed?.summary || !Array.isArray(parsed.keyPoints)) return null;
    const s = parsed.sentiment;
    const sentiment: "positive" | "neutral" | "negative" =
      s === "positive" || s === "negative" || s === "neutral" ? s : "neutral";
    return {
      summary: parsed.summary,
      keyPoints: parsed.keyPoints.filter((k) => typeof k === "string").slice(0, 8),
      sentiment,
    };
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "aiSummarizeCall failed; falling back to mock");
    return null;
  }
}

/**
 * Generate a draft workflow from a plain-language description. The model may
 * ONLY chain the EXISTING active agents passed in `input.agents` (referenced by
 * agentId) — it never invents agents. Returns a validated draft, or null when
 * there is no AI credential, no agents, or the model produced nothing usable,
 * so the caller can fall back to the deterministic starter draft.
 */
export async function aiGenerateWorkflow(
  businessId: number | null,
  input: { prompt: string; agents: WorkflowAgentSummary[] },
): Promise<GeneratedWorkflowDraft | null> {
  if (businessId == null) return null;
  if (input.agents.length === 0) return null;
  const prompt = input.prompt.trim();
  if (!prompt) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const agentList = input.agents
      .map(
        (a) =>
          `- agentId ${a.id}: "${a.name}" (${a.department}) — ${a.description.trim() || "no description"}`,
      )
      .join("\n");
    const sys =
      "You design automation workflows by chaining together a business's EXISTING AI agents. You may ONLY use the agents listed by the user, referenced by their exact agentId. Never invent agents or agentId values. Respond with valid JSON only, no markdown.";
    const user = `Design a workflow for this request:\n\n"""${prompt.slice(0, 2000)}"""\n\nAVAILABLE AGENTS (use ONLY these agentId values):\n${agentList}\n\nReturn strict JSON with this exact shape:\n{\n  "name": "short workflow name",\n  "description": "1-2 sentence description of what it does",\n  "triggerType": "manual" | "scheduled" | "event",\n  "triggerConfig": {},\n  "steps": [\n    { "ref": "s1", "agentId": <one of the agentId values above>, "instruction": "what this agent should do at this step", "approvalRequired": false }\n  ],\n  "edges": [\n    { "from": null, "to": "s1" },\n    { "from": "s1", "to": "s2" }\n  ]\n}\n\nRULES:\n- Use ONLY agentId values from the list above. Drop any step you cannot map to a listed agent.\n- "ref" is your own label for a step (e.g. "s1", "s2"); edges reference steps by these refs. Use null for "from" on the single start edge.\n- Pick the smallest set of agents that satisfies the request and order them sensibly. A single-step workflow is fine if only one agent fits.\n- Keep instructions concrete and grounded in the request. Do not fabricate capabilities the agents do not have.`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 1200 });
    const parsed = tryParseJson<Record<string, unknown>>(out);
    if (!parsed) return null;
    return buildWorkflowDraft(parsed, input.agents, "AI workflow");
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiGenerateWorkflow failed; falling back to mock",
    );
    return null;
  }
}

/**
 * Generate `count` auto-gradeable multiple-choice questions for an assessment,
 * tailored to the candidate/job skills, industry and title. Returns null when no
 * AI credential is configured or the model produced nothing usable, so the caller
 * can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateQuizQuestions(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const focus = [
      input.industry ? `industry "${input.industry}"` : null,
      input.skills.length ? `skills: ${input.skills.slice(0, 15).join(", ")}` : null,
    ]
      .filter(Boolean)
      .join("; ");
    const contextNote = input.additionalContext
      ? `\nAdditional context: ${input.additionalContext}`
      : "";
    const difficultyNote = input.difficulty
      ? ` at ${input.difficulty} difficulty (calibrate the depth and subtlety of every question to a ${input.difficulty} level)`
      : "";
    const sys =
      "You write fair, single-correct-answer multiple-choice screening questions to test a candidate's competence. Respond with valid JSON only, no markdown. Each question must have exactly 4 plausible options and exactly one correct answer.";
    const user = `Write ${count} multiple-choice screening questions for ${focus || "a general professional role"}${difficultyNote}.${contextNote}\n\nReturn strict JSON with this exact shape:\n{\n  "questions": [\n    {\n      "question": "the question text",\n      "options": ["option A", "option B", "option C", "option D"],\n      "correctIndex": <0-3, the index of the correct option>,\n      "skill": "the skill or topic this question tests"\n    }\n  ]\n}\n\nRULES:\n- Exactly 4 options per question, exactly one correct.\n- Vary which index is correct across questions.\n- Keep questions concrete and answerable; avoid trick questions and opinion.`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 2000 });
    const parsed = tryParseJson<{ questions?: unknown }>(out);
    const arr = parsed && Array.isArray(parsed.questions) ? parsed.questions : null;
    if (!arr) return null;
    const questions: QuizQuestion[] = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      const question = typeof r.question === "string" ? r.question.trim() : "";
      const options = Array.isArray(r.options)
        ? r.options.filter((o): o is string => typeof o === "string").map((o) => o.trim())
        : [];
      const correctIndex = Number(r.correctIndex);
      const skill = typeof r.skill === "string" ? r.skill.trim() : "general";
      if (
        question.length < 5 ||
        options.length !== 4 ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex > 3
      ) {
        continue;
      }
      questions.push({ question, options, correctIndex, skill: skill || "general" });
      if (questions.length >= count) break;
    }
    return questions.length > 0 ? questions : null;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiGenerateQuizQuestions failed; falling back to mock",
    );
    return null;
  }
}

// Validate one AI-produced matching item into a typed QuizQuestion, or null if
// it's malformed. Requires 3-8 left items, the same number of right items, and a
// 1:1 answer key referencing real ids. Generates a fresh id space so the model
// can't smuggle the answer through ordering.
function parseMatchingItem(raw: unknown, fallbackSkill: string): QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = typeof r.prompt === "string" ? r.prompt.trim() : "";
  const leftRaw = Array.isArray(r.left) ? r.left : [];
  const rightRaw = Array.isArray(r.right) ? r.right : [];
  const pairsRaw = Array.isArray(r.pairs) ? r.pairs : [];
  const skill = typeof r.skill === "string" && r.skill.trim() ? r.skill.trim() : fallbackSkill;
  const n = leftRaw.length;
  if (
    prompt.length < 3 ||
    n < 3 ||
    n > 8 ||
    rightRaw.length !== n ||
    pairsRaw.length !== n
  ) {
    return null;
  }
  const left = leftRaw.map((l, i) => ({
    id: `l${i + 1}`,
    label: typeof l === "string" ? l.trim() : String((l as Record<string, unknown>)?.label ?? "").trim(),
  }));
  const right = rightRaw.map((r2, i) => ({
    id: `r${i + 1}`,
    label: typeof r2 === "string" ? r2.trim() : String((r2 as Record<string, unknown>)?.label ?? "").trim(),
  }));
  if (left.some((l) => !l.label) || right.some((r2) => !r2.label)) return null;
  // The model is asked to return `pairs` as [leftIndex, rightIndex] (0-based),
  // which we remap onto our generated ids.
  const pairs: { leftId: string; rightId: string }[] = [];
  const usedLeft = new Set<string>();
  for (const p of pairsRaw) {
    const arr = Array.isArray(p) ? p : [];
    const li = Number(arr[0]);
    const ri = Number(arr[1]);
    if (
      !Number.isInteger(li) ||
      !Number.isInteger(ri) ||
      li < 0 ||
      li >= n ||
      ri < 0 ||
      ri >= n
    ) {
      return null;
    }
    const leftId = left[li].id;
    if (usedLeft.has(leftId)) return null;
    usedLeft.add(leftId);
    pairs.push({ leftId, rightId: right[ri].id });
  }
  if (pairs.length !== n) return null;
  return {
    itemType: "matching",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: {
      prompt,
      left,
      right,
      ui: { shuffleLeft: false, shuffleRight: true },
    },
    answerKey: { pairs, partialCredit: "proportional" },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "matching" simulation items, tailored to the
 * candidate/job skills, industry and title. Makes up to two attempts (initial +
 * one repair) to collect enough valid items. Returns null when no AI credential
 * is configured or the model produced nothing usable, so the caller can fall
 * back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateMatchingItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length ? `skills: ${input.skills.slice(0, 15).join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty (calibrate the subtlety of the distinctions to a ${input.difficulty} level)`
    : "";
  const fallbackSkill = input.skills[0] ?? "general";
  const sys =
    "You write fair, auto-gradeable 'matching' assessment exercises: the candidate pairs each item on the left with exactly one item on the right. Respond with valid JSON only, no markdown.";
  const user = `Write ${count} matching exercises for ${focus || "a general professional role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "prompt": "instruction, e.g. 'Match each accounting term to its category'",
      "left": ["left item 1", "left item 2", "left item 3", "left item 4"],
      "right": ["right item 1", "right item 2", "right item 3", "right item 4"],
      "pairs": [[0,2],[1,0],[2,3],[3,1]],
      "skill": "the skill or topic this exercise tests"
    }
  ]
}

RULES:
- Between 3 and 6 left items per exercise, and EXACTLY the same number of right items.
- "pairs" is a list of [leftIndex, rightIndex] (0-based) giving the ONE correct right item for each left item. Exactly one pair per left item; every left index appears once.
- Each left item must have exactly one correct match. Keep distinctions unambiguous.`;

  const collect = async (): Promise<QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 2500 });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr = parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseMatchingItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateMatchingItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  // One repair attempt if the first call came back short.
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

function parseTableConstructionItem(
  raw: unknown,
  fallbackSkill: string,
): QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = typeof r.prompt === "string" ? r.prompt.trim() : "";
  if (!prompt) return null;

  const rawCols = Array.isArray(r.columns) ? r.columns : [];
  const columns: {
    id: string;
    label: string;
    inputType: "text" | "number" | "select";
    options?: string[];
  }[] = [];
  for (const c of rawCols) {
    if (!c || typeof c !== "object") continue;
    const col = c as Record<string, unknown>;
    const id = typeof col.id === "string" ? col.id.trim() : "";
    const label = typeof col.label === "string" ? col.label.trim() : id;
    const inputType: "text" | "number" | "select" =
      col.inputType === "number"
        ? "number"
        : col.inputType === "select"
          ? "select"
          : "text";
    const options =
      Array.isArray(col.options) &&
      (col.options as unknown[]).every((o) => typeof o === "string")
        ? (col.options as string[])
        : undefined;
    if (id) columns.push({ id, label, inputType, ...(options?.length ? { options } : {}) });
  }
  if (columns.length < 1) return null;

  const colIds = columns.map((c) => c.id);
  const rawRows = Array.isArray(r.expectedRows) ? r.expectedRows : [];
  const expectedRows: { cells: Record<string, string | number> }[] = [];
  for (const row of rawRows) {
    if (!row || typeof row !== "object") continue;
    const ro = row as Record<string, unknown>;
    const cells =
      ro.cells && typeof ro.cells === "object"
        ? (ro.cells as Record<string, unknown>)
        : ro;
    const normalized: Record<string, string | number> = {};
    for (const colId of colIds) {
      const v = cells[colId];
      normalized[colId] = typeof v === "number" ? v : String(v ?? "");
    }
    expectedRows.push({ cells: normalized });
  }
  if (expectedRows.length < 1) return null;

  const contextRows: { cells: Record<string, string | number> }[] = [];
  if (Array.isArray(r.contextRows)) {
    for (const row of r.contextRows) {
      if (!row || typeof row !== "object") continue;
      const ro = row as Record<string, unknown>;
      const cells =
        ro.cells && typeof ro.cells === "object"
          ? (ro.cells as Record<string, unknown>)
          : ro;
      const normalized: Record<string, string | number> = {};
      for (const colId of colIds) {
        const v = cells[colId];
        normalized[colId] = typeof v === "number" ? v : String(v ?? "");
      }
      contextRows.push({ cells: normalized });
    }
  }

  const skill = typeof r.skill === "string" ? r.skill.trim() : fallbackSkill;

  // Parse AI-supplied validationRules; fall back to auto-detecting a debit/credit
  // balance rule when the table has columns named "debit" and "credit".
  type VRule =
    | { type: "sum_equal"; colIds: string[]; expected: number }
    | { type: "min_rows"; n: number };
  const validationRules: VRule[] = [];
  if (Array.isArray(r.validationRules)) {
    for (const rv of r.validationRules) {
      if (!rv || typeof rv !== "object") continue;
      const rule = rv as Record<string, unknown>;
      if (rule.type === "sum_equal") {
        const ids =
          Array.isArray(rule.colIds) &&
          (rule.colIds as unknown[]).every((c) => typeof c === "string")
            ? (rule.colIds as string[])
            : null;
        const expected =
          typeof rule.expected === "number" ? rule.expected : 0;
        if (ids && ids.length >= 1) validationRules.push({ type: "sum_equal", colIds: ids, expected });
      } else if (rule.type === "min_rows") {
        const n = typeof rule.n === "number" && rule.n > 0 ? rule.n : null;
        if (n !== null) validationRules.push({ type: "min_rows", n });
      }
    }
  }
  // Auto-inject balance rule for journal-entry tables when AI omitted it.
  const hasDebit = columns.some((c) => c.id === "debit");
  const hasCredit = columns.some((c) => c.id === "credit");
  const alreadyHasBalance = validationRules.some(
    (v) => v.type === "sum_equal" && v.colIds.includes("debit") && v.colIds.includes("credit"),
  );
  if (hasDebit && hasCredit && !alreadyHasBalance) {
    validationRules.push({ type: "sum_equal", colIds: ["debit", "credit"], expected: 0 });
  }

  return {
    itemType: "table_construction",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: {
      version: 1,
      type: "table_construction",
      prompt,
      columns,
      contextRows,
      validationRules,
    },
    answerKey: {
      expectedRows,
      orderMatters: false,
      partialCredit: "proportional",
      validationRules,
    },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "table_construction" simulation items, tailored
 * to the candidate/job skills, industry and title. Returns null when no AI
 * credential is configured or the model produced nothing usable, so the caller
 * can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateTableConstructionItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;

  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length ? `skills: ${input.skills.slice(0, 15).join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty`
    : "";
  const fallbackSkill = input.skills[0] ?? "accounting";

  const sys =
    "You write fair, auto-gradeable 'table construction' assessment exercises: the candidate fills in rows of a table (e.g. journal entries, T-accounts, data grids). Respond with valid JSON only, no markdown.";
  const user = `Write ${count} table construction exercises for ${focus || "a general professional role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "prompt": "instruction shown to candidate, e.g. 'Record the journal entry for...'",
      "columns": [
        {"id": "account", "label": "Account", "inputType": "text"},
        {"id": "debit", "label": "Debit ($)", "inputType": "number"},
        {"id": "credit", "label": "Credit ($)", "inputType": "number"}
      ],
      "expectedRows": [
        {"cells": {"account": "Salaries Expense", "debit": "15000", "credit": ""}},
        {"cells": {"account": "Salaries Payable", "debit": "", "credit": "15000"}}
      ],
      "contextRows": [],
      "validationRules": [
        {"type": "sum_equal", "colIds": ["debit", "credit"], "expected": 0}
      ],
      "skill": "the skill or topic tested"
    }
  ]
}

RULES:
- 2–5 columns per table. For accounting exercises use account/debit/credit pattern; adapt columns to the domain.
- expectedRows: 2–6 rows. Each row must have a value for every column (use "" for empty cells, numeric string for amounts).
- inputType: "text" for labels/names, "number" for numeric amounts, "select" only when a fixed option list applies.
- Keep exercises domain-appropriate with a single deterministic correct answer.
- validationRules: for journal-entry / double-entry tables, always include {"type":"sum_equal","colIds":["debit","credit"],"expected":0} so the live balance indicator activates. Omit or use [] for tables where no column-sum rule applies.`;

  const collect = async (): Promise<QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 3000 });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr = parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseTableConstructionItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateTableConstructionItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

// ── Structured Form AI generator ─────────────────────────────────────────────

function parseStructuredFormItem(
  raw: unknown,
  fallbackSkill: string,
): import("@workspace/db").QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt =
    typeof r.prompt === "string" ? r.prompt.trim() : "";
  if (!prompt) return null;

  const rawFields = Array.isArray(r.fields) ? r.fields : [];
  type FieldInputType = "number" | "text" | "select" | "date" | "checkbox";
  type ParsedField = {
    id: string;
    label: string;
    inputType: FieldInputType;
    options?: string[];
    prefillValue?: string;
    formula?: string;
    inputSlotId?: string;
    suffix?: string;
    prefix?: string;
  };
  const fields: ParsedField[] = [];
  for (const f of rawFields) {
    if (!f || typeof f !== "object") continue;
    const fi = f as Record<string, unknown>;
    const id = typeof fi.id === "string" ? fi.id.trim() : "";
    if (!id) continue;
    const label =
      typeof fi.label === "string" ? fi.label.trim() : id;
    const inputTypeRaw = fi.inputType;
    const inputType: FieldInputType =
      inputTypeRaw === "number"
        ? "number"
        : inputTypeRaw === "select"
          ? "select"
          : inputTypeRaw === "date"
            ? "date"
            : inputTypeRaw === "checkbox"
              ? "checkbox"
              : "text";
    const field: ParsedField = { id, label, inputType };
    if (typeof fi.prefillValue === "string")
      field.prefillValue = fi.prefillValue;
    if (typeof fi.formula === "string") field.formula = fi.formula;
    if (typeof fi.inputSlotId === "string")
      field.inputSlotId = fi.inputSlotId;
    if (typeof fi.suffix === "string") field.suffix = fi.suffix;
    if (typeof fi.prefix === "string") field.prefix = fi.prefix;
    if (Array.isArray(fi.options))
      field.options = (fi.options as unknown[]).filter(
        (o): o is string => typeof o === "string",
      );
    fields.push(field);
  }
  if (fields.length < 1) return null;
  const inputSlots = fields.filter((f) => f.inputSlotId);
  if (inputSlots.length < 1) return null;

  const rawSlots =
    r.slots && typeof r.slots === "object"
      ? (r.slots as Record<string, unknown>)
      : {};
  type SlotSpec = {
    expected: string;
    points: number;
    tolerance?: number;
    comparator: "numeric" | "text";
  };
  const slots: Record<string, SlotSpec> = {};
  for (const [slotId, sv] of Object.entries(rawSlots)) {
    if (!sv || typeof sv !== "object") continue;
    const s = sv as Record<string, unknown>;
    const expected =
      typeof s.expected === "string"
        ? s.expected
        : String(s.expected ?? "0");
    const points = typeof s.points === "number" ? s.points : 1;
    const comparator: "numeric" | "text" =
      s.comparator === "text" ? "text" : "numeric";
    const tolerance =
      typeof s.tolerance === "number" ? s.tolerance : undefined;
    slots[slotId] = {
      expected,
      points,
      comparator,
      ...(tolerance !== undefined ? { tolerance } : {}),
    };
  }
  if (Object.keys(slots).length === 0) {
    for (const f of inputSlots) {
      slots[f.inputSlotId!] = {
        expected: "0",
        points: 1,
        comparator: "numeric",
      };
    }
  }

  const skill =
    typeof r.skill === "string" ? r.skill.trim() : fallbackSkill;

  return {
    itemType: "structured_form",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: {
      version: 1,
      type: "structured_form",
      prompt,
      fields,
    },
    answerKey: {
      slots,
      partialCredit: "proportional",
    },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "structured_form" simulation items, tailored
 * to the candidate/job skills, industry and title. Returns null when no AI
 * credential is configured or the model produced nothing usable, so the caller
 * can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateStructuredFormItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<import("@workspace/db").QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;

  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length
      ? `skills: ${input.skills.slice(0, 15).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty`
    : "";
  const fallbackSkill = input.skills[0] ?? "accounting";

  const sys =
    "You write fair, auto-gradeable 'structured form' assessment exercises: the candidate fills in specific numeric or text slots on a form that may include pre-filled context rows and auto-computed formula rows. Respond with valid JSON only, no markdown.";
  const user = `Write ${count} structured form exercises for ${focus || "a general finance/accounting role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "prompt": "Instruction shown to candidate, e.g. 'Calculate the tax liability for the taxpayer below.'",
      "fields": [
        {"id": "gross_income", "label": "Gross Income ($)", "inputType": "number", "prefillValue": "80000", "prefix": "$"},
        {"id": "deductions", "label": "Standard Deduction ($)", "inputType": "number", "prefillValue": "13850", "prefix": "$"},
        {"id": "taxable_income", "label": "Taxable Income ($)", "inputType": "number", "formula": "{gross_income} - {deductions}", "prefix": "$"},
        {"id": "tax_rate", "label": "Tax Rate (%)", "inputType": "number", "prefillValue": "22", "suffix": "%"},
        {"id": "tax_due", "label": "Tax Due ($)", "inputType": "number", "inputSlotId": "tax_due", "prefix": "$"}
      ],
      "slots": {
        "tax_due": {"expected": "14553", "points": 2, "tolerance": 1, "comparator": "numeric"}
      },
      "skill": "the skill or topic tested"
    }
  ]
}

RULES:
- Each item must have at least one inputSlotId field (the candidate-input slot).
- Pre-filled context rows use prefillValue (string). Formula rows use formula (arithmetic expression referencing other field ids in curly braces). Only inputSlotId fields are graded.
- slots: one entry per inputSlotId. "expected" is the correct answer as a string. "comparator" is "numeric" for numbers, "text" for strings. "tolerance" is the allowed absolute deviation for numeric answers.
- Use domain-appropriate scenarios (tax, accounting, finance, payroll, etc.). Keep each form to 4-7 fields.
- Every scenario must have a single deterministic correct answer.`;

  const collect = async (): Promise<import("@workspace/db").QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, {
        json: true,
        maxTokens: 3000,
      });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr =
        parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: import("@workspace/db").QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseStructuredFormItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateStructuredFormItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

// ── Ordering AI generator ─────────────────────────────────────────────────────

function parseOrderingItem(
  raw: unknown,
  fallbackSkill: string,
): import("@workspace/db").QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = typeof r.prompt === "string" ? r.prompt.trim() : "";
  if (!prompt) return null;

  const rawItems = Array.isArray(r.items) ? r.items : [];
  type OItem = { id: string; label: string };
  const items: OItem[] = [];
  for (const it of rawItems) {
    if (!it || typeof it !== "object") continue;
    const obj = it as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    if (!id || !label) continue;
    items.push({ id, label });
  }
  if (items.length < 2) return null;

  const rawOrder = Array.isArray(r.correctOrder) ? r.correctOrder : [];
  const correctOrder: string[] = rawOrder
    .filter((o): o is string => typeof o === "string")
    .filter((o) => items.some((it) => it.id === o));
  if (correctOrder.length !== items.length) return null;

  const gradingModeRaw = r.gradingMode;
  const gradingMode: "exact_position" | "adjacent_pairs" | "all_or_nothing" =
    gradingModeRaw === "adjacent_pairs"
      ? "adjacent_pairs"
      : gradingModeRaw === "all_or_nothing"
        ? "all_or_nothing"
        : "exact_position";

  const pointsPerItem =
    typeof r.pointsPerItem === "number" && r.pointsPerItem > 0
      ? r.pointsPerItem
      : 1;

  const skill =
    typeof r.skill === "string" ? r.skill.trim() : fallbackSkill;

  return {
    itemType: "ordering",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: {
      version: 1,
      type: "ordering",
      prompt,
      items,
    },
    answerKey: {
      correctOrder,
      gradingMode,
      pointsPerItem,
    },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "ordering" simulation items, tailored to the
 * candidate/job skills, industry, and title. Returns null when no AI credential
 * is configured or the model produced nothing usable, so the caller can fall
 * back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateOrderingItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<import("@workspace/db").QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;

  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length
      ? `skills: ${input.skills.slice(0, 15).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty`
    : "";
  const fallbackSkill = input.skills[0] ?? "procedure knowledge";

  const sys =
    "You write fair, auto-gradeable 'ordering' assessment exercises: the candidate must place a list of items in the correct sequence. Respond with valid JSON only, no markdown.";
  const user = `Write ${count} ordering/sequencing exercises for ${focus || "a general finance/accounting/professional role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "prompt": "Arrange the following steps in the correct order.",
      "items": [
        {"id": "s1", "label": "Step one description"},
        {"id": "s2", "label": "Step two description"},
        {"id": "s3", "label": "Step three description"},
        {"id": "s4", "label": "Step four description"},
        {"id": "s5", "label": "Step five description"}
      ],
      "correctOrder": ["s1", "s2", "s3", "s4", "s5"],
      "gradingMode": "exact_position",
      "pointsPerItem": 1,
      "skill": "the skill or topic tested"
    }
  ]
}

RULES:
- Each exercise must have 4–8 items.
- correctOrder must list every item id exactly once, in the correct sequence.
- gradingMode: use "exact_position" (1 pt per correct position), "adjacent_pairs" (1 pt per correct consecutive pair), or "all_or_nothing" (full marks only for exact match).
- Use domain-appropriate scenarios: procedure steps, workflow phases, regulatory processes, accounting cycles, audit stages, etc.
- Every sequence must have a single objectively correct order.`;

  const collect = async (): Promise<import("@workspace/db").QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, {
        json: true,
        maxTokens: 2500,
      });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr =
        parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: import("@workspace/db").QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseOrderingItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateOrderingItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

// ── Annotation & Selection AI generator ──────────────────────────────────────

function parseAnnotationSelectItem(
  raw: unknown,
  fallbackSkill: string,
): import("@workspace/db").QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = typeof r.prompt === "string" ? r.prompt.trim() : "";
  const documentText =
    typeof r.documentText === "string" ? r.documentText.trim() : "";
  if (!prompt || !documentText) return null;

  type RawSpan = { id?: unknown; start?: unknown; end?: unknown; label?: unknown };
  const rawSpans = Array.isArray(r.spans) ? r.spans : [];
  type ASpan = { id: string; start: number; end: number; label?: string };
  const spans: ASpan[] = [];
  for (const s of rawSpans) {
    if (!s || typeof s !== "object") continue;
    const obj = s as RawSpan;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const start = typeof obj.start === "number" ? Math.floor(obj.start) : -1;
    const end = typeof obj.end === "number" ? Math.floor(obj.end) : -1;
    if (!id || start < 0 || end <= start) continue;
    const label = typeof obj.label === "string" ? obj.label.trim() : undefined;
    spans.push({ id, start, end, ...(label ? { label } : {}) });
  }
  if (spans.length < 2) return null;

  const spanIds = new Set(spans.map((s) => s.id));
  if (spanIds.size !== spans.length) return null;

  const rawTargets = Array.isArray(r.targetSpanIds) ? r.targetSpanIds : [];
  const targetSpanIds: string[] = rawTargets
    .filter((t): t is string => typeof t === "string")
    .filter((t) => spanIds.has(t));
  if (targetSpanIds.length === 0 || targetSpanIds.length >= spans.length)
    return null;

  const penaltyRaw = r.falsePositivePenalty;
  const falsePositivePenalty =
    typeof penaltyRaw === "number" && penaltyRaw >= 0 ? penaltyRaw : 0;

  const pcRaw = r.partialCredit;
  const partialCredit: "proportional" | "all_or_nothing" =
    pcRaw === "all_or_nothing" ? "all_or_nothing" : "proportional";

  const explanationRequired = r.explanationRequired === true;

  const skill =
    typeof r.skill === "string" ? r.skill.trim() : fallbackSkill;

  return {
    itemType: "annotation_select",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: {
      version: 1,
      type: "annotation_select",
      prompt,
      documentText,
      spans,
      explanationRequired,
    },
    answerKey: {
      targetSpanIds,
      falsePositivePenalty,
      partialCredit,
    },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "annotation_select" simulation items tailored
 * to the candidate/job skills, industry, and title. Returns null when no AI
 * credential is configured or the model produced nothing usable, so the caller
 * can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateAnnotationSelectItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<import("@workspace/db").QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;

  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length
      ? `skills: ${input.skills.slice(0, 15).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty`
    : "";
  const fallbackSkill = input.skills[0] ?? "error identification";

  const sys =
    "You write fair, auto-gradeable 'spot-the-error' annotation exercises for professional assessments. Each exercise presents a short passage and a list of highlighted spans. The candidate selects which spans contain errors or non-compliant content. Respond with valid JSON only, no markdown.";
  const user = `Write ${count} annotation/spot-the-error exercises for ${focus || "a general finance/accounting/professional role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "prompt": "Identify all spans that contain an accounting error.",
      "documentText": "The full passage text goes here as a single string.",
      "spans": [
        {"id": "sp1", "start": 0, "end": 45, "label": "Span A"},
        {"id": "sp2", "start": 47, "end": 120, "label": "Span B"},
        {"id": "sp3", "start": 122, "end": 200, "label": "Span C"}
      ],
      "targetSpanIds": ["sp1", "sp3"],
      "falsePositivePenalty": 0,
      "partialCredit": "proportional",
      "explanationRequired": false,
      "skill": "the skill or topic tested"
    }
  ]
}

RULES:
- documentText must be 100–400 characters covering 3–6 distinct spans.
- Each span's start/end are character offsets into documentText (inclusive start, exclusive end). They must not overlap and must cover real text.
- targetSpanIds lists the spans that are errors/non-compliant. At least 1 and at most (spans.length - 1) spans are targets.
- falsePositivePenalty: 0 = no penalty for wrong selections, 0.5 = half a point deducted per wrong selection.
- partialCredit: "proportional" (1 pt per correct target) or "all_or_nothing" (full marks only if exactly correct).
- Every error must be objectively identifiable with professional domain knowledge.`;

  const collect = async (): Promise<import("@workspace/db").QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, {
        json: true,
        maxTokens: 3000,
      });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr =
        parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: import("@workspace/db").QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseAnnotationSelectItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateAnnotationSelectItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

function parseStatefulLabItem(
  raw: unknown,
  fallbackSkill: string,
): import("@workspace/db").QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = typeof r.prompt === "string" ? r.prompt.trim() : "";
  const labType = r.labType as string;
  if (!prompt || !["config_panel", "code_fix", "cli_steps"].includes(labType)) return null;
  const schema = Array.isArray(r.schema) ? r.schema : [];
  if (schema.length === 0) return null;
  const initialState =
    r.initialState && typeof r.initialState === "object" && !Array.isArray(r.initialState)
      ? (r.initialState as Record<string, unknown>)
      : {};
  const assertions = Array.isArray(r.assertions) ? r.assertions : [];
  const partialCredit =
    r.partialCredit === "all_or_nothing" ? "all_or_nothing" : "proportional";
  const skill =
    typeof r.skill === "string" ? r.skill.trim() : fallbackSkill;

  return {
    itemType: "stateful_lab",
    question: prompt,
    options: [],
    correctIndex: null,
    skill,
    payload: { version: 1, type: "stateful_lab", prompt, labType, initialState, schema },
    answerKey: { assertions, partialCredit },
    gradingConfig: {},
  };
}

/**
 * Generate `count` auto-gradeable "stateful_lab" simulation items tailored to
 * the candidate/job skills, industry, and title. Returns null when no AI
 * credential is configured or the model produced nothing usable, so the caller
 * can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiGenerateStatefulLabItems(
  businessId: number | null,
  input: {
    skills: string[];
    industry?: string | null;
    additionalContext?: string | null;
    count: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  },
): Promise<import("@workspace/db").QuizQuestion[] | null> {
  if (businessId == null) return null;
  const count = Math.max(1, Math.min(20, input.count));
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;

  const focus = [
    input.industry ? `industry "${input.industry}"` : null,
    input.skills.length
      ? `skills: ${input.skills.slice(0, 15).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");
  const contextNote = input.additionalContext
    ? `\nAdditional context: ${input.additionalContext}`
    : "";
  const difficultyNote = input.difficulty
    ? ` at ${input.difficulty} difficulty`
    : "";
  const fallbackSkill = input.skills[0] ?? "IT configuration";

  const sys =
    "You write fair, auto-gradeable interactive lab exercises for professional IT/software assessments. Each exercise is config_panel (edit settings), code_fix (fix a bug), or cli_steps (type commands). Respond with valid JSON only, no markdown.";
  const user = `Write ${count} stateful lab exercises for ${focus || "a general IT/software engineering role"}${difficultyNote}.${contextNote}

Return strict JSON with this exact shape:
{
  "items": [
    {
      "labType": "config_panel",
      "prompt": "Instruction shown to the candidate.",
      "schema": [
        {"id": "field1", "label": "Field label", "fieldType": "select", "options": ["allow","deny"], "editable": true, "prefillValue": "deny"}
      ],
      "initialState": {"field1": "deny"},
      "assertions": [
        {"id": "a1", "slotId": "field1", "operator": "eq", "expected": "allow", "points": 2}
      ],
      "partialCredit": "proportional",
      "skill": "the skill or topic tested"
    }
  ]
}

RULES:
- labType must be one of: config_panel, code_fix, cli_steps.
- schema[].fieldType must be one of: text, number, boolean, select, code, cli.
- editable:true fields are what the candidate can change; editable:false fields are read-only context.
- initialState maps field ids to their starting values (what the candidate sees on load).
- assertions test the candidate's final submitted state. operator is one of: eq, contains, regex, not_eq.
- partialCredit: "proportional" or "all_or_nothing".
- Every exercise must be objectively verifiable with professional domain knowledge.`;

  const collect = async (): Promise<import("@workspace/db").QuizQuestion[]> => {
    try {
      const out = await runProviderText(cred, sys, user, {
        json: true,
        maxTokens: 3000,
      });
      const parsed = tryParseJson<{ items?: unknown }>(out);
      const arr =
        parsed && Array.isArray(parsed.items) ? parsed.items : null;
      if (!arr) return [];
      const items: import("@workspace/db").QuizQuestion[] = [];
      for (const raw of arr) {
        const item = parseStatefulLabItem(raw, fallbackSkill);
        if (item) items.push(item);
        if (items.length >= count) break;
      }
      return items;
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "aiGenerateStatefulLabItems attempt failed",
      );
      return [];
    }
  };

  let items = await collect();
  if (items.length < count) {
    const more = await collect();
    const seen = new Set(items.map((q) => q.question.toLowerCase()));
    for (const m of more) {
      if (items.length >= count) break;
      if (seen.has(m.question.toLowerCase())) continue;
      seen.add(m.question.toLowerCase());
      items.push(m);
    }
  }
  return items.length > 0 ? items.slice(0, count) : null;
}

/**
 * Produce a short reviewer-facing summary of a completed assessment, grounded in
 * the real quiz score and per-skill breakdown. Returns null when there is no AI
 * credential or the model returned nothing, so the caller can fall back to the
 * deterministic summary in mockAI.ts.
 */
export async function aiSummarizeAssessment(
  businessId: number | null,
  input: {
    candidateName: string;
    jobTitle?: string | null;
    quizEnabled: boolean;
    quizScore: number | null;
    passScore: number;
    strongSkills: string[];
    weakSkills: string[];
    videoCount: number;
    videoEvaluations?: Array<{
      question: string;
      transcript: string | null;
      score: number | null;
      comment: string | null;
    }>;
  },
): Promise<string | null> {
  if (businessId == null) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const facts = JSON.stringify({
      candidate: input.candidateName,
      role: input.jobTitle ?? null,
      quizEnabled: input.quizEnabled,
      quizScorePercent: input.quizScore,
      passScorePercent: input.passScore,
      strongSkills: input.strongSkills,
      weakSkills: input.weakSkills,
      videoResponses: input.videoCount,
      videoAnswers: (input.videoEvaluations ?? []).map((v) => ({
        question: v.question,
        spokenAnswer: v.transcript,
        aiScoreOutOf5: v.score,
        aiComment: v.comment,
      })),
    });
    const sys =
      "You write concise, factual hiring-screening summaries for recruiters. Use ONLY the facts provided — never invent details. When video answers are present, reflect their quality. Respond with valid JSON only, no markdown.";
    const user = `Summarize this candidate's assessment result in 2-4 sentences for a recruiter. Base it strictly on these facts:\n\n${facts}\n\nReturn strict JSON: { "summary": "..." }`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 500 });
    const parsed = tryParseJson<{ summary?: string }>(out);
    const summary = parsed?.summary?.trim();
    return summary && summary.length > 0 ? summary : null;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiSummarizeAssessment failed; falling back to mock",
    );
    return null;
  }
}

/**
 * Generate a marketplace talent-pool blurb for a qualified candidate: a short,
 * anonymized teaser `headline` (no PII) plus a fuller `summary` for staff.
 * Returns null when there is no AI credential or the model returned nothing, so
 * the caller can fall back to the deterministic generator in mockAI.ts.
 */
export async function aiSuggestIndustrySkills(
  businessId: number | null,
  input: { industryName: string; existingSkills: string[] },
): Promise<string[] | null> {
  if (businessId == null) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const sys = "You are a recruitment taxonomy expert. Respond with valid JSON only, no markdown.";
    const existing =
      input.existingSkills.length > 0
        ? `\nAlready included (do not repeat): ${input.existingSkills.join(", ")}`
        : "";
    const user = `Suggest 6-8 relevant professional skills for the "${input.industryName}" industry.${existing}\n\nReturn JSON with this exact shape:\n{"skills": ["skill1", "skill2", ...]}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 300 });
    const parsed = tryParseJson<{ skills?: unknown }>(out);
    if (!Array.isArray(parsed?.skills)) return null;
    return (parsed.skills as unknown[])
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .filter((s) => !input.existingSkills.some((e) => e.toLowerCase() === s.toLowerCase().trim()))
      .slice(0, 8);
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "aiSuggestIndustrySkills failed");
    return null;
  }
}

export async function aiSummarizeMarketplaceProfile(
  businessId: number | null,
  input: {
    roleTitle: string;
    seniority: string;
    yearsExperience: number;
    skills: string[];
    industry: string;
    englishProficiency: string;
    timeZone: string;
    workingHoursOverlap: string;
    engagementModel: string;
    availability: string;
  },
): Promise<{ headline: string; summary: string } | null> {
  if (businessId == null) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const facts = JSON.stringify(input);
    const sys =
      "You write marketing blurbs for an offshore staffing marketplace. The headline must be ANONYMIZED — no names, employers, or personal identifiers, only role/skills/experience. Use ONLY the facts provided; never invent details. Respond with valid JSON only, no markdown.";
    const user = `Write a marketplace listing for this vetted offshore candidate based strictly on these facts:\n\n${facts}\n\nReturn strict JSON:\n{\n  "headline": "<=12 word anonymized one-liner (e.g. 'Senior React engineer, 8 yrs, 4h US overlap')",\n  "summary": "2-3 sentence staff-facing summary of strengths and fit"\n}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 400 });
    const parsed = tryParseJson<{ headline?: string; summary?: string }>(out);
    const headline = parsed?.headline?.trim();
    const summary = parsed?.summary?.trim();
    if (!headline && !summary) return null;
    return { headline: headline ?? "", summary: summary ?? "" };
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiSummarizeMarketplaceProfile failed; falling back to mock",
    );
    return null;
  }
}

/**
 * Transcribe a recorded video/audio answer to text using the business's OpenAI
 * credential (the only provider with an audio transcription API here). Returns
 * null when there is no usable OpenAI credential or transcription fails, so the
 * caller can degrade gracefully (no transcript → no content-based evaluation).
 */
export async function aiTranscribeVideoAnswer(
  businessId: number | null,
  input: { buffer: Buffer; fileName: string; mimeType: string },
): Promise<string | null> {
  if (businessId == null) return null;
  const cred = await getActiveCredential(businessId);
  if (!cred || cred.provider !== "openai") return null;
  try {
    const apiKey = decryptSecret(cred.encryptedApiKey);
    const form = new FormData();
    const blob = new Blob([new Uint8Array(input.buffer)], {
      type: input.mimeType || "video/webm",
    });
    form.append("file", blob, input.fileName || "answer.webm");
    form.append("model", "gpt-4o-mini-transcribe");
    // Bound provider latency so a slow/hung transcription never blocks the
    // candidate's video upload response. On timeout we fail open (null transcript).
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    let res: Response;
    try {
      res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OpenAI transcription ${res.status}: ${t.slice(0, 200)}`);
    }
    const data = (await res.json()) as { text?: string };
    const text = data.text?.trim();
    return text && text.length > 0 ? text : null;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiTranscribeVideoAnswer failed; no transcript available",
    );
    return null;
  }
}

export type VideoAnswerEvaluation = {
  questionIndex: number;
  score: number; // 0-5
  comment: string;
};

/**
 * Evaluate transcribed video answers against their questions, producing a 0-5
 * score and a one-line reviewer comment per answer. Returns null when there is
 * no AI credential or the model returned nothing, so the caller can fall back to
 * the deterministic evaluator in mockAI.ts.
 */
export async function aiEvaluateVideoResponses(
  businessId: number | null,
  input: {
    jobTitle?: string | null;
    responses: Array<{ questionIndex: number; question: string; transcript: string | null }>;
  },
): Promise<VideoAnswerEvaluation[] | null> {
  if (businessId == null) return null;
  if (input.responses.length === 0) return [];
  const cred = await getActiveCredential(businessId);
  if (!cred) return null;
  try {
    const facts = JSON.stringify({
      role: input.jobTitle ?? null,
      answers: input.responses.map((r) => ({
        questionIndex: r.questionIndex,
        question: r.question,
        spokenAnswer: r.transcript ?? "(no transcript available)",
      })),
    });
    const sys =
      "You evaluate a candidate's spoken video interview answers for a recruiter. Score each answer 0-5 on relevance, clarity, and depth against its question, using ONLY the provided transcript. If a transcript is missing, score 0 and say so. Respond with valid JSON only, no markdown.";
    const user = `Evaluate these video answers and return strict JSON with this exact shape:\n{\n  "evaluations": [\n    { "questionIndex": <number>, "score": <0-5 integer>, "comment": "one concise sentence" }\n  ]\n}\n\nFacts:\n${facts}`;
    const out = await runProviderText(cred, sys, user, { json: true, maxTokens: 800 });
    const parsed = tryParseJson<{ evaluations?: unknown }>(out);
    const arr = parsed && Array.isArray(parsed.evaluations) ? parsed.evaluations : null;
    if (!arr) return null;
    const evaluations: VideoAnswerEvaluation[] = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      const questionIndex = Number(r.questionIndex);
      let score = Number(r.score);
      const comment = typeof r.comment === "string" ? r.comment.trim() : "";
      if (!Number.isInteger(questionIndex) || questionIndex < 0) continue;
      if (!Number.isFinite(score)) score = 0;
      score = Math.max(0, Math.min(5, Math.round(score)));
      evaluations.push({ questionIndex, score, comment: comment || "No comment." });
    }
    return evaluations.length > 0 ? evaluations : null;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId },
      "aiEvaluateVideoResponses failed; falling back to mock",
    );
    return null;
  }
}

import { createHash } from "node:crypto";
import {
  db,
  businessAiCredentialsTable,
  candidateEmbeddingsTable,
  EMBEDDING_DIM,
  type Candidate,
  type EmbeddingSection,
} from "@workspace/db";
import { and, eq, ne, sql } from "drizzle-orm";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";
import {
  LOCAL_EMBEDDING_MODEL,
  isLocalEmbedderUnavailable,
  localEmbed,
} from "./localEmbedder";

export const OPENAI_EMBEDDING_MODEL = "text-embedding-3-small";
export const FALLBACK_EMBEDDING_MODEL = "fallback-hash-v1";
export { LOCAL_EMBEDDING_MODEL };

const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";

async function getOpenAiKey(businessId: number): Promise<string | null> {
  const rows = await db
    .select()
    .from(businessAiCredentialsTable)
    .where(
      and(
        eq(businessAiCredentialsTable.businessId, businessId),
        eq(businessAiCredentialsTable.provider, "openai"),
        eq(businessAiCredentialsTable.isActive, true),
      ),
    );
  if (rows.length === 0) return null;
  try {
    return decryptSecret(rows[0].encryptedApiKey);
  } catch {
    return null;
  }
}

async function callOpenAiEmbedding(
  apiKey: string,
  text: string,
): Promise<number[]> {
  const res = await fetch(OPENAI_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_EMBEDDING_MODEL,
      input: text.slice(0, 8000),
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `OpenAI embeddings ${res.status}: ${body.slice(0, 200)}`,
    );
  }
  const data = (await res.json()) as {
    data?: Array<{ embedding?: number[] }>;
  };
  const vec = data.data?.[0]?.embedding;
  if (!vec || vec.length !== EMBEDDING_DIM) {
    throw new Error(
      `OpenAI returned unexpected embedding length: ${vec?.length}`,
    );
  }
  return vec;
}

// Deterministic hash-based fallback. Stable 1536-dim normalized vector;
// keyword overlap → vector overlap. Last-resort only.
function fallbackEmbedding(text: string): number[] {
  const vec = new Float32Array(EMBEDDING_DIM);
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length > 1);
  if (tokens.length === 0) {
    vec[0] = 1;
    return Array.from(vec);
  }
  for (const tok of tokens) {
    const h = createHash("sha256").update(tok).digest();
    // Use 4 different positions per token for richer signal.
    for (let k = 0; k < 4; k++) {
      const idx = h.readUInt32BE(k * 4) % EMBEDDING_DIM;
      const sign = h[16 + k] & 1 ? 1 : -1;
      vec[idx] += sign;
    }
  }
  // L2 normalize so cosine == dot product
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm;
  return Array.from(vec);
}

export type EmbeddingResult = {
  vector: number[];
  model: string;
};

export async function embedText(
  businessId: number,
  text: string,
): Promise<EmbeddingResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { vector: fallbackEmbedding(""), model: FALLBACK_EMBEDDING_MODEL };
  }
  const key = await getOpenAiKey(businessId);
  if (key) {
    try {
      const vec = await callOpenAiEmbedding(key, trimmed);
      return { vector: vec, model: OPENAI_EMBEDDING_MODEL };
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "OpenAI embedding failed; trying local transformer fallback",
      );
    }
  }
  if (!isLocalEmbedderUnavailable()) {
    try {
      const vec = await localEmbed(trimmed);
      return { vector: vec, model: LOCAL_EMBEDDING_MODEL };
    } catch (err) {
      logger.warn(
        { err: String(err), businessId },
        "Local transformer embedder failed; falling back to deterministic hash",
      );
    }
  }
  return { vector: fallbackEmbedding(trimmed), model: FALLBACK_EMBEDDING_MODEL };
}

export type CandidateSectionContent = {
  section: EmbeddingSection;
  content: string;
};

export function buildCandidateSections(
  candidate: Candidate,
): CandidateSectionContent[] {
  const sections: CandidateSectionContent[] = [];
  const parsed = candidate.parsedResume;

  // Summary section: name + headline + location + raw resume top.
  const summaryParts: string[] = [];
  summaryParts.push(candidate.name);
  if (candidate.currentTitle) summaryParts.push(candidate.currentTitle);
  if (candidate.currentCompany) summaryParts.push(`at ${candidate.currentCompany}`);
  if (candidate.location) summaryParts.push(`in ${candidate.location}`);
  if (candidate.yearsOfExperience) {
    summaryParts.push(`${candidate.yearsOfExperience} years of experience`);
  }
  if (candidate.resumeText) {
    summaryParts.push(candidate.resumeText.slice(0, 1000));
  }
  const summary = summaryParts.filter(Boolean).join(". ");
  if (summary.trim()) {
    sections.push({ section: "summary", content: summary });
  }

  // Skills section
  if (parsed?.skills && parsed.skills.length > 0) {
    sections.push({
      section: "skills",
      content: `Skills: ${parsed.skills.join(", ")}`,
    });
  }

  // Work history
  if (parsed?.workHistory && parsed.workHistory.length > 0) {
    const lines = parsed.workHistory
      .map((w) => {
        const end = w.endYear ?? "present";
        return `${w.title} at ${w.company} (${w.startYear}–${end})`;
      })
      .join(". ");
    sections.push({ section: "work_history", content: lines });
  }

  // Education
  if (parsed?.education && parsed.education.length > 0) {
    const lines = parsed.education
      .map((e) => `${e.degree}, ${e.institution} (${e.year})`)
      .join(". ");
    sections.push({ section: "education", content: lines });
  }

  return sections;
}

/**
 * Generates and persists embeddings for every section of a candidate.
 * Replaces any existing rows for that candidate. Safe to re-run.
 */
export async function embedAndStoreCandidate(
  candidate: Candidate,
): Promise<{ stored: number; model: string }> {
  const sections = buildCandidateSections(candidate);
  if (sections.length === 0) {
    return { stored: 0, model: FALLBACK_EMBEDDING_MODEL };
  }

  const rows: Array<{
    businessId: number;
    candidateId: number;
    section: EmbeddingSection;
    content: string;
    embedding: number[];
    embeddingModel: string;
  }> = [];

  let lastModel = FALLBACK_EMBEDDING_MODEL;
  for (const s of sections) {
    const result = await embedText(candidate.businessId, s.content);
    lastModel = result.model;
    rows.push({
      businessId: candidate.businessId,
      candidateId: candidate.id,
      section: s.section,
      content: s.content,
      embedding: result.vector,
      embeddingModel: result.model,
    });
  }

  // Refuse to persist if sections drifted across embedding spaces; retry
  // queue will re-embed under whichever model is currently stable.
  const distinctModels = new Set(rows.map((r) => r.embeddingModel));
  if (distinctModels.size > 1) {
    throw new Error(
      `mixed embedding models within candidate ${candidate.id}: ${[...distinctModels].join(", ")}`,
    );
  }

  // Shadow-write: upsert new rows first, then delete stale-model rows.
  // Avoids a window where the candidate has zero embeddings if a failure
  // happens mid-replacement. Unique index on
  // (business_id, candidate_id, section, embedding_model) makes the upsert
  // safe for re-runs under the same model.
  if (rows.length > 0) {
    await db
      .insert(candidateEmbeddingsTable)
      .values(rows)
      .onConflictDoUpdate({
        target: [
          candidateEmbeddingsTable.businessId,
          candidateEmbeddingsTable.candidateId,
          candidateEmbeddingsTable.section,
          candidateEmbeddingsTable.embeddingModel,
        ],
        set: {
          content: sql`excluded.content`,
          embedding: sql`excluded.embedding`,
        },
      });
    await db
      .delete(candidateEmbeddingsTable)
      .where(
        and(
          eq(candidateEmbeddingsTable.candidateId, candidate.id),
          eq(candidateEmbeddingsTable.businessId, candidate.businessId),
          ne(candidateEmbeddingsTable.embeddingModel, lastModel),
        ),
      );
  }

  return { stored: rows.length, model: lastModel };
}

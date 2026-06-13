import { db, candidateFilesTable } from "@workspace/db";
import { sql, eq, and, inArray } from "drizzle-orm";
import { embedText } from "./embeddings";

export type CandidateSearchFilters = {
  yoeMin?: number | null;
  yoeMax?: number | null;
  location?: string | null;
  source?: string | null;
};

export type SearchedCandidate = {
  candidate: {
    id: number;
    name: string;
    email: string;
    phone: string;
    currentTitle: string | null;
    currentCompany: string | null;
    location: string | null;
    source: string;
    avatarUrl: string | null;
    resumeFileName: string | null;
    primaryResumeFile: ReturnType<typeof serializePrimaryFile>;
  };
  score: number;
  yearsOfExperience: number;
  matchedSections: Array<{ section: string; snippet: string; score: number }>;
};

export type CandidateSearchResult = {
  query: string;
  model: string;
  results: SearchedCandidate[];
};

function vectorLiteral(vec: number[]): string {
  return "[" + vec.join(",") + "]";
}

function snippet(content: string, max = 220): string {
  const trimmed = content.trim().replace(/\s+/g, " ");
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max - 1) + "…";
}

function titleMatchesQuery(
  title: string | null,
  query: string,
): { exact: boolean; partial: boolean } {
  if (!title) return { exact: false, partial: false };
  const t = title.toLowerCase();
  const q = query.toLowerCase().trim();
  if (t.includes(q)) return { exact: true, partial: true };
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  if (words.length === 0) return { exact: false, partial: false };
  const matched = words.filter((w) => t.includes(w));
  return { exact: false, partial: matched.length / words.length >= 0.6 };
}

function calibrateMatchScore(
  cosine: number,
  tm: { exact: boolean; partial: boolean },
  inLex: boolean,
): number {
  const base = Math.max(20, Math.min(78, Math.round(((cosine - 0.3) / 0.4) * 38 + 40)));
  const titleBonus = tm.exact ? 20 : tm.partial ? 12 : 0;
  const lexBonus = inLex && !tm.exact && !tm.partial ? 8 : 0;
  return Math.min(98, base + titleBonus + lexBonus);
}

async function getPrimaryFileMap(
  businessId: number,
  candidateIds: number[],
): Promise<Map<number, typeof candidateFilesTable.$inferSelect>> {
  if (candidateIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(candidateFilesTable)
    .where(
      and(
        inArray(candidateFilesTable.candidateId, candidateIds),
        eq(candidateFilesTable.businessId, businessId),
        eq(candidateFilesTable.isPrimary, true),
      ),
    );
  return new Map(rows.map((r) => [r.candidateId, r]));
}

function serializePrimaryFile(f: typeof candidateFilesTable.$inferSelect | undefined) {
  if (!f) return null;
  return {
    id: f.id,
    candidateId: f.candidateId,
    objectKey: f.objectKey,
    originalName: f.originalName,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
    storageProvider: f.storageProvider,
    uploadStatus: f.uploadStatus as "pending" | "uploaded" | "failed",
    isPrimary: f.isPrimary,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

/**
 * Run hybrid (vector + lexical) candidate search for a business.
 * Reused by /api/candidates/search and the Dashboard chat agent.
 */
export async function runCandidateSearch(input: {
  businessId: number;
  query: string;
  limit?: number;
  filters?: CandidateSearchFilters;
}): Promise<CandidateSearchResult> {
  const { businessId } = input;
  const limit = Math.min(50, Math.max(1, input.limit ?? 25));
  const trimmedQuery = input.query.trim();

  if (!trimmedQuery) {
    return { query: input.query, model: "none", results: [] };
  }

  const { vector: queryVec, model } = await embedText(businessId, trimmedQuery);
  const qLit = vectorLiteral(queryVec);

  const conditions = [
    sql`ce.business_id = ${businessId}`,
    sql`c.business_id = ${businessId}`,
    sql`ce.embedding_model = ${model}`,
  ];
  const filters = input.filters;
  if (filters) {
    if (filters.yoeMin != null) conditions.push(sql`c.years_of_experience >= ${filters.yoeMin}`);
    if (filters.yoeMax != null) conditions.push(sql`c.years_of_experience <= ${filters.yoeMax}`);
    if (filters.location && filters.location.trim()) {
      conditions.push(sql`c.location ILIKE ${"%" + filters.location.trim() + "%"}`);
    }
    if (filters.source && filters.source.trim()) {
      conditions.push(sql`c.source = ${filters.source.trim()}`);
    }
  }
  const whereClause = sql.join(conditions, sql` AND `);

  const ftsConditions = [sql`c.business_id = ${businessId}`];
  if (filters) {
    if (filters.yoeMin != null) ftsConditions.push(sql`c.years_of_experience >= ${filters.yoeMin}`);
    if (filters.yoeMax != null) ftsConditions.push(sql`c.years_of_experience <= ${filters.yoeMax}`);
    if (filters.location && filters.location.trim())
      ftsConditions.push(sql`c.location ILIKE ${"%" + filters.location.trim() + "%"}`);
    if (filters.source && filters.source.trim())
      ftsConditions.push(sql`c.source = ${filters.source.trim()}`);
  }
  const ftsWhereClause = sql.join(ftsConditions, sql` AND `);

  type SearchRow = {
    candidate_id: number;
    section: string;
    content: string;
    score: number;
    c_name: string;
    c_email: string;
    c_phone: string;
    c_current_title: string | null;
    c_current_company: string | null;
    c_location: string | null;
    c_source: string;
    c_avatar_url: string | null;
    c_resume_file_name: string | null;
    c_years_of_experience: number;
  };
  type FtsRow = { candidate_id: number };

  const [sectionRows, ftsRows] = await Promise.all([
    db.execute<SearchRow>(
      sql`
        SELECT ce.candidate_id, ce.section, ce.content,
               1 - (ce.embedding <=> ${qLit}::vector) AS score,
               c.name AS c_name, c.email AS c_email, c.phone AS c_phone,
               c.current_title AS c_current_title,
               c.current_company AS c_current_company,
               c.location AS c_location, c.source AS c_source,
               c.avatar_url AS c_avatar_url,
               c.resume_file_name AS c_resume_file_name,
               c.years_of_experience AS c_years_of_experience
        FROM candidate_embeddings ce
        JOIN candidates c ON c.id = ce.candidate_id
        WHERE ${whereClause}
        ORDER BY ce.embedding <=> ${qLit}::vector
        LIMIT ${limit * 4}
      `,
    ),
    db.execute<FtsRow>(
      sql`
        SELECT c.id AS candidate_id
        FROM candidates c
        WHERE ${ftsWhereClause}
          AND to_tsvector('english',
                coalesce(c.name, '') || ' ' ||
                coalesce(c.current_title, '') || ' ' ||
                coalesce(c.current_company, '') || ' ' ||
                coalesce(c.location, '')
              ) @@ plainto_tsquery('english', ${trimmedQuery})
        ORDER BY ts_rank_cd(
          to_tsvector('english',
            coalesce(c.name, '') || ' ' ||
            coalesce(c.current_title, '') || ' ' ||
            coalesce(c.current_company, '') || ' ' ||
            coalesce(c.location, '')
          ),
          plainto_tsquery('english', ${trimmedQuery})
        ) DESC
        LIMIT ${limit * 4}
      `,
    ),
  ]);

  const lexRankMap = new Map<number, number>();
  ftsRows.rows.forEach((r, i) => lexRankMap.set(Number(r.candidate_id), i + 1));

  type Agg = {
    candidate: SearchedCandidate["candidate"];
    yearsOfExperience: number;
    sections: Array<{ section: string; content: string; score: number }>;
  };

  const perCandidate = new Map<number, Agg>();
  for (const r of sectionRows.rows) {
    const score = Number(r.score);
    const cid = Number(r.candidate_id);
    const cur =
      perCandidate.get(cid) ??
      ({
        candidate: {
          id: cid,
          name: r.c_name,
          email: r.c_email,
          phone: r.c_phone,
          currentTitle: r.c_current_title,
          currentCompany: r.c_current_company,
          location: r.c_location,
          source: r.c_source,
          avatarUrl: r.c_avatar_url,
          resumeFileName: r.c_resume_file_name,
          primaryResumeFile: null,
        },
        yearsOfExperience: Number(r.c_years_of_experience),
        sections: [],
      } satisfies Agg);
    cur.sections.push({ section: r.section, content: r.content, score });
    perCandidate.set(cid, cur);
  }

  const candidateIds = Array.from(perCandidate.keys());
  const fileMap = await getPrimaryFileMap(businessId, candidateIds);

  const RRF_K = 60;
  const vecRankMap = new Map<number, number>();
  Array.from(perCandidate.entries())
    .map(([id, agg]) => ({ id, maxScore: Math.max(...agg.sections.map((s) => s.score)) }))
    .sort((a, b) => b.maxScore - a.maxScore)
    .forEach(({ id }, i) => vecRankMap.set(id, i + 1));

  const results = Array.from(perCandidate.values())
    .map((agg) => {
      const sorted = [...agg.sections].sort((a, b) => b.score - a.score);
      const max = sorted[0].score;
      const mean = sorted.reduce((s, x) => s + x.score, 0) / sorted.length;
      const rawCosine = max * 0.7 + mean * 0.3;

      const vecRank = vecRankMap.get(agg.candidate.id) ?? 999;
      const lexRank = lexRankMap.get(agg.candidate.id) ?? null;
      const rrfScore =
        1 / (RRF_K + vecRank) + (lexRank !== null ? 1 / (RRF_K + lexRank) : 0);

      const tm = titleMatchesQuery(agg.candidate.currentTitle, trimmedQuery);
      const displayPct = calibrateMatchScore(rawCosine, tm, lexRank !== null);

      return {
        candidate: {
          ...agg.candidate,
          primaryResumeFile: serializePrimaryFile(fileMap.get(agg.candidate.id)),
        },
        score: Number((displayPct / 100).toFixed(4)),
        rrfScore,
        displayPct,
        yearsOfExperience: agg.yearsOfExperience,
        matchedSections: sorted.slice(0, 3).map((s) => ({
          section: s.section,
          snippet: snippet(s.content),
          score: Number(s.score.toFixed(4)),
        })),
      };
    })
    .sort((a, b) => b.displayPct - a.displayPct || b.rrfScore - a.rrfScore)
    .slice(0, limit)
    .map(({ rrfScore: _rrf, displayPct: _dp, ...rest }) => rest);

  return { query: input.query, model, results };
}

import { Router, type IRouter } from "express";
import {
  db,
  jobsTable,
  applicationsTable,
  candidatesTable,
  candidateFilesTable,
  distributionsTable,
  activityTable,
  jobPoolMatchesTable,
} from "@workspace/db";
import { eq, sql, desc, inArray, and } from "drizzle-orm";
import { embedText } from "../lib/embeddings";
import {
  ListJobsResponse,
  ListJobsQueryParams,
  CreateJobBody,
  GetJobResponse,
  UpdateJobBody,
  UpdateJobResponse,
  PublishJobBody,
  PublishJobResponse,
  CloseJobResponse,
  ReopenJobResponse,
  GenerateJobDescriptionBody,
  GenerateJobDescriptionResponse,
  GetJobDistributionsResponse,
  ListJobCandidatesResponse,
} from "@workspace/api-zod";

import { asyncHandler } from "../lib/asyncHandler";
import { generateJobDescription, computeMatchScore } from "../lib/mockAI";
import { llmRerank, type LlmCandidateInput, type LlmJobInput } from "../lib/llmReranker";
import { aiGenerateJobDescription } from "../lib/aiClient";
import { logger } from "../lib/logger";

const DEFAULT_PUBLISH_PLATFORMS = [
  "LinkedIn",
  "Indeed",
  "Naukri",
  "Career Page",
] as const;

function externalUrlFor(platform: string, jobId: number) {
  return `https://${platform.toLowerCase().replace(/\s/g, "")}.com/jobs/${jobId}`;
}

const router: IRouter = Router();

function shareableLinkFor(title: string, id: number) {
  return `https://careers.mycpe.one/${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}-${id}`;
}

function jobScope(req: import("express").Request) {
  return req.user!.businessId!;
}

router.get(
  "/jobs",
  asyncHandler(async (req, res) => {
    const params = ListJobsQueryParams.parse(req.query);
    const businessId = jobScope(req);
    const allJobs = params.status
      ? await db
          .select()
          .from(jobsTable)
          .where(and(eq(jobsTable.businessId, businessId), eq(jobsTable.status, params.status)))
          .orderBy(desc(jobsTable.createdAt))
      : await db
          .select()
          .from(jobsTable)
          .where(eq(jobsTable.businessId, businessId))
          .orderBy(desc(jobsTable.createdAt));

    const counts = await db
      .select({
        jobId: applicationsTable.jobId,
        count: sql<number>`count(*)::int`,
      })
      .from(applicationsTable)
      .where(eq(applicationsTable.businessId, businessId))
      .groupBy(applicationsTable.jobId);
    const countMap = new Map(counts.map((c) => [c.jobId, c.count]));

    const data = ListJobsResponse.parse(
      allJobs.map((j) => ({
        id: j.id,
        title: j.title,
        department: j.department,
        location: j.location,
        employmentType: j.employmentType,
        experienceMin: j.experienceMin,
        experienceMax: j.experienceMax,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        description: j.description,
        skills: j.skills,
        industry: j.industry,
        status: j.status,
        shareableLink: j.shareableLink,
        publishedAt: j.publishedAt?.toISOString() ?? null,
        candidateCount: countMap.get(j.id) ?? 0,
      })),
    );
    res.json(data);
  }),
);

router.post(
  "/jobs",
  asyncHandler(async (req, res) => {
    const body = CreateJobBody.parse(req.body);
    const businessId = jobScope(req);
    const [job] = await db
      .insert(jobsTable)
      .values({
        businessId,
        title: body.title,
        department: body.department,
        location: body.location,
        employmentType: body.employmentType,
        experienceMin: body.experienceMin,
        experienceMax: body.experienceMax,
        salaryMin: body.salaryMin ?? null,
        salaryMax: body.salaryMax ?? null,
        description: body.description,
        skills: body.skills,
        industry: body.industry ?? null,
        status: "draft",
      })
      .returning();
    await db.insert(activityTable).values({
      businessId,
      type: "job_created",
      actor: req.user!.name,
      message: `Created job: ${job.title}`,
      relatedJobId: job.id,
    });
    const data = GetJobResponse.parse({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      description: job.description,
      skills: job.skills,
      industry: job.industry,
      status: job.status,
      shareableLink: job.shareableLink,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      candidateCount: 0,
    });
    res.status(201).json(data);
  }),
);

router.post(
  "/jobs/generate-jd",
  asyncHandler(async (req, res) => {
    const body = GenerateJobDescriptionBody.parse(req.body);
    const businessId = req.user?.businessId ?? null;
    const ai = await aiGenerateJobDescription(businessId, {
      title: body.title,
      seniority: body.seniority,
      skills: body.skills,
    });
    if (ai) {
      const data = GenerateJobDescriptionResponse.parse({
        description: ai.description,
        skills: ai.skills,
        experienceMin: ai.experienceMin,
        experienceMax: ai.experienceMax,
        source: "ai",
      });
      res.json(data);
      return;
    }
    const description = generateJobDescription({
      title: body.title,
      seniority: body.seniority,
      skills: body.skills,
    });
    const data = GenerateJobDescriptionResponse.parse({
      description,
      skills: body.skills,
      experienceMin: 3,
      experienceMax: 7,
      source: "mock",
    });
    res.json(data);
  }),
);

router.get(
  "/jobs/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)));
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const data = GetJobResponse.parse({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      description: job.description,
      skills: job.skills,
      industry: job.industry,
      status: job.status,
      shareableLink: job.shareableLink,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      candidateCount: count,
    });
    res.json(data);
  }),
);

router.patch(
  "/jobs/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const body = UpdateJobBody.parse(req.body);
    const [job] = await db
      .update(jobsTable)
      .set({
        title: body.title,
        department: body.department,
        location: body.location,
        employmentType: body.employmentType,
        experienceMin: body.experienceMin,
        experienceMax: body.experienceMax,
        salaryMin: body.salaryMin ?? undefined,
        salaryMax: body.salaryMax ?? undefined,
        description: body.description,
        skills: body.skills,
        industry: body.industry,
      })
      .where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)))
      .returning();
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const data = UpdateJobResponse.parse({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      description: job.description,
      skills: job.skills,
      industry: job.industry,
      status: job.status,
      shareableLink: job.shareableLink,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      candidateCount: count,
    });
    res.json(data);
  }),
);

router.delete(
  "/jobs/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId))).limit(1);
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    await db.delete(applicationsTable).where(eq(applicationsTable.jobId, id));
    await db.delete(distributionsTable).where(eq(distributionsTable.jobId, id));
    await db.delete(jobsTable).where(eq(jobsTable.id, id));
    res.status(204).end();
  }),
);

router.post(
  "/jobs/:id/publish",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [existing] = await db.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)));
    if (!existing) {
      res.status(404).json({ message: "Job not found" });
      return;
    }

    // Determine which boards to post to: from request body if provided, else legacy default set.
    const requestedPlatforms =
      req.body && Object.keys(req.body).length > 0
        ? PublishJobBody.parse(req.body).platforms
        : [...DEFAULT_PUBLISH_PLATFORMS];
    // Dedupe (preserve order)
    const platforms = Array.from(new Set(requestedPlatforms));

    const link = existing.shareableLink ?? shareableLinkFor(existing.title, id);
    const wasAlreadyPublished = existing.status === "published";
    const [job] = await db
      .update(jobsTable)
      .set({
        status: "published",
        publishedAt: existing.publishedAt ?? new Date(),
        shareableLink: link,
      })
      .where(eq(jobsTable.id, id))
      .returning();

    // Find which platforms already have a distribution row for this job; insert only the missing ones.
    // Use onConflictDoNothing on the (job_id, platform) unique index so that concurrent publish
    // calls cannot raise a unique-violation 500 — they simply no-op for the already-posted rows.
    const existingDist = await db
      .select()
      .from(distributionsTable)
      .where(eq(distributionsTable.jobId, id));
    const existingPlatformSet = new Set(existingDist.map((d) => d.platform));
    const newPlatforms = platforms.filter((p) => !existingPlatformSet.has(p));
    if (newPlatforms.length > 0) {
      await db
        .insert(distributionsTable)
        .values(
          newPlatforms.map((p) => ({
            jobId: id,
            platform: p,
            status: "posted",
            externalUrl: externalUrlFor(p, id),
            postedAt: new Date(),
          })),
        )
        .onConflictDoNothing({
          target: [distributionsTable.jobId, distributionsTable.platform],
        });
    }

    // Activity: distinguish first-time publish vs adding more boards.
    const activityMessage = wasAlreadyPublished
      ? newPlatforms.length > 0
        ? `Distributed job to ${newPlatforms.length} more board${newPlatforms.length === 1 ? "" : "s"}: ${job.title}`
        : `Re-published job: ${job.title}`
      : `Published job: ${job.title}`;
    await db.insert(activityTable).values({
      businessId,
      type: "job_published",
      actor: req.user!.name,
      message: activityMessage,
      relatedJobId: job.id,
    });
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const distributions = await db
      .select()
      .from(distributionsTable)
      .where(eq(distributionsTable.jobId, id));
    const data = PublishJobResponse.parse({
      job: {
        id: job.id,
        title: job.title,
        department: job.department,
        location: job.location,
        employmentType: job.employmentType,
        experienceMin: job.experienceMin,
        experienceMax: job.experienceMax,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        description: job.description,
        skills: job.skills,
        industry: job.industry,
        status: job.status,
        shareableLink: job.shareableLink,
        publishedAt: job.publishedAt?.toISOString() ?? null,
        candidateCount: count,
      },
      distributions: distributions.map((d) => ({
        platform: d.platform,
        status: d.status,
        externalUrl: d.externalUrl,
        postedAt: d.postedAt?.toISOString() ?? null,
      })),
    });
    res.json(data);
  }),
);

router.post(
  "/jobs/:id/close",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db
      .update(jobsTable)
      .set({ status: "closed" })
      .where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)))
      .returning();
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    await db.insert(activityTable).values({
      businessId,
      type: "job_closed",
      actor: req.user!.name,
      message: `Closed job: ${job.title}`,
      relatedJobId: job.id,
    });
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const data = CloseJobResponse.parse({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      description: job.description,
      skills: job.skills,
      industry: job.industry,
      status: job.status,
      shareableLink: job.shareableLink,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      candidateCount: count,
    });
    res.json(data);
  }),
);

router.post(
  "/jobs/:id/reopen",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db
      .update(jobsTable)
      .set({ status: "draft" })
      .where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)))
      .returning();
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    await db.insert(activityTable).values({
      businessId,
      type: "job_reopened",
      actor: req.user!.name,
      message: `Reopened job: ${job.title}`,
      relatedJobId: job.id,
    });
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const data = ReopenJobResponse.parse({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      experienceMin: job.experienceMin,
      experienceMax: job.experienceMax,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      description: job.description,
      skills: job.skills,
      industry: job.industry,
      status: job.status,
      shareableLink: job.shareableLink,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      candidateCount: count,
    });
    res.json(data);
  }),
);

router.get(
  "/jobs/:id/distributions",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId))).limit(1);
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    const rows = await db
      .select()
      .from(distributionsTable)
      .where(eq(distributionsTable.jobId, id));
    const data = GetJobDistributionsResponse.parse(
      rows.map((r) => ({
        platform: r.platform,
        status: r.status,
        externalUrl: r.externalUrl,
        postedAt: r.postedAt?.toISOString() ?? null,
      })),
    );
    res.json(data);
  }),
);

router.get(
  "/jobs/:id/candidates",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)));
    if (!job) {
      res.status(404).json({ message: "Job not found" });
      return;
    }
    const apps = await db
      .select()
      .from(applicationsTable)
      .where(eq(applicationsTable.jobId, id));
    const candidateIds = apps.map((a) => a.candidateId);
    if (candidateIds.length === 0) {
      res.json([]);
      return;
    }
    const candidates = await db
      .select()
      .from(candidatesTable)
      .where(inArray(candidatesTable.id, candidateIds));

    const primaryFiles = await db
      .select()
      .from(candidateFilesTable)
      .where(
        and(
          inArray(candidateFilesTable.candidateId, candidateIds),
          eq(candidateFilesTable.businessId, businessId),
          eq(candidateFilesTable.isPrimary, true),
        ),
      );
    const primaryFileMap = new Map(primaryFiles.map((f) => [f.candidateId, f]));

    const ranked = apps
      .map((a) => {
        const cand = candidates.find((c) => c.id === a.candidateId);
        if (!cand) return null;
        const primaryFile = primaryFileMap.get(cand.id);
        const candSkills = cand.parsedResume?.skills ?? [];
        const candSet = new Set(candSkills.map((s) => s.toLowerCase()));
        const matchedSkills = job.skills.filter((s) =>
          candSet.has(s.toLowerCase()),
        );
        const score =
          a.score ||
          computeMatchScore(
            candSkills,
            job.skills,
            cand.yearsOfExperience,
            job.experienceMin,
          );
        return {
          candidate: {
            id: cand.id,
            name: cand.name,
            email: cand.email,
            phone: cand.phone,
            currentTitle: cand.currentTitle,
            currentCompany: cand.currentCompany,
            location: cand.location,
            source: cand.source,
            avatarUrl: cand.avatarUrl,
            resumeFileName: cand.resumeFileName,
            primaryResumeFile: primaryFile
              ? {
                  id: primaryFile.id,
                  candidateId: primaryFile.candidateId,
                  objectKey: primaryFile.objectKey,
                  originalName: primaryFile.originalName,
                  mimeType: primaryFile.mimeType,
                  sizeBytes: primaryFile.sizeBytes,
                  storageProvider: primaryFile.storageProvider,
                  uploadStatus: primaryFile.uploadStatus as
                    | "pending"
                    | "uploaded"
                    | "failed",
                  isPrimary: primaryFile.isPrimary,
                  createdAt: primaryFile.createdAt.toISOString(),
                  updatedAt: primaryFile.updatedAt.toISOString(),
                }
              : null,
          },
          score,
          stage: a.stage,
          applicationId: a.id,
          matchedSkills,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.score - a.score);

    const data = ListJobCandidatesResponse.parse(ranked);
    res.json(data);
  }),
);

// ── Pool Analysis helpers ───────────────────────────────────────────────────

function poolVectorLiteral(vec: number[]): string {
  return "[" + vec.join(",") + "]";
}

function poolTitleMatchesQuery(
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

function poolCalibrateScore(
  cosine: number,
  tm: { exact: boolean; partial: boolean },
  inLex: boolean,
): number {
  const base = Math.max(20, Math.min(78, Math.round(((cosine - 0.3) / 0.4) * 38 + 40)));
  const titleBonus = tm.exact ? 20 : tm.partial ? 12 : 0;
  const lexBonus = inLex && !tm.exact && !tm.partial ? 8 : 0;
  return Math.min(98, base + titleBonus + lexBonus);
}

// ── POST /jobs/:id/scan-pool ────────────────────────────────────────────────
router.post(
  "/jobs/:id/scan-pool",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)));
    if (!job) { res.status(404).json({ message: "Job not found" }); return; }
    if (job.status === "draft") {
      res.status(400).json({ message: "Cannot scan pool for a draft job" });
      return;
    }

    const queryText = [
      job.title,
      job.skills.join(" "),
      (job.description || "").replace(/\s+/g, " ").slice(0, 400),
    ].join(" ").trim();

    const scannedAt = new Date();
    const SCAN_LIMIT = 200;

    const allCandidates = await db
      .select()
      .from(candidatesTable)
      .where(eq(candidatesTable.businessId, businessId));

    const scoreMap = new Map<number, number>();

    for (const c of allCandidates) {
      const skills = c.parsedResume?.skills ?? [];
      const score = computeMatchScore(skills, job.skills, c.yearsOfExperience, job.experienceMin);
      scoreMap.set(c.id, score);
    }

    try {
      const { vector: queryVec, model } = await embedText(businessId, queryText);
      const qLit = poolVectorLiteral(queryVec);

      type ScanRow = {
        candidate_id: number;
        section: string;
        score: number;
        c_current_title: string | null;
      };
      type FtsRow = { candidate_id: number };

      const whereClause = sql`ce.business_id = ${businessId} AND c.business_id = ${businessId} AND ce.embedding_model = ${model}`;
      const ftsWhereClause = sql`c.business_id = ${businessId}`;

      const [sectionRows, ftsRows] = await Promise.all([
        db.execute<ScanRow>(sql`
          SELECT ce.candidate_id, ce.section,
                 1 - (ce.embedding <=> ${qLit}::vector) AS score,
                 c.current_title AS c_current_title
          FROM candidate_embeddings ce
          JOIN candidates c ON c.id = ce.candidate_id
          WHERE ${whereClause}
          ORDER BY ce.embedding <=> ${qLit}::vector
          LIMIT ${SCAN_LIMIT * 4}
        `),
        db.execute<FtsRow>(sql`
          SELECT c.id AS candidate_id
          FROM candidates c
          WHERE ${ftsWhereClause}
            AND to_tsvector('english',
                  coalesce(c.name,'') || ' ' ||
                  coalesce(c.current_title,'') || ' ' ||
                  coalesce(c.current_company,'') || ' ' ||
                  coalesce(c.location,''))
                @@ plainto_tsquery('english', ${queryText})
          LIMIT ${SCAN_LIMIT * 4}
        `),
      ]);

      if (sectionRows.rows.length > 0) {
        const perCandidate = new Map<number, { sections: { score: number }[]; currentTitle: string | null }>();
        for (const r of sectionRows.rows) {
          const cid = Number(r.candidate_id);
          const cur = perCandidate.get(cid) ?? { sections: [], currentTitle: r.c_current_title };
          cur.sections.push({ score: Number(r.score) });
          perCandidate.set(cid, cur);
        }

        const lexRankMap = new Map<number, number>();
        ftsRows.rows.forEach((r, i) => lexRankMap.set(Number(r.candidate_id), i + 1));

        const vecRankMap = new Map<number, number>();
        Array.from(perCandidate.entries())
          .map(([cid, agg]) => ({ cid, maxScore: Math.max(...agg.sections.map((s) => s.score)) }))
          .sort((a, b) => b.maxScore - a.maxScore)
          .forEach(({ cid }, i) => vecRankMap.set(cid, i + 1));

        for (const [cid, agg] of perCandidate.entries()) {
          const sorted = [...agg.sections].sort((a, b) => b.score - a.score);
          const max = sorted[0].score;
          const mean = sorted.reduce((s, x) => s + x.score, 0) / sorted.length;
          const rawCosine = max * 0.7 + mean * 0.3;
          const lexRank = lexRankMap.get(cid) ?? null;
          const tm = poolTitleMatchesQuery(agg.currentTitle, queryText);
          const displayPct = poolCalibrateScore(rawCosine, tm, lexRank !== null);
          const existing = scoreMap.get(cid) ?? 0;
          scoreMap.set(cid, Math.max(existing, displayPct));
        }
      }
    } catch {
      // embeddings unavailable — skill-overlap scores already computed above
    }

    // ── Stage 2: LLM re-rank top candidates ──────────────────────────────────
    const LLM_RERANK_LIMIT = 30;
    const preSortedIds = Array.from(scoreMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, LLM_RERANK_LIMIT)
      .map(([cid]) => cid);

    const topIdSet = new Set(preSortedIds);
    const llmInputs: LlmCandidateInput[] = allCandidates
      .filter((c) => topIdSet.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        currentTitle: c.currentTitle,
        skills: c.parsedResume?.skills ?? [],
        yearsOfExperience: c.yearsOfExperience,
        workHistorySummary: (c.parsedResume?.workHistory ?? [])
          .slice(0, 4)
          .map((w) => `${w.title} at ${w.company} (${w.startYear}–${w.endYear ?? "present"})`)
          .join("; "),
      }));

    const jobInput: LlmJobInput = {
      title: job.title,
      skills: job.skills,
      experienceMin: job.experienceMin ?? null,
      description: job.description ?? null,
    };

    type LlmResultMap = Awaited<ReturnType<typeof llmRerank>>;
    let llmResultsMap: LlmResultMap = new Map();
    try {
      llmResultsMap = await llmRerank(businessId, jobInput, llmInputs);
      for (const [cid, llmResult] of llmResultsMap.entries()) {
        scoreMap.set(cid, llmResult.llmScore);
      }
    } catch (err) {
      logger.warn({ err: String(err) }, "LLM re-rank batch failed, using embedding scores");
    }

    // Re-sort after LLM score injection
    const sorted = Array.from(scoreMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, SCAN_LIMIT);

    if (sorted.length > 0) {
      await db
        .insert(jobPoolMatchesTable)
        .values(
          sorted.map(([candidateId, score]) => {
            const llm = llmResultsMap.get(candidateId);
            return {
              businessId,
              jobId: id,
              candidateId,
              matchScore: score,
              scannedAt,
              llmScore: llm?.llmScore ?? null,
              llmReasoning: llm?.llmReasoning ?? null,
              llmBreakdown: llm?.llmBreakdown ?? null,
            };
          }),
        )
        .onConflictDoUpdate({
          target: [jobPoolMatchesTable.jobId, jobPoolMatchesTable.candidateId],
          set: {
            matchScore: sql`excluded.match_score`,
            scannedAt: sql`excluded.scanned_at`,
            llmScore: sql`excluded.llm_score`,
            llmReasoning: sql`excluded.llm_reasoning`,
            llmBreakdown: sql`excluded.llm_breakdown`,
          },
        });
    }

    res.json({ scannedAt: scannedAt.toISOString(), total: sorted.length });
  }),
);

// ── GET /jobs/:id/pool-matches ──────────────────────────────────────────────
router.get(
  "/jobs/:id/pool-matches",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = jobScope(req);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const page = Math.max(1, Number(req.query.page) || 1);
    const offset = (page - 1) * limit;

    const [job] = await db
      .select({ id: jobsTable.id })
      .from(jobsTable)
      .where(and(eq(jobsTable.id, id), eq(jobsTable.businessId, businessId)));
    if (!job) { res.status(404).json({ message: "Job not found" }); return; }

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(jobPoolMatchesTable)
      .where(and(eq(jobPoolMatchesTable.jobId, id), eq(jobPoolMatchesTable.businessId, businessId)));

    const [lastScan] = await db
      .select({ lastScannedAt: sql<string | null>`max(scanned_at)::text` })
      .from(jobPoolMatchesTable)
      .where(and(eq(jobPoolMatchesTable.jobId, id), eq(jobPoolMatchesTable.businessId, businessId)));

    if (total === 0) {
      res.json({ items: [], total: 0, page, totalPages: 0, lastScannedAt: null });
      return;
    }

    const matches = await db
      .select()
      .from(jobPoolMatchesTable)
      .where(and(eq(jobPoolMatchesTable.jobId, id), eq(jobPoolMatchesTable.businessId, businessId)))
      .orderBy(desc(jobPoolMatchesTable.matchScore))
      .limit(limit)
      .offset(offset);

    const candidateIds = matches.map((m) => m.candidateId);

    const [candidates, pipeline, resumeFiles] = await Promise.all([
      db.select().from(candidatesTable).where(inArray(candidatesTable.id, candidateIds)),
      db
        .select({ candidateId: applicationsTable.candidateId })
        .from(applicationsTable)
        .where(and(eq(applicationsTable.jobId, id), inArray(applicationsTable.candidateId, candidateIds))),
      db
        .select({ candidateId: candidateFilesTable.candidateId })
        .from(candidateFilesTable)
        .where(
          and(
            inArray(candidateFilesTable.candidateId, candidateIds),
            eq(candidateFilesTable.businessId, businessId),
            eq(candidateFilesTable.isPrimary, true),
            eq(candidateFilesTable.uploadStatus, "uploaded"),
          ),
        ),
    ]);

    const candidateMap = new Map(candidates.map((c) => [c.id, c]));
    const inPipelineSet = new Set(pipeline.map((a) => a.candidateId));
    const hasResumeSet = new Set(resumeFiles.map((f) => f.candidateId));

    const items = matches.map((m) => {
      const c = candidateMap.get(m.candidateId);
      return {
        candidateId: m.candidateId,
        matchScore: m.matchScore,
        status: m.status,
        scannedAt: m.scannedAt.toISOString(),
        isInPipeline: inPipelineSet.has(m.candidateId),
        resumeAvailable: hasResumeSet.has(m.candidateId),
        name: c?.name ?? "Unknown",
        currentTitle: c?.currentTitle ?? null,
        currentCompany: c?.currentCompany ?? null,
        location: c?.location ?? null,
        yearsOfExperience: c?.yearsOfExperience ?? 0,
        skills: (c?.parsedResume?.skills ?? []).slice(0, 6),
        avatarUrl: c?.avatarUrl ?? null,
        llmScore: m.llmScore ?? null,
        llmReasoning: m.llmReasoning ?? null,
        llmBreakdown: m.llmBreakdown ?? null,
      };
    });

    res.json({
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      lastScannedAt: lastScan?.lastScannedAt ?? null,
    });
  }),
);

// ── POST /jobs/:id/pool-matches/:candidateId/shortlist ──────────────────────
router.post(
  "/jobs/:id/pool-matches/:candidateId/shortlist",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const candidateId = Number(req.params.candidateId);
    const businessId = jobScope(req);

    const [match] = await db
      .select()
      .from(jobPoolMatchesTable)
      .where(
        and(
          eq(jobPoolMatchesTable.jobId, id),
          eq(jobPoolMatchesTable.candidateId, candidateId),
          eq(jobPoolMatchesTable.businessId, businessId),
        ),
      );
    if (!match) { res.status(404).json({ message: "Match not found" }); return; }

    const newStatus = match.status === "shortlisted" ? "matched" : "shortlisted";
    await db
      .update(jobPoolMatchesTable)
      .set({ status: newStatus })
      .where(
        and(
          eq(jobPoolMatchesTable.jobId, id),
          eq(jobPoolMatchesTable.candidateId, candidateId),
          eq(jobPoolMatchesTable.businessId, businessId),
        ),
      );

    res.json({ status: newStatus });
  }),
);

// ── POST /jobs/:id/pool-matches/:candidateId/add-to-pipeline ───────────────
router.post(
  "/jobs/:id/pool-matches/:candidateId/add-to-pipeline",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const candidateId = Number(req.params.candidateId);
    const businessId = jobScope(req);

    const [existing] = await db
      .select({ id: applicationsTable.id })
      .from(applicationsTable)
      .where(and(eq(applicationsTable.jobId, id), eq(applicationsTable.candidateId, candidateId)));

    if (existing) {
      res.status(409).json({ message: "Candidate is already in the pipeline" });
      return;
    }

    const [match] = await db
      .select({ matchScore: jobPoolMatchesTable.matchScore })
      .from(jobPoolMatchesTable)
      .where(
        and(
          eq(jobPoolMatchesTable.jobId, id),
          eq(jobPoolMatchesTable.candidateId, candidateId),
          eq(jobPoolMatchesTable.businessId, businessId),
        ),
      );

    await db.insert(applicationsTable).values({
      businessId,
      candidateId,
      jobId: id,
      stage: "applied",
      score: match?.matchScore ?? 0,
    });

    const [[cand], [jobRow]] = await Promise.all([
      db.select({ name: candidatesTable.name }).from(candidatesTable).where(eq(candidatesTable.id, candidateId)),
      db.select({ title: jobsTable.title }).from(jobsTable).where(eq(jobsTable.id, id)),
    ]);

    await db.insert(activityTable).values({
      businessId,
      type: "candidate_added",
      actor: req.user!.name,
      message: `Added ${cand?.name ?? "candidate"} to pipeline for ${jobRow?.title ?? "job"} via pool scan`,
      relatedJobId: id,
      relatedCandidateId: candidateId,
    });

    res.json({ success: true });
  }),
);

export default router;

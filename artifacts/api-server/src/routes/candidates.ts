import { Router, type IRouter } from "express";
import {
  db,
  candidatesTable,
  candidateEmbeddingsTable,
  candidateFilesTable,
  applicationsTable,
  jobsTable,
  notesTable,
  callsTable,
  activityTable,
  type Candidate,
} from "@workspace/db";
import { eq, sql, desc, ilike, or, and, inArray } from "drizzle-orm";
import {
  ListCandidatesResponse,
  ListCandidatesQueryParams,
  CreateCandidateBody,
  GetCandidateResponse,
  UpdateCandidateBody,
  UpdateCandidateResponse,
  ListCandidateNotesResponse,
  CreateCandidateNoteBody,
  ListCandidateCallsResponse,
  CreateCandidateCallBody,
  SearchCandidatesBody,
  SearchCandidatesResponse,
  GetCandidateResumeResponse,
} from "@workspace/api-zod";
import multer from "multer";
import { asyncHandler } from "../lib/asyncHandler";
import { parseResume, computeMatchScore, summarizeCall } from "../lib/mockAI";
import { aiParseResume, aiSummarizeCall, aiExtractCandidateProfile } from "../lib/aiClient";
import { embedAndStoreCandidate } from "../lib/embeddings";
import { runCandidateSearch } from "../lib/candidateSearch";
import { enqueueEmbeddingRetry } from "../lib/embeddingRetry";
import { extractResumeText } from "../lib/extractResumeText";
import { logger } from "../lib/logger";
import { getR2Config, buildObjectKey, uploadResumeFile, getSignedResumeUrl, getResumeObjectStream, deleteR2Object } from "../lib/r2Storage";
import type { Readable } from "node:stream";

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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 100 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".pdf", ".docx", ".txt", ".jpg", ".jpeg", ".png"];
    const ext = "." + (file.originalname.split(".").pop() ?? "").toLowerCase();
    cb(null, allowed.includes(ext));
  },
});

function kickoffCandidateEmbedding(candidate: Candidate) {
  // Non-blocking: callers do not await. On failure, enqueue a durable
  // retry row so the background worker re-attempts later. The candidate
  // row is already created, so the upload always succeeds even if the
  // embedding model is temporarily unavailable.
  void embedAndStoreCandidate(candidate).catch((err) => {
    logger.warn(
      { err: String(err), candidateId: candidate.id, businessId: candidate.businessId },
      "candidate embedding generation failed; queuing retry",
    );
    void enqueueEmbeddingRetry(candidate.businessId, candidate.id, err);
  });
}

const router: IRouter = Router();

function scope(req: import("express").Request) {
  return req.user!.businessId!;
}

router.get(
  "/candidates",
  asyncHandler(async (req, res) => {
    const params = ListCandidatesQueryParams.parse(req.query);
    const businessId = scope(req);
    const conds = [eq(candidatesTable.businessId, businessId)];
    if (params.search) {
      conds.push(
        or(
          ilike(candidatesTable.name, `%${params.search}%`),
          ilike(candidatesTable.email, `%${params.search}%`),
          ilike(candidatesTable.currentTitle, `%${params.search}%`),
          ilike(candidatesTable.currentCompany, `%${params.search}%`),
        )!,
      );
    }

    let candidates;
    if (params.jobId) {
      const apps = await db
        .select()
        .from(applicationsTable)
        .where(and(eq(applicationsTable.jobId, params.jobId), eq(applicationsTable.businessId, businessId)));
      const ids = apps.map((a) => a.candidateId);
      if (ids.length === 0) {
        res.json([]);
        return;
      }
      conds.push(inArray(candidatesTable.id, ids));
    }

    candidates = await db
      .select()
      .from(candidatesTable)
      .where(and(...conds))
      .orderBy(desc(candidatesTable.createdAt));

    const fileMap = await getPrimaryFileMap(businessId, candidates.map((c) => c.id));
    const data = ListCandidatesResponse.parse(
      candidates.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        currentTitle: c.currentTitle,
        currentCompany: c.currentCompany,
        location: c.location,
        source: c.source,
        avatarUrl: c.avatarUrl,
        resumeFileName: c.resumeFileName,
        primaryResumeFile: serializePrimaryFile(fileMap.get(c.id)),
      })),
    );
    res.json(data);
  }),
);


router.post(
  "/candidates/search",
  asyncHandler(async (req, res) => {
    const body = SearchCandidatesBody.parse(req.body);
    const businessId = scope(req);
    const result = await runCandidateSearch({
      businessId,
      query: body.query,
      limit: body.limit,
      filters: body.filters ?? undefined,
    });
    res.json(SearchCandidatesResponse.parse(result));
  }),
);


router.post(
  "/candidates",
  asyncHandler(async (req, res) => {
    const body = CreateCandidateBody.parse(req.body);
    const businessId = scope(req);
    const aiParsed = await aiParseResume(businessId, {
      resumeText: body.resumeText,
      currentTitle: body.currentTitle,
      currentCompany: body.currentCompany,
    });
    const parsed =
      aiParsed ??
      parseResume({
        resumeText: body.resumeText,
        currentTitle: body.currentTitle,
        currentCompany: body.currentCompany,
      });
    const [candidate] = await db
      .insert(candidatesTable)
      .values({
        businessId,
        name: body.name,
        email: body.email,
        phone: body.phone,
        currentTitle: body.currentTitle ?? null,
        currentCompany: body.currentCompany ?? null,
        location: body.location ?? null,
        source: body.source,
        resumeText: body.resumeText ?? null,
        resumeFileName: body.resumeFileName ?? null,
        parsedResume: parsed,
        yearsOfExperience: parsed.yearsOfExperience,
      })
      .returning();

    const applications: { application: unknown; job: unknown }[] = [];
    if (body.jobId) {
      const [job] = await db
        .select()
        .from(jobsTable)
        .where(and(eq(jobsTable.id, body.jobId), eq(jobsTable.businessId, businessId)));
      if (job) {
        const score = computeMatchScore(
          parsed.skills,
          job.skills,
          parsed.yearsOfExperience,
          job.experienceMin,
        );
        const [app] = await db
          .insert(applicationsTable)
          .values({
            businessId,
            candidateId: candidate.id,
            jobId: job.id,
            stage: "applied",
            score,
          })
          .returning();
        applications.push({
          application: {
            id: app.id,
            candidateId: app.candidateId,
            jobId: app.jobId,
            stage: app.stage,
            score: app.score,
            appliedAt: app.appliedAt.toISOString(),
            updatedAt: app.updatedAt.toISOString(),
          },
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
            candidateCount: 0,
          },
        });
        await db.insert(activityTable).values({
          businessId,
          type: "application_received",
          actor: "Career Page",
          message: `${candidate.name} applied to ${job.title}`,
          relatedJobId: job.id,
          relatedCandidateId: candidate.id,
        });
      }
    }
    await db.insert(activityTable).values({
      businessId,
      type: "candidate_added",
      actor: req.user!.name,
      message: `Added candidate: ${candidate.name}`,
      relatedCandidateId: candidate.id,
    });

    // Generate embeddings asynchronously so the create response stays fast.
    kickoffCandidateEmbedding(candidate);

    const data = GetCandidateResponse.parse({
      candidate: {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        currentTitle: candidate.currentTitle,
        currentCompany: candidate.currentCompany,
        location: candidate.location,
        source: candidate.source,
        avatarUrl: candidate.avatarUrl,
        resumeFileName: candidate.resumeFileName,
        primaryResumeFile: null,
      },
      parsedResume: parsed,
      applications,
    });
    res.status(201).json(data);
  }),
);

router.post(
  "/candidates/bulk-import",
  upload.array("files"),
  asyncHandler(async (req, res) => {
    const businessId = scope(req);
    const files = (req.files ?? []) as Express.Multer.File[];
    const jobId = req.body.jobId ? Number(req.body.jobId) : null;
    const source: string = req.body.source ?? "import";

    if (files.length === 0) {
      res.status(400).json({ message: "No files uploaded" });
      return;
    }

    let job: typeof jobsTable.$inferSelect | null = null;
    if (jobId) {
      const [j] = await db
        .select()
        .from(jobsTable)
        .where(and(eq(jobsTable.id, jobId), eq(jobsTable.businessId, businessId)));
      job = j ?? null;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    function sendEvent(type: string, data: Record<string, unknown>) {
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    }

    type BulkResult = {
      fileName: string;
      status: "created" | "duplicate" | "failed";
      candidateId?: number;
      candidateName?: string;
      usedVision?: boolean;
      error?: string;
    };

    const results: BulkResult[] = [];

    // Track emails claimed within this batch to prevent intra-batch duplicates
    // under parallel execution (files processed concurrently could both pass the
    // DB duplicate check before either has committed, causing double-inserts).
    const claimedEmails = new Set<string>();

    const CONCURRENCY = 5;
    let activeCount = 0;
    let nextIndex = 0;

    async function processFile(file: Express.Multer.File): Promise<void> {
      const fileName = file.originalname;
      try {
        sendEvent("progress", { fileName, stage: "extracting" });
        const extraction = await extractResumeText(file.buffer, fileName, businessId);
        if (!extraction.ok) {
          const r: BulkResult = { fileName, status: "failed", error: extraction.error };
          results.push(r);
          sendEvent("file", r);
          return;
        }

        const resumeText = extraction.text;

        sendEvent("progress", { fileName, stage: "parsing" });
        const [aiProfile, aiParsed] = await Promise.all([
          aiExtractCandidateProfile(businessId, resumeText),
          aiParseResume(businessId, { resumeText }),
        ]);

        const parsed =
          aiParsed ??
          parseResume({ resumeText, currentTitle: null, currentCompany: null });

        const fallbackName = fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
        const candidateName = aiProfile?.name?.trim() || fallbackName;

        const regexEmail = resumeText.match(/[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}/)?.[0]?.toLowerCase();
        const email = (aiProfile?.email?.trim() || regexEmail)?.toLowerCase() ?? null;

        const regexPhone = resumeText.match(/(\+?\d[\d\s\-().]{7,}\d)/)?.[0]?.replace(/\s+/g, " ").trim();
        const phone = aiProfile?.phone?.trim() || regexPhone || "N/A";

        if (!email) {
          const r: BulkResult = {
            fileName,
            status: "failed",
            error: "Could not extract an email address from this resume",
            usedVision: extraction.usedVision,
          };
          results.push(r);
          sendEvent("file", r);
          return;
        }

        // DB check first so existing-candidate metadata is always returned.
        const [existing] = await db
          .select({ id: candidatesTable.id, name: candidatesTable.name })
          .from(candidatesTable)
          .where(
            and(
              eq(candidatesTable.businessId, businessId),
              eq(candidatesTable.email, email),
            ),
          );

        if (existing) {
          const r: BulkResult = {
            fileName,
            status: "duplicate",
            candidateId: existing.id,
            candidateName: existing.name,
            error: "Already exists",
            usedVision: extraction.usedVision,
          };
          results.push(r);
          sendEvent("file", r);
          return;
        }

        // Claim the email after the DB check (synchronous — no await between has()
        // and add(), so Node.js single-threaded event loop guarantees atomicity).
        // Prevents two parallel workers from both passing the DB check before either
        // commits, which would otherwise cause a double-insert for same-email files.
        if (claimedEmails.has(email)) {
          const r: BulkResult = {
            fileName,
            status: "duplicate",
            error: "Already exists (duplicate in this batch)",
            usedVision: extraction.usedVision,
          };
          results.push(r);
          sendEvent("file", r);
          return;
        }
        claimedEmails.add(email);

        const [candidate] = await db
          .insert(candidatesTable)
          .values({
            businessId,
            name: candidateName,
            email,
            phone,
            currentTitle: aiProfile?.currentTitle ?? null,
            currentCompany: aiProfile?.currentCompany ?? null,
            location: aiProfile?.location ?? null,
            source,
            resumeText,
            resumeFileName: fileName,
            parsedResume: parsed,
            yearsOfExperience: parsed.yearsOfExperience,
          })
          .returning();

        if (job) {
          const score = computeMatchScore(
            parsed.skills,
            job.skills,
            parsed.yearsOfExperience,
            job.experienceMin,
          );
          await db.insert(applicationsTable).values({
            businessId,
            candidateId: candidate.id,
            jobId: job.id,
            stage: "applied",
            score,
          });
        }

        await db.insert(activityTable).values({
          businessId,
          type: "candidate_added",
          actor: req.user!.name,
          message: `Bulk imported candidate: ${candidate.name}`,
          relatedCandidateId: candidate.id,
        });

        kickoffCandidateEmbedding(candidate);

        // R2 upload — non-fatal; track status in candidate_files
        const r2Config = await getR2Config().catch(() => null);
        if (r2Config) {
          const objectKey = buildObjectKey(businessId, candidate.id, fileName);
          const mimeType = file.mimetype || "application/octet-stream";
          const [fileRow] = await db
            .insert(candidateFilesTable)
            .values({
              businessId,
              candidateId: candidate.id,
              objectKey,
              originalName: fileName,
              mimeType,
              sizeBytes: file.size,
              storageProvider: "r2",
              uploadStatus: "pending",
              isPrimary: true,
            })
            .returning();
          uploadResumeFile(r2Config, objectKey, file.buffer, mimeType)
            .then(() =>
              db
                .update(candidateFilesTable)
                .set({ uploadStatus: "uploaded", updatedAt: new Date() })
                .where(eq(candidateFilesTable.id, fileRow.id)),
            )
            .catch((err) => {
              logger.warn({ err: String(err), businessId, candidateId: candidate.id }, "r2: resume upload failed");
              db
                .update(candidateFilesTable)
                .set({ uploadStatus: "failed", updatedAt: new Date() })
                .where(eq(candidateFilesTable.id, fileRow.id))
                .catch(() => {});
            });
        }

        const r: BulkResult = {
          fileName,
          status: "created",
          candidateId: candidate.id,
          candidateName: candidate.name,
          usedVision: extraction.usedVision,
        };
        results.push(r);
        sendEvent("file", r);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.warn({ err: msg, fileName, businessId }, "bulk-import: file failed");
        const r: BulkResult = { fileName, status: "failed", error: msg };
        results.push(r);
        sendEvent("file", r);
      }
    }

    // Concurrency-limited parallel runner (5 files at a time)
    await new Promise<void>((resolve) => {
      function dispatch() {
        while (activeCount < CONCURRENCY && nextIndex < files.length) {
          const file = files[nextIndex++];
          activeCount++;
          processFile(file).finally(() => {
            activeCount--;
            if (nextIndex < files.length) {
              dispatch();
            } else if (activeCount === 0) {
              resolve();
            }
          });
        }
        if (nextIndex >= files.length && activeCount === 0) resolve();
      }
      dispatch();
    });

    sendEvent("done", { results });
    res.end();
  }),
);

router.get(
  "/candidates/:id/resume",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const modeParam = typeof req.query.mode === "string" ? req.query.mode : "view";
    const disposition: "inline" | "attachment" =
      modeParam === "download" ? "attachment" : "inline";
    const [candidate] = await db
      .select({ id: candidatesTable.id })
      .from(candidatesTable)
      .where(and(eq(candidatesTable.id, id), eq(candidatesTable.businessId, businessId)))
      .limit(1);
    if (!candidate) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }
    const [fileRow] = await db
      .select()
      .from(candidateFilesTable)
      .where(
        and(
          eq(candidateFilesTable.candidateId, id),
          eq(candidateFilesTable.businessId, businessId),
          eq(candidateFilesTable.isPrimary, true),
          eq(candidateFilesTable.uploadStatus, "uploaded"),
        ),
      )
      .limit(1);
    if (!fileRow) {
      res.status(404).json({ message: "No uploaded resume on file for this candidate" });
      return;
    }
    const r2Config = await getR2Config();
    if (!r2Config) {
      res.status(503).json({
        message:
          "Cloudflare R2 storage is not configured. Open the Database tab and save platform R2 credentials.",
      });
      return;
    }
    const expiresIn = 900;
    const url = await getSignedResumeUrl(r2Config, fileRow.objectKey, {
      expiresIn,
      disposition,
      fileName: fileRow.originalName,
      contentType: fileRow.mimeType ?? undefined,
    });
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
    res.json(GetCandidateResumeResponse.parse({ url, expiresAt, fileName: fileRow.originalName }));
  }),
);

function quoteFileName(fileName: string): string {
  return fileName.replace(/[\r\n"\\]/g, "_");
}

router.get(
  "/candidates/:id/resume/file",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const modeParam = typeof req.query.mode === "string" ? req.query.mode : "view";
    const disposition: "inline" | "attachment" =
      modeParam === "download" ? "attachment" : "inline";

    const [candidate] = await db
      .select({ id: candidatesTable.id })
      .from(candidatesTable)
      .where(and(eq(candidatesTable.id, id), eq(candidatesTable.businessId, businessId)))
      .limit(1);
    if (!candidate) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }
    const [fileRow] = await db
      .select()
      .from(candidateFilesTable)
      .where(
        and(
          eq(candidateFilesTable.candidateId, id),
          eq(candidateFilesTable.businessId, businessId),
          eq(candidateFilesTable.isPrimary, true),
          eq(candidateFilesTable.uploadStatus, "uploaded"),
        ),
      )
      .limit(1);
    if (!fileRow) {
      res.status(404).json({ message: "No uploaded resume on file for this candidate" });
      return;
    }
    const r2Config = await getR2Config();
    if (!r2Config) {
      res.status(503).json({
        message:
          "Cloudflare R2 storage is not configured. Open the Database tab and save platform R2 credentials.",
      });
      return;
    }

    let obj;
    try {
      obj = await getResumeObjectStream(r2Config, fileRow.objectKey);
    } catch (err) {
      logger.error(
        { err: err instanceof Error ? err.message : String(err), candidateId: id, businessId },
        "resume-stream: failed to fetch object from R2",
      );
      res.status(502).json({ message: "Failed to fetch resume from storage" });
      return;
    }
    if (!obj.Body) {
      res.status(502).json({ message: "Empty response from storage" });
      return;
    }

    const contentType = fileRow.mimeType || obj.ContentType || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${quoteFileName(fileRow.originalName)}"`,
    );
    if (typeof obj.ContentLength === "number") {
      res.setHeader("Content-Length", String(obj.ContentLength));
    }
    res.setHeader("Cache-Control", "private, max-age=0, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    const stream = obj.Body as Readable;
    stream.on("error", (err) => {
      logger.error(
        { err: err.message, candidateId: id, businessId },
        "resume-stream: error while streaming object",
      );
      if (!res.headersSent) {
        res.status(502).json({ message: "Storage stream error" });
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
  }),
);

router.get(
  "/candidates/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const [candidate] = await db
      .select()
      .from(candidatesTable)
      .where(and(eq(candidatesTable.id, id), eq(candidatesTable.businessId, businessId)));
    if (!candidate) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }
    const [apps, getFileMap] = await Promise.all([
      db.select().from(applicationsTable).where(eq(applicationsTable.candidateId, id)),
      getPrimaryFileMap(businessId, [id]),
    ]);
    const jobIds = apps.map((a) => a.jobId);
    const jobs = jobIds.length
      ? await db.select().from(jobsTable).where(inArray(jobsTable.id, jobIds))
      : [];

    const data = GetCandidateResponse.parse({
      candidate: {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        currentTitle: candidate.currentTitle,
        currentCompany: candidate.currentCompany,
        location: candidate.location,
        source: candidate.source,
        avatarUrl: candidate.avatarUrl,
        resumeFileName: candidate.resumeFileName,
        primaryResumeFile: serializePrimaryFile(getFileMap.get(candidate.id)),
      },
      parsedResume: candidate.parsedResume ?? {
        skills: [],
        yearsOfExperience: candidate.yearsOfExperience,
        education: [],
        workHistory: [],
      },
      applications: apps.map((a) => {
        const job = jobs.find((j) => j.id === a.jobId);
        return {
          application: {
            id: a.id,
            candidateId: a.candidateId,
            jobId: a.jobId,
            stage: a.stage,
            score: a.score,
            appliedAt: a.appliedAt.toISOString(),
            updatedAt: a.updatedAt.toISOString(),
          },
          job: job
            ? {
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
              }
            : null,
        };
      }),
    });
    res.json(data);
  }),
);

router.patch(
  "/candidates/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const body = UpdateCandidateBody.parse(req.body);
    const [candidate] = await db
      .update(candidatesTable)
      .set({
        name: body.name,
        email: body.email,
        phone: body.phone,
        currentTitle: body.currentTitle,
        currentCompany: body.currentCompany,
        location: body.location,
      })
      .where(and(eq(candidatesTable.id, id), eq(candidatesTable.businessId, businessId)))
      .returning();
    if (!candidate) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }
    // Profile fields changed — re-embed so semantic search stays in sync.
    kickoffCandidateEmbedding(candidate);
    const patchFileMap = await getPrimaryFileMap(businessId, [candidate.id]);
    const data = UpdateCandidateResponse.parse({
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
      phone: candidate.phone,
      currentTitle: candidate.currentTitle,
      currentCompany: candidate.currentCompany,
      location: candidate.location,
      source: candidate.source,
      avatarUrl: candidate.avatarUrl,
      resumeFileName: candidate.resumeFileName,
      primaryResumeFile: serializePrimaryFile(patchFileMap.get(candidate.id)),
    });
    res.json(data);
  }),
);

router.delete(
  "/candidates/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const [c] = await db.select().from(candidatesTable).where(and(eq(candidatesTable.id, id), eq(candidatesTable.businessId, businessId))).limit(1);
    if (!c) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }
    await db.delete(applicationsTable).where(eq(applicationsTable.candidateId, id));
    await db.delete(notesTable).where(eq(notesTable.candidateId, id));
    await db.delete(callsTable).where(eq(callsTable.candidateId, id));
    await db
      .delete(candidateEmbeddingsTable)
      .where(
        and(
          eq(candidateEmbeddingsTable.candidateId, id),
          eq(candidateEmbeddingsTable.businessId, businessId),
        ),
      );

    // Delete R2 objects before removing candidate_files rows
    const fileRows = await db
      .select()
      .from(candidateFilesTable)
      .where(and(eq(candidateFilesTable.candidateId, id), eq(candidateFilesTable.businessId, businessId)));
    if (fileRows.length > 0) {
      const r2Config = await getR2Config().catch(() => null);
      if (r2Config) {
        await Promise.allSettled(
          fileRows.map((f) => deleteR2Object(r2Config, f.objectKey)),
        );
      }
      await db.delete(candidateFilesTable).where(eq(candidateFilesTable.candidateId, id));
    }

    await db.delete(candidatesTable).where(eq(candidatesTable.id, id));
    res.status(204).end();
  }),
);

router.get(
  "/candidates/:id/notes",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const rows = await db
      .select()
      .from(notesTable)
      .where(and(eq(notesTable.candidateId, id), eq(notesTable.businessId, businessId)))
      .orderBy(desc(notesTable.createdAt));
    const data = ListCandidateNotesResponse.parse(
      rows.map((n) => ({
        id: n.id,
        candidateId: n.candidateId,
        author: n.author,
        body: n.body,
        createdAt: n.createdAt.toISOString(),
      })),
    );
    res.json(data);
  }),
);

router.post(
  "/candidates/:id/notes",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const body = CreateCandidateNoteBody.parse(req.body);
    const [note] = await db
      .insert(notesTable)
      .values({
        businessId,
        candidateId: id,
        author: body.author ?? req.user!.name,
        body: body.body,
      })
      .returning();
    res.status(201).json({
      id: note.id,
      candidateId: note.candidateId,
      author: note.author,
      body: note.body,
      createdAt: note.createdAt.toISOString(),
    });
  }),
);

router.get(
  "/candidates/:id/calls",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const rows = await db
      .select()
      .from(callsTable)
      .where(and(eq(callsTable.candidateId, id), eq(callsTable.businessId, businessId)))
      .orderBy(desc(callsTable.createdAt));
    const data = ListCandidateCallsResponse.parse(
      rows.map((c) => ({
        id: c.id,
        candidateId: c.candidateId,
        title: c.title,
        durationSeconds: c.durationSeconds,
        recordingUrl: c.recordingUrl,
        transcript: c.transcript,
        summary: c.summary,
        sentiment: c.sentiment,
        keyPoints: c.keyPoints,
        createdAt: c.createdAt.toISOString(),
      })),
    );
    res.json(data);
  }),
);

router.post(
  "/candidates/:id/calls",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const businessId = scope(req);
    const body = CreateCandidateCallBody.parse(req.body);
    const aiResult = await aiSummarizeCall(businessId, {
      title: body.title,
      transcript: body.transcript,
    });
    const ai = aiResult ?? summarizeCall({ title: body.title, transcript: body.transcript });
    const [call] = await db
      .insert(callsTable)
      .values({
        businessId,
        candidateId: id,
        title: body.title,
        durationSeconds: body.durationSeconds,
        recordingUrl: body.recordingUrl ?? null,
        transcript: body.transcript ?? null,
        summary: ai.summary,
        sentiment: ai.sentiment,
        keyPoints: ai.keyPoints,
      })
      .returning();
    res.status(201).json({
      id: call.id,
      candidateId: call.candidateId,
      title: call.title,
      durationSeconds: call.durationSeconds,
      recordingUrl: call.recordingUrl,
      transcript: call.transcript,
      summary: call.summary,
      sentiment: call.sentiment,
      keyPoints: call.keyPoints,
      createdAt: call.createdAt.toISOString(),
    });
  }),
);

export default router;

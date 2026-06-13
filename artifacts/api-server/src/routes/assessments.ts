import { Router, type IRouter } from "express";
import {
  db,
  assessmentsTable,
  assessmentAttemptsTable,
  assessmentProfilesTable,
  jobsTable,
  type Assessment,
} from "@workspace/db";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { CreateAssessmentBody, UpdateAssessmentBody } from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { gradeQuiz } from "../lib/assessmentLogic";
import { resolveSourceMode, normalizeQuizSource } from "../lib/questionBank";
import { getR2Config, getSignedResumeUrl } from "../lib/r2Storage";
import { logger } from "../lib/logger";

const router: IRouter = Router();

type ProfileInfo = { name: string; sourceMode: string };

function serialize(
  row: Assessment,
  jobTitle: string | null,
  attemptCount: number,
  profile: ProfileInfo | null,
) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    jobId: row.jobId,
    jobTitle,
    industry: row.industry,
    quizEnabled: row.quizEnabled,
    quizQuestionCount: row.quizQuestionCount,
    quizSource: normalizeQuizSource(row.quizSource),
    profileId: row.profileId,
    profileName: profile?.name ?? null,
    effectiveSource: resolveSourceMode(row.quizSource, profile?.sourceMode),
    videoEnabled: row.videoEnabled,
    videoQuestions: row.videoQuestions,
    passScore: row.passScore,
    isActive: row.isActive,
    attemptCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Resolve the linked profile (name + default source mode) for a set of
// assessments in one query, so each row can report its effective source.
async function loadProfiles(
  businessId: number,
  profileIds: number[],
): Promise<Map<number, ProfileInfo>> {
  const ids = Array.from(
    new Set(profileIds.filter((id): id is number => id != null)),
  );
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: assessmentProfilesTable.id,
      name: assessmentProfilesTable.name,
      sourceMode: assessmentProfilesTable.sourceMode,
    })
    .from(assessmentProfilesTable)
    .where(
      and(
        eq(assessmentProfilesTable.businessId, businessId),
        inArray(assessmentProfilesTable.id, ids),
      ),
    );
  return new Map(rows.map((r) => [r.id, { name: r.name, sourceMode: r.sourceMode }]));
}

async function validateProfile(
  businessId: number,
  profileId: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: assessmentProfilesTable.id })
    .from(assessmentProfilesTable)
    .where(
      and(
        eq(assessmentProfilesTable.id, profileId),
        eq(assessmentProfilesTable.businessId, businessId),
      ),
    )
    .limit(1);
  return !!row;
}

// Resolve the job title for a set of assessments in one query.
async function loadJobTitles(jobIds: number[]): Promise<Map<number, string>> {
  const ids = Array.from(new Set(jobIds.filter((id): id is number => id != null)));
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: jobsTable.id, title: jobsTable.title })
    .from(jobsTable)
    .where(inArray(jobsTable.id, ids));
  return new Map(rows.map((r) => [r.id, r.title]));
}

async function loadAttemptCounts(assessmentIds: number[]): Promise<Map<number, number>> {
  if (assessmentIds.length === 0) return new Map();
  const rows = await db
    .select({
      assessmentId: assessmentAttemptsTable.assessmentId,
      count: sql<number>`count(*)::int`,
    })
    .from(assessmentAttemptsTable)
    .where(inArray(assessmentAttemptsTable.assessmentId, assessmentIds))
    .groupBy(assessmentAttemptsTable.assessmentId);
  return new Map(rows.map((r) => [r.assessmentId, Number(r.count)]));
}

router.get(
  "/assessments",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const rows = await db
      .select()
      .from(assessmentsTable)
      .where(eq(assessmentsTable.businessId, businessId))
      .orderBy(desc(assessmentsTable.createdAt));

    const jobTitles = await loadJobTitles(
      rows.map((r) => r.jobId).filter((id): id is number => id != null),
    );
    const counts = await loadAttemptCounts(rows.map((r) => r.id));
    const profiles = await loadProfiles(
      businessId,
      rows.map((r) => r.profileId).filter((id): id is number => id != null),
    );
    res.json(
      rows.map((r) =>
        serialize(
          r,
          r.jobId != null ? jobTitles.get(r.jobId) ?? null : null,
          counts.get(r.id) ?? 0,
          r.profileId != null ? profiles.get(r.profileId) ?? null : null,
        ),
      ),
    );
  }),
);

router.post(
  "/assessments",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = CreateAssessmentBody.parse(req.body);
    const name = body.name.trim();
    if (!name) {
      res.status(400).json({ error: "Assessment name is required" });
      return;
    }

    // If scoped to a job, the job must belong to this business.
    if (body.jobId != null) {
      const [job] = await db
        .select({ id: jobsTable.id })
        .from(jobsTable)
        .where(and(eq(jobsTable.id, body.jobId), eq(jobsTable.businessId, businessId)))
        .limit(1);
      if (!job) {
        res.status(400).json({ error: "Job not found" });
        return;
      }
    }

    // If linked to an L&D profile, it must belong to this business.
    if (body.profileId != null && !(await validateProfile(businessId, body.profileId))) {
      res.status(400).json({ error: "Profile not found" });
      return;
    }

    const [row] = await db
      .insert(assessmentsTable)
      .values({
        businessId,
        name,
        description: body.description?.trim() ?? "",
        jobId: body.jobId ?? null,
        industry: body.jobId != null ? null : body.industry?.trim() || null,
        quizEnabled: body.quizEnabled ?? true,
        quizQuestionCount: body.quizQuestionCount ?? 5,
        quizSource: body.quizSource ?? null,
        profileId: body.profileId ?? null,
        videoEnabled: body.videoEnabled ?? false,
        videoQuestions: (body.videoQuestions ?? [])
          .map((q) => q.trim())
          .filter((q) => q.length > 0),
        passScore: body.passScore ?? 60,
        isActive: body.isActive ?? true,
      })
      .returning();

    const jobTitles = await loadJobTitles(row.jobId != null ? [row.jobId] : []);
    const profiles = await loadProfiles(
      businessId,
      row.profileId != null ? [row.profileId] : [],
    );
    res
      .status(201)
      .json(
        serialize(
          row,
          row.jobId != null ? jobTitles.get(row.jobId) ?? null : null,
          0,
          row.profileId != null ? profiles.get(row.profileId) ?? null : null,
        ),
      );
  }),
);

router.patch(
  "/assessments/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid assessment id" });
      return;
    }
    const body = UpdateAssessmentBody.parse(req.body);

    const [existing] = await db
      .select()
      .from(assessmentsTable)
      .where(and(eq(assessmentsTable.id, id), eq(assessmentsTable.businessId, businessId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }

    const update: Partial<typeof assessmentsTable.$inferInsert> = { updatedAt: new Date() };
    if (body.name !== undefined) update.name = body.name.trim();
    if (body.description !== undefined) update.description = body.description.trim();
    if (body.jobId !== undefined) {
      if (body.jobId != null) {
        const [job] = await db
          .select({ id: jobsTable.id })
          .from(jobsTable)
          .where(and(eq(jobsTable.id, body.jobId), eq(jobsTable.businessId, businessId)))
          .limit(1);
        if (!job) {
          res.status(400).json({ error: "Job not found" });
          return;
        }
        update.jobId = body.jobId;
        update.industry = null;
      } else {
        update.jobId = null;
      }
    }
    if (body.industry !== undefined && update.jobId == null && existing.jobId == null) {
      update.industry = body.industry?.trim() || null;
    }
    if (body.quizEnabled !== undefined) update.quizEnabled = body.quizEnabled;
    if (body.quizQuestionCount !== undefined) update.quizQuestionCount = body.quizQuestionCount;
    if (body.quizSource !== undefined) update.quizSource = body.quizSource ?? null;
    if (body.profileId !== undefined) {
      if (body.profileId != null && !(await validateProfile(businessId, body.profileId))) {
        res.status(400).json({ error: "Profile not found" });
        return;
      }
      update.profileId = body.profileId ?? null;
    }
    if (body.videoEnabled !== undefined) update.videoEnabled = body.videoEnabled;
    if (body.videoQuestions !== undefined) {
      update.videoQuestions = body.videoQuestions.map((q) => q.trim()).filter((q) => q.length > 0);
    }
    if (body.passScore !== undefined) update.passScore = body.passScore;
    if (body.isActive !== undefined) update.isActive = body.isActive;

    const [row] = await db
      .update(assessmentsTable)
      .set(update)
      .where(eq(assessmentsTable.id, id))
      .returning();

    const jobTitles = await loadJobTitles(row.jobId != null ? [row.jobId] : []);
    const counts = await loadAttemptCounts([row.id]);
    const profiles = await loadProfiles(
      businessId,
      row.profileId != null ? [row.profileId] : [],
    );
    res.json(
      serialize(
        row,
        row.jobId != null ? jobTitles.get(row.jobId) ?? null : null,
        counts.get(row.id) ?? 0,
        row.profileId != null ? profiles.get(row.profileId) ?? null : null,
      ),
    );
  }),
);

router.delete(
  "/assessments/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid assessment id" });
      return;
    }
    // Preserve attempt history (the "qualified" signal stays attached to
    // applications): soft-delete by deactivating when attempts exist; only
    // hard-delete a definition that was never taken.
    const [taken] = await db
      .select({ id: assessmentAttemptsTable.id })
      .from(assessmentAttemptsTable)
      .where(
        and(
          eq(assessmentAttemptsTable.assessmentId, id),
          eq(assessmentAttemptsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (taken) {
      await db
        .update(assessmentsTable)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(eq(assessmentsTable.id, id), eq(assessmentsTable.businessId, businessId)),
        );
    } else {
      await db
        .delete(assessmentsTable)
        .where(and(eq(assessmentsTable.id, id), eq(assessmentsTable.businessId, businessId)));
    }
    res.status(204).end();
  }),
);

// Staff review: all assessment attempts for a candidate, with the quiz answer
// breakdown and short-lived signed URLs for any recorded video answers.
router.get(
  "/candidates/:candidateId/assessment-attempts",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const candidateId = Number(req.params.candidateId);
    if (!Number.isInteger(candidateId)) {
      res.status(400).json({ error: "Invalid candidate id" });
      return;
    }

    const rows = await db
      .select({ attempt: assessmentAttemptsTable, assessment: assessmentsTable })
      .from(assessmentAttemptsTable)
      .innerJoin(
        assessmentsTable,
        eq(assessmentAttemptsTable.assessmentId, assessmentsTable.id),
      )
      .where(
        and(
          eq(assessmentAttemptsTable.businessId, businessId),
          eq(assessmentAttemptsTable.candidateId, candidateId),
        ),
      )
      .orderBy(desc(assessmentAttemptsTable.startedAt));

    const jobTitles = await loadJobTitles(
      rows.map((r) => r.assessment.jobId).filter((id): id is number => id != null),
    );
    const r2Config = await getR2Config().catch(() => null);

    const payload = await Promise.all(
      rows.map(async (r) => {
        const { attempt, assessment } = r;
        const graded = gradeQuiz(attempt.quizQuestions, attempt.quizAnswers);
        const videoResponses = await Promise.all(
          attempt.videoResponses.map(async (v) => {
            let url: string | null = null;
            if (r2Config && v.uploadStatus === "uploaded") {
              try {
                url = await getSignedResumeUrl(r2Config, v.objectKey, {
                  disposition: "inline",
                  fileName: v.fileName,
                  contentType: v.mimeType,
                });
              } catch (err) {
                logger.warn(
                  { err: String(err), attemptId: attempt.id },
                  "assessment video signed url failed",
                );
              }
            }
            return {
              questionIndex: v.questionIndex,
              question: v.question,
              fileName: v.fileName,
              url,
              uploaded: v.uploadStatus === "uploaded",
              transcript: v.transcript ?? null,
              aiScore: v.aiScore ?? null,
              aiComment: v.aiComment ?? null,
            };
          }),
        );
        return {
          id: attempt.id,
          assessmentId: attempt.assessmentId,
          assessmentName: assessment.name,
          applicationId: attempt.applicationId,
          candidateId: attempt.candidateId,
          jobId: assessment.jobId,
          jobTitle: assessment.jobId != null ? jobTitles.get(assessment.jobId) ?? null : null,
          status: attempt.status as "in_progress" | "completed",
          quizEnabled: assessment.quizEnabled,
          quizScore: attempt.quizScore,
          passScore: assessment.passScore,
          qualified: attempt.qualified,
          aiSummary: attempt.aiSummary,
          breakdown: graded.breakdown,
          videoResponses,
          startedAt: attempt.startedAt.toISOString(),
          completedAt: attempt.completedAt ? attempt.completedAt.toISOString() : null,
        };
      }),
    );

    res.json(payload);
  }),
);

export default router;

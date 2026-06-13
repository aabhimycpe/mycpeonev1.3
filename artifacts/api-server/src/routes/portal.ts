import { Router, type IRouter } from "express";
import {
  db,
  jobsTable,
  candidatesTable,
  candidateFilesTable,
  applicationsTable,
  activityTable,
  industriesTable,
  assessmentsTable,
  assessmentAttemptsTable,
  assessmentProfilesTable,
  businessAssessmentSettingsTable,
  type Candidate,
  type Assessment,
  type AssessmentAttempt,
  type AssessmentProfile,
  type QuizQuestion,
  type QuizAnswer,
  type MatchingResponse,
  type VideoResponse,
} from "@workspace/db";
import { eq, and, asc, desc, inArray, isNull } from "drizzle-orm";
import multer from "multer";
import {
  UpdatePortalProfileBody,
  ApplyToJobBody,
  SubmitPortalQuizBody,
  type PortalApplication,
  type PortalAssessmentState,
} from "@workspace/api-zod";
import type {
  TableConstructionResponse,
  SimulationSlotResponse,
  OrderingResponse,
  AnnotationResponse,
  StatefulLabResponse,
} from "@workspace/db";
import { asyncHandler } from "../lib/asyncHandler";
import { syncMarketplaceListing } from "../lib/marketplaceQualification";
import { requireCandidate } from "../lib/auth";
import {
  parseResume,
  generateQuizQuestions,
  generateMatchingItems,
  generateTableConstructionItems,
  generateStructuredFormItems,
  generateOrderingItems,
  generateAnnotationSelectItems,
  generateStatefulLabItems,
  summarizeAssessment,
  evaluateVideoResponses,
} from "../lib/mockAI";
import {
  aiParseResume,
  aiGenerateQuizQuestions,
  aiGenerateMatchingItems,
  aiGenerateTableConstructionItems,
  aiGenerateStructuredFormItems,
  aiGenerateOrderingItems,
  aiGenerateAnnotationSelectItems,
  aiGenerateStatefulLabItems,
  aiSummarizeAssessment,
  aiTranscribeVideoAnswer,
  aiEvaluateVideoResponses,
} from "../lib/aiClient";
import { gradeQuiz, adapterRegistry } from "../lib/assessmentLogic";
import {
  resolveSourceMode,
  isSourceMode,
  loadCuratedApprovedItems,
  selectFromPool,
  resolveDifficultyTargets,
  type Difficulty,
} from "../lib/questionBank";
import { extractResumeText } from "../lib/extractResumeText";
import {
  getR2Config,
  buildObjectKey,
  buildAssessmentVideoKey,
  uploadResumeFile,
} from "../lib/r2Storage";
import { logger } from "../lib/logger";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Video answers are recorded in-browser and can be large; cap to keep memory
// bounded and reject non-video payloads early.
const MAX_ASSESSMENT_VIDEO_BYTES = 50 * 1024 * 1024;
const assessmentVideoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ASSESSMENT_VIDEO_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("video/")) {
      cb(null, true);
    } else {
      cb(null, false);
    }
  },
});

router.use("/portal", requireCandidate);

function serializeJob(
  job: typeof jobsTable.$inferSelect,
  hasApplied: boolean,
) {
  return {
    id: job.id,
    title: job.title,
    department: job.department,
    location: job.location,
    employmentType: job.employmentType,
    experienceMin: job.experienceMin,
    experienceMax: job.experienceMax,
    description: job.description,
    skills: job.skills,
    industry: job.industry,
    publishedAt: job.publishedAt ? job.publishedAt.toISOString() : null,
    hasApplied,
  };
}

function serializeProfile(c: Candidate) {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    currentTitle: c.currentTitle,
    currentCompany: c.currentCompany,
    location: c.location,
    industry: c.industry,
    resumeFileName: c.resumeFileName,
    skills: c.parsedResume?.skills ?? [],
    yearsOfExperience: c.yearsOfExperience,
  };
}

// Resolve the candidate profile linked to the signed-in portal account.
// requireCandidate guarantees req.user with role "candidate" and a businessId.
async function loadProfile(userId: number): Promise<Candidate | null> {
  const [c] = await db
    .select()
    .from(candidatesTable)
    .where(eq(candidatesTable.userId, userId))
    .limit(1);
  return c ?? null;
}

// ─────────────────────────────────────────────────────────────────────
// Assessments (Phase 2). An application's assessment is resolved by job
// first, then by the job's industry (industry-scoped assessments have a
// null jobId). Only active assessments are offered to candidates.
// ─────────────────────────────────────────────────────────────────────

async function resolveAssessment(
  businessId: number,
  jobId: number,
  jobIndustry: string | null,
): Promise<Assessment | null> {
  const [byJob] = await db
    .select()
    .from(assessmentsTable)
    .where(
      and(
        eq(assessmentsTable.businessId, businessId),
        eq(assessmentsTable.jobId, jobId),
        eq(assessmentsTable.isActive, true),
      ),
    )
    .orderBy(desc(assessmentsTable.createdAt), desc(assessmentsTable.id))
    .limit(1);
  if (byJob) return byJob;
  if (jobIndustry) {
    const [byIndustry] = await db
      .select()
      .from(assessmentsTable)
      .where(
        and(
          eq(assessmentsTable.businessId, businessId),
          isNull(assessmentsTable.jobId),
          eq(assessmentsTable.industry, jobIndustry),
          eq(assessmentsTable.isActive, true),
        ),
      )
      .orderBy(desc(assessmentsTable.createdAt), desc(assessmentsTable.id))
      .limit(1);
    if (byIndustry) return byIndustry;
  }
  return null;
}

type ScreeningSettings = {
  screeningPolicy: "auto_screen" | "no_screening" | "default_profile";
  defaultProfileId: number | null;
};

// Per-business policy for JDs that have no assessment attached. Defaults to
// auto_screen when the business has never configured a policy.
async function loadScreeningSettings(businessId: number): Promise<ScreeningSettings> {
  const [row] = await db
    .select()
    .from(businessAssessmentSettingsTable)
    .where(eq(businessAssessmentSettingsTable.businessId, businessId))
    .limit(1);
  const policy = row?.screeningPolicy;
  return {
    screeningPolicy:
      policy === "no_screening" || policy === "default_profile"
        ? policy
        : "auto_screen",
    defaultProfileId: row?.defaultProfileId ?? null,
  };
}

async function loadProfileRow(
  businessId: number,
  profileId: number,
): Promise<AssessmentProfile | null> {
  const [row] = await db
    .select()
    .from(assessmentProfilesTable)
    .where(
      and(
        eq(assessmentProfilesTable.id, profileId),
        eq(assessmentProfilesTable.businessId, businessId),
      ),
    )
    .limit(1);
  return row ?? null;
}

// Resolve the assessment a brand-new attempt should run against. When a JD has
// no assessment attached, the business screening policy decides what happens —
// no_screening skips it, default_profile/auto_screen provision a job-scoped
// assessment row (so the attempt FK is satisfied and future resolves reuse it).
async function resolveOrProvisionAssessment(
  businessId: number,
  jobId: number,
  jobIndustry: string | null,
): Promise<Assessment | null> {
  const existing = await resolveAssessment(businessId, jobId, jobIndustry);
  if (existing) return existing;

  const settings = await loadScreeningSettings(businessId);
  if (settings.screeningPolicy === "no_screening") return null;

  let profileId: number | null = null;
  if (settings.screeningPolicy === "default_profile" && settings.defaultProfileId) {
    const profile = await loadProfileRow(businessId, settings.defaultProfileId);
    if (profile && profile.isActive) profileId = profile.id;
  }

  const [created] = await db
    .insert(assessmentsTable)
    .values({
      businessId,
      name: "Screening Assessment",
      description: "Auto-provisioned from the business screening policy.",
      jobId,
      industry: null,
      quizEnabled: true,
      quizQuestionCount: 5,
      quizSource: null,
      profileId,
      videoEnabled: false,
      videoQuestions: [],
      passScore: 60,
      isActive: true,
    })
    .returning();
  return created;
}

// Assemble the per-attempt question set honoring the effective source mode:
//   auto   → AI-generated (legacy behavior)
//   bank   → curated approved pool only, AI-autofilled if the pool is thin
// Both modes honor the profile's difficulty mix (Auto via per-difficulty AI
// generation, Bank via difficulty-aware selection).
// The Bank pool is never allowed to block a candidate: any shortfall is filled
// with AI/mock questions so the attempt always has `count` questions.
async function assembleQuizQuestions(
  businessId: number,
  assessment: Assessment,
  candidateSkills: string[],
  jobTitle: string,
  jobIndustry: string | null,
): Promise<QuizQuestion[]> {
  const count = assessment.quizQuestionCount;
  let profile = assessment.profileId
    ? await loadProfileRow(businessId, assessment.profileId)
    : null;

  // Effective resolution chain: JD override → profile default → business
  // screening policy. When the assessment pins neither a source override nor a
  // profile, honor the business screening policy's default_profile so a policy
  // set after the assessment was provisioned still takes effect.
  if (!isSourceMode(assessment.quizSource) && !profile) {
    const settings = await loadScreeningSettings(businessId);
    if (
      settings.screeningPolicy === "default_profile" &&
      settings.defaultProfileId
    ) {
      const defaultProfile = await loadProfileRow(
        businessId,
        settings.defaultProfileId,
      );
      if (defaultProfile && defaultProfile.isActive) profile = defaultProfile;
    }
  }

  const effective = resolveSourceMode(assessment.quizSource, profile?.sourceMode);

  // Simulation profiles assemble a homogeneous set of simulation items (never
  // MCQ). Auto mode generates fresh matching exercises; bank mode draws the
  // curated approved simulation pool and tops up by generation if it's short.
  if (profile && profile.assessmentCategory === "simulation") {
    const simParams = {
      skills:
        profile.skills && profile.skills.length > 0 ? profile.skills : candidateSkills,
      industry: jobIndustry,
      jobTitle,
    };

    // Determine the dominant simulation type from the bank pool (if any).
    // Falls back to "matching" for auto-mode when the pool is empty.
    const detectSimType = (pool: QuizQuestion[]): string => {
      const tc = pool.filter((q) => q.itemType === "table_construction").length;
      const sf = pool.filter((q) => q.itemType === "structured_form").length;
      const ord = pool.filter((q) => q.itemType === "ordering").length;
      const ann = pool.filter((q) => q.itemType === "annotation_select").length;
      const lab = pool.filter((q) => q.itemType === "stateful_lab").length;
      const m = pool.filter((q) => q.itemType === "matching").length;
      const max = Math.max(tc, sf, ord, ann, lab, m);
      if (sf === max && sf > 0) return "structured_form";
      if (ord === max && ord > 0) return "ordering";
      if (ann === max && ann > 0) return "annotation_select";
      if (lab === max && lab > 0) return "stateful_lab";
      return tc > m ? "table_construction" : "matching";
    };

    const genSim = async (
      n: number,
      simType: string,
    ): Promise<QuizQuestion[]> => {
      if (n <= 0) return [];
      if (simType === "table_construction") {
        const ai = await aiGenerateTableConstructionItems(businessId, {
          ...simParams,
          count: n,
        });
        const got = ai ?? [];
        if (got.length >= n) return got.slice(0, n);
        const backfill = generateTableConstructionItems({
          ...simParams,
          count: n - got.length,
        });
        return [...got, ...backfill].slice(0, n);
      }
      if (simType === "structured_form") {
        const ai = await aiGenerateStructuredFormItems(businessId, {
          ...simParams,
          count: n,
        });
        const got = ai ?? [];
        if (got.length >= n) return got.slice(0, n);
        const backfill = generateStructuredFormItems({
          ...simParams,
          count: n - got.length,
        });
        return [...got, ...backfill].slice(0, n);
      }
      if (simType === "ordering") {
        const ai = await aiGenerateOrderingItems(businessId, {
          ...simParams,
          count: n,
        });
        const got = ai ?? [];
        if (got.length >= n) return got.slice(0, n);
        const backfill = generateOrderingItems({
          ...simParams,
          count: n - got.length,
        });
        return [...got, ...backfill].slice(0, n);
      }
      if (simType === "annotation_select") {
        const ai = await aiGenerateAnnotationSelectItems(businessId, {
          ...simParams,
          count: n,
        });
        const got = ai ?? [];
        if (got.length >= n) return got.slice(0, n);
        const backfill = generateAnnotationSelectItems({
          ...simParams,
          count: n - got.length,
        });
        return [...got, ...backfill].slice(0, n);
      }
      if (simType === "stateful_lab") {
        const ai = await aiGenerateStatefulLabItems(businessId, {
          ...simParams,
          count: n,
        });
        const got = ai ?? [];
        if (got.length >= n) return got.slice(0, n);
        const backfill = generateStatefulLabItems({
          ...simParams,
          count: n - got.length,
        });
        return [...got, ...backfill].slice(0, n);
      }
      const ai = await aiGenerateMatchingItems(businessId, { ...simParams, count: n });
      const got = ai ?? [];
      if (got.length >= n) return got.slice(0, n);
      const backfill = generateMatchingItems({ ...simParams, count: n - got.length });
      return [...got, ...backfill].slice(0, n);
    };

    if (effective === "auto") {
      return genSim(count, "matching");
    }
    const simPool = await loadCuratedApprovedItems(businessId, profile.id);
    const simType = detectSimType(simPool);
    const { questions: simPicked } = selectFromPool(
      simPool,
      count,
      profile.difficultyMix as Record<string, number> | null,
    );
    const simRemaining = count - simPicked.length;
    if (simRemaining <= 0) return simPicked;
    return [...simPicked, ...(await genSim(simRemaining, simType))];
  }

  const aiParams = {
    skills:
      profile?.skills && profile.skills.length > 0 ? profile.skills : candidateSkills,
    industry: jobIndustry,
    jobTitle,
  };
  // AI-generate EXACTLY `n` questions (optionally at a given difficulty). The AI
  // call may return fewer than asked (or none), so any shortfall is backfilled
  // deterministically from the mock generator, which always returns `n`.
  const generateExact = async (
    n: number,
    difficulty?: Difficulty,
  ): Promise<QuizQuestion[]> => {
    if (n <= 0) return [];
    const params = { ...aiParams, count: n, difficulty };
    const ai = await aiGenerateQuizQuestions(businessId, params);
    const got = ai ?? [];
    if (got.length >= n) return got.slice(0, n);
    const backfill = generateQuizQuestions({
      ...params,
      count: n - got.length,
    });
    return [...got, ...backfill].slice(0, n);
  };

  // AI-generate `total` questions split across difficulties per `targets`
  // (which sums to `total`), interleaving the per-difficulty batches. When
  // `targets` is null there's no preference, so generate one plain batch.
  const generateForTargets = async (
    targets: ReturnType<typeof resolveDifficultyTargets>,
    total: number,
  ): Promise<QuizQuestion[]> => {
    if (total <= 0) return [];
    if (!targets) return generateExact(total);
    const batches = await Promise.all(
      (["easy", "medium", "hard"] as const).map((d) =>
        generateExact(targets[d], d),
      ),
    );
    const merged = batches.flat();
    for (let i = merged.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [merged[i], merged[j]] = [merged[j], merged[i]];
    }
    return merged.slice(0, total);
  };

  const mix = profile?.difficultyMix as Record<string, number> | null;

  if (effective === "auto" || !profile) {
    return generateForTargets(resolveDifficultyTargets(mix, count), count);
  }

  // bank: draw from the curated approved pool (matching the difficulty split),
  // then AI top-up only if the pool can't fill the quiz. The top-up fills the
  // per-difficulty DEFICIT vs the global target so a skewed pool can't pull the
  // final quiz away from the intended Easy/Medium/Hard split.
  const pool = await loadCuratedApprovedItems(businessId, profile.id);
  const { questions, pickedByDifficulty } = selectFromPool(pool, count, mix);
  const remaining = count - questions.length;
  if (remaining <= 0) return questions;

  const targets = resolveDifficultyTargets(mix, count);
  let topupTargets: ReturnType<typeof resolveDifficultyTargets> = null;
  if (targets) {
    const deficits = {
      easy: Math.max(0, targets.easy - pickedByDifficulty.easy),
      medium: Math.max(0, targets.medium - pickedByDifficulty.medium),
      hard: Math.max(0, targets.hard - pickedByDifficulty.hard),
    };
    topupTargets = resolveDifficultyTargets(deficits, remaining);
  }
  return [...questions, ...(await generateForTargets(topupTargets, remaining))];
}

// Load the exact assessment an attempt was created against. Once a candidate
// starts, the attempt is pinned to this definition so later staff edits to the
// job/industry scope can't change scoring or completion mid-flight.
async function loadAssessmentById(
  assessmentId: number,
  businessId: number,
): Promise<Assessment | null> {
  const [a] = await db
    .select()
    .from(assessmentsTable)
    .where(
      and(
        eq(assessmentsTable.id, assessmentId),
        eq(assessmentsTable.businessId, businessId),
      ),
    )
    .limit(1);
  return a ?? null;
}

async function loadAttempt(applicationId: number): Promise<AssessmentAttempt | null> {
  const [a] = await db
    .select()
    .from(assessmentAttemptsTable)
    .where(eq(assessmentAttemptsTable.applicationId, applicationId))
    .limit(1);
  return a ?? null;
}

type AppWithJob = {
  app: typeof applicationsTable.$inferSelect;
  job: typeof jobsTable.$inferSelect;
};

async function loadApplicationForCandidate(
  applicationId: number,
  businessId: number,
  candidateId: number,
): Promise<AppWithJob | null> {
  const [row] = await db
    .select({ app: applicationsTable, job: jobsTable })
    .from(applicationsTable)
    .innerJoin(jobsTable, eq(applicationsTable.jobId, jobsTable.id))
    .where(
      and(
        eq(applicationsTable.id, applicationId),
        eq(applicationsTable.businessId, businessId),
        eq(applicationsTable.candidateId, candidateId),
      ),
    )
    .limit(1);
  return row ?? null;
}

function appAssessmentSummary(
  assessment: Assessment | null,
  attempt: AssessmentAttempt | null,
): PortalApplication["assessment"] {
  if (!assessment && !attempt) return { status: "none", score: null, qualified: false };
  const status = attempt
    ? attempt.status === "completed"
      ? "completed"
      : "in_progress"
    : "not_started";
  return {
    status,
    score: attempt?.quizScore ?? null,
    qualified: attempt?.qualified ?? false,
  };
}

// Candidate-facing serialization. Quiz questions are returned WITHOUT the
// correct answer; the per-question answer key never leaves the server.
function serializeAssessmentState(
  applicationId: number,
  assessment: Assessment | null,
  attempt: AssessmentAttempt | null,
): PortalAssessmentState {
  if (!assessment) {
    return {
      applicationId,
      status: "none",
      name: "",
      description: "",
      quizEnabled: false,
      videoEnabled: false,
      videoQuestions: [],
      passScore: 0,
      questions: [],
      answers: [],
      responses: [],
      quizScore: null,
      qualified: false,
      videoResponses: [],
      completedAt: null,
    };
  }
  const status = attempt
    ? attempt.status === "completed"
      ? "completed"
      : "in_progress"
    : "not_started";
  // Candidate-safe view: emit itemType + (for simulations) the interactive
  // payload, but NEVER the answer key / correctIndex.
  //
  // For ordering items the payload.items are authored in correct sequence —
  // shuffle them so the candidate cannot infer the answer from network traffic.
  const shuffleArray = <T>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const candidatePayload = (q: AssessmentAttempt["quizQuestions"][number]) => {
    if (!q.itemType || q.itemType === "mcq" || !q.payload) return {};
    if (q.itemType === "ordering") {
      const p = q.payload as { version?: number; type?: string; prompt?: string; items?: unknown[] };
      return {
        payload: {
          ...p,
          items: Array.isArray(p.items) ? shuffleArray(p.items) : p.items,
        },
      };
    }
    return { payload: q.payload };
  };
  const questions = (attempt?.quizQuestions ?? []).map((q) => ({
    // Cast to the generated enum type. When a new simulation type is registered
    // the OpenAPI spec and generated types will be updated in the same task.
    itemType: (q.itemType ?? "mcq") as "mcq" | "matching" | "table_construction" | "structured_form" | "ordering" | "annotation_select" | "stateful_lab",
    question: q.question,
    options: q.options,
    skill: q.skill,
    ...candidatePayload(q),
  }));
  // An attempt is homogeneous (all MCQ or all one simulation type). Split the
  // stored union answers into the MCQ `answers` lane and the simulation
  // `responses` lane so each is typed for the candidate UI.
  const rawAnswers = attempt?.quizAnswers ?? [];
  const isSimulation = (attempt?.quizQuestions ?? []).some(
    (q) => q.itemType && q.itemType !== "mcq",
  );
  const firstSimType = isSimulation
    ? (attempt?.quizQuestions ?? []).find((q) => q.itemType && q.itemType !== "mcq")
        ?.itemType
    : undefined;
  const mcqAnswers = isSimulation
    ? []
    : (rawAnswers as Array<number | null>).map((a) =>
        typeof a === "number" ? a : null,
      );
  const simulationResponses = isSimulation
    ? rawAnswers.map((r) => {
        if (firstSimType === "table_construction") {
          const tc = r as TableConstructionResponse | null;
          return tc && typeof tc === "object" && Array.isArray(tc.rows)
            ? { rows: tc.rows }
            : { rows: [] };
        }
        if (firstSimType === "structured_form") {
          const sf = r as SimulationSlotResponse | null;
          return sf && typeof sf === "object" && "slots" in (sf as object)
            ? { slots: (sf as SimulationSlotResponse).slots }
            : { slots: {} };
        }
        if (firstSimType === "ordering") {
          const ord = r as OrderingResponse | null;
          return ord && typeof ord === "object" && Array.isArray((ord as OrderingResponse).order)
            ? { order: (ord as OrderingResponse).order }
            : { order: [] };
        }
        if (firstSimType === "annotation_select") {
          const ann = r as AnnotationResponse | null;
          return ann && typeof ann === "object" && Array.isArray((ann as AnnotationResponse).selectedSpanIds)
            ? {
                selectedSpanIds: (ann as AnnotationResponse).selectedSpanIds,
                ...((ann as AnnotationResponse).explanations
                  ? { explanations: (ann as AnnotationResponse).explanations }
                  : {}),
              }
            : { selectedSpanIds: [] };
        }
        if (firstSimType === "stateful_lab") {
          const lab = r as { state?: Record<string, unknown> } | null;
          return lab && typeof lab === "object" && lab.state && typeof lab.state === "object"
            ? { state: lab.state }
            : { state: {} };
        }
        const mr = r as MatchingResponse | null;
        return mr && typeof mr === "object" && Array.isArray(mr.pairs)
          ? { pairs: mr.pairs }
          : { pairs: [] };
      })
    : [];
  const uploaded = new Map(
    (attempt?.videoResponses ?? []).map((v) => [v.questionIndex, v]),
  );
  const videoResponses = assessment.videoQuestions.map((q, i) => {
    const v = uploaded.get(i);
    return {
      questionIndex: i,
      question: q,
      uploaded: v?.uploadStatus === "uploaded",
      fileName: v?.fileName ?? null,
    };
  });
  return {
    applicationId,
    status,
    name: assessment.name,
    description: assessment.description,
    quizEnabled: assessment.quizEnabled,
    videoEnabled: assessment.videoEnabled,
    videoQuestions: assessment.videoQuestions,
    passScore: assessment.passScore,
    questions,
    answers: mcqAnswers,
    responses: simulationResponses,
    quizScore: attempt?.quizScore ?? null,
    qualified: attempt?.qualified ?? false,
    videoResponses,
    completedAt: attempt?.completedAt ? attempt.completedAt.toISOString() : null,
  };
}

// Mark an attempt completed once every enabled part is done, generating the AI
// summary and the "qualified" signal from the real quiz score. Idempotent.
async function finalizeIfComplete(
  attempt: AssessmentAttempt,
  assessment: Assessment,
  job: typeof jobsTable.$inferSelect,
  candidate: Candidate,
  businessId: number,
): Promise<AssessmentAttempt> {
  if (attempt.status === "completed") return attempt;
  const quizDone = !assessment.quizEnabled || attempt.quizScore != null;
  const videoDone =
    !assessment.videoEnabled ||
    assessment.videoQuestions.every((_q, i) =>
      attempt.videoResponses.some(
        (v) => v.questionIndex === i && v.uploadStatus === "uploaded",
      ),
    );
  if (!quizDone || !videoDone) return attempt;

  const graded = gradeQuiz(attempt.quizQuestions, attempt.quizAnswers);
  const qualified = assessment.quizEnabled
    ? (attempt.quizScore ?? 0) >= assessment.passScore
    : true;

  // AI-evaluate each uploaded video answer against its question (from the
  // transcript captured at upload time), persisting a 0-5 score + comment.
  const uploadedVideos = attempt.videoResponses.filter(
    (v) => v.uploadStatus === "uploaded",
  );
  const videoCount = uploadedVideos.length;
  let scoredVideoResponses = attempt.videoResponses;
  if (videoCount > 0) {
    const evalInput = {
      jobTitle: job.title,
      responses: uploadedVideos.map((v) => ({
        questionIndex: v.questionIndex,
        question: v.question,
        transcript: v.transcript,
      })),
    };
    const evaluations =
      (await aiEvaluateVideoResponses(businessId, evalInput)) ??
      evaluateVideoResponses(evalInput);
    const byIndex = new Map(evaluations.map((e) => [e.questionIndex, e]));
    scoredVideoResponses = attempt.videoResponses.map((v) => {
      const e = byIndex.get(v.questionIndex);
      return e
        ? { ...v, aiScore: e.score, aiComment: e.comment }
        : v;
    });
  }

  const videoEvaluations = scoredVideoResponses
    .filter((v) => v.uploadStatus === "uploaded")
    .map((v) => ({
      question: v.question,
      transcript: v.transcript,
      score: v.aiScore,
      comment: v.aiComment,
    }));

  const aiSummary =
    (await aiSummarizeAssessment(businessId, {
      candidateName: candidate.name,
      jobTitle: job.title,
      quizEnabled: assessment.quizEnabled,
      quizScore: attempt.quizScore,
      passScore: assessment.passScore,
      strongSkills: graded.strongSkills,
      weakSkills: graded.weakSkills,
      videoCount,
      videoEvaluations,
    })) ??
    summarizeAssessment({
      quizEnabled: assessment.quizEnabled,
      quizScore: attempt.quizScore,
      strongSkills: graded.strongSkills,
      weakSkills: graded.weakSkills,
      videoCount,
      passScore: assessment.passScore,
      videoEvaluations: videoEvaluations.map((v) => ({
        score: v.score,
        transcript: v.transcript,
      })),
    });

  const [row] = await db
    .update(assessmentAttemptsTable)
    .set({
      status: "completed",
      qualified,
      aiSummary,
      videoResponses: scoredVideoResponses,
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(assessmentAttemptsTable.id, attempt.id))
    .returning();
  // Newly-completed assessment may push this candidate over the marketplace
  // qualification threshold; reconcile their talent-pool listing (idempotent,
  // best-effort — never blocks portal flow).
  await syncMarketplaceListing(businessId, candidate.id);
  return row;
}

router.get(
  "/portal/jobs",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const profile = await loadProfile(req.user!.id);

    const jobs = await db
      .select()
      .from(jobsTable)
      .where(
        and(eq(jobsTable.businessId, businessId), eq(jobsTable.status, "published")),
      )
      .orderBy(desc(jobsTable.publishedAt));

    let appliedJobIds = new Set<number>();
    if (profile && jobs.length > 0) {
      const apps = await db
        .select({ jobId: applicationsTable.jobId })
        .from(applicationsTable)
        .where(
          and(
            eq(applicationsTable.businessId, businessId),
            eq(applicationsTable.candidateId, profile.id),
            inArray(
              applicationsTable.jobId,
              jobs.map((j) => j.id),
            ),
          ),
        );
      appliedJobIds = new Set(apps.map((a) => a.jobId));
    }

    res.json(jobs.map((j) => serializeJob(j, appliedJobIds.has(j.id))));
  }),
);

router.get(
  "/portal/industries",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const rows = await db
      .select()
      .from(industriesTable)
      .where(
        and(
          eq(industriesTable.businessId, businessId),
          eq(industriesTable.isActive, true),
        ),
      )
      .orderBy(asc(industriesTable.name));
    res.json(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        skills: row.skills,
        isActive: row.isActive,
        isDefault: row.isDefault,
        createdAt: row.createdAt.toISOString(),
      })),
    );
  }),
);

router.get(
  "/portal/jobs/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) {
      res.status(400).json({ error: "Invalid job id" });
      return;
    }

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(
        and(
          eq(jobsTable.id, jobId),
          eq(jobsTable.businessId, businessId),
          eq(jobsTable.status, "published"),
        ),
      )
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const profile = await loadProfile(req.user!.id);
    let hasApplied = false;
    if (profile) {
      const [existing] = await db
        .select({ id: applicationsTable.id })
        .from(applicationsTable)
        .where(
          and(
            eq(applicationsTable.candidateId, profile.id),
            eq(applicationsTable.jobId, job.id),
          ),
        )
        .limit(1);
      hasApplied = Boolean(existing);
    }

    res.json(serializeJob(job, hasApplied));
  }),
);

router.post(
  "/portal/jobs/:id/apply",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) {
      res.status(400).json({ error: "Invalid job id" });
      return;
    }
    // Body is optional; validate when present.
    ApplyToJobBody.parse(req.body ?? {});

    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(
        and(
          eq(jobsTable.id, jobId),
          eq(jobsTable.businessId, businessId),
          eq(jobsTable.status, "published"),
        ),
      )
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [existing] = await db
      .select({ id: applicationsTable.id })
      .from(applicationsTable)
      .where(
        and(
          eq(applicationsTable.candidateId, profile.id),
          eq(applicationsTable.jobId, job.id),
        ),
      )
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "You have already applied to this job" });
      return;
    }

    const [application] = await db
      .insert(applicationsTable)
      .values({
        businessId,
        candidateId: profile.id,
        jobId: job.id,
        stage: "applied",
      })
      .returning();

    await db.insert(activityTable).values({
      businessId,
      type: "application_created",
      actor: profile.name,
      message: `${profile.name} applied to ${job.title}`,
      relatedCandidateId: profile.id,
    });

    const assessment = await resolveAssessment(businessId, job.id, job.industry);
    const payload = {
      id: application.id,
      stage: application.stage as PortalApplication["stage"],
      appliedAt: application.appliedAt.toISOString(),
      job: serializeJob(job, true),
      assessment: appAssessmentSummary(assessment, null),
    };
    res.status(201).json(payload);
  }),
);

router.get(
  "/portal/profile",
  asyncHandler(async (req, res) => {
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }
    res.json(serializeProfile(profile));
  }),
);

router.put(
  "/portal/profile",
  asyncHandler(async (req, res) => {
    const body = UpdatePortalProfileBody.parse(req.body);
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }

    const [updated] = await db
      .update(candidatesTable)
      .set({
        name: body.name.trim(),
        phone: body.phone.trim() || "N/A",
        currentTitle: body.currentTitle ?? null,
        currentCompany: body.currentCompany ?? null,
        location: body.location ?? null,
        industry: body.industry ?? null,
      })
      .where(eq(candidatesTable.id, profile.id))
      .returning();

    res.json(serializeProfile(updated));
  }),
);

router.get(
  "/portal/applications",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.json([]);
      return;
    }

    const rows = await db
      .select({ app: applicationsTable, job: jobsTable })
      .from(applicationsTable)
      .innerJoin(jobsTable, eq(applicationsTable.jobId, jobsTable.id))
      .where(
        and(
          eq(applicationsTable.businessId, businessId),
          eq(applicationsTable.candidateId, profile.id),
        ),
      )
      .orderBy(desc(applicationsTable.appliedAt));

    // Resolve assessment status per application without N+1: load all active
    // assessments for the business and this candidate's attempts once.
    const activeAssessments = await db
      .select()
      .from(assessmentsTable)
      .where(
        and(
          eq(assessmentsTable.businessId, businessId),
          eq(assessmentsTable.isActive, true),
        ),
      );
    const attempts =
      rows.length > 0
        ? await db
            .select()
            .from(assessmentAttemptsTable)
            .where(
              and(
                eq(assessmentAttemptsTable.businessId, businessId),
                eq(assessmentAttemptsTable.candidateId, profile.id),
              ),
            )
        : [];
    const attemptByApp = new Map(attempts.map((a) => [a.applicationId, a]));
    // Newest-first so duplicate-scope matches resolve the same way as
    // resolveAssessment() (job scope wins over industry scope).
    const sortedAssessments = [...activeAssessments].sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
    );
    const pickAssessment = (job: typeof jobsTable.$inferSelect): Assessment | null =>
      sortedAssessments.find((a) => a.jobId === job.id) ??
      sortedAssessments.find(
        (a) => a.jobId == null && a.industry != null && a.industry === job.industry,
      ) ??
      null;

    const payload = rows.map((r) => ({
      id: r.app.id,
      stage: r.app.stage as PortalApplication["stage"],
      appliedAt: r.app.appliedAt.toISOString(),
      job: serializeJob(r.job, true),
      assessment: appAssessmentSummary(
        pickAssessment(r.job),
        attemptByApp.get(r.app.id) ?? null,
      ),
    }));
    res.json(payload);
  }),
);

router.get(
  "/portal/applications/:id/assessment",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }
    const row = await loadApplicationForCandidate(applicationId, businessId, profile.id);
    if (!row) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    const attempt = await loadAttempt(applicationId);
    const assessment = attempt
      ? await loadAssessmentById(attempt.assessmentId, businessId)
      : await resolveAssessment(businessId, row.job.id, row.job.industry);
    res.json(serializeAssessmentState(applicationId, assessment, attempt));
  }),
);

router.post(
  "/portal/applications/:id/assessment/start",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }
    const row = await loadApplicationForCandidate(applicationId, businessId, profile.id);
    if (!row) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    let attempt = await loadAttempt(applicationId);
    if (attempt && attempt.status === "completed") {
      res.status(409).json({ error: "Assessment already completed" });
      return;
    }
    // An in-progress attempt stays pinned to the assessment it was created
    // against; only a brand-new attempt resolves the current job/industry scope
    // (and applies the business screening policy for unconfigured JDs).
    const assessment = attempt
      ? await loadAssessmentById(attempt.assessmentId, businessId)
      : await resolveOrProvisionAssessment(businessId, row.job.id, row.job.industry);
    if (!assessment) {
      res.status(404).json({ error: "No assessment is configured for this application" });
      return;
    }
    if (!attempt) {
      let questions: QuizQuestion[] = [];
      if (assessment.quizEnabled) {
        const candidateSkills = Array.from(
          new Set([...(row.job.skills ?? []), ...(profile.parsedResume?.skills ?? [])]),
        );
        questions = await assembleQuizQuestions(
          businessId,
          assessment,
          candidateSkills,
          row.job.title,
          row.job.industry,
        );
      }
      [attempt] = await db
        .insert(assessmentAttemptsTable)
        .values({
          businessId,
          assessmentId: assessment.id,
          applicationId,
          candidateId: profile.id,
          status: "in_progress",
          quizQuestions: questions,
          quizAnswers: [],
          videoResponses: [],
        })
        .returning();
    }
    res.json(serializeAssessmentState(applicationId, assessment, attempt));
  }),
);

router.post(
  "/portal/applications/:id/assessment/quiz",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const body = SubmitPortalQuizBody.parse(req.body);
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }
    const row = await loadApplicationForCandidate(applicationId, businessId, profile.id);
    if (!row) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    let attempt = await loadAttempt(applicationId);
    if (!attempt) {
      res.status(409).json({ error: "Start the assessment before submitting answers" });
      return;
    }
    if (attempt.status === "completed") {
      res.status(409).json({ error: "Assessment already completed" });
      return;
    }
    const assessment = await loadAssessmentById(attempt.assessmentId, businessId);
    if (!assessment) {
      res.status(404).json({ error: "No assessment is configured for this application" });
      return;
    }

    // An attempt is homogeneous — all MCQ or all one simulation type. Pick the
    // submission lane that matches this attempt's questions and validate it
    // against the attempt's own questions.
    const isSimulation = attempt.quizQuestions.some(
      (q) => q.itemType && q.itemType !== "mcq",
    );
    let quizAnswers: QuizAnswer[];
    if (isSimulation) {
      // Reject attempts whose simulation type is not registered on this server.
      const unknownTypeItem = attempt.quizQuestions.find(
        (q) => q.itemType && q.itemType !== "mcq" && !adapterRegistry.has(q.itemType),
      );
      if (unknownTypeItem) {
        res.status(400).json({
          error: `Unsupported simulation type: "${unknownTypeItem.itemType}"`,
        });
        return;
      }
      const responses = body.responses ?? [];
      if (responses.length > attempt.quizQuestions.length) {
        res.status(400).json({ error: "Too many responses submitted" });
        return;
      }
      // Validate each response. Matching items get strict pair-id checking;
      // other registered simulation types defer structural validation to their
      // own adapter (added in subsequent tasks) — no error here.
      for (let i = 0; i < responses.length; i++) {
        const resp = responses[i];
        const q = attempt.quizQuestions[i];
        if (!resp) continue;
        if (!q) {
          res.status(400).json({ error: "Invalid response for question" });
          return;
        }
        if (q.itemType === "matching") {
          // Guard: a table_construction-shaped response submitted for a matching
          // question must be rejected cleanly (400) not left to crash at runtime.
          if (!Array.isArray((resp as MatchingResponse).pairs)) {
            res.status(400).json({ error: "Response for matching question must have a pairs array" });
            return;
          }
          const matchingPayload = q.payload as { left: { id: string }[]; right: { id: string }[] } | undefined;
          if (!matchingPayload) {
            res.status(400).json({ error: "Invalid response for question" });
            return;
          }
          const leftIds = new Set(matchingPayload.left.map((o) => o.id));
          const rightIds = new Set(matchingPayload.right.map((o) => o.id));
          const seenLeft = new Set<string>();
          for (const pair of (resp as MatchingResponse).pairs) {
            if (
              !leftIds.has(pair.leftId) ||
              !rightIds.has(pair.rightId) ||
              seenLeft.has(pair.leftId)
            ) {
              res.status(400).json({ error: "Invalid matching pair" });
              return;
            }
            seenLeft.add(pair.leftId);
          }
        } else if (q.itemType === "table_construction") {
          // Guard: matching-shaped response submitted for a tc question → 400.
          if (!Array.isArray((resp as TableConstructionResponse).rows)) {
            res.status(400).json({ error: "Response for table_construction question must have a rows array" });
            return;
          }
        } else if (q.itemType === "structured_form") {
          // Guard: non-slots response submitted for a structured_form question → 400.
          const slots = (resp as Partial<SimulationSlotResponse>).slots;
          if (
            typeof slots !== "object" ||
            slots === null ||
            Array.isArray(slots)
          ) {
            res.status(400).json({
              error:
                "Response for structured_form question must have a slots object",
            });
            return;
          }
        } else if (q.itemType === "ordering") {
          // Guard: non-array order submitted for an ordering question → 400.
          if (!Array.isArray((resp as Partial<OrderingResponse>).order)) {
            res.status(400).json({
              error: "Response for ordering question must have an order array",
            });
            return;
          }
        } else if (q.itemType === "annotation_select") {
          // Guard: non-array selectedSpanIds submitted for an annotation question → 400.
          if (!Array.isArray((resp as Partial<AnnotationResponse>).selectedSpanIds)) {
            res.status(400).json({
              error: "Response for annotation_select question must have a selectedSpanIds array",
            });
            return;
          }
        } else if (q.itemType === "stateful_lab") {
          // Guard: state must be an object for a stateful_lab question.
          const labResp = resp as Partial<{ state: unknown }>;
          if (!labResp.state || typeof labResp.state !== "object" || Array.isArray(labResp.state)) {
            res.status(400).json({
              error: "Response for stateful_lab question must have a state object",
            });
            return;
          }
        }
        // Other registered simulation types: structural validation delegated to
        // their adapter (added per simulation task). No error here.
      }
      // Default unanswered responses per simulation type; avoids assuming all
      // simulation types use matching-shaped { pairs: [] } as their empty state.
      quizAnswers = attempt.quizQuestions.map((q, i): QuizAnswer => {
        const resp = responses[i];
        if (resp !== undefined) return resp as QuizAnswer;
        if (q.itemType === "matching") return { pairs: [] } satisfies MatchingResponse;
        if (q.itemType === "table_construction") return { rows: [] } satisfies TableConstructionResponse;
        if (q.itemType === "structured_form")
          return { slots: {} } satisfies SimulationSlotResponse;
        if (q.itemType === "ordering") return { order: [] } satisfies OrderingResponse;
        if (q.itemType === "annotation_select") return { selectedSpanIds: [] } satisfies AnnotationResponse;
        if (q.itemType === "stateful_lab") return { state: {} };
        return null;
      });
    } else {
      // Validate MCQ answers: no extra entries, each non-null answer indexes a
      // real option.
      if (body.answers.length > attempt.quizQuestions.length) {
        res.status(400).json({ error: "Too many answers submitted" });
        return;
      }
      for (let i = 0; i < body.answers.length; i++) {
        const ans = body.answers[i];
        if (ans == null) continue;
        const q = attempt.quizQuestions[i];
        if (!q || !Number.isInteger(ans) || ans < 0 || ans >= q.options.length) {
          res.status(400).json({ error: "Invalid answer index" });
          return;
        }
      }
      quizAnswers = body.answers;
    }

    const graded = gradeQuiz(attempt.quizQuestions, quizAnswers);
    [attempt] = await db
      .update(assessmentAttemptsTable)
      .set({
        quizAnswers,
        quizScore: graded.score,
        updatedAt: new Date(),
      })
      .where(eq(assessmentAttemptsTable.id, attempt.id))
      .returning();

    attempt = await finalizeIfComplete(attempt, assessment, row.job, profile, businessId);
    res.json(serializeAssessmentState(applicationId, assessment, attempt));
  }),
);

router.post(
  "/portal/applications/:id/assessment/video",
  assessmentVideoUpload.single("file"),
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const applicationId = Number(req.params.id);
    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: "Invalid application id" });
      return;
    }
    const questionIndex = Number(req.body.questionIndex);
    if (!Number.isInteger(questionIndex)) {
      res.status(400).json({ error: "Invalid question index" });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }
    const row = await loadApplicationForCandidate(applicationId, businessId, profile.id);
    if (!row) {
      res.status(404).json({ error: "Application not found" });
      return;
    }
    let attempt = await loadAttempt(applicationId);
    if (!attempt) {
      res.status(409).json({ error: "Start the assessment before uploading videos" });
      return;
    }
    if (attempt.status === "completed") {
      res.status(409).json({ error: "Assessment already completed" });
      return;
    }
    const assessment = await loadAssessmentById(attempt.assessmentId, businessId);
    if (!assessment || !assessment.videoEnabled) {
      res.status(404).json({ error: "No video assessment is configured" });
      return;
    }
    if (questionIndex < 0 || questionIndex >= assessment.videoQuestions.length) {
      res.status(400).json({ error: "Question index out of range" });
      return;
    }

    const r2Config = await getR2Config().catch(() => null);
    if (!r2Config) {
      res.status(503).json({ error: "Video storage is not configured" });
      return;
    }

    const fileName = file.originalname || `answer-${questionIndex}.webm`;
    const mimeType = file.mimetype || "video/webm";
    const objectKey = buildAssessmentVideoKey(
      businessId,
      attempt.id,
      questionIndex,
      fileName,
    );

    try {
      await uploadResumeFile(r2Config, objectKey, file.buffer, mimeType);
    } catch (err) {
      logger.warn(
        { err: String(err), businessId, applicationId },
        "assessment video upload failed",
      );
      res.status(502).json({ error: "Failed to store the video. Please try again." });
      return;
    }

    const transcript = await aiTranscribeVideoAnswer(businessId, {
      buffer: file.buffer,
      fileName,
      mimeType,
    });

    const newResponse: VideoResponse = {
      questionIndex,
      question: assessment.videoQuestions[questionIndex],
      objectKey,
      fileName,
      mimeType,
      sizeBytes: file.size,
      uploadStatus: "uploaded",
      durationSeconds: 0,
      transcript,
      aiScore: null,
      aiComment: null,
    };
    const responses = [
      ...attempt.videoResponses.filter((v) => v.questionIndex !== questionIndex),
      newResponse,
    ].sort((a, b) => a.questionIndex - b.questionIndex);

    [attempt] = await db
      .update(assessmentAttemptsTable)
      .set({ videoResponses: responses, updatedAt: new Date() })
      .where(eq(assessmentAttemptsTable.id, attempt.id))
      .returning();

    attempt = await finalizeIfComplete(attempt, assessment, row.job, profile, businessId);
    res.json(serializeAssessmentState(applicationId, assessment, attempt));
  }),
);

router.post(
  "/portal/profile/resume",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const profile = await loadProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "Candidate profile not found" });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const extraction = await extractResumeText(
      file.buffer,
      file.originalname,
      businessId,
    );
    if (!extraction.ok) {
      res.status(422).json({ error: extraction.error });
      return;
    }

    const resumeText = extraction.text;
    const aiParsed = await aiParseResume(businessId, { resumeText });
    const parsed =
      aiParsed ??
      parseResume({ resumeText, currentTitle: null, currentCompany: null });

    const [updated] = await db
      .update(candidatesTable)
      .set({
        resumeText,
        resumeFileName: file.originalname,
        parsedResume: parsed,
        yearsOfExperience: parsed.yearsOfExperience,
      })
      .where(eq(candidatesTable.id, profile.id))
      .returning();

    // R2 upload — non-fatal; track status in candidate_files.
    const r2Config = await getR2Config().catch(() => null);
    if (r2Config) {
      const objectKey = buildObjectKey(businessId, profile.id, file.originalname);
      const mimeType = file.mimetype || "application/octet-stream";

      // Demote any prior primary file so only the latest is primary.
      await db
        .update(candidateFilesTable)
        .set({ isPrimary: false })
        .where(
          and(
            eq(candidateFilesTable.candidateId, profile.id),
            eq(candidateFilesTable.isPrimary, true),
          ),
        );

      const [fileRow] = await db
        .insert(candidateFilesTable)
        .values({
          businessId,
          candidateId: profile.id,
          objectKey,
          originalName: file.originalname,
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
          logger.warn(
            { err: String(err), businessId, candidateId: profile.id },
            "r2: portal resume upload failed",
          );
        });
    }

    res.json(serializeProfile(updated));
  }),
);

export default router;

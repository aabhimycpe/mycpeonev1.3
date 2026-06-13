import { Router, type IRouter } from "express";
import {
  db,
  assessmentProfilesTable,
  questionBankItemsTable,
  assessmentProfileItemsTable,
  questionGenerationBatchesTable,
  businessAssessmentSettingsTable,
  type AssessmentProfile,
  type QuestionBankItem,
} from "@workspace/db";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { asyncHandler } from "../lib/asyncHandler";
import { requireBusinessAdmin } from "../lib/auth";
import {
  aiGenerateQuizQuestions,
  aiGenerateMatchingItems,
  aiGenerateTableConstructionItems,
  aiGenerateStructuredFormItems,
  aiGenerateOrderingItems,
  aiGenerateAnnotationSelectItems,
  aiGenerateStatefulLabItems,
  aiSuggestIndustrySkills,
} from "../lib/aiClient";
import {
  generateQuizQuestions,
  generateMatchingItems,
  generateTableConstructionItems,
  generateStructuredFormItems,
  generateOrderingItems,
  generateAnnotationSelectItems,
  generateStatefulLabItems,
} from "../lib/mockAI";
import {
  contentHash,
  simulationContentHash,
  normalizeSourceMode,
} from "../lib/questionBank";
import { adapterRegistry } from "../lib/assessmentLogic";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// Drizzle wraps the underlying pg error: its own message is only "Failed
// query: …" (no constraint name), so the original Postgres error — carrying
// code 23505 (unique_violation) and the constraint name — lives in `.cause`.
// Detect a specific unique-index violation by unwrapping the cause chain.
function isUniqueViolation(err: unknown, constraint: string): boolean {
  let cur: unknown = err;
  for (let i = 0; i < 5 && cur; i++) {
    const e = cur as { code?: string; constraint?: string; cause?: unknown };
    if (e.code === "23505" && (!constraint || e.constraint === constraint)) {
      return true;
    }
    cur = e.cause;
  }
  return false;
}

// Every L&D question-bank endpoint is a business-admin curation action.
router.use(requireBusinessAdmin);

const SOURCE_MODES = ["auto", "bank"] as const;
const ITEM_STATUSES = ["draft", "in_review", "approved", "archived"] as const;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;
const SCREENING_POLICIES = [
  "auto_screen",
  "no_screening",
  "default_profile",
] as const;

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

function serializeProfile(
  row: AssessmentProfile,
  curatedApprovedCount: number,
) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    assessmentCategory:
      row.assessmentCategory === "simulation" ? "simulation" : "mcq",
    skills: row.skills,
    sourceMode: normalizeSourceMode(row.sourceMode),
    questionCount: row.questionCount,
    passScore: row.passScore,
    difficultyMix: row.difficultyMix,
    isActive: row.isActive,
    curatedApprovedCount,
    // True when bank mode is selected but there aren't enough approved
    // curated items to fill a quiz — drives the admin warning.
    lowPool:
      normalizeSourceMode(row.sourceMode) === "bank" &&
      curatedApprovedCount < row.questionCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Admin context: the correct answer IS included (authoring/review surface).
function serializeItem(row: QuestionBankItem) {
  const itemType = row.itemType ?? "mcq";
  return {
    id: row.id,
    profileId: row.profileId,
    itemType,
    // simulationType mirrors itemType for simulation items and is null for MCQ.
    // Clients may use either field; simulationType is the canonical discriminator
    // for non-MCQ items going forward.
    simulationType: itemType !== "mcq" ? itemType : null,
    question: row.question,
    options: row.options,
    correctIndex: row.correctIndex,
    payload: row.payload,
    answerKey: row.answerKey,
    gradingConfig: row.gradingConfig,
    skill: row.skill,
    difficulty: row.difficulty,
    language: row.language,
    status: row.status,
    source: row.source,
    generationBatchId: row.generationBatchId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Count of approved items curated into each profile, in one grouped query.
async function loadCuratedApprovedCounts(
  businessId: number,
  profileIds: number[],
): Promise<Map<number, number>> {
  if (profileIds.length === 0) return new Map();
  const rows = await db
    .select({
      profileId: assessmentProfileItemsTable.profileId,
      count: sql<number>`count(*)::int`,
    })
    .from(assessmentProfileItemsTable)
    .innerJoin(
      questionBankItemsTable,
      eq(assessmentProfileItemsTable.itemId, questionBankItemsTable.id),
    )
    .where(
      and(
        eq(assessmentProfileItemsTable.businessId, businessId),
        inArray(assessmentProfileItemsTable.profileId, profileIds),
        eq(questionBankItemsTable.status, "approved"),
      ),
    )
    .groupBy(assessmentProfileItemsTable.profileId);
  return new Map(rows.map((r) => [r.profileId, Number(r.count)]));
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

const ProfileBody = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional().default(""),
  assessmentCategory: z.enum(["mcq", "simulation"]).optional().default("mcq"),
  skills: z.array(z.string().trim().min(1)).max(50).optional().default([]),
  sourceMode: z.enum(SOURCE_MODES).optional().default("auto"),
  questionCount: z.number().int().min(1).max(50).optional().default(5),
  passScore: z.number().int().min(0).max(100).optional().default(60),
  difficultyMix: z.record(z.string(), z.number().int().min(0)).optional(),
  isActive: z.boolean().optional(),
});

router.get(
  "/ld/assessment-profiles",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const rows = await db
      .select()
      .from(assessmentProfilesTable)
      .where(eq(assessmentProfilesTable.businessId, businessId))
      .orderBy(desc(assessmentProfilesTable.createdAt));
    const counts = await loadCuratedApprovedCounts(
      businessId,
      rows.map((r) => r.id),
    );
    res.json(rows.map((r) => serializeProfile(r, counts.get(r.id) ?? 0)));
  }),
);

router.post(
  "/ld/assessment-profiles",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = ProfileBody.parse(req.body);
    // Names are unique per (business, category): an MCQ and a Simulation may
    // share a name, but two profiles of the same category may not. Pre-check
    // for a friendly 409 (the DB unique index is the source of truth; the
    // catch below stays as a race-condition fallback).
    const [dup] = await db
      .select({ id: assessmentProfilesTable.id })
      .from(assessmentProfilesTable)
      .where(
        and(
          eq(assessmentProfilesTable.businessId, businessId),
          eq(assessmentProfilesTable.name, body.name),
          eq(assessmentProfilesTable.assessmentCategory, body.assessmentCategory),
        ),
      )
      .limit(1);
    if (dup) {
      res.status(409).json({ error: "A profile with that name already exists" });
      return;
    }
    try {
      const [row] = await db
        .insert(assessmentProfilesTable)
        .values({
          businessId,
          name: body.name,
          description: body.description,
          assessmentCategory: body.assessmentCategory,
          skills: body.skills,
          sourceMode: body.sourceMode,
          questionCount: body.questionCount,
          passScore: body.passScore,
          difficultyMix: body.difficultyMix ?? {},
          isActive: body.isActive ?? true,
        })
        .returning();
      res.status(201).json(serializeProfile(row, 0));
    } catch (err) {
      if (isUniqueViolation(err, "assessment_profiles_biz_name_idx")) {
        res.status(409).json({ error: "A profile with that name already exists" });
        return;
      }
      throw err;
    }
  }),
);

router.post(
  "/ld/assessment-profiles/suggest-skills",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const { name, existingSkills } = (req.body ?? {}) as {
      name?: string;
      existingSkills?: unknown;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: "name is required" });
      return;
    }
    const safe = Array.isArray(existingSkills)
      ? (existingSkills as unknown[]).filter((s): s is string => typeof s === "string")
      : [];
    const skills = await aiSuggestIndustrySkills(businessId, {
      industryName: name.trim(),
      existingSkills: safe,
    });
    res.json({ skills: skills ?? [] });
  }),
);

router.patch(
  "/ld/assessment-profiles/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const body = ProfileBody.partial().parse(req.body);
    const update: Record<string, unknown> = {};
    if (body.name !== undefined) update.name = body.name;
    if (body.description !== undefined) update.description = body.description;
    if (body.skills !== undefined) update.skills = body.skills;
    if (body.sourceMode !== undefined) update.sourceMode = body.sourceMode;
    if (body.questionCount !== undefined) update.questionCount = body.questionCount;
    if (body.passScore !== undefined) update.passScore = body.passScore;
    if (body.difficultyMix !== undefined) update.difficultyMix = body.difficultyMix;
    if (body.isActive !== undefined) update.isActive = body.isActive;
    if (Object.keys(update).length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }
    let row;
    try {
      [row] = await db
        .update(assessmentProfilesTable)
        .set(update)
        .where(
          and(
            eq(assessmentProfilesTable.id, id),
            eq(assessmentProfilesTable.businessId, businessId),
          ),
        )
        .returning();
    } catch (err) {
      // Renaming to a name already used by another profile of the same
      // category collides with the per-category unique index.
      if (isUniqueViolation(err, "assessment_profiles_biz_name_idx")) {
        res.status(409).json({ error: "A profile with that name already exists" });
        return;
      }
      throw err;
    }
    if (!row) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    const counts = await loadCuratedApprovedCounts(businessId, [id]);
    res.json(serializeProfile(row, counts.get(id) ?? 0));
  }),
);

router.delete(
  "/ld/assessment-profiles/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const [row] = await db
      .delete(assessmentProfilesTable)
      .where(
        and(
          eq(assessmentProfilesTable.id, id),
          eq(assessmentProfilesTable.businessId, businessId),
        ),
      )
      .returning();
    if (!row) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Bank items
// ---------------------------------------------------------------------------

const MatchingOptionInput = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(500),
});
const MatchingPayloadInput = z.object({
  prompt: z.string().trim().min(3).max(2000),
  left: z.array(MatchingOptionInput).min(2).max(8),
  right: z.array(MatchingOptionInput).min(2).max(8),
  ui: z
    .object({
      shuffleLeft: z.boolean().optional(),
      shuffleRight: z.boolean().optional(),
    })
    .optional(),
});
const MatchingAnswerKeyInput = z.object({
  pairs: z
    .array(
      z.object({
        leftId: z.string().trim().min(1),
        rightId: z.string().trim().min(1),
        points: z.number().int().min(1).optional(),
      }),
    )
    .min(1),
  partialCredit: z
    .enum(["proportional", "all_or_nothing"])
    .optional()
    .default("proportional"),
});

const TableConstructionColumnInput = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(200),
  inputType: z.enum(["text", "number", "select"]),
  options: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
});
const TableConstructionRowInput = z.object({
  cells: z.record(z.string(), z.union([z.string(), z.number()])),
});
const TableConstructionValidationRuleInput = z.union([
  z.object({
    type: z.literal("sum_equal"),
    colIds: z.array(z.string()),
    expected: z.number(),
  }),
  z.object({
    type: z.literal("min_rows"),
    n: z.number().int().min(1),
  }),
]);
const TableConstructionPayloadInput = z.object({
  version: z.number().int().min(1).optional().default(1),
  type: z.literal("table_construction"),
  prompt: z.string().trim().min(3).max(2000),
  stimulus: z.string().trim().max(5000).optional(),
  columns: z.array(TableConstructionColumnInput).min(1).max(10),
  contextRows: z.array(TableConstructionRowInput).max(20).optional(),
  validationRules: z.array(TableConstructionValidationRuleInput).optional(),
});
const TableConstructionAnswerKeyInput = z.object({
  expectedRows: z.array(TableConstructionRowInput).min(1).max(20),
  orderMatters: z.boolean().optional().default(false),
  partialCredit: z
    .enum(["proportional", "all_or_nothing"])
    .optional()
    .default("proportional"),
  validationRules: z.array(TableConstructionValidationRuleInput).optional(),
});

const StructuredFormFieldInput = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(300),
  inputType: z.enum(["number", "text", "select", "date", "checkbox"]),
  options: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  prefillValue: z.string().max(500).optional(),
  formula: z.string().max(1000).optional(),
  inputSlotId: z.string().trim().min(1).max(120).optional(),
  suffix: z.string().max(50).optional(),
  prefix: z.string().max(50).optional(),
});
const StructuredFormPayloadInput = z.object({
  version: z.number().int().min(1).optional().default(1),
  type: z.literal("structured_form"),
  prompt: z.string().trim().min(3).max(2000),
  stimulus: z.string().trim().max(5000).optional(),
  fields: z.array(StructuredFormFieldInput).min(1).max(30),
});
const StructuredFormSlotInput = z.object({
  expected: z.string().max(1000),
  points: z.number().int().min(1).max(100),
  tolerance: z.number().min(0).optional(),
  comparator: z.enum(["numeric", "text"]),
});
const StructuredFormAnswerKeyInput = z.object({
  slots: z.record(z.string(), StructuredFormSlotInput),
  partialCredit: z
    .enum(["proportional", "all_or_nothing"])
    .optional()
    .default("proportional"),
});

const OrderingItemInput = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(500),
});
const OrderingPayloadInput = z.object({
  version: z.number().int().min(1).optional().default(1),
  type: z.literal("ordering"),
  prompt: z.string().trim().min(3).max(2000),
  stimulus: z.string().trim().max(5000).optional(),
  items: z.array(OrderingItemInput).min(2).max(20),
});
const OrderingAnswerKeyInput = z.object({
  correctOrder: z.array(z.string().min(1)).min(2).max(20),
  gradingMode: z
    .enum(["exact_position", "adjacent_pairs", "all_or_nothing"])
    .optional()
    .default("exact_position"),
  pointsPerItem: z.number().int().min(1).max(10).optional().default(1),
});

const AnnotationSpanInput = z.object({
  id: z.string().trim().min(1).max(120),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  label: z.string().trim().max(200).optional(),
});
const AnnotationPayloadInput = z.object({
  version: z.number().int().min(1).optional().default(1),
  type: z.literal("annotation_select"),
  prompt: z.string().trim().min(3).max(2000),
  documentText: z.string().trim().min(10).max(10000),
  spans: z.array(AnnotationSpanInput).min(2).max(50),
  maxSelections: z.number().int().min(1).max(50).optional(),
  explanationRequired: z.boolean().optional().default(false),
});
const AnnotationAnswerKeyInput = z.object({
  targetSpanIds: z.array(z.string().min(1)).min(1).max(50),
  falsePositivePenalty: z.number().min(0).max(5).optional().default(0),
  partialCredit: z
    .enum(["proportional", "all_or_nothing"])
    .optional()
    .default("proportional"),
});

const LabFieldSchemaInput = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(300),
  fieldType: z.enum(["text", "number", "boolean", "select", "code", "cli"]),
  options: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  editable: z.boolean(),
  prefillValue: z.string().max(5000).optional(),
});
const StatefulLabPayloadInput = z.object({
  version: z.number().int().min(1).optional().default(1),
  type: z.literal("stateful_lab"),
  prompt: z.string().trim().min(3).max(2000),
  stimulus: z.string().trim().max(5000).optional(),
  labType: z.enum(["config_panel", "code_fix", "cli_steps"]),
  initialState: z.record(z.string(), z.unknown()),
  schema: z.array(LabFieldSchemaInput).min(1).max(30),
});
const AssertionInput = z.object({
  id: z.string().trim().min(1).max(120),
  slotId: z.string().trim().min(1).max(120),
  operator: z.enum(["eq", "contains", "regex", "not_eq"]),
  expected: z.string().max(5000),
  points: z.number().positive().max(100),
});
const StatefulLabAnswerKeyInput = z.object({
  assertions: z.array(AssertionInput).min(1).max(50),
  partialCredit: z
    .enum(["proportional", "all_or_nothing"])
    .optional()
    .default("proportional"),
});

const ItemBody = z.object({
  profileId: z.number().int().positive().nullable().optional(),
  // itemType: top-level discriminator. "mcq" (default) or a simulation type key.
  // simulationType: optional alias that takes precedence over itemType — allows
  // clients to keep itemType="simulation" for display while sending the concrete
  // type here, or simply omit itemType and set simulationType directly.
  itemType: z.string().min(1).optional().default("mcq"),
  simulationType: z.string().min(1).optional(),
  // MCQ fields (required when itemType=mcq).
  question: z.string().trim().min(5).max(2000).optional(),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(6).optional(),
  correctIndex: z.number().int().min(0).optional(),
  // Simulation fields. payload and answerKey are parsed generically here and
  // validated type-specifically below (matching or table_construction).
  payload: z.record(z.string(), z.unknown()).optional(),
  answerKey: z.record(z.string(), z.unknown()).optional(),
  gradingConfig: z.record(z.string(), z.unknown()).optional(),
  skill: z.string().trim().min(1).max(120).optional().default("general"),
  difficulty: z.enum(DIFFICULTIES).optional().default("medium"),
  language: z.string().trim().min(2).max(10).optional().default("en"),
});

function validateOptionIndex(options: string[], correctIndex: number): boolean {
  return correctIndex >= 0 && correctIndex < options.length;
}

// Validates a matching payload + answer key are internally consistent: every
// pair references an existing left/right option id, each left id is used at most
// once, and at least one valid pair exists. Returns an error string or null.
function validateMatching(
  payload: z.infer<typeof MatchingPayloadInput>,
  answerKey: z.infer<typeof MatchingAnswerKeyInput>,
): string | null {
  const leftIds = new Set(payload.left.map((o) => o.id));
  const rightIds = new Set(payload.right.map((o) => o.id));
  if (leftIds.size !== payload.left.length) {
    return "Left items have duplicate ids";
  }
  if (rightIds.size !== payload.right.length) {
    return "Right items have duplicate ids";
  }
  const seenLeft = new Set<string>();
  for (const pair of answerKey.pairs) {
    if (!leftIds.has(pair.leftId)) {
      return `Answer key references unknown left id "${pair.leftId}"`;
    }
    if (!rightIds.has(pair.rightId)) {
      return `Answer key references unknown right id "${pair.rightId}"`;
    }
    if (seenLeft.has(pair.leftId)) {
      return `Answer key maps left id "${pair.leftId}" more than once`;
    }
    seenLeft.add(pair.leftId);
  }
  return null;
}

router.get(
  "/ld/question-bank",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const conds = [eq(questionBankItemsTable.businessId, businessId)];
    const status = req.query.status;
    if (typeof status === "string" && ITEM_STATUSES.includes(status as never)) {
      conds.push(eq(questionBankItemsTable.status, status));
    }
    const profileId = Number(req.query.profileId);
    if (Number.isInteger(profileId)) {
      conds.push(eq(questionBankItemsTable.profileId, profileId));
    }
    const batchId = Number(req.query.batchId);
    if (Number.isInteger(batchId)) {
      conds.push(eq(questionBankItemsTable.generationBatchId, batchId));
    }
    const rows = await db
      .select()
      .from(questionBankItemsTable)
      .where(and(...conds))
      .orderBy(desc(questionBankItemsTable.createdAt));
    res.json(rows.map(serializeItem));
  }),
);

router.post(
  "/ld/question-bank",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = ItemBody.parse(req.body);
    // simulationType takes precedence when provided; itemType is the fallback.
    const effectiveType = body.simulationType ?? body.itemType;
    // Reject unknown simulation types up front so they never reach the DB.
    if (effectiveType !== "mcq" && !adapterRegistry.has(effectiveType)) {
      res.status(400).json({
        error: `Unsupported simulation type: "${effectiveType}". Must be "mcq" or a registered simulation type.`,
      });
      return;
    }
    const values: typeof questionBankItemsTable.$inferInsert = {
      businessId,
      profileId: body.profileId ?? null,
      itemType: effectiveType,
      question: "",
      skill: body.skill,
      difficulty: body.difficulty,
      language: body.language,
      status: "draft",
      source: "manual",
      contentHash: "",
      createdBy: req.user!.id,
    };
    if (effectiveType === "matching") {
      const parsed = body.payload ? MatchingPayloadInput.safeParse(body.payload) : { success: false as const };
      const parsedKey = body.answerKey ? MatchingAnswerKeyInput.safeParse(body.answerKey) : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res
          .status(400)
          .json({ error: "Matching items require valid payload and answerKey" });
        return;
      }
      const matchingPayload = parsed.data;
      const matchingAnswerKey = parsedKey.data;
      const matchingError = validateMatching(matchingPayload, matchingAnswerKey);
      if (matchingError) {
        res.status(400).json({ error: matchingError });
        return;
      }
      values.question = matchingPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = matchingPayload;
      values.answerKey = matchingAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(
        "matching",
        matchingPayload,
        matchingAnswerKey,
      );
    } else if (effectiveType === "table_construction") {
      const parsed = body.payload
        ? TableConstructionPayloadInput.safeParse(body.payload)
        : { success: false as const };
      const parsedKey = body.answerKey
        ? TableConstructionAnswerKeyInput.safeParse(body.answerKey)
        : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res
          .status(400)
          .json({ error: "Table construction items require valid payload and answerKey" });
        return;
      }
      const tcPayload = parsed.data;
      const tcAnswerKey = parsedKey.data;
      if (tcAnswerKey.expectedRows.length < 1) {
        res.status(400).json({ error: "Table construction items require at least one expected row" });
        return;
      }
      values.question = tcPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = tcPayload;
      values.answerKey = tcAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash("table_construction", tcPayload, tcAnswerKey);
    } else if (effectiveType === "structured_form") {
      const parsed = body.payload
        ? StructuredFormPayloadInput.safeParse(body.payload)
        : { success: false as const };
      const parsedKey = body.answerKey
        ? StructuredFormAnswerKeyInput.safeParse(body.answerKey)
        : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res.status(400).json({
          error: "Structured form items require valid payload and answerKey",
        });
        return;
      }
      const sfPayload = parsed.data;
      const sfAnswerKey = parsedKey.data;
      const inputSlotIds = new Set(
        sfPayload.fields
          .filter((f) => f.inputSlotId)
          .map((f) => f.inputSlotId!),
      );
      if (inputSlotIds.size === 0) {
        res.status(400).json({
          error: "Structured form items must have at least one field with inputSlotId",
        });
        return;
      }
      for (const slotId of Object.keys(sfAnswerKey.slots)) {
        if (!inputSlotIds.has(slotId)) {
          res.status(400).json({
            error: `Answer key slot "${slotId}" has no corresponding field with inputSlotId`,
          });
          return;
        }
      }
      values.question = sfPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = sfPayload;
      values.answerKey = sfAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(
        "structured_form",
        sfPayload,
        sfAnswerKey,
      );
    } else if (effectiveType === "ordering") {
      const parsed = body.payload
        ? OrderingPayloadInput.safeParse(body.payload)
        : { success: false as const };
      const parsedKey = body.answerKey
        ? OrderingAnswerKeyInput.safeParse(body.answerKey)
        : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res.status(400).json({
          error: "Ordering items require valid payload and answerKey",
        });
        return;
      }
      const ordPayload = parsed.data;
      const ordAnswerKey = parsedKey.data;
      const itemIds = new Set(ordPayload.items.map((it) => it.id));
      if (itemIds.size !== ordPayload.items.length) {
        res.status(400).json({ error: "Ordering items have duplicate ids" });
        return;
      }
      if (ordAnswerKey.correctOrder.length !== ordPayload.items.length) {
        res.status(400).json({
          error: "correctOrder length must equal the number of items",
        });
        return;
      }
      for (const id of ordAnswerKey.correctOrder) {
        if (!itemIds.has(id)) {
          res.status(400).json({
            error: `correctOrder references unknown item id "${id}"`,
          });
          return;
        }
      }
      values.question = ordPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = ordPayload;
      values.answerKey = ordAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(
        "ordering",
        ordPayload,
        ordAnswerKey,
      );
    } else if (effectiveType === "annotation_select") {
      const parsed = body.payload
        ? AnnotationPayloadInput.safeParse(body.payload)
        : { success: false as const };
      const parsedKey = body.answerKey
        ? AnnotationAnswerKeyInput.safeParse(body.answerKey)
        : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res.status(400).json({
          error: "Annotation items require valid payload and answerKey",
        });
        return;
      }
      const annPayload = parsed.data;
      const annAnswerKey = parsedKey.data;
      const spanIds = new Set(annPayload.spans.map((s) => s.id));
      if (spanIds.size !== annPayload.spans.length) {
        res.status(400).json({ error: "Annotation spans have duplicate ids" });
        return;
      }
      for (const id of annAnswerKey.targetSpanIds) {
        if (!spanIds.has(id)) {
          res.status(400).json({
            error: `targetSpanIds references unknown span id "${id}"`,
          });
          return;
        }
      }
      if (annAnswerKey.targetSpanIds.length >= annPayload.spans.length) {
        res.status(400).json({
          error: "At least one span must be a non-target (distractor)",
        });
        return;
      }
      values.question = annPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = annPayload;
      values.answerKey = annAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(
        "annotation_select",
        annPayload,
        annAnswerKey,
      );
    } else if (effectiveType === "stateful_lab") {
      const parsed = body.payload
        ? StatefulLabPayloadInput.safeParse(body.payload)
        : { success: false as const };
      const parsedKey = body.answerKey
        ? StatefulLabAnswerKeyInput.safeParse(body.answerKey)
        : { success: false as const };
      if (!parsed.success || !parsedKey.success) {
        res.status(400).json({
          error: "Stateful lab items require valid payload and answerKey",
        });
        return;
      }
      const labPayload = parsed.data;
      const labAnswerKey = parsedKey.data;
      const schemaIds = new Set(labPayload.schema.map((f) => f.id));
      if (schemaIds.size !== labPayload.schema.length) {
        res.status(400).json({ error: "Stateful lab schema fields have duplicate ids" });
        return;
      }
      for (const a of labAnswerKey.assertions) {
        if (!schemaIds.has(a.slotId)) {
          res.status(400).json({
            error: `Assertion references unknown field id "${a.slotId}"`,
          });
          return;
        }
      }
      values.question = labPayload.prompt;
      values.options = [];
      values.correctIndex = null;
      values.payload = labPayload;
      values.answerKey = labAnswerKey;
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(
        "stateful_lab",
        labPayload,
        labAnswerKey,
      );
    } else if (effectiveType === "mcq") {
      if (!body.question || !body.options || body.correctIndex === undefined) {
        res
          .status(400)
          .json({ error: "MCQ items require question, options and correctIndex" });
        return;
      }
      if (!validateOptionIndex(body.options, body.correctIndex)) {
        res.status(400).json({ error: "correctIndex out of range" });
        return;
      }
      values.question = body.question;
      values.options = body.options;
      values.correctIndex = body.correctIndex;
      values.contentHash = contentHash(body.question, body.options);
    } else {
      // Future registered simulation types: payload/answerKey handling will be
      // added in their own task. For now, require at minimum a question text.
      if (!body.payload) {
        res.status(400).json({ error: `Simulation type "${effectiveType}" requires a payload` });
        return;
      }
      values.question = String((body.payload as Record<string, unknown>).prompt ?? "");
      values.options = [];
      values.correctIndex = null;
      values.payload = body.payload;
      values.answerKey = body.answerKey ?? {};
      values.gradingConfig = body.gradingConfig ?? {};
      values.contentHash = simulationContentHash(effectiveType, body.payload, body.answerKey ?? {});
    }
    try {
      const [row] = await db
        .insert(questionBankItemsTable)
        .values(values)
        .returning();
      res.status(201).json(serializeItem(row));
    } catch (err) {
      if (String(err).includes("question_bank_items_biz_hash_idx")) {
        res.status(409).json({ error: "An identical question already exists" });
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  "/ld/question-bank/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const body = ItemBody.partial().parse(req.body);
    const [existing] = await db
      .select()
      .from(questionBankItemsTable)
      .where(
        and(
          eq(questionBankItemsTable.id, id),
          eq(questionBankItemsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    // itemType is immutable after creation; the existing row drives which
    // content fields are validated/updated. Reject items whose stored type
    // is no longer in the registry (e.g. adapter was removed after creation).
    const existingType = existing.itemType ?? "mcq";
    if (existingType !== "mcq" && !adapterRegistry.has(existingType)) {
      res.status(400).json({
        error: `Cannot update item: simulation type "${existingType}" is not supported by this server.`,
      });
      return;
    }
    const update: Record<string, unknown> = {};
    if (existing.itemType === "matching") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? MatchingPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? MatchingAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res
          .status(400)
          .json({ error: "Matching items require valid payload and answerKey" });
        return;
      }
      const matchingPayload = parsedPayload.data;
      const matchingAnswerKey = parsedKey.data;
      const matchingError = validateMatching(matchingPayload, matchingAnswerKey);
      if (matchingError) {
        res.status(400).json({ error: matchingError });
        return;
      }
      update.question = matchingPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = matchingPayload;
      update.answerKey = matchingAnswerKey;
      update.contentHash = simulationContentHash("matching", matchingPayload, matchingAnswerKey);
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else if (existing.itemType === "table_construction") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? TableConstructionPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? TableConstructionAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res
          .status(400)
          .json({ error: "Table construction items require valid payload and answerKey" });
        return;
      }
      const tcPayload = parsedPayload.data;
      const tcAnswerKey = parsedKey.data;
      update.question = tcPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = tcPayload;
      update.answerKey = tcAnswerKey;
      update.contentHash = simulationContentHash("table_construction", tcPayload, tcAnswerKey);
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else if (existing.itemType === "structured_form") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? StructuredFormPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? StructuredFormAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res.status(400).json({
          error: "Structured form items require valid payload and answerKey",
        });
        return;
      }
      const sfPayload = parsedPayload.data;
      const sfAnswerKey = parsedKey.data;
      const inputSlotIds = new Set(
        sfPayload.fields
          .filter((f) => f.inputSlotId)
          .map((f) => f.inputSlotId!),
      );
      if (inputSlotIds.size === 0) {
        res.status(400).json({
          error: "Structured form items must have at least one field with inputSlotId",
        });
        return;
      }
      for (const slotId of Object.keys(sfAnswerKey.slots)) {
        if (!inputSlotIds.has(slotId)) {
          res.status(400).json({
            error: `Answer key slot "${slotId}" has no corresponding field with inputSlotId`,
          });
          return;
        }
      }
      update.question = sfPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = sfPayload;
      update.answerKey = sfAnswerKey;
      update.contentHash = simulationContentHash(
        "structured_form",
        sfPayload,
        sfAnswerKey,
      );
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else if (existing.itemType === "ordering") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? OrderingPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? OrderingAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res.status(400).json({
          error: "Ordering items require valid payload and answerKey",
        });
        return;
      }
      const ordPayload = parsedPayload.data;
      const ordAnswerKey = parsedKey.data;
      const itemIds = new Set(ordPayload.items.map((it) => it.id));
      if (itemIds.size !== ordPayload.items.length) {
        res.status(400).json({ error: "Ordering items have duplicate ids" });
        return;
      }
      if (ordAnswerKey.correctOrder.length !== ordPayload.items.length) {
        res.status(400).json({
          error: "correctOrder length must equal the number of items",
        });
        return;
      }
      for (const id of ordAnswerKey.correctOrder) {
        if (!itemIds.has(id)) {
          res.status(400).json({
            error: `correctOrder references unknown item id "${id}"`,
          });
          return;
        }
      }
      update.question = ordPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = ordPayload;
      update.answerKey = ordAnswerKey;
      update.contentHash = simulationContentHash(
        "ordering",
        ordPayload,
        ordAnswerKey,
      );
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else if (existing.itemType === "annotation_select") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? AnnotationPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? AnnotationAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res.status(400).json({
          error: "Annotation items require valid payload and answerKey",
        });
        return;
      }
      const annPayload = parsedPayload.data;
      const annAnswerKey = parsedKey.data;
      const spanIds = new Set(annPayload.spans.map((s) => s.id));
      if (spanIds.size !== annPayload.spans.length) {
        res.status(400).json({ error: "Annotation spans have duplicate ids" });
        return;
      }
      for (const id of annAnswerKey.targetSpanIds) {
        if (!spanIds.has(id)) {
          res.status(400).json({
            error: `targetSpanIds references unknown span id "${id}"`,
          });
          return;
        }
      }
      if (annAnswerKey.targetSpanIds.length >= annPayload.spans.length) {
        res.status(400).json({
          error: "At least one span must be a non-target (distractor)",
        });
        return;
      }
      update.question = annPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = annPayload;
      update.answerKey = annAnswerKey;
      update.contentHash = simulationContentHash(
        "annotation_select",
        annPayload,
        annAnswerKey,
      );
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else if (existing.itemType === "stateful_lab") {
      const rawPayload = body.payload ?? existing.payload;
      const rawKey = body.answerKey ?? existing.answerKey;
      const parsedPayload = rawPayload
        ? StatefulLabPayloadInput.safeParse(rawPayload)
        : { success: false as const };
      const parsedKey = rawKey
        ? StatefulLabAnswerKeyInput.safeParse(rawKey)
        : { success: false as const };
      if (!parsedPayload.success || !parsedKey.success) {
        res.status(400).json({
          error: "Stateful lab items require valid payload and answerKey",
        });
        return;
      }
      const labPayload = parsedPayload.data;
      const labAnswerKey = parsedKey.data;
      const schemaIds = new Set(labPayload.schema.map((f) => f.id));
      if (schemaIds.size !== labPayload.schema.length) {
        res.status(400).json({ error: "Stateful lab schema fields have duplicate ids" });
        return;
      }
      for (const a of labAnswerKey.assertions) {
        if (!schemaIds.has(a.slotId)) {
          res.status(400).json({
            error: `Assertion references unknown field id "${a.slotId}"`,
          });
          return;
        }
      }
      update.question = labPayload.prompt;
      update.options = [];
      update.correctIndex = null;
      update.payload = labPayload;
      update.answerKey = labAnswerKey;
      update.contentHash = simulationContentHash(
        "stateful_lab",
        labPayload,
        labAnswerKey,
      );
      if (body.gradingConfig !== undefined)
        update.gradingConfig = body.gradingConfig;
    } else {
      const question = body.question ?? existing.question;
      const options = body.options ?? existing.options;
      const correctIndex = body.correctIndex ?? existing.correctIndex;
      if (correctIndex === null || !validateOptionIndex(options, correctIndex)) {
        res.status(400).json({ error: "correctIndex out of range" });
        return;
      }
      update.question = question;
      update.options = options;
      update.correctIndex = correctIndex;
      update.contentHash = contentHash(question, options);
    }
    if (body.profileId !== undefined) update.profileId = body.profileId;
    if (body.skill !== undefined) update.skill = body.skill;
    if (body.difficulty !== undefined) update.difficulty = body.difficulty;
    if (body.language !== undefined) update.language = body.language;
    try {
      const [row] = await db
        .update(questionBankItemsTable)
        .set(update)
        .where(
          and(
            eq(questionBankItemsTable.id, id),
            eq(questionBankItemsTable.businessId, businessId),
          ),
        )
        .returning();
      res.json(serializeItem(row));
    } catch (err) {
      if (String(err).includes("question_bank_items_biz_hash_idx")) {
        res.status(409).json({ error: "An identical question already exists" });
        return;
      }
      throw err;
    }
  }),
);

const BulkStatusBody = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
  status: z.enum(ITEM_STATUSES),
});

router.post(
  "/ld/question-bank/bulk-status",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = BulkStatusBody.parse(req.body);
    const rows = await db
      .update(questionBankItemsTable)
      .set({ status: body.status })
      .where(
        and(
          eq(questionBankItemsTable.businessId, businessId),
          inArray(questionBankItemsTable.id, body.ids),
        ),
      )
      .returning({ id: questionBankItemsTable.id });
    res.json({ updated: rows.length });
  }),
);

// ---------------------------------------------------------------------------
// Bulk import (dry-run / commit)
// ---------------------------------------------------------------------------

const ImportRow = z.object({
  question: z.string().trim().min(5),
  options: z.array(z.string().trim().min(1)).min(2).max(6),
  correctIndex: z.number().int().min(0),
  skill: z.string().trim().min(1).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  language: z.string().trim().optional(),
  profileId: z.number().int().positive().nullable().optional(),
});

const ImportBody = z.object({
  mode: z.enum(["dry_run", "commit"]),
  items: z.array(z.unknown()).min(1).max(1000),
});

router.post(
  "/ld/question-bank/import",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = ImportBody.parse(req.body);

    const existing = await db
      .select({ hash: questionBankItemsTable.contentHash })
      .from(questionBankItemsTable)
      .where(eq(questionBankItemsTable.businessId, businessId));
    const existingHashes = new Set(existing.map((e) => e.hash));
    const seenInBatch = new Set<string>();

    type RowResult = {
      row: number;
      status: "valid" | "duplicate" | "invalid";
      error?: string;
      hash?: string;
    };
    const results: RowResult[] = [];
    const toInsert: Array<typeof questionBankItemsTable.$inferInsert> = [];

    body.items.forEach((raw, i) => {
      const parsed = ImportRow.safeParse(raw);
      if (!parsed.success) {
        results.push({
          row: i,
          status: "invalid",
          error: parsed.error.issues[0]?.message ?? "Invalid row",
        });
        return;
      }
      const r = parsed.data;
      if (!validateOptionIndex(r.options, r.correctIndex)) {
        results.push({ row: i, status: "invalid", error: "correctIndex out of range" });
        return;
      }
      const hash = contentHash(r.question, r.options);
      if (existingHashes.has(hash) || seenInBatch.has(hash)) {
        results.push({ row: i, status: "duplicate", hash });
        return;
      }
      seenInBatch.add(hash);
      results.push({ row: i, status: "valid", hash });
      toInsert.push({
        businessId,
        profileId: r.profileId ?? null,
        question: r.question,
        options: r.options,
        correctIndex: r.correctIndex,
        skill: r.skill ?? "general",
        difficulty: r.difficulty ?? "medium",
        language: r.language ?? "en",
        status: "in_review",
        source: "imported",
        contentHash: hash,
        createdBy: req.user!.id,
      });
    });

    const validCount = results.filter((r) => r.status === "valid").length;
    const duplicateCount = results.filter((r) => r.status === "duplicate").length;
    const invalidCount = results.filter((r) => r.status === "invalid").length;

    if (body.mode === "dry_run") {
      res.json({
        mode: "dry_run",
        total: body.items.length,
        valid: validCount,
        duplicate: duplicateCount,
        invalid: invalidCount,
        created: 0,
        results,
      });
      return;
    }

    let created = 0;
    if (toInsert.length > 0) {
      const inserted = await db
        .insert(questionBankItemsTable)
        .values(toInsert)
        .onConflictDoNothing({
          target: [
            questionBankItemsTable.businessId,
            questionBankItemsTable.contentHash,
          ],
        })
        .returning({ id: questionBankItemsTable.id });
      created = inserted.length;
    }
    res.json({
      mode: "commit",
      total: body.items.length,
      valid: validCount,
      duplicate: duplicateCount,
      invalid: invalidCount,
      created,
      skipped: duplicateCount + (validCount - created),
      failed: invalidCount,
      results,
    });
  }),
);

// ---------------------------------------------------------------------------
// AI generate-many → review queue
// ---------------------------------------------------------------------------

const GenerateBody = z.object({
  profileId: z.number().int().positive().nullable().optional(),
  itemType: z.string().min(1).optional().default("mcq"),
  simulationType: z.string().min(1).optional(),
  skills: z.array(z.string().trim().min(1)).max(50).optional(),
  additionalContext: z.string().trim().max(500).optional(),
  industry: z.string().trim().max(200).optional(),
  count: z.number().int().min(1).max(20),
  difficulty: z.enum(DIFFICULTIES).optional(),
});

router.post(
  "/ld/question-bank/generate",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = GenerateBody.parse(req.body);
    const effectiveType = body.simulationType ?? body.itemType;
    if (effectiveType !== "mcq" && !adapterRegistry.has(effectiveType)) {
      res.status(400).json({
        error: `Unsupported simulation type: "${effectiveType}". Must be "mcq" or a registered simulation type.`,
      });
      return;
    }

    let profile: AssessmentProfile | null = null;
    if (body.profileId != null) {
      [profile] = await db
        .select()
        .from(assessmentProfilesTable)
        .where(
          and(
            eq(assessmentProfilesTable.id, body.profileId),
            eq(assessmentProfilesTable.businessId, businessId),
          ),
        )
        .limit(1);
      if (!profile) {
        res.status(404).json({ error: "Profile not found" });
        return;
      }
    }

    const skills = body.skills ?? profile?.skills ?? [];
    const params = {
      skills,
      industry: body.industry ?? null,
      additionalContext: body.additionalContext ?? null,
      count: body.count,
      difficulty: body.difficulty ?? null,
    };
    const generated =
      effectiveType === "matching"
        ? (await aiGenerateMatchingItems(businessId, params)) ??
          generateMatchingItems(params)
        : effectiveType === "table_construction"
          ? (await aiGenerateTableConstructionItems(businessId, params)) ??
            generateTableConstructionItems(params)
          : effectiveType === "structured_form"
            ? (await aiGenerateStructuredFormItems(businessId, params)) ??
              generateStructuredFormItems(params)
            : effectiveType === "ordering"
              ? (await aiGenerateOrderingItems(businessId, params)) ??
                generateOrderingItems(params)
              : effectiveType === "annotation_select"
                ? (await aiGenerateAnnotationSelectItems(businessId, params)) ??
                  generateAnnotationSelectItems(params)
                : effectiveType === "stateful_lab"
                  ? (await aiGenerateStatefulLabItems(businessId, params)) ??
                    generateStatefulLabItems(params)
                  : (await aiGenerateQuizQuestions(businessId, params)) ??
                    generateQuizQuestions(params);

    const [batch] = await db
      .insert(questionGenerationBatchesTable)
      .values({
        businessId,
        profileId: body.profileId ?? null,
        requestedCount: body.count,
        generatedCount: generated.length,
        status: "review",
        source: "ai",
        promptContext: { skills, additionalContext: params.additionalContext, industry: params.industry },
        createdBy: req.user!.id,
      })
      .returning();

    const existing = await db
      .select({ hash: questionBankItemsTable.contentHash })
      .from(questionBankItemsTable)
      .where(eq(questionBankItemsTable.businessId, businessId));
    const existingHashes = new Set(existing.map((e) => e.hash));
    const seen = new Set<string>();

    const toInsert: Array<typeof questionBankItemsTable.$inferInsert> = [];
    for (const q of generated) {
      const isSimulation =
        q.itemType === "matching" ||
        q.itemType === "table_construction" ||
        q.itemType === "structured_form" ||
        q.itemType === "ordering" ||
        q.itemType === "annotation_select" ||
        q.itemType === "stateful_lab";
      const hash = isSimulation
        ? simulationContentHash(q.itemType!, q.payload, q.answerKey)
        : contentHash(q.question, q.options);
      if (existingHashes.has(hash) || seen.has(hash)) continue;
      seen.add(hash);
      toInsert.push({
        businessId,
        profileId: body.profileId ?? null,
        itemType: isSimulation ? q.itemType! : "mcq",
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        payload: isSimulation ? q.payload ?? {} : {},
        answerKey: isSimulation ? q.answerKey ?? {} : {},
        gradingConfig: isSimulation ? q.gradingConfig ?? {} : {},
        skill: q.skill || "general",
        difficulty: body.difficulty ?? "medium",
        language: "en",
        status: "in_review",
        source: "ai",
        contentHash: hash,
        generationBatchId: batch.id,
        createdBy: req.user!.id,
      });
    }

    let items: QuestionBankItem[] = [];
    if (toInsert.length > 0) {
      items = await db
        .insert(questionBankItemsTable)
        .values(toInsert)
        .onConflictDoNothing({
          target: [
            questionBankItemsTable.businessId,
            questionBankItemsTable.contentHash,
          ],
        })
        .returning();
    }

    logger.info(
      { businessId, batchId: batch.id, requested: body.count, created: items.length },
      "ld question generation batch created",
    );

    res.status(201).json({
      batchId: batch.id,
      requested: body.count,
      generated: generated.length,
      created: items.length,
      duplicatesSkipped: generated.length - items.length,
      items: items.map(serializeItem),
    });
  }),
);

// ---------------------------------------------------------------------------
// Profile curation
// ---------------------------------------------------------------------------

router.get(
  "/ld/assessment-profiles/:id/items",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const [profile] = await db
      .select()
      .from(assessmentProfilesTable)
      .where(
        and(
          eq(assessmentProfilesTable.id, id),
          eq(assessmentProfilesTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    const links = await db
      .select({ itemId: assessmentProfileItemsTable.itemId })
      .from(assessmentProfileItemsTable)
      .where(
        and(
          eq(assessmentProfileItemsTable.businessId, businessId),
          eq(assessmentProfileItemsTable.profileId, id),
        ),
      );
    const itemIds = links.map((l) => l.itemId);
    let items: QuestionBankItem[] = [];
    if (itemIds.length > 0) {
      items = await db
        .select()
        .from(questionBankItemsTable)
        .where(
          and(
            eq(questionBankItemsTable.businessId, businessId),
            inArray(questionBankItemsTable.id, itemIds),
          ),
        );
    }
    res.json(items.map(serializeItem));
  }),
);

const CurationBody = z.object({
  itemIds: z.array(z.number().int().positive()).max(1000),
});

router.put(
  "/ld/assessment-profiles/:id/items",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const body = CurationBody.parse(req.body);
    const [profile] = await db
      .select()
      .from(assessmentProfilesTable)
      .where(
        and(
          eq(assessmentProfilesTable.id, id),
          eq(assessmentProfilesTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    // Validate the items belong to this business.
    let validIds: number[] = [];
    if (body.itemIds.length > 0) {
      const owned = await db
        .select({ id: questionBankItemsTable.id })
        .from(questionBankItemsTable)
        .where(
          and(
            eq(questionBankItemsTable.businessId, businessId),
            inArray(questionBankItemsTable.id, body.itemIds),
          ),
        );
      validIds = owned.map((o) => o.id);
    }
    // Replace the curated set transactionally.
    await db.transaction(async (tx) => {
      await tx
        .delete(assessmentProfileItemsTable)
        .where(
          and(
            eq(assessmentProfileItemsTable.businessId, businessId),
            eq(assessmentProfileItemsTable.profileId, id),
          ),
        );
      if (validIds.length > 0) {
        await tx.insert(assessmentProfileItemsTable).values(
          validIds.map((itemId, position) => ({
            businessId,
            profileId: id,
            itemId,
            position,
          })),
        );
      }
    });
    res.json({ ok: true, count: validIds.length });
  }),
);

// ---------------------------------------------------------------------------
// Business screening policy
// ---------------------------------------------------------------------------

router.get(
  "/ld/assessment-settings",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [row] = await db
      .select()
      .from(businessAssessmentSettingsTable)
      .where(eq(businessAssessmentSettingsTable.businessId, businessId))
      .limit(1);
    res.json({
      screeningPolicy: row?.screeningPolicy ?? "auto_screen",
      defaultProfileId: row?.defaultProfileId ?? null,
    });
  }),
);

const SettingsBody = z.object({
  screeningPolicy: z.enum(SCREENING_POLICIES),
  defaultProfileId: z.number().int().positive().nullable().optional(),
});

router.put(
  "/ld/assessment-settings",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = SettingsBody.parse(req.body);
    if (body.screeningPolicy === "default_profile" && body.defaultProfileId == null) {
      res.status(400).json({ error: "A default profile is required for this policy" });
      return;
    }
    if (body.defaultProfileId != null) {
      const [profile] = await db
        .select({ id: assessmentProfilesTable.id })
        .from(assessmentProfilesTable)
        .where(
          and(
            eq(assessmentProfilesTable.id, body.defaultProfileId),
            eq(assessmentProfilesTable.businessId, businessId),
          ),
        )
        .limit(1);
      if (!profile) {
        res.status(404).json({ error: "Default profile not found" });
        return;
      }
    }
    const [row] = await db
      .insert(businessAssessmentSettingsTable)
      .values({
        businessId,
        screeningPolicy: body.screeningPolicy,
        defaultProfileId: body.defaultProfileId ?? null,
      })
      .onConflictDoUpdate({
        target: businessAssessmentSettingsTable.businessId,
        set: {
          screeningPolicy: body.screeningPolicy,
          defaultProfileId: body.defaultProfileId ?? null,
        },
      })
      .returning();
    res.json({
      screeningPolicy: row.screeningPolicy,
      defaultProfileId: row.defaultProfileId,
    });
  }),
);

export default router;

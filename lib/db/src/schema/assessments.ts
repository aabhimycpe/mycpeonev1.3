import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { applicationsTable } from "./applications";
import { candidatesTable } from "./candidates";

// ── Simulation: base types ────────────────────────────────────────────────
// Base shape shared by all simulation payloads. Each concrete simulation type
// extends this with its own interactive fields (grids, tables, options, etc.).
export type SimulationPayloadBase = {
  version: number;
  type: string;
  prompt: string;
  stimulus?: string;
};

// Generic slot-based response for simulation types that are not "matching"
// (grid_fill, table_construction, structured_form, etc.). Each key is a slot
// identifier; value is whatever the candidate entered for that slot.
export type SimulationSlotResponse = {
  slots: Record<string, unknown>;
};

// ── Simulation: Matching ──────────────────────────────────────────────────
// A matching exercise asks the candidate to pair each item on the left with the
// correct item on the right (e.g. "match each account to Asset / Liability /
// Equity"). `payload` is candidate-safe (no answers); `answerKey` is server-only.
export type MatchingOption = { id: string; label: string };
export type MatchingPayload = {
  prompt: string;
  left: MatchingOption[];
  right: MatchingOption[];
  ui?: { shuffleLeft?: boolean; shuffleRight?: boolean };
};
export type MatchingPair = { leftId: string; rightId: string; points?: number };
export type MatchingAnswerKey = {
  pairs: MatchingPair[];
  // proportional = credit per correct pair; all_or_nothing = full marks only
  // when every pair is correct.
  partialCredit: "proportional" | "all_or_nothing";
};
// The candidate's response to a matching item: the pairs they formed.
export type MatchingResponse = {
  pairs: { leftId: string; rightId: string }[];
};

// ── Simulation: Table Construction ───────────────────────────────────────────
// A table construction exercise asks the candidate to fill in rows of a table
// (e.g. journal entries, T-accounts, data grids). `payload` is candidate-safe
// (no answers); `answerKey` is server-only.
export type ColumnDef = {
  id: string;
  label: string;
  inputType: "text" | "number" | "select";
  options?: string[];
};

export type TableRow = {
  cells: Record<string, string | number>;
};

export type ValidationRule =
  | { type: "sum_equal"; colIds: string[]; expected: number }
  | { type: "min_rows"; n: number };

export type TableConstructionPayload = SimulationPayloadBase & {
  type: "table_construction";
  columns: ColumnDef[];
  contextRows?: TableRow[];
  validationRules?: ValidationRule[];
};

export type TableConstructionAnswerKey = {
  expectedRows: TableRow[];
  orderMatters: boolean;
  partialCredit: "proportional" | "all_or_nothing";
  validationRules?: ValidationRule[];
};

// The candidate's response to a table_construction item: the rows they entered.
export type TableConstructionResponse = {
  rows: TableRow[];
};

// ── Simulation: Structured Form ───────────────────────────────────────────────
// A structured form presents the candidate with a vertical form containing named
// fields. Fields are one of three modes:
//   • prefillValue — read-only context row (given data, not graded)
//   • formula      — auto-computed from other field ids; shown live but not graded independently
//   • inputSlotId  — candidate-input slot; maps to an entry in StructuredFormAnswerKey.slots
// Canonical use cases: tax return, audit checklist, income statement gap-fill.

export type FormField = {
  id: string;
  label: string;
  inputType: "number" | "text" | "select" | "date" | "checkbox";
  options?: string[];
  // Read-only context value pre-filled for the candidate (not a graded input).
  prefillValue?: string;
  // Arithmetic formula referencing other field ids in curly braces.
  // e.g. "{gross_income} - {deductions}". Computed live; not graded independently.
  formula?: string;
  // Candidate-input slot id — key in StructuredFormAnswerKey.slots for grading.
  inputSlotId?: string;
  // Optional display decorators.
  suffix?: string;
  prefix?: string;
};

export type StructuredFormPayload = SimulationPayloadBase & {
  type: "structured_form";
  fields: FormField[];
};

export type StructuredFormAnswerKey = {
  slots: Record<
    string,
    {
      expected: string;
      points: number;
      // Absolute tolerance (e.g. 1 = within ±1 of expected numeric value).
      tolerance?: number;
      comparator: "numeric" | "text";
    }
  >;
  partialCredit: "proportional" | "all_or_nothing";
};
// Candidate response for structured_form reuses SimulationSlotResponse:
// { slots: Record<inputSlotId, candidateValue> }

// ── Simulation: Ordering ──────────────────────────────────────────────────────
// An ordering exercise presents the candidate with a list of items in shuffled
// order and asks them to drag/click them into the correct sequence.
// `payload.items` is shuffled before being sent to the candidate; `answerKey`
// is server-side only.
export type OrderingItem = { id: string; label: string };

export type OrderingPayload = SimulationPayloadBase & {
  type: "ordering";
  items: OrderingItem[];
};

export type OrderingAnswerKey = {
  // Correct order as an array of item ids.
  correctOrder: string[];
  // exact_position: 1 point per item placed in its correct position.
  // adjacent_pairs: 1 point per correct consecutive pair (n-1 pairs).
  // all_or_nothing: full marks only when the full sequence is exact.
  gradingMode: "exact_position" | "adjacent_pairs" | "all_or_nothing";
  // Points awarded per correct unit (position or pair), default 1.
  pointsPerItem: number;
};

// The candidate's response: the item ids in their chosen order.
export type OrderingResponse = {
  order: string[];
};

// ── Simulation: Annotation & Selection ───────────────────────────────────────
// A spot-the-error / annotation exercise presents the candidate with a passage
// of text in which some spans are highlighted. The candidate must click the
// spans that contain an error or match the required criterion. Targets vs
// distractors are discriminated server-side only (in the answerKey).
export type AnnotationSpan = {
  id: string;
  start: number;
  end: number;
  label?: string;
};

export type AnnotationPayload = SimulationPayloadBase & {
  type: "annotation_select";
  documentText: string;
  spans: AnnotationSpan[];
  maxSelections?: number;
  explanationRequired: boolean;
};

export type AnnotationAnswerKey = {
  targetSpanIds: string[];
  falsePositivePenalty: number;
  partialCredit: "proportional" | "all_or_nothing";
};

export type AnnotationResponse = {
  selectedSpanIds: string[];
  explanations?: Record<string, string>;
};

// A single quiz item stored on an attempt. `itemType` discriminates MCQ (the
// legacy/default shape: options + correctIndex) from simulation types like
// "matching" (payload + answerKey). `correctIndex`/`answerKey` are stored
// server-side only and never returned to the candidate while an attempt is in
// progress. A single attempt is homogeneous — all MCQ or all one simulation
// type — because a profile drives exactly one assessment category.
export type QuizQuestion = {
  // Undefined is treated as "mcq" for backward compatibility with attempts
  // recorded before simulations existed. The open union (string & {}) allows
  // future simulation types to be registered without changing this type.
  itemType?: "mcq" | "matching" | (string & {});
  question: string;
  options: string[];
  // Null for simulation items.
  correctIndex: number | null;
  skill: string;
  // Simulation-only fields (present when itemType !== "mcq").
  payload?: MatchingPayload | Record<string, unknown>;
  answerKey?: MatchingAnswerKey | Record<string, unknown>;
  gradingConfig?: Record<string, unknown>;
};

// ── Simulation: Stateful Lab ───────────────────────────────────────────────────
// A stateful lab presents the candidate with an interactive environment they
// must configure or fix. Three sub-types:
//   - config_panel: form-like settings (firewall rules, server config, etc.)
//   - code_fix:     code editor where the candidate patches a bug
//   - cli_steps:    typed CLI commands to achieve a stated goal
// Graded server-side by evaluating assertions against the submitted state.
export type LabFieldSchema = {
  id: string;
  label: string;
  fieldType: "text" | "number" | "boolean" | "select" | "code" | "cli";
  options?: string[];
  editable: boolean;
  prefillValue?: string;
};

export type StatefulLabPayload = SimulationPayloadBase & {
  type: "stateful_lab";
  labType: "config_panel" | "code_fix" | "cli_steps";
  initialState: Record<string, unknown>;
  schema: LabFieldSchema[];
};

export type Assertion = {
  id: string;
  slotId: string;
  operator: "eq" | "contains" | "regex" | "not_eq";
  expected: string;
  points: number;
};

export type StatefulLabAnswerKey = {
  assertions: Assertion[];
  partialCredit: "proportional" | "all_or_nothing";
};

// The candidate's response: the final submitted state of all lab fields.
export type StatefulLabResponse = {
  state: Record<string, unknown>;
};

// A candidate's answer to one quiz item. MCQ = selected option index (or null);
// matching = the formed pairs; table_construction = the entered rows;
// slot-based types = a SimulationSlotResponse; ordering = the reordered ids;
// stateful_lab = the final submitted state; null = unanswered.
export type QuizAnswer = number | null | MatchingResponse | TableConstructionResponse | SimulationSlotResponse | OrderingResponse | AnnotationResponse | StatefulLabResponse;

// A recorded video answer to one of the assessment's video prompts. The video
// itself lives in R2 (objectKey); only metadata + AI evaluation are stored here.
// `transcript` is the speech-to-text of the answer; `aiScore` (0-5) and
// `aiComment` are the AI evaluation of the spoken answer against the question.
export type VideoResponse = {
  questionIndex: number;
  question: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadStatus: "pending" | "uploaded" | "failed";
  durationSeconds: number;
  transcript: string | null;
  aiScore: number | null;
  aiComment: string | null;
};

// Assessment definitions, scoped per business. An assessment targets either a
// specific job (jobId) or every job in an industry (industry, jobId null). The
// quiz is AI-generated and auto-graded; video prompts are answered by recording.
export const assessmentsTable = pgTable("assessments", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id")
    .notNull()
    .references(() => businessesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  // Exactly one of jobId / industry scopes the assessment. jobId wins over
  // industry when both could match an application.
  jobId: integer("job_id"),
  industry: text("industry"),
  quizEnabled: boolean("quiz_enabled").notNull().default(true),
  quizQuestionCount: integer("quiz_question_count").notNull().default(5),
  // Question source override for this assessment/JD. null = inherit from the
  // linked profile's sourceMode (or legacy "auto" when no profile). Values:
  // auto | bank. Resolution: assessment override → profile → auto.
  quizSource: text("quiz_source"),
  // Optional link to an L&D assessment profile (its curated bank + defaults).
  profileId: integer("profile_id"),
  // Optional bank selection config, e.g. { randomize: true, difficultyMix: {} }.
  bankSelector: jsonb("bank_selector").$type<Record<string, unknown>>(),
  videoEnabled: boolean("video_enabled").notNull().default(false),
  videoQuestions: jsonb("video_questions")
    .$type<string[]>()
    .notNull()
    .default([]),
  // Minimum quiz score (0-100) at which a candidate is considered "qualified"
  // — the signal consumed by the talent marketplace in Phase 4.
  passScore: integer("pass_score").notNull().default(60),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// One attempt per application. Generated quiz questions (with answers) and the
// candidate's answers/score, plus recorded video responses and an AI summary.
export const assessmentAttemptsTable = pgTable(
  "assessment_attempts",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    // RESTRICT (not cascade): an assessment that has been taken cannot be
    // hard-deleted out from under its attempts — the route soft-deletes
    // instead, preserving the "qualified" history attached to applications.
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => assessmentsTable.id, { onDelete: "restrict" }),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applicationsTable.id, { onDelete: "cascade" }),
    candidateId: integer("candidate_id")
      .notNull()
      .references(() => candidatesTable.id, { onDelete: "cascade" }),
    // in_progress until the candidate submits the quiz / completes video answers.
    status: text("status").notNull().default("in_progress"),
    quizQuestions: jsonb("quiz_questions")
      .$type<QuizQuestion[]>()
      .notNull()
      .default([]),
    // The candidate's answer per question: MCQ = selected option index (null =
    // unanswered); simulation = the formed response (e.g. matching pairs).
    quizAnswers: jsonb("quiz_answers")
      .$type<QuizAnswer[]>()
      .notNull()
      .default([]),
    quizScore: integer("quiz_score"),
    videoResponses: jsonb("video_responses")
      .$type<VideoResponse[]>()
      .notNull()
      .default([]),
    aiSummary: text("ai_summary").notNull().default(""),
    qualified: boolean("qualified").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    attemptPerApplication: uniqueIndex(
      "assessment_attempts_application_unique",
    ).on(t.applicationId),
  }),
);

export type Assessment = typeof assessmentsTable.$inferSelect;
export type InsertAssessment = typeof assessmentsTable.$inferInsert;
export type AssessmentAttempt = typeof assessmentAttemptsTable.$inferSelect;
export type InsertAssessmentAttempt =
  typeof assessmentAttemptsTable.$inferInsert;

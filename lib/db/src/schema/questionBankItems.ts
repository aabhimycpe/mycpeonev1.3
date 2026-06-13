import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { assessmentProfilesTable } from "./assessmentProfiles";
import { questionGenerationBatchesTable } from "./questionGenerationBatches";
import { usersTable } from "./users";

// A single MCQ item in a business's question bank. Business-scoped pool; an
// item is optionally tagged with a "home" profile for organization, while the
// curated set an assessment actually draws from is the assessment_profile_items
// join. `correctIndex` is server-side only and never leaves in candidate
// payloads. `contentHash` dedupes identical questions on import/generation.
export const questionBankItemsTable = pgTable(
  "question_bank_items",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    // Organizational "home" profile (nullable); curation is via the join table.
    profileId: integer("profile_id").references(
      () => assessmentProfilesTable.id,
      { onDelete: "set null" },
    ),
    // Discriminator: "mcq" (default, legacy) | "matching" (simulation). New
    // simulation types slot in here without a schema migration — their data
    // lives in the typed JSON columns below.
    itemType: text("item_type").notNull().default("mcq"),
    // For MCQ this is the question stem; for a simulation it holds the prompt
    // text (a human-readable label kept for list/search reuse). The full
    // interactive spec lives in `payload`.
    question: text("question").notNull(),
    // MCQ-only: the answer options. Empty for simulation items.
    options: jsonb("options").$type<string[]>().notNull().default([]),
    // MCQ-only: index of the correct option. Null for simulation items, whose
    // answer lives in `answerKey`.
    correctIndex: integer("correct_index"),
    // Simulation interactive spec (e.g. matching left/right items + prompt).
    // Candidate-safe: never contains the answer. `{}` for MCQ.
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    // Server-only answer key for simulation grading (e.g. correct pairs). Never
    // leaves in candidate payloads. `{}` for MCQ.
    answerKey: jsonb("answer_key").$type<Record<string, unknown>>().notNull().default({}),
    // Optional per-item grading tuning (e.g. partial-credit mode). `{}` = default.
    gradingConfig: jsonb("grading_config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    skill: text("skill").notNull().default("general"),
    // easy | medium | hard
    difficulty: text("difficulty").notNull().default("medium"),
    language: text("language").notNull().default("en"),
    // draft | in_review | approved | archived
    status: text("status").notNull().default("draft"),
    // manual | ai | imported
    source: text("source").notNull().default("manual"),
    // Stable hash of normalized question+options for de-duplication.
    contentHash: text("content_hash").notNull(),
    generationBatchId: integer("generation_batch_id").references(
      () => questionGenerationBatchesTable.id,
      { onDelete: "set null" },
    ),
    createdBy: integer("created_by").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessHashUnique: uniqueIndex("question_bank_items_biz_hash_idx").on(
      t.businessId,
      t.contentHash,
    ),
    businessStatusIdx: index("question_bank_items_biz_status_idx").on(
      t.businessId,
      t.status,
    ),
  }),
);

export type QuestionBankItem = typeof questionBankItemsTable.$inferSelect;
export type InsertQuestionBankItem =
  typeof questionBankItemsTable.$inferInsert;

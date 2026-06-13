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

// An L&D "profile" groups MCQ question-bank items by role / skill / job family.
// It carries the default source mode and quiz shaping (count, pass score,
// difficulty mix) that an assessment using this profile inherits unless the
// assessment overrides it. Source mode: auto = AI-generate per candidate,
// bank = curated approved items first, AI top-up only if the pool is short.
export const assessmentProfilesTable = pgTable(
  "assessment_profiles",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    // Which category of assessment this profile drives: "mcq" (default,
    // multiple-choice) or "simulation" (interactive auto-graded exercises).
    // A profile is one OR the other — its assembled quiz is never mixed. MCQ
    // profiles surface on the MCQs page; simulation profiles on the Simulations
    // page.
    assessmentCategory: text("assessment_category").notNull().default("mcq"),
    // Skill / topic tags this profile targets (used to seed AI generation and
    // to filter bank items by skill when assembling a quiz).
    skills: jsonb("skills").$type<string[]>().notNull().default([]),
    // auto | bank — the DEFAULT mode for assessments using this profile.
    sourceMode: text("source_mode").notNull().default("auto"),
    questionCount: integer("question_count").notNull().default(5),
    passScore: integer("pass_score").notNull().default(60),
    // Optional difficulty distribution, e.g. { easy: 2, medium: 2, hard: 1 }.
    // Empty object = no constraint (random across difficulties).
    difficultyMix: jsonb("difficulty_mix")
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessNameUnique: uniqueIndex("assessment_profiles_biz_name_idx").on(
      t.businessId,
      t.name,
      t.assessmentCategory,
    ),
  }),
);

export type AssessmentProfile = typeof assessmentProfilesTable.$inferSelect;
export type InsertAssessmentProfile =
  typeof assessmentProfilesTable.$inferInsert;

import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { assessmentProfilesTable } from "./assessmentProfiles";
import { usersTable } from "./users";

// A batch of AI-generated candidate MCQs awaiting human review. Generated items
// land in the bank as status "in_review" tagged with this batch id; the admin
// then approves the good ones (or discards) from the review queue.
export const questionGenerationBatchesTable = pgTable(
  "question_generation_batches",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    profileId: integer("profile_id").references(
      () => assessmentProfilesTable.id,
      { onDelete: "set null" },
    ),
    requestedCount: integer("requested_count").notNull(),
    generatedCount: integer("generated_count").notNull().default(0),
    // review | done
    status: text("status").notNull().default("review"),
    // ai (default) — reserved for future generation sources.
    source: text("source").notNull().default("ai"),
    // Snapshot of the prompt context used (skills, jobTitle, industry, etc.).
    promptContext: jsonb("prompt_context")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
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
);

export type QuestionGenerationBatch =
  typeof questionGenerationBatchesTable.$inferSelect;
export type InsertQuestionGenerationBatch =
  typeof questionGenerationBatchesTable.$inferInsert;

import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Persistent backfill job state. We keep a small history of jobs (insert
 * a new row per run) so the latest one can be polled for progress and
 * surfaced after a process restart. The api-server marks any orphaned
 * `running=true` rows as not running on startup so a fresh POST resumes.
 */
export const embeddingBackfillJobsTable = pgTable("embedding_backfill_jobs", {
  id: serial("id").primaryKey(),
  model: text("model").notNull().default("unknown"),
  total: integer("total").notNull().default(0),
  processed: integer("processed").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  running: boolean("running").notNull().default(false),
  lastError: text("last_error"),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export type EmbeddingBackfillJobRow =
  typeof embeddingBackfillJobsTable.$inferSelect;

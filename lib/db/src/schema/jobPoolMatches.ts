import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core";

export type LlmScoreBreakdown = {
  skillsMatch: number;
  seniorityFit: number;
  domainExperience: number;
  overallFit: number;
};

export const jobPoolMatchesTable = pgTable(
  "job_pool_matches",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    jobId: integer("job_id").notNull(),
    candidateId: integer("candidate_id").notNull(),
    matchScore: integer("match_score").notNull().default(0),
    status: text("status").notNull().default("matched"),
    scannedAt: timestamp("scanned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    llmScore: integer("llm_score"),
    llmReasoning: text("llm_reasoning"),
    llmBreakdown: jsonb("llm_breakdown").$type<LlmScoreBreakdown>(),
  },
  (t) => [
    uniqueIndex("job_pool_matches_unique").on(t.jobId, t.candidateId),
  ],
);

export type JobPoolMatch = typeof jobPoolMatchesTable.$inferSelect;
export type InsertJobPoolMatch = typeof jobPoolMatchesTable.$inferInsert;

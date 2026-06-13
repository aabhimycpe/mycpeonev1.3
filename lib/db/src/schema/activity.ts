import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const activityTable = pgTable("activity", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  type: text("type").notNull(),
  actor: text("actor").notNull().default("System"),
  message: text("message").notNull(),
  relatedJobId: integer("related_job_id"),
  relatedCandidateId: integer("related_candidate_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Activity = typeof activityTable.$inferSelect;
export type InsertActivity = typeof activityTable.$inferInsert;

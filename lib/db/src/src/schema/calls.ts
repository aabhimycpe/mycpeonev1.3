import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const callsTable = pgTable("calls", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  candidateId: integer("candidate_id").notNull(),
  title: text("title").notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  recordingUrl: text("recording_url"),
  transcript: text("transcript"),
  summary: text("summary").notNull().default(""),
  sentiment: text("sentiment").notNull().default("neutral"),
  keyPoints: text("key_points").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Call = typeof callsTable.$inferSelect;
export type InsertCall = typeof callsTable.$inferInsert;

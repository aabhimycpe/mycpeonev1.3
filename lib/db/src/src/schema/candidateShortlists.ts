import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const candidateShortlistsTable = pgTable("candidate_shortlists", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  createdByUserId: integer("created_by_user_id").notNull(),
  name: text("name").notNull(),
  createdFromThreadId: integer("created_from_thread_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CandidateShortlist = typeof candidateShortlistsTable.$inferSelect;
export type InsertCandidateShortlist = typeof candidateShortlistsTable.$inferInsert;

export const candidateShortlistItemsTable = pgTable("candidate_shortlist_items", {
  id: serial("id").primaryKey(),
  shortlistId: integer("shortlist_id").notNull(),
  candidateId: integer("candidate_id").notNull(),
  businessId: integer("business_id").notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CandidateShortlistItem = typeof candidateShortlistItemsTable.$inferSelect;
export type InsertCandidateShortlistItem = typeof candidateShortlistItemsTable.$inferInsert;

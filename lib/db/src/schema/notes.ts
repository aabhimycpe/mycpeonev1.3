import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const notesTable = pgTable("notes", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  candidateId: integer("candidate_id").notNull(),
  author: text("author").notNull().default("Recruiter"),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Note = typeof notesTable.$inferSelect;
export type InsertNote = typeof notesTable.$inferInsert;

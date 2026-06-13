import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { clientCompaniesTable } from "./clientCompanies";
import { marketplaceListingsTable } from "./marketplaceListings";
import { candidatesTable } from "./candidates";

// --- Client interview requests (Phase 5) ----------------------------------
// A subscribed client company requests an interview with a marketplace
// candidate. MyCPE staff coordinate the actual scheduling internally: they set
// a scheduled time and a meeting link (staff-entered, or best-effort generated
// from a connected account), looping in the candidate and the client.
//
// This is the lightweight scheduling record for Phase 5 — there is no separate
// Phase 3 "interview scheduling" module in this codebase, so the request itself
// carries the scheduling state. proposedTimes captures the client's preferred
// slots; scheduledAt + meetingLink capture the staff-confirmed booking.

export type InterviewRequestStatus =
  | "requested"
  | "scheduled"
  | "declined"
  | "cancelled"
  | "completed";

export const interviewRequestsTable = pgTable("interview_requests", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id")
    .notNull()
    .references(() => businessesTable.id, { onDelete: "cascade" }),
  clientCompanyId: integer("client_company_id")
    .notNull()
    .references(() => clientCompaniesTable.id, { onDelete: "cascade" }),
  listingId: integer("listing_id")
    .notNull()
    .references(() => marketplaceListingsTable.id, { onDelete: "cascade" }),
  candidateId: integer("candidate_id")
    .notNull()
    .references(() => candidatesTable.id, { onDelete: "cascade" }),
  requestedByUserId: integer("requested_by_user_id").notNull(),

  status: text("status")
    .$type<InterviewRequestStatus>()
    .notNull()
    .default("requested"),
  // Free-text note from the client describing the role / what they want to
  // discuss.
  note: text("note").notNull().default(""),
  // Client's preferred time slots (ISO strings), informational for staff.
  proposedTimes: jsonb("proposed_times").$type<string[]>().notNull().default([]),

  // --- Staff-confirmed scheduling ---
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  meetingLink: text("meeting_link"),
  // Where the meeting link came from: e.g. "manual" (staff-entered) or
  // "microsoft365" (best-effort generated). Null until scheduled.
  meetingProvider: text("meeting_provider"),
  // Staff-only coordination notes — never exposed to the client.
  staffNotes: text("staff_notes").notNull().default(""),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type InterviewRequest = typeof interviewRequestsTable.$inferSelect;
export type InsertInterviewRequest =
  typeof interviewRequestsTable.$inferInsert;

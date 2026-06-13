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
import { candidatesTable } from "./candidates";

// --- Talent marketplace (Phase 4) -----------------------------------------
// A private, business-scoped curated pool of vetted offshore staff. A listing
// is tied 1:1 to a candidate. Candidates flow into the pool "organically" once
// they meet configurable qualification criteria (assessment results + the
// application pipeline stage that stands in for the interview outcome), with a
// manual staff promote/withhold override.
//
// Offshore fields (skills, industry, seniority, English proficiency, time-zone
// overlap, engagement model) are configurable text — they are NOT hardcoded to
// any one industry such as accounting.

export type ListingOverride = "promote" | "withhold";

// Availability lifecycle of a pooled candidate.
export type ListingAvailability = "available" | "placed" | "unavailable";

// Pipeline stages, ranked. The application stage stands in for the interview
// outcome until a dedicated interviews module lands (Phase 5+). "rejected" is
// intentionally excluded from the rank ladder.
export const STAGE_RANK: Record<string, number> = {
  applied: 1,
  screening: 2,
  interview: 3,
  selected: 4,
};

export const marketplaceListingsTable = pgTable(
  "marketplace_listings",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    candidateId: integer("candidate_id")
      .notNull()
      .references(() => candidatesTable.id, { onDelete: "cascade" }),

    // --- Qualification state ---
    // `qualified` = meets the configurable criteria right now (cached signal).
    // `override` = manual staff decision that wins over `qualified`.
    // `listed` = effective visibility = (override=promote) OR (qualified AND
    //   override!=withhold) — materialized for fast search/filter.
    qualified: boolean("qualified").notNull().default(false),
    override: text("override").$type<ListingOverride>(),
    listed: boolean("listed").notNull().default(false),
    // Human-readable reasons the candidate qualified (or not), for staff review.
    qualificationReasons: jsonb("qualification_reasons")
      .$type<string[]>()
      .notNull()
      .default([]),
    qualifiedAt: timestamp("qualified_at", { withTimezone: true }),

    // --- Availability ---
    availability: text("availability")
      .$type<ListingAvailability>()
      .notNull()
      .default("available"),
    availableFrom: timestamp("available_from", { withTimezone: true }),

    // --- Curated offshore profile fields (teaser-safe unless noted) ---
    // Seeded from the candidate on creation, then editable by staff.
    roleTitle: text("role_title").notNull().default(""),
    seniority: text("seniority").notNull().default(""),
    yearsExperience: integer("years_experience").notNull().default(0),
    skills: jsonb("skills").$type<string[]>().notNull().default([]),
    industry: text("industry").notNull().default(""),
    englishProficiency: text("english_proficiency").notNull().default(""),
    timeZone: text("time_zone").notNull().default(""),
    workingHoursOverlap: text("working_hours_overlap").notNull().default(""),
    // Engagement model is a configurable placeholder (full_time | part_time |
    // hourly | contract | ...). Real rate cards / billing are out of scope.
    engagementModel: text("engagement_model").notNull().default(""),

    // Short, anonymized one-liner safe for the teaser tier.
    headline: text("headline").notNull().default(""),

    // --- Full-tier / internal-only fields ---
    // Fuller AI summary (may reference the candidate's background) — full tier.
    aiSummary: text("ai_summary").notNull().default(""),
    // Placeholder rate label only (e.g. "$$"); NOT a real rate card. Internal.
    ratePlaceholder: text("rate_placeholder").notNull().default(""),
    // Staff-only notes — never exposed to clients.
    internalNotes: text("internal_notes").notNull().default(""),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    listingPerCandidate: uniqueIndex("marketplace_listings_candidate_unique").on(
      t.candidateId,
    ),
  }),
);

// Per-business singleton configuring how candidates organically qualify into
// the pool. All thresholds are configurable so the marketplace is not tied to
// any single industry's notion of "qualified".
export const marketplaceConfigTable = pgTable(
  "marketplace_config",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    // Assessment signal: a completed attempt that is `qualified` OR whose
    // quizScore >= minQuizScore.
    minQuizScore: integer("min_quiz_score").notNull().default(70),
    requireAssessmentPass: boolean("require_assessment_pass")
      .notNull()
      .default(true),
    // Interview-outcome proxy: a non-rejected application at this stage or
    // beyond (applied | screening | interview | selected).
    minStage: text("min_stage").notNull().default("selected"),
    requireStage: boolean("require_stage").notNull().default(false),
    // When false, crossing the threshold marks `qualified` but does not
    // auto-create a listing (staff must promote manually).
    autoList: boolean("auto_list").notNull().default(true),
    // Default engagement model applied to auto-created listings.
    defaultEngagementModel: text("default_engagement_model")
      .notNull()
      .default("full_time"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    configPerBusiness: uniqueIndex("marketplace_config_business_unique").on(
      t.businessId,
    ),
  }),
);

// --- Field visibility tiers ------------------------------------------------
// The split is defined here so the Phase 5 client portal can enforce it
// server-side. Teaser fields are anonymized and carry no PII. Full fields add
// identity, contact, work history, resume and internal staff data.

// Curated listing fields safe to expose anonymously to prospective clients.
export const MARKETPLACE_TEASER_FIELDS = [
  "id",
  "roleTitle",
  "seniority",
  "yearsExperience",
  "skills",
  "industry",
  "englishProficiency",
  "timeZone",
  "workingHoursOverlap",
  "engagementModel",
  "availability",
  "availableFrom",
  "headline",
] as const;

// Fields revealed only to authorized staff (and, in Phase 5, to subscribed
// clients after an explicit unlock). Includes candidate PII and internal data.
export const MARKETPLACE_FULL_ONLY_FIELDS = [
  "candidateId",
  "candidateName",
  "candidateEmail",
  "candidatePhone",
  "candidateLocation",
  "workHistory",
  "resumeAvailable",
  "aiSummary",
  "ratePlaceholder",
  "internalNotes",
  "qualified",
  "listed",
  "override",
  "qualificationReasons",
] as const;

export type MarketplaceListing = typeof marketplaceListingsTable.$inferSelect;
export type InsertMarketplaceListing =
  typeof marketplaceListingsTable.$inferInsert;
export type MarketplaceConfig = typeof marketplaceConfigTable.$inferSelect;
export type InsertMarketplaceConfig =
  typeof marketplaceConfigTable.$inferInsert;

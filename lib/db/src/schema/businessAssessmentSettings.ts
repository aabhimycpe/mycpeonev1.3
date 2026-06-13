import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { assessmentProfilesTable } from "./assessmentProfiles";

// Per-business screening policy governing JDs that have NOTHING configured
// (no assessment attached). One row per business.
//   auto_screen     — AI-generate a quiz from the JD's skills (default).
//   no_screening    — skip the quiz unless an assessment is explicitly attached.
//   default_profile — fall back to defaultProfileId's curated bank set.
export const businessAssessmentSettingsTable = pgTable(
  "business_assessment_settings",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    screeningPolicy: text("screening_policy").notNull().default("auto_screen"),
    defaultProfileId: integer("default_profile_id").references(
      () => assessmentProfilesTable.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessUnique: uniqueIndex(
      "business_assessment_settings_biz_idx",
    ).on(t.businessId),
  }),
);

export type BusinessAssessmentSettings =
  typeof businessAssessmentSettingsTable.$inferSelect;
export type InsertBusinessAssessmentSettings =
  typeof businessAssessmentSettingsTable.$inferInsert;

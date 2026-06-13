import {
  pgTable,
  serial,
  integer,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { assessmentProfilesTable } from "./assessmentProfiles";
import { questionBankItemsTable } from "./questionBankItems";

// Curation join: which approved bank items belong to a profile's curated set
// (the pool an assessment using that profile draws from). `position` allows a
// stable admin-defined ordering for fixed-set assembly.
export const assessmentProfileItemsTable = pgTable(
  "assessment_profile_items",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    profileId: integer("profile_id")
      .notNull()
      .references(() => assessmentProfilesTable.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => questionBankItemsTable.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    profileItemUnique: uniqueIndex(
      "assessment_profile_items_profile_item_idx",
    ).on(t.profileId, t.itemId),
  }),
);

export type AssessmentProfileItem =
  typeof assessmentProfileItemsTable.$inferSelect;
export type InsertAssessmentProfileItem =
  typeof assessmentProfileItemsTable.$inferInsert;

import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

// --- US client companies (Phase 5) ----------------------------------------
// A US client company that signs up to browse a staffing business's offshore
// talent marketplace. Scoped to a single operating business (the staffing
// company whose marketplace they browse) — clients never see another
// business's data.
//
// Access is tiered by subscription. A "free" company sees only the anonymized
// teaser tier; a "subscribed" company (with a non-expired subscription) unlocks
// the full candidate detail tier and may shortlist + request interviews. The
// subscription is granted MANUALLY by staff for now (subscriptionSource
// "manual"); the model leaves room to wire in a real payment provider later
// (e.g. add "stripe" as a source + an external subscription id) WITHOUT
// reworking the gate, which keys only off tier + expiry.

export type ClientSubscriptionTier = "free" | "subscribed";
export type ClientSubscriptionSource = "manual";

export const clientCompaniesTable = pgTable("client_companies", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id")
    .notNull()
    .references(() => businessesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),

  // --- Subscription / access tier ---
  subscriptionTier: text("subscription_tier")
    .$type<ClientSubscriptionTier>()
    .notNull()
    .default("free"),
  // How the current tier was granted. "manual" = staff grant (only option for
  // now). Reserved for a future payment provider.
  subscriptionSource: text("subscription_source")
    .$type<ClientSubscriptionSource>()
    .notNull()
    .default("manual"),
  // When the current subscribed tier was granted (null while free).
  subscribedAt: timestamp("subscribed_at", { withTimezone: true }),
  // Optional expiry. Null = no expiry (active until revoked). A subscription is
  // "active" iff tier === "subscribed" AND (expiresAt is null OR expiresAt > now).
  subscriptionExpiresAt: timestamp("subscription_expires_at", {
    withTimezone: true,
  }),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type ClientCompany = typeof clientCompaniesTable.$inferSelect;
export type InsertClientCompany = typeof clientCompaniesTable.$inferInsert;

// Single source of truth for the subscription gate. Keyed only off tier +
// expiry so a payment provider can be added later without touching callers.
export function hasActiveSubscription(
  company: Pick<
    ClientCompany,
    "subscriptionTier" | "subscriptionExpiresAt"
  > | null
  | undefined,
  now: Date = new Date(),
): boolean {
  if (!company) return false;
  if (company.subscriptionTier !== "subscribed") return false;
  if (
    company.subscriptionExpiresAt &&
    company.subscriptionExpiresAt.getTime() <= now.getTime()
  ) {
    return false;
  }
  return true;
}

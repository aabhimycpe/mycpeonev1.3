import {
  pgTable,
  serial,
  integer,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";
import { clientCompaniesTable } from "./clientCompanies";
import { marketplaceListingsTable } from "./marketplaceListings";

// --- Client shortlists (Phase 5) ------------------------------------------
// A subscribed client company's saved set of marketplace listings. Shortlist
// is shared across all users of a client company (keyed by clientCompanyId).
// businessId is denormalized for fast business-scoped queries and isolation.

export const clientShortlistItemsTable = pgTable(
  "client_shortlist_items",
  {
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
    createdByUserId: integer("created_by_user_id").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    itemPerCompany: uniqueIndex("client_shortlist_company_listing_unique").on(
      t.clientCompanyId,
      t.listingId,
    ),
  }),
);

export type ClientShortlistItem =
  typeof clientShortlistItemsTable.$inferSelect;
export type InsertClientShortlistItem =
  typeof clientShortlistItemsTable.$inferInsert;

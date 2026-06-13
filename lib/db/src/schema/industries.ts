import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Configurable industry taxonomy, scoped per business. Each industry carries a
// suggested skill list so the recruitment workflow generalizes across verticals
// (Accounting seeded by default; IT and others added by business admins).
export const industriesTable = pgTable(
  "industries",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    skills: text("skills").array().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    businessSlugUnique: uniqueIndex("industries_business_slug_unique").on(
      t.businessId,
      t.slug,
    ),
  }),
);

export type Industry = typeof industriesTable.$inferSelect;
export type InsertIndustry = typeof industriesTable.$inferInsert;

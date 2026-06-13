import { pgTable, serial, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const businessesTable = pgTable("businesses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Business = typeof businessesTable.$inferSelect;
export type InsertBusiness = typeof businessesTable.$inferInsert;

export const businessModulesTable = pgTable("business_modules", {
  id: serial("id").primaryKey(),
  businessId: serial("business_id").notNull(),
  moduleKey: text("module_key").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type BusinessModule = typeof businessModulesTable.$inferSelect;
export type InsertBusinessModule = typeof businessModulesTable.$inferInsert;

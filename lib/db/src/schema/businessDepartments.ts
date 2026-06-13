import { pgTable, serial, integer, text, timestamp, unique } from "drizzle-orm/pg-core";

// Custom, business-scoped departments created by business admins. These behave
// like generic modules (name + per-user access only) — they have no built-in
// dashboards, agents, or dedicated pages. The `key` is a slug derived from the
// name and is unique within a business; it must not collide with built-in
// module keys (enforced in the API layer).
export const businessDepartmentsTable = pgTable(
  "business_departments",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    // Display-only presentation chosen by the admin. Stored as stable tokens
    // (lucide icon name + accent token) the frontend maps to a component/class.
    icon: text("icon").notNull().default("layout-grid"),
    accent: text("accent").notNull().default("primary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniqBusinessKey: unique().on(t.businessId, t.key),
  }),
);

export type BusinessDepartment = typeof businessDepartmentsTable.$inferSelect;
export type InsertBusinessDepartment =
  typeof businessDepartmentsTable.$inferInsert;

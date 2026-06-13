import { pgTable, serial, text, timestamp, integer, boolean } from "drizzle-orm/pg-core";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id"),
  // Set for external "client" users (Phase 5): links the user to the client
  // company whose subscription/shortlist/interview requests they share. Null
  // for all internal/staff/candidate roles.
  clientCompanyId: integer("client_company_id"),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  // Roles: superadmin | business_admin | member | candidate | client.
  role: text("role").notNull().default("member"),
  isActive: boolean("is_active").notNull().default(true),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type User = typeof usersTable.$inferSelect;
export type InsertUser = typeof usersTable.$inferInsert;

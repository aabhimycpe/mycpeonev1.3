import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

export const userModulesTable = pgTable("user_modules", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  moduleKey: text("module_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type UserModule = typeof userModulesTable.$inferSelect;
export type InsertUserModule = typeof userModulesTable.$inferInsert;

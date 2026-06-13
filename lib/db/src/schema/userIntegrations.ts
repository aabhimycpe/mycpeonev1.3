import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  uniqueIndex,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { businessesTable } from "./businesses";
import { usersTable } from "./users";

export const userIntegrationsTable = pgTable(
  "user_integrations",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    scope: text("scope").notNull().default("user"),
    accountEmail: text("account_email"),
    accountName: text("account_name"),
    encryptedAccessToken: text("encrypted_access_token").notNull(),
    encryptedRefreshToken: text("encrypted_refresh_token"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    scopes: text("scopes").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    connectedAt: timestamp("connected_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    userProviderScopeUnique: uniqueIndex(
      "user_integrations_user_provider_scope_idx",
    ).on(t.userId, t.provider, t.scope),
    // Enforce at most one shared service account per business+provider.
    businessProviderSharedUnique: uniqueIndex(
      "user_integrations_business_provider_shared_idx",
    )
      .on(t.businessId, t.provider)
      .where(sql`${t.scope} = 'shared'`),
  }),
);

export type UserIntegration = typeof userIntegrationsTable.$inferSelect;
export type InsertUserIntegration = typeof userIntegrationsTable.$inferInsert;

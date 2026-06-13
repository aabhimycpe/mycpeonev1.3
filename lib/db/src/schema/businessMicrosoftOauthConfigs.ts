import {
  pgTable,
  text,
  timestamp,
  integer,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

export const businessMicrosoftOauthConfigsTable = pgTable(
  "business_microsoft_oauth_configs",
  {
    businessId: integer("business_id")
      .primaryKey()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    encryptedClientSecret: text("encrypted_client_secret").notNull(),
    clientIdLastFour: text("client_id_last_four").notNull(),
    tenantId: text("tenant_id").notNull().default("common"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export type BusinessMicrosoftOauthConfig =
  typeof businessMicrosoftOauthConfigsTable.$inferSelect;
export type InsertBusinessMicrosoftOauthConfig =
  typeof businessMicrosoftOauthConfigsTable.$inferInsert;

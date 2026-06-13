import {
  pgTable,
  text,
  timestamp,
  integer,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

export const businessGoogleOauthConfigsTable = pgTable(
  "business_google_oauth_configs",
  {
    businessId: integer("business_id")
      .primaryKey()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    encryptedClientSecret: text("encrypted_client_secret").notNull(),
    clientIdLastFour: text("client_id_last_four").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export type BusinessGoogleOauthConfig =
  typeof businessGoogleOauthConfigsTable.$inferSelect;
export type InsertBusinessGoogleOauthConfig =
  typeof businessGoogleOauthConfigsTable.$inferInsert;

import {
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { businessesTable } from "./businesses";

export const businessAiCredentialsTable = pgTable(
  "business_ai_credentials",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    encryptedApiKey: text("encrypted_api_key").notNull(),
    keyLastFour: text("key_last_four").notNull(),
    model: text("model").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    businessProviderUnique: uniqueIndex("business_ai_credentials_biz_provider_idx").on(
      t.businessId,
      t.provider,
    ),
    singleDefaultPerBusiness: uniqueIndex(
      "business_ai_credentials_single_default_idx",
    )
      .on(t.businessId)
      .where(sql`${t.isDefault} = true`),
  }),
);

export type BusinessAiCredential = typeof businessAiCredentialsTable.$inferSelect;
export type InsertBusinessAiCredential = typeof businessAiCredentialsTable.$inferInsert;

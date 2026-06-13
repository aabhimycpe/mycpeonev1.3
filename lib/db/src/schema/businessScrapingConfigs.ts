import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

export const businessScrapingConfigsTable = pgTable(
  "business_scraping_configs",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    encryptedScrapingBeeKey: text("encrypted_scrapingbee_key").notNull(),
    keyLastFour: text("key_last_four").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    businessUnique: uniqueIndex("business_scraping_configs_biz_idx").on(
      t.businessId,
    ),
  }),
);

export type BusinessScrapingConfig =
  typeof businessScrapingConfigsTable.$inferSelect;
export type InsertBusinessScrapingConfig =
  typeof businessScrapingConfigsTable.$inferInsert;

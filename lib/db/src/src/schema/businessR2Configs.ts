import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

/**
 * @deprecated Superseded by `platformR2ConfigsTable` (Task #24). Kept in the
 * schema with its original constraints so `db:push` does not drop it in
 * environments that still hold legacy data; `migratePlatformR2ConfigFromLegacy()`
 * migrates that row at boot. Final removal is tracked as follow-up #25.
 * No application code should import or query this table any more.
 */
export const businessR2ConfigsTable = pgTable(
  "business_r2_configs",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    encryptedAccessKeyId: text("encrypted_access_key_id").notNull(),
    accessKeyIdLastFour: text("access_key_id_last_four").notNull(),
    encryptedSecretAccessKey: text("encrypted_secret_access_key").notNull(),
    secretLastFour: text("secret_last_four").notNull(),
    bucketName: text("bucket_name").notNull(),
    region: text("region").notNull().default("auto"),
    keyRotatedAt: timestamp("key_rotated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    businessUnique: uniqueIndex("business_r2_configs_business_id_idx").on(
      t.businessId,
    ),
  }),
);

export type BusinessR2ConfigRow = typeof businessR2ConfigsTable.$inferSelect;

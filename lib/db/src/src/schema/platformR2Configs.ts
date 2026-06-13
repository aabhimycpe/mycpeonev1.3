import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  timestamp,
  boolean,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";

/**
 * Singleton platform-wide Cloudflare R2 configuration. At most one row,
 * enforced by CHECK (singleton = true) + UNIQUE INDEX (singleton). The same
 * bucket and credentials back both candidate resumes (`resumes/{businessId}/...`)
 * and database backups (`db-backups/...`).
 */
export const platformR2ConfigsTable = pgTable(
  "platform_r2_configs",
  {
    id: serial("id").primaryKey(),
    // Always true; CHECK + UNIQUE together enforce the singleton invariant.
    singleton: boolean("singleton").notNull().default(true),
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
    singletonUnique: uniqueIndex("platform_r2_configs_singleton_idx").on(t.singleton),
    singletonTrue: check(
      "platform_r2_configs_singleton_true",
      sql`${t.singleton} = true`,
    ),
  }),
);

export type PlatformR2Config = typeof platformR2ConfigsTable.$inferSelect;
export type InsertPlatformR2Config = typeof platformR2ConfigsTable.$inferInsert;

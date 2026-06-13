import {
  pgTable,
  serial,
  text,
  timestamp,
  bigint,
  integer,
  index,
} from "drizzle-orm/pg-core";

export const platformDbBackupsTable = pgTable(
  "platform_db_backups",
  {
    id: serial("id").primaryKey(),
    label: text("label").notNull(),
    status: text("status").notNull(),
    r2ObjectKey: text("r2_object_key"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    pgVersion: text("pg_version"),
    durationMs: integer("duration_ms"),
    errorMessage: text("error_message"),
    triggeredByUserId: integer("triggered_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => ({
    statusIdx: index("platform_db_backups_status_idx").on(t.status),
    createdIdx: index("platform_db_backups_created_idx").on(t.createdAt),
  }),
);

export type PlatformDbBackup = typeof platformDbBackupsTable.$inferSelect;
export type InsertPlatformDbBackup = typeof platformDbBackupsTable.$inferInsert;

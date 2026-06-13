import { pgTable, serial, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const distributionsTable = pgTable(
  "distributions",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull(),
    platform: text("platform").notNull(),
    status: text("status").notNull().default("pending"),
    externalUrl: text("external_url"),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    jobPlatformUnique: uniqueIndex("distributions_job_platform_unique").on(
      table.jobId,
      table.platform,
    ),
  }),
);

export type Distribution = typeof distributionsTable.$inferSelect;
export type InsertDistribution = typeof distributionsTable.$inferInsert;

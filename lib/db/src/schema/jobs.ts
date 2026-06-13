import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const jobsTable = pgTable("jobs", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  title: text("title").notNull(),
  department: text("department").notNull(),
  location: text("location").notNull(),
  employmentType: text("employment_type").notNull(),
  experienceMin: integer("experience_min").notNull().default(0),
  experienceMax: integer("experience_max").notNull().default(0),
  salaryMin: integer("salary_min"),
  salaryMax: integer("salary_max"),
  description: text("description").notNull(),
  skills: text("skills").array().notNull().default([]),
  // Configurable industry taxonomy key (e.g. "accounting", "it"). Null = unset.
  industry: text("industry"),
  status: text("status").notNull().default("draft"),
  shareableLink: text("shareable_link"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type Job = typeof jobsTable.$inferSelect;
export type InsertJob = typeof jobsTable.$inferInsert;

import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

export const messageTemplatesTable = pgTable(
  "message_templates",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    channel: text("channel").notNull(),
    subjectTemplate: text("subject_template").notNull().default(""),
    bodyTemplate: text("body_template").notNull(),
    variables: jsonb("variables").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessNameUnique: uniqueIndex("message_templates_biz_name_idx").on(
      t.businessId,
      t.name,
    ),
  }),
);

export type MessageTemplate = typeof messageTemplatesTable.$inferSelect;
export type InsertMessageTemplate = typeof messageTemplatesTable.$inferInsert;

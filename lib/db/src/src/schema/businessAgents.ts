import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { businessesTable } from "./businesses";

export const businessAgentsTable = pgTable(
  "business_agents",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    department: text("department").notNull(),
    description: text("description").notNull().default(""),
    systemPromptTemplate: text("system_prompt_template").notNull(),
    enabledTools: jsonb("enabled_tools").$type<string[]>().notNull().default([]),
    llmProvider: text("llm_provider").notNull().default("openai"),
    llmModel: text("llm_model").notNull().default("gpt-4o-mini"),
    maxSteps: integer("max_steps").notNull().default(6),
    isActive: boolean("is_active").notNull().default(true),
    isSystem: boolean("is_system").notNull().default(false),
    templateHash: text("template_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessNameUnique: uniqueIndex("business_agents_biz_name_idx").on(
      t.businessId,
      t.name,
    ),
  }),
);

export type BusinessAgent = typeof businessAgentsTable.$inferSelect;
export type InsertBusinessAgent = typeof businessAgentsTable.$inferInsert;

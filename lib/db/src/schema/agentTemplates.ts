import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

export const agentTemplatesTable = pgTable("agent_templates", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  department: text("department").notNull(),
  description: text("description").notNull().default(""),
  systemPromptTemplate: text("system_prompt_template").notNull(),
  enabledTools: jsonb("enabled_tools").$type<string[]>().notNull().default([]),
  llmProvider: text("llm_provider").notNull().default("openai"),
  llmModel: text("llm_model").notNull().default("gpt-4o-mini"),
  maxSteps: integer("max_steps").notNull().default(6),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type AgentTemplateRow = typeof agentTemplatesTable.$inferSelect;
export type InsertAgentTemplate = typeof agentTemplatesTable.$inferInsert;

import {
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const agentToolDefinitionsTable = pgTable(
  "agent_tool_definitions",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    requiredIntegration: text("required_integration"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    keyUnique: uniqueIndex("agent_tool_definitions_key_idx").on(t.key),
  }),
);

export type AgentToolDefinition = typeof agentToolDefinitionsTable.$inferSelect;
export type InsertAgentToolDefinition = typeof agentToolDefinitionsTable.$inferInsert;

import { pgTable, serial, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export const chatThreadsTable = pgTable("chat_threads", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  userId: integer("user_id").notNull(),
  agentId: integer("agent_id"),
  title: text("title").notNull().default("New conversation"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type ChatThread = typeof chatThreadsTable.$inferSelect;
export type InsertChatThread = typeof chatThreadsTable.$inferInsert;

export type ChatToolCallRecord = {
  id: string;
  name: string;
  args: unknown;
};

export type ChatToolResultRecord = {
  id: string;
  name: string;
  result: unknown;
  error?: string;
};

export type ChatUiBlockRecord = {
  kind:
    | "candidates"
    | "comparison"
    | "outreach"
    | "clarify"
    | "candidate_detail"
    | "candidate_resume"
    | "file_artifact";
  payload: unknown;
};

export type ChatMessageMetadata = {
  source?: "text" | "voice" | "workflow" | "handoff";
  fromAgentId?: number | null;
  toAgentId?: number | null;
};

export const chatMessagesTable = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  threadId: integer("thread_id").notNull(),
  businessId: integer("business_id").notNull(),
  role: text("role").notNull(),
  content: text("content").notNull().default(""),
  toolCallsJson: jsonb("tool_calls_json").$type<ChatToolCallRecord[]>(),
  toolResultsJson: jsonb("tool_results_json").$type<ChatToolResultRecord[]>(),
  uiBlocksJson: jsonb("ui_blocks_json").$type<ChatUiBlockRecord[]>(),
  stepsJson: jsonb("steps_json").$type<{ id: number; label: string; status: string }[]>(),
  metadataJson: jsonb("metadata_json").$type<ChatMessageMetadata>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ChatMessage = typeof chatMessagesTable.$inferSelect;
export type InsertChatMessage = typeof chatMessagesTable.$inferInsert;

export const chatToolCallsTable = pgTable("chat_tool_calls", {
  id: serial("id").primaryKey(),
  threadId: integer("thread_id").notNull(),
  businessId: integer("business_id").notNull(),
  toolName: text("tool_name").notNull(),
  argsJson: jsonb("args_json"),
  resultJson: jsonb("result_json"),
  errorMessage: text("error_message"),
  latencyMs: integer("latency_ms").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ChatToolCall = typeof chatToolCallsTable.$inferSelect;
export type InsertChatToolCall = typeof chatToolCallsTable.$inferInsert;

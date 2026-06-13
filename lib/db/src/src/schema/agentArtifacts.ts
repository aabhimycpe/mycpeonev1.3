import { pgTable, uuid, integer, text, bigint, timestamp, index } from "drizzle-orm/pg-core";

export const agentArtifactsTable = pgTable(
  "agent_artifacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: integer("business_id").notNull(),
    threadId: integer("thread_id").notNull(),
    userId: integer("user_id").notNull(),
    toolName: text("tool_name").notNull(),
    objectKey: text("object_key").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    byBusinessCreated: index("agent_artifacts_business_created_idx").on(
      t.businessId,
      t.createdAt,
    ),
    byThread: index("agent_artifacts_thread_idx").on(t.threadId),
    byExpiresAt: index("agent_artifacts_expires_at_idx").on(t.expiresAt),
  }),
);

export type AgentArtifact = typeof agentArtifactsTable.$inferSelect;
export type InsertAgentArtifact = typeof agentArtifactsTable.$inferInsert;

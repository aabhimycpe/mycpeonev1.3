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
import { businessAgentsTable } from "./businessAgents";

export const agentWorkflowsTable = pgTable(
  "agent_workflows",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businessesTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    triggerType: text("trigger_type").notNull().default("manual"),
    triggerConfig: jsonb("trigger_config").$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    businessNameUnique: uniqueIndex("agent_workflows_biz_name_idx").on(
      t.businessId,
      t.name,
    ),
  }),
);

export type AgentWorkflow = typeof agentWorkflowsTable.$inferSelect;
export type InsertAgentWorkflow = typeof agentWorkflowsTable.$inferInsert;

export type WorkflowEdgeCondition = {
  // Simple expression evaluated against previous step output:
  // { field: "client_type", op: "equals", value: "existing" }
  field?: string;
  op?: "equals" | "not_equals" | "contains" | "always";
  value?: string;
} | null;

export const workflowStepsTable = pgTable("workflow_steps", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id")
    .notNull()
    .references(() => agentWorkflowsTable.id, { onDelete: "cascade" }),
  stepOrder: integer("step_order").notNull(),
  agentId: integer("agent_id")
    .notNull()
    .references(() => businessAgentsTable.id, { onDelete: "restrict" }),
  approvalRequired: boolean("approval_required").notNull().default(false),
  // Condition evaluated AGAINST the prior step's output to decide if this
  // step runs. null/undefined or {op:"always"} = always run.
  conditionJson: jsonb("condition_json").$type<WorkflowEdgeCondition>(),
  // Free-form instruction passed to the agent at this step. The workflow
  // run feeds this plus the prior step's summary into the agent.
  instruction: text("instruction").notNull().default(""),
  positionX: integer("position_x").notNull().default(0),
  positionY: integer("position_y").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type WorkflowStep = typeof workflowStepsTable.$inferSelect;
export type InsertWorkflowStep = typeof workflowStepsTable.$inferInsert;

// Explicit graph edges between workflow steps. Each edge represents a
// connection a user drew in the builder. The condition (if any) lives on
// the EDGE — the runner walks edges from the current step in `priority`
// order and follows the first one whose condition matches the step's
// output. `fromStepId` may be null to mark a "start" edge (the entry
// point of the workflow).
export const workflowEdgesTable = pgTable("workflow_edges", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id")
    .notNull()
    .references(() => agentWorkflowsTable.id, { onDelete: "cascade" }),
  fromStepId: integer("from_step_id").references(() => workflowStepsTable.id, {
    onDelete: "cascade",
  }),
  toStepId: integer("to_step_id")
    .notNull()
    .references(() => workflowStepsTable.id, { onDelete: "cascade" }),
  conditionJson: jsonb("condition_json").$type<WorkflowEdgeCondition>(),
  priority: integer("priority").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type WorkflowEdge = typeof workflowEdgesTable.$inferSelect;
export type InsertWorkflowEdge = typeof workflowEdgesTable.$inferInsert;

export type WorkflowRunStepLog = {
  stepId: number;
  stepOrder: number;
  agentId: number;
  agentName: string;
  status: "pending" | "running" | "completed" | "waiting_approval" | "failed" | "skipped";
  output: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  approvalRequired?: boolean;
  approvedBy?: number;
  approvedAt?: string;
};

export const workflowRunsTable = pgTable("workflow_runs", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id")
    .notNull()
    .references(() => agentWorkflowsTable.id, { onDelete: "cascade" }),
  businessId: integer("business_id")
    .notNull()
    .references(() => businessesTable.id, { onDelete: "cascade" }),
  triggeredByUserId: integer("triggered_by_user_id"),
  triggerInput: text("trigger_input").notNull().default(""),
  threadId: integer("thread_id"),
  status: text("status").notNull().default("running"),
  // Index of the step that's currently waiting (for waiting_approval) or
  // the next one to run when resumed. -1 when complete.
  currentStepIndex: integer("current_step_index").notNull().default(0),
  stepsLog: jsonb("steps_log").$type<WorkflowRunStepLog[]>().notNull().default([]),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type WorkflowRun = typeof workflowRunsTable.$inferSelect;
export type InsertWorkflowRun = typeof workflowRunsTable.$inferInsert;

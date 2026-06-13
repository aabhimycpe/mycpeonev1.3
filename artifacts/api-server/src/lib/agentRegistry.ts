import {
  db,
  agentToolDefinitionsTable,
  businessAgentsTable,
  type BusinessAgent,
} from "@workspace/db";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { ALL_TOOLS } from "./agentTools";
import { AGENT_SYSTEM_PROMPT } from "./agentSystemPrompt";
import { logger } from "./logger";

export const TOOL_CATEGORY = {
  recruitment: "recruitment",
  communication: "communication",
  document: "document",
  search: "search",
  web: "web",
} as const;

export type ToolCategory = keyof typeof TOOL_CATEGORY;

type ToolCatalogEntry = {
  key: string;
  name: string;
  description: string;
  category: ToolCategory;
  requiredIntegration: string | null;
};

// Maps each tool key to its display name + category. Description is taken
// directly from the live tool definition so it stays in sync automatically.
const TOOL_CATALOG_META: Record<string, Omit<ToolCatalogEntry, "key" | "description">> = {
  handoff_to_agent: {
    name: "Hand off to another agent",
    category: "communication",
    requiredIntegration: null,
  },
  generate_csv: {
    name: "Generate CSV file",
    category: "document",
    requiredIntegration: null,
  },
  generate_excel: {
    name: "Generate Excel file",
    category: "document",
    requiredIntegration: null,
  },
  generate_pdf: {
    name: "Generate PDF file",
    category: "document",
    requiredIntegration: null,
  },
  clarify_with_user: {
    name: "Ask clarifying question",
    category: "communication",
    requiredIntegration: null,
  },
  search_candidates: {
    name: "Search candidates",
    category: "recruitment",
    requiredIntegration: null,
  },
  refine_search: {
    name: "Refine candidate search",
    category: "recruitment",
    requiredIntegration: null,
  },
  get_candidate_detail: {
    name: "Get candidate profile",
    category: "recruitment",
    requiredIntegration: null,
  },
  get_candidate_resume: {
    name: "Open candidate resume",
    category: "document",
    requiredIntegration: null,
  },
  compare_candidates: {
    name: "Compare candidates",
    category: "recruitment",
    requiredIntegration: null,
  },
  list_open_jobs: {
    name: "List open jobs",
    category: "recruitment",
    requiredIntegration: null,
  },
  get_job_detail: {
    name: "Get job detail",
    category: "recruitment",
    requiredIntegration: null,
  },
  save_shortlist: {
    name: "Save shortlist",
    category: "recruitment",
    requiredIntegration: null,
  },
  draft_outreach_email: {
    name: "Draft outreach email",
    category: "communication",
    requiredIntegration: null,
  },
  summarize_candidate_notes: {
    name: "Summarize candidate notes",
    category: "search",
    requiredIntegration: null,
  },
  read_emails: {
    name: "Read emails (Outlook)",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  send_email: {
    name: "Send email (Outlook)",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  search_emails_by_contact: {
    name: "Search emails by contact",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  read_teams_messages: {
    name: "Read Teams channel messages",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  send_teams_message: {
    name: "Send Teams message",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  send_teams_direct_message: {
    name: "Send Teams direct message (1:1)",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  broadcast_teams_message: {
    name: "Broadcast Teams template",
    category: "communication",
    requiredIntegration: "microsoft365",
  },
  read_gmail_emails: {
    name: "Read emails (Gmail)",
    category: "communication",
    requiredIntegration: "gmail",
  },
  send_gmail_email: {
    name: "Send email (Gmail)",
    category: "communication",
    requiredIntegration: "gmail",
  },
  search_gmail_by_contact: {
    name: "Search Gmail by contact",
    category: "communication",
    requiredIntegration: "gmail",
  },
  crawl_job_postings: {
    name: "Crawl job postings from a website",
    category: "web",
    requiredIntegration: null,
  },
  crawl_extract: {
    name: "Crawl & extract from a website",
    category: "web",
    requiredIntegration: null,
  },
};

export function buildToolCatalog(): ToolCatalogEntry[] {
  return ALL_TOOLS.map((t) => {
    const meta = TOOL_CATALOG_META[t.name] ?? {
      name: t.name,
      category: "recruitment" as ToolCategory,
      requiredIntegration: null,
    };
    return {
      key: t.name,
      name: meta.name,
      description: t.description,
      category: meta.category,
      requiredIntegration: meta.requiredIntegration,
    };
  });
}

// Idempotent: upsert every catalog entry by `key`. Safe to call on every
// server startup so the tool catalog stays in sync with the codebase.
export async function seedAgentToolDefinitions(): Promise<void> {
  const catalog = buildToolCatalog();
  for (const entry of catalog) {
    await db
      .insert(agentToolDefinitionsTable)
      .values({
        key: entry.key,
        name: entry.name,
        description: entry.description,
        category: entry.category,
        requiredIntegration: entry.requiredIntegration,
      })
      .onConflictDoUpdate({
        target: agentToolDefinitionsTable.key,
        set: {
          name: entry.name,
          description: entry.description,
          category: entry.category,
          requiredIntegration: entry.requiredIntegration,
          updatedAt: new Date(),
        },
      });
  }
  // Prune any tool definitions that are no longer in the live catalog (e.g.
  // tools removed from the codebase). Keeps the picker in sync with reality.
  const liveKeys = catalog.map((entry) => entry.key);
  const deleted = await db
    .delete(agentToolDefinitionsTable)
    .where(notInArray(agentToolDefinitionsTable.key, liveKeys))
    .returning({ key: agentToolDefinitionsTable.key });
  if (deleted.length > 0) {
    logger.info(
      { count: deleted.length, keys: deleted.map((d) => d.key) },
      "Pruned stale agent_tool_definitions",
    );
  }
  logger.info({ count: catalog.length }, "Seeded agent_tool_definitions");
}

const HIRING_COPILOT_NAME = "Hiring Copilot";
const HIRING_COPILOT_DESCRIPTION =
  "AI recruiter that searches the firm's internal candidate database, opens resumes, drafts outreach, and shortlists candidates for open roles.";

// Default tools the Hiring Copilot has access to — the full recruitment suite.
const HIRING_COPILOT_TOOLS = [
  "handoff_to_agent",
  "clarify_with_user",
  "search_candidates",
  "refine_search",
  "get_candidate_detail",
  "get_candidate_resume",
  "compare_candidates",
  "list_open_jobs",
  "get_job_detail",
  "save_shortlist",
  "draft_outreach_email",
  "summarize_candidate_notes",
];

// Idempotent: ensure every business has a "Hiring Copilot" system agent so
// existing chat threads keep working after the registry is introduced.
export async function ensureDefaultAgentsForAllBusinesses(): Promise<void> {
  const rows = await db.execute<{ id: number }>(
    sql`SELECT id FROM businesses WHERE is_active = true`,
  );
  for (const row of rows.rows as { id: number }[]) {
    await ensureDefaultAgentForBusiness(row.id);
  }
}

export async function ensureDefaultAgentForBusiness(
  businessId: number,
): Promise<BusinessAgent> {
  const [existing] = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.businessId, businessId),
        eq(businessAgentsTable.name, HIRING_COPILOT_NAME),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(businessAgentsTable)
    .values({
      businessId,
      name: HIRING_COPILOT_NAME,
      department: "recruitment",
      description: HIRING_COPILOT_DESCRIPTION,
      systemPromptTemplate: AGENT_SYSTEM_PROMPT,
      enabledTools: HIRING_COPILOT_TOOLS,
      llmProvider: "openai",
      llmModel: "gpt-4o-mini",
      maxSteps: 6,
      isActive: true,
      isSystem: true,
    })
    .returning();
  logger.info({ businessId, agentId: created.id }, "Seeded default Hiring Copilot agent");
  return created;
}

// Loads the agent the chat route should run. For Phase 1 every business has
// exactly one default Hiring Copilot, and chat threads are not yet tied to a
// specific agent, so we resolve to the system agent for the business.
// Phase 2 will let the route resolve a chosen agentId from the thread.
export async function getDefaultAgentForBusiness(
  businessId: number,
): Promise<BusinessAgent | null> {
  const [agent] = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.businessId, businessId),
        eq(businessAgentsTable.isSystem, true),
        eq(businessAgentsTable.isActive, true),
      ),
    )
    .limit(1);
  return agent ?? null;
}

export async function getAgentByIdForBusiness(
  businessId: number,
  agentId: number,
): Promise<BusinessAgent | null> {
  const [agent] = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.id, agentId),
        eq(businessAgentsTable.businessId, businessId),
      ),
    )
    .limit(1);
  return agent ?? null;
}

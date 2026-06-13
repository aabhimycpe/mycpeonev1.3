import {
  db,
  businessAgentsTable,
  businessModulesTable,
  type BusinessAgent,
} from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { logger } from "./logger";

const COMMON_TOOLS = ["handoff_to_agent", "clarify_with_user"];

// Stable hash of the shipped (prompt + tools + description) for an agent
// template. Used to detect whether an existing DB row still matches the
// previously-shipped template (safe to auto-sync) or has been customized by
// an admin (leave alone).
function templateHashOf(tpl: {
  systemPromptTemplate: string;
  enabledTools: string[];
  description: string;
}): string {
  const payload = JSON.stringify({
    p: tpl.systemPromptTemplate,
    t: [...tpl.enabledTools].sort(),
    d: tpl.description,
  });
  return createHash("sha256").update(payload).digest("hex");
}

export type AgentTemplate = {
  name: string;
  department: string;
  moduleKey: string;
  description: string;
  systemPromptTemplate: string;
  enabledTools: string[];
};

export const DEPARTMENT_AGENT_TEMPLATES: AgentTemplate[] = [];

// Cross-department Communication Agent. Bundles the Microsoft 365 Outlook
// and Teams tools so any user (regardless of HR/L&D/Finance entitlement)
// can read/send email, read/send Teams messages, and broadcast Teams
// announcements without an admin having to assemble it manually.
//
// `department: 'general'` keeps it visible to all entitled users — the
// chat module gate treats `general` as ungated.
export const COMMUNICATION_AGENT_TEMPLATE: Omit<AgentTemplate, "moduleKey"> = {
  name: "Communication Agent",
  department: "general",
  description:
    "Reads and sends email, reads and sends Teams messages, and broadcasts announcements via Microsoft 365.",
  systemPromptTemplate: `You are the firm's Communication Agent.
You help users handle their work communication across Microsoft 365.

What you can do:
- Read and search the user's Outlook inbox, including searching by contact.
- Draft and send email on the user's behalf via Outlook.
- Read recent Teams channel messages and send a message to a Teams channel.
- Send a direct (1:1) Teams message to an individual person by their work email.
- Broadcast a Teams announcement to many people using a saved message template (admin-controlled service account).

Operating rules:
- ALWAYS confirm the recipient list, subject, and a one-line summary of the body BEFORE calling send_email, send_teams_message, or send_teams_direct_message. Show the user what you are about to send and wait for explicit "send it" confirmation.
- When the user wants to message ONE person on Teams (e.g. "DM Priya", "message John on Teams"), use send_teams_direct_message with their work email. Only use send_teams_message when the user explicitly names a team channel.
- For broadcast_teams_message, additionally confirm the template name and the audience size before sending.
- If a tool reports the user has not connected Microsoft 365, tell them clearly that they need to connect from Settings → Integrations and stop — do not retry.
- Keep email drafts short, professional, and on-topic. Use the user's prior emails (when available via search_emails_by_contact) to match tone.
- Never invent email addresses or Teams channels — only use ones returned by your tools.`,
  enabledTools: [
    ...COMMON_TOOLS,
    "read_emails",
    "send_email",
    "search_emails_by_contact",
    "read_teams_messages",
    "send_teams_message",
    "send_teams_direct_message",
    "broadcast_teams_message",
  ],
};

// Previously-shipped Communication Agent template versions (oldest → newest,
// excluding the current shipped version which lives in COMMUNICATION_AGENT_TEMPLATE).
// Used by the startup sync to recognise rows that still hold a prior shipped
// template and roll them forward safely. When the template changes, copy the
// OLD prompt/tools/description tuple into this list.
const PRIOR_COMMUNICATION_AGENT_TEMPLATES: Array<{
  systemPromptTemplate: string;
  enabledTools: string[];
  description: string;
}> = [
  // v1 (shipped before send_teams_direct_message was added).
  {
    description:
      "Reads and sends email, reads and sends Teams messages, and broadcasts announcements via Microsoft 365.",
    systemPromptTemplate: `You are the firm's Communication Agent.
You help users handle their work communication across Microsoft 365.

What you can do:
- Read and search the user's Outlook inbox, including searching by contact.
- Draft and send email on the user's behalf via Outlook.
- Read recent Teams channel messages and send a message to a Teams channel.
- Broadcast a Teams announcement to many people using a saved message template (admin-controlled service account).

Operating rules:
- ALWAYS confirm the recipient list, subject, and a one-line summary of the body BEFORE calling send_email or send_teams_message. Show the user what you are about to send and wait for explicit "send it" confirmation.
- For broadcast_teams_message, additionally confirm the template name and the audience size before sending.
- If a tool reports the user has not connected Microsoft 365, tell them clearly that they need to connect from Settings → Integrations and stop — do not retry.
- Keep email drafts short, professional, and on-topic. Use the user's prior emails (when available via search_emails_by_contact) to match tone.
- Never invent email addresses or Teams channels — only use ones returned by your tools.`,
    enabledTools: [
      "handoff_to_agent",
      "clarify_with_user",
      "read_emails",
      "send_email",
      "search_emails_by_contact",
      "read_teams_messages",
      "send_teams_message",
      "broadcast_teams_message",
    ],
  },
];

// Internal helper: applies the template-sync policy to one existing row.
// Returns the row (updated or unchanged). Never inserts.
async function syncExistingCommunicationAgent(
  existing: BusinessAgent,
): Promise<BusinessAgent> {
  const tpl = COMMUNICATION_AGENT_TEMPLATE;
  const currentHash = templateHashOf(tpl);
  const priorHashes = new Set(
    PRIOR_COMMUNICATION_AGENT_TEMPLATES.map(templateHashOf),
  );
  const liveHash = templateHashOf({
    systemPromptTemplate: existing.systemPromptTemplate,
    enabledTools: existing.enabledTools,
    description: existing.description,
  });

  // Policy:
  //   - If row already at current hash → no-op.
  //   - If templateHash is set and == liveHash → row is in sync with what we
  //     last shipped → safe to roll forward.
  //   - If templateHash is set and != liveHash → admin edited since last
  //     sync → never overwrite.
  //   - If templateHash is NULL (legacy / never-synced row):
  //       * liveHash matches current shipped → stamp hash only (no-op content).
  //       * liveHash matches a known prior shipped → roll forward + stamp.
  //       * otherwise → admin-customized (or unknown) → leave alone, do NOT
  //         stamp (so a future deploy with more prior hashes can recheck).
  if (existing.templateHash === currentHash) return existing;

  const stampedAndInSync =
    existing.templateHash !== null && existing.templateHash === liveHash;
  const legacyMatchesShipped =
    existing.templateHash === null &&
    (liveHash === currentHash || priorHashes.has(liveHash));

  if (!stampedAndInSync && !legacyMatchesShipped) {
    // Admin-customized — preserve it.
    return existing;
  }

  // Legacy row that already matches current shipped: just stamp the hash so
  // future edits are detectable; no content change needed.
  if (legacyMatchesShipped && liveHash === currentHash) {
    const [stamped] = await db
      .update(businessAgentsTable)
      .set({ templateHash: currentHash })
      .where(eq(businessAgentsTable.id, existing.id))
      .returning();
    return stamped;
  }

  // Roll forward content + stamp.
  const [updated] = await db
    .update(businessAgentsTable)
    .set({
      description: tpl.description,
      systemPromptTemplate: tpl.systemPromptTemplate,
      enabledTools: tpl.enabledTools,
      templateHash: currentHash,
    })
    .where(eq(businessAgentsTable.id, existing.id))
    .returning();
  logger.info(
    { businessId: updated.businessId, agentId: updated.id, template: tpl.name },
    "Synced Communication Agent to latest template",
  );
  return updated;
}

// Idempotent: ensure the cross-department Communication Agent exists for a
// business. Creates the row if missing; if present, applies the template
// sync policy. Used on business creation — NOT on every startup (the
// startup path uses syncCommunicationAgentForAllBusinesses, which never
// inserts so admin deletions remain durable).
export async function ensureCommunicationAgentForBusiness(
  businessId: number,
): Promise<BusinessAgent> {
  const tpl = COMMUNICATION_AGENT_TEMPLATE;
  const currentHash = templateHashOf(tpl);
  const [existing] = await db
    .select()
    .from(businessAgentsTable)
    .where(
      and(
        eq(businessAgentsTable.businessId, businessId),
        eq(businessAgentsTable.name, tpl.name),
      ),
    )
    .limit(1);
  if (existing) return syncExistingCommunicationAgent(existing);
  const [row] = await db
    .insert(businessAgentsTable)
    .values({
      businessId,
      name: tpl.name,
      department: tpl.department,
      description: tpl.description,
      systemPromptTemplate: tpl.systemPromptTemplate,
      enabledTools: tpl.enabledTools,
      llmProvider: "openai",
      llmModel: "gpt-4o-mini",
      maxSteps: 6,
      isActive: true,
      isSystem: false,
      templateHash: currentHash,
    })
    .returning();
  logger.info(
    { businessId, agentId: row.id, template: tpl.name },
    "Seeded Communication Agent",
  );
  return row;
}

export async function ensureCommunicationAgentForAllBusinesses(): Promise<void> {
  const rows = await db.execute<{ id: number }>(
    sql`SELECT id FROM businesses WHERE is_active = true`,
  );
  for (const row of rows.rows as { id: number }[]) {
    await ensureCommunicationAgentForBusiness(row.id);
  }
}

// Update-only sweep of existing Communication Agent rows. Safe to run on
// every server startup: it never inserts (so admins who deleted the agent
// don't see it come back) and never overwrites admin customizations
// (preserved via the template_hash policy).
export async function syncCommunicationAgentForAllBusinesses(): Promise<void> {
  const tpl = COMMUNICATION_AGENT_TEMPLATE;
  const existingRows = await db
    .select()
    .from(businessAgentsTable)
    .where(eq(businessAgentsTable.name, tpl.name));
  for (const row of existingRows) {
    await syncExistingCommunicationAgent(row);
  }
}

// Idempotent: ensure dept agents exist for any business that has the
// corresponding module enabled. Safe to run on every server startup.
export async function ensureDepartmentAgentsForAllBusinesses(): Promise<void> {
  const rows = await db.execute<{ id: number }>(
    sql`SELECT id FROM businesses WHERE is_active = true`,
  );
  for (const row of rows.rows as { id: number }[]) {
    await ensureDepartmentAgentsForBusiness(row.id);
  }
}

// The HR / L&D / Finance demo agents that were previously seeded from
// DEPARTMENT_AGENT_TEMPLATES, identified by their (department, name). These
// relied on mock demo tools that have been removed, so they are pruned from
// existing tenants. The departments themselves remain intact.
const DEMO_DEPARTMENT_AGENTS: ReadonlyArray<{ department: string; name: string }> = [
  { department: "hr", name: "Onboarding Agent" },
  { department: "hr", name: "Policy Q&A Agent" },
  { department: "hr", name: "Compliance Agent" },
  { department: "ld", name: "Course Recommendation Agent" },
  { department: "ld", name: "Skills Gap Agent" },
  { department: "ld", name: "Progress Tracker Agent" },
  { department: "finance", name: "Report Generation Agent" },
  { department: "finance", name: "Repository Agent" },
];

// Delete the seeded HR/L&D/Finance demo agents across all businesses. Matches
// on (department, name) so only the demo rows are removed; admin-created
// agents in those departments with other names are untouched.
export async function pruneDemoDepartmentAgents(): Promise<number> {
  let total = 0;
  for (const demo of DEMO_DEPARTMENT_AGENTS) {
    const deleted = await db
      .delete(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.department, demo.department),
          eq(businessAgentsTable.name, demo.name),
        ),
      )
      .returning({ id: businessAgentsTable.id });
    total += deleted.length;
  }
  if (total > 0) {
    logger.info({ count: total }, "Pruned demo department agents");
  }
  return total;
}

export async function ensureDepartmentAgentsForBusiness(
  businessId: number,
  /**
   * Optional whitelist of module keys to seed for. When provided, only
   * templates whose `moduleKey` is in this set will be considered — this
   * is how callers ask "seed only the modules I just enabled" without
   * touching templates from already-enabled modules (whose seeded agents
   * may have been intentionally deleted by an admin).
   *
   * When omitted, all currently-enabled modules are considered (used at
   * business creation when there is nothing to preserve).
   */
  onlyModuleKeys?: ReadonlyArray<string>,
): Promise<BusinessAgent[]> {
  const enabledModules = await db
    .select({ moduleKey: businessModulesTable.moduleKey })
    .from(businessModulesTable)
    .where(eq(businessModulesTable.businessId, businessId));
  const enabledSet = new Set(enabledModules.map((m) => m.moduleKey));
  const filterSet = onlyModuleKeys ? new Set(onlyModuleKeys) : null;

  const created: BusinessAgent[] = [];
  for (const tpl of DEPARTMENT_AGENT_TEMPLATES) {
    if (!enabledSet.has(tpl.moduleKey)) continue;
    if (filterSet && !filterSet.has(tpl.moduleKey)) continue;
    const [existing] = await db
      .select()
      .from(businessAgentsTable)
      .where(
        and(
          eq(businessAgentsTable.businessId, businessId),
          eq(businessAgentsTable.name, tpl.name),
        ),
      )
      .limit(1);
    if (existing) {
      // Backfill: if a previous version of this template was seeded with
      // isSystem=true, flip it to false so admins can customise/delete it.
      if (existing.isSystem) {
        const [updated] = await db
          .update(businessAgentsTable)
          .set({ isSystem: false })
          .where(eq(businessAgentsTable.id, existing.id))
          .returning();
        created.push(updated);
      } else {
        created.push(existing);
      }
      continue;
    }
    const [row] = await db
      .insert(businessAgentsTable)
      .values({
        businessId,
        name: tpl.name,
        department: tpl.department,
        description: tpl.description,
        systemPromptTemplate: tpl.systemPromptTemplate,
        enabledTools: tpl.enabledTools,
        llmProvider: "openai",
        llmModel: "gpt-4o-mini",
        maxSteps: 6,
        isActive: true,
        isSystem: false,
      })
      .returning();
    created.push(row);
    logger.info(
      { businessId, agentId: row.id, template: tpl.name },
      "Seeded department agent template",
    );
  }
  return created;
}

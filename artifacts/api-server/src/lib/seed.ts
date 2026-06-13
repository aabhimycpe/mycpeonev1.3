import bcrypt from "bcryptjs";
import {
  db,
  usersTable,
  businessesTable,
  businessModulesTable,
  userModulesTable,
  jobsTable,
  distributionsTable,
  activityTable,
  industriesTable,
} from "@workspace/db";
import { sql, eq } from "drizzle-orm";
import { logger } from "./logger";
import {
  seedAgentToolDefinitions,
  ensureDefaultAgentsForAllBusinesses,
  ensureDefaultAgentForBusiness,
} from "./agentRegistry";
import {
  ensureDepartmentAgentsForBusiness,
  ensureDepartmentAgentsForAllBusinesses,
  ensureCommunicationAgentForBusiness,
  ensureCommunicationAgentForAllBusinesses,
  syncCommunicationAgentForAllBusinesses,
  pruneDemoDepartmentAgents,
} from "./agentTemplates";

/**
 * One-time, idempotent backfill: existing tenants that already had HR / L&D /
 * Finance modules enabled before Phase 5 shipped need their seeded department
 * templates created. We gate on a marker row in `platform_migrations` so this
 * runs exactly once per database — subsequent restarts will NOT recreate
 * templates an admin has intentionally deleted.
 */
async function backfillDepartmentAgentsOnce(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS platform_migrations (
      key text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const MARKER = "phase5_department_agents_backfill_v1";
  const existing = await db.execute<{ key: string }>(
    sql`SELECT key FROM platform_migrations WHERE key = ${MARKER}`,
  );
  if (existing.rows.length > 0) return;
  // Normalise legacy `learning` department key to `ld` so existing rows
  // pick up the new module entitlement gating.
  await db.execute(
    sql`UPDATE business_agents SET department = 'ld' WHERE department = 'learning'`,
  );
  await ensureDepartmentAgentsForAllBusinesses();
  await db.execute(
    sql`INSERT INTO platform_migrations (key) VALUES (${MARKER})
        ON CONFLICT (key) DO NOTHING`,
  );
  logger.info("Phase 5 department agent backfill applied");
}

/**
 * One-time, idempotent backfill: every existing business should get the
 * cross-department Communication Agent (Outlook + Teams tools). Gated on
 * a marker row in `platform_migrations` so admin deletions remain durable.
 */
async function backfillCommunicationAgentOnce(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS platform_migrations (
      key text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const MARKER = "communication_agent_backfill_v1";
  const existing = await db.execute<{ key: string }>(
    sql`SELECT key FROM platform_migrations WHERE key = ${MARKER}`,
  );
  if (existing.rows.length > 0) return;
  await ensureCommunicationAgentForAllBusinesses();
  await db.execute(
    sql`INSERT INTO platform_migrations (key) VALUES (${MARKER})
        ON CONFLICT (key) DO NOTHING`,
  );
  logger.info("Communication Agent backfill applied");
}

/**
 * One-time, idempotent cleanup: remove the HR / L&D / Finance demo agents
 * that were seeded from DEPARTMENT_AGENT_TEMPLATES and relied on the mock demo
 * tools (now removed). Gated on a marker so a re-run won't keep deleting agents
 * (e.g. if an admin later recreates one with the same name). The HR/L&D/Finance
 * departments themselves remain intact.
 */
async function pruneDemoDepartmentAgentsOnce(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS platform_migrations (
      key text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const MARKER = "remove_demo_department_agents_v1";
  const existing = await db.execute<{ key: string }>(
    sql`SELECT key FROM platform_migrations WHERE key = ${MARKER}`,
  );
  if (existing.rows.length > 0) return;
  const removed = await pruneDemoDepartmentAgents();
  await db.execute(
    sql`INSERT INTO platform_migrations (key) VALUES (${MARKER})
        ON CONFLICT (key) DO NOTHING`,
  );
  logger.info({ removed }, "Demo department agent cleanup applied");
}

const ALL_MODULES = ["recruitment", "hr", "ld", "finance", "it"] as const;

// Default industry seeded for every business. MyCPE leads with Accounting but
// the taxonomy is configurable per business (see routes/industries.ts).
const DEFAULT_INDUSTRY = {
  name: "Accounting",
  slug: "accounting",
  skills: [
    "US GAAP",
    "US Tax",
    "Form 1040",
    "Form 1120",
    "Form 1065",
    "QuickBooks Online",
    "NetSuite",
    "Month-End Close",
    "Audit",
    "CPA",
  ],
};

// Idempotent — runs on every startup. Ensures each business has at least the
// default "Accounting" industry so the recruitment workflow has a taxonomy to
// work with. Uses the (business_id, slug) unique index to avoid duplicates and
// never recreates a default an admin has intentionally deleted (gated on the
// presence of ANY industry row for the business).
export async function ensureDefaultIndustries() {
  const businesses = await db
    .select({ id: businessesTable.id })
    .from(businessesTable);
  for (const biz of businesses) {
    const existing = await db
      .select({ id: industriesTable.id })
      .from(industriesTable)
      .where(eq(industriesTable.businessId, biz.id))
      .limit(1);
    if (existing.length > 0) continue;
    await db
      .insert(industriesTable)
      .values({
        businessId: biz.id,
        name: DEFAULT_INDUSTRY.name,
        slug: DEFAULT_INDUSTRY.slug,
        skills: DEFAULT_INDUSTRY.skills,
        isDefault: true,
      })
      .onConflictDoNothing();
  }
}

export async function ensureDatabaseExtensions() {
  // pgvector is required for semantic candidate search. Codify the
  // extension lifecycle here so every environment (dev, CI, prod)
  // self-heals at startup instead of relying on out-of-band setup.
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);
}

// Idempotent — safe to run on every startup. Keeps the agent tool catalog in
// sync with the codebase and ensures every business has its default Hiring
// Copilot agent so existing chat threads keep working.
export async function ensureAgentRegistry() {
  await seedAgentToolDefinitions();
  // NOTE: department module entitlements are NOT auto-granted on every
  // restart. Superadmin controls module assignment via /admin/businesses;
  // re-granting here would silently revert any explicit revocation.
  await ensureDefaultAgentsForAllBusinesses();
  // Department templates are seeded on business creation and on module-enable
  // transitions (see routes/admin.ts), so admin deletions remain durable
  // across restarts. The one-time backfill below covers tenants that had
  // HR/L&D/Finance enabled before Phase 5 shipped, then never runs again.
  await backfillDepartmentAgentsOnce();
  // Cross-department Communication Agent (Outlook + Teams). One-time
  // backfill for existing tenants; new tenants get it on creation via
  // routes/admin.ts and seedIfEmpty(). Marker prevents re-seeding so
  // admin deletions stay deleted.
  await backfillCommunicationAgentOnce();
  // Sync existing Communication Agent rows to the latest shipped template
  // (prompt + enabled tools). UPDATE-only: never inserts (so admin
  // deletions remain durable) and never overwrites admin customizations
  // (preserved via template_hash policy in syncExistingCommunicationAgent).
  // This lets new tools (e.g. send_teams_direct_message) propagate to
  // existing tenants without requiring a fresh backfill marker.
  await syncCommunicationAgentForAllBusinesses();
  // One-time removal of the HR/L&D/Finance demo agents (which relied on the
  // now-removed mock demo tools). Marker-gated so it never reruns. The
  // departments themselves are preserved.
  await pruneDemoDepartmentAgentsOnce();
}

export async function seedIfEmpty() {
  await ensureDatabaseExtensions();
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable);
  if (count > 0) {
    logger.info("Database already seeded — skipping");
    return;
  }
  logger.info("Seeding database with demo data");

  const superHash = await bcrypt.hash("super123", 10);
  const priyaHash = await bcrypt.hash("priya123", 10);

  // Superadmin (no business)
  await db.insert(usersTable).values({
    name: "Platform Superadmin",
    email: "super@my-cpe.com",
    passwordHash: superHash,
    role: "superadmin",
    businessId: null,
    isActive: true,
    avatarUrl: null,
  });

  // Acme Corp business
  const [acme] = await db
    .insert(businessesTable)
    .values({ name: "Acme Corp", slug: "acme-corp", isActive: true })
    .returning();

  await db
    .insert(businessModulesTable)
    .values(ALL_MODULES.map((m) => ({ businessId: acme.id, moduleKey: m })));

  // Business admin: Priya Menon
  const [priya] = await db
    .insert(usersTable)
    .values({
      name: "Priya Menon",
      email: "priya@my-cpe.com",
      passwordHash: priyaHash,
      role: "business_admin",
      businessId: acme.id,
      isActive: true,
      avatarUrl: null,
    })
    .returning();

  await db
    .insert(userModulesTable)
    .values(ALL_MODULES.map((m) => ({ userId: priya.id, moduleKey: m })));

  const businessId = acme.id;

  const jobsData = [
    {
      title: "Tax Manager — US (1040 / 1120 / 1065)",
      department: "Tax",
      location: "Iselin, NJ (Hybrid)",
      employmentType: "full_time",
      experienceMin: 7,
      experienceMax: 12,
      salaryMin: 130000,
      salaryMax: 175000,
      description: `Acme Corp's US Tax practice is hiring a Tax Manager to lead engagements across individual, corporate, and partnership returns for our mid-market and high-net-worth client base.

About the role
You will own a book of US tax compliance and advisory engagements, manage a team of seniors and associates, and serve as the primary point of contact for clients during busy season.

What you will do
- Review complex Forms 1040, 1120, 1120S, and 1065, including multi-state allocations
- Plan and supervise federal and state tax compliance engagements end-to-end
- Coach seniors and associates on technical issues, workpaper quality, and client communication
- Identify tax planning opportunities and present recommendations to clients
- Partner with the audit and advisory teams on integrated client service

What we are looking for
- Active US CPA license (or EA with strong manager-level experience)
- 7+ years of US public accounting tax experience, including 2+ years at the manager level
- Deep working knowledge of CCH Axcess Tax and ProSystem fx
- Excellent client-facing communication and review skills`,
      skills: ["US Tax", "Form 1040", "Form 1120", "Form 1065", "CCH Axcess", "ProSystem fx", "CPA"],
      status: "published" as const,
    },
    {
      title: "Senior Accountant — US GAAP",
      department: "Accounting",
      location: "Remote (US)",
      employmentType: "full_time",
      experienceMin: 4,
      experienceMax: 7,
      salaryMin: 85000,
      salaryMax: 110000,
      description: `Join Acme Corp's outsourced accounting team as a Senior Accountant supporting US-based clients across SaaS, professional services, and e-commerce.

You will own the month-end close for a portfolio of clients, prepare US GAAP financial statements, and serve as the day-to-day accounting contact for client controllers and CFOs.

What you will do
- Lead the full month-end close cycle: journal entries, accruals, reconciliations, and variance analysis
- Prepare GAAP-compliant monthly and quarterly financial reporting packages
- Maintain the general ledger in QuickBooks Online and NetSuite across multiple clients
- Support annual audit requests and tax preparation hand-offs

What we are looking for
- 4+ years of US GAAP accounting experience, public or industry
- Hands-on expertise with QuickBooks Online and NetSuite
- Strong reconciliation discipline and attention to detail
- CPA or CPA candidate strongly preferred`,
      skills: ["US GAAP", "QuickBooks Online", "NetSuite", "Month-End Close", "Reconciliations", "Financial Reporting"],
      status: "published" as const,
    },
    {
      title: "Audit Senior — CPA Firm",
      department: "Audit & Assurance",
      location: "Chicago, IL",
      employmentType: "full_time",
      experienceMin: 3,
      experienceMax: 6,
      salaryMin: 90000,
      salaryMax: 120000,
      description: `Acme Corp is growing its Assurance practice and hiring an Audit Senior to lead fieldwork on financial statement audits, reviews, and compilations for privately-held clients.

What you will do
- Plan and execute audit engagements in accordance with US GAAS
- Perform risk assessments, design audit procedures, and supervise associates in the field
- Draft financial statements and footnote disclosures for partner review
- Communicate audit findings and internal control recommendations to client management

What we are looking for
- 3+ years of public accounting audit experience
- Active US CPA license or actively pursuing one
- Working knowledge of CaseWare or similar audit software
- Strong understanding of US GAAS and US GAAP for private entities`,
      skills: ["US GAAS", "CaseWare", "Audit Planning", "Risk Assessment", "CPA", "Financial Statements"],
      status: "published" as const,
    },
    {
      title: "International Tax Senior (Form 5471 / 5472)",
      department: "Tax",
      location: "New York, NY (Hybrid)",
      employmentType: "full_time",
      experienceMin: 5,
      experienceMax: 8,
      salaryMin: 110000,
      salaryMax: 145000,
      description: `Acme Corp's International Tax group advises US multinationals and inbound clients on cross-border tax compliance and planning.

What you will do
- Prepare and review Forms 5471, 5472, 8865, 8858, and related international disclosures
- Compute GILTI, Subpart F, FDII, and BEAT inclusions and the related foreign tax credit
- Support transfer pricing documentation and US tax provision work for foreign operations
- Research evolving international tax legislation and document positions

What we are looking for
- 5+ years of US international tax experience, public accounting preferred
- Strong working knowledge of Form 5471, Form 5472, GILTI, and Subpart F
- CPA, JD, or LL.M. in Taxation
- Experience with CCH Axcess or GoSystem Tax RS`,
      skills: ["International Tax", "Form 5471", "Form 5472", "GILTI", "Subpart F", "FDII", "CPA"],
      status: "draft" as const,
    },
    {
      title: "Offshore Tax Associate — US Returns",
      department: "Tax",
      location: "Ahmedabad, India (Hybrid)",
      employmentType: "full_time",
      experienceMin: 2,
      experienceMax: 4,
      salaryMin: 600000,
      salaryMax: 1100000,
      description: `Acme Corp's India Center of Excellence supports our US tax practice through busy season. We are hiring Tax Associates to prepare US individual and business returns under the supervision of US-based seniors and managers.

What you will do
- Prepare Forms 1040, 1120, 1120S, and 1065 in Drake, Lacerte, or ProConnect
- Self-review workpapers against US firm standards before submission to onshore reviewers
- Communicate open items and missing documentation through the firm's workflow tools
- Participate in technical training on US federal and state tax topics

What we are looking for
- 2+ years preparing US tax returns at an Indian KPO or shared services center
- Hands-on experience with Drake Tax, Lacerte, or ProConnect
- Comfortable working US East Coast hours during busy season (Jan–April, Sep–Oct)
- CA Inter, CPA candidate, or EA candidate preferred`,
      skills: ["US Individual Tax", "US Business Tax", "Drake Tax", "Lacerte", "ProConnect", "Form 1040", "Form 1065"],
      status: "closed" as const,
    },
  ];

  const insertedJobs = await db
    .insert(jobsTable)
    .values(
      jobsData.map((j) => ({
        ...j,
        businessId,
        publishedAt:
          j.status === "published"
            ? new Date(Date.now() - Math.floor(Math.random() * 14 * 24 * 3600 * 1000))
            : null,
        shareableLink:
          j.status === "published"
            ? `https://careers.my-cpe.com/${j.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
            : null,
      })),
    )
    .returning();

  for (const job of insertedJobs) {
    if (job.status === "published") {
      const platforms = ["LinkedIn", "Indeed", "Naukri", "Career Page"];
      await db.insert(distributionsTable).values(
        platforms.map((platform, idx) => ({
          jobId: job.id,
          businessId,
          platform,
          status: "posted",
          externalUrl: `https://${platform.toLowerCase().replace(/\s/g, "")}.com/jobs/${job.id}`,
          postedAt: new Date(Date.now() - idx * 3600 * 1000),
        })),
      );
    }
  }

  await db.insert(activityTable).values(
    insertedJobs
      .filter((j) => j.status === "published")
      .map((j) => ({
        businessId,
        type: "job_published",
        actor: "Priya Menon",
        message: `Published job: ${j.title}`,
        relatedJobId: j.id,
      })),
  );

  // Seed the agent tool catalog and the default Hiring Copilot agent for the
  // demo business so chat works out-of-the-box.
  await seedAgentToolDefinitions();
  await ensureDefaultAgentForBusiness(acme.id);
  await ensureDepartmentAgentsForBusiness(acme.id);
  await ensureCommunicationAgentForBusiness(acme.id);

  logger.info("Seed complete: 1 superadmin, 1 business (Acme Corp) with business_admin user; demo credentials surfaced on the login page");
}

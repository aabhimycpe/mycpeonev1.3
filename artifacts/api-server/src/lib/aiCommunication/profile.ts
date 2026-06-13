import {
  db,
  communicationContactsTable,
  communicationContactIdentitiesTable,
  communicationContactProfilesTable,
  communicationContactPeriodSummariesTable,
  communicationInteractionsTable,
  userIntegrationsTable,
  type CommunicationContactProfile,
  type CommunicationContactPeriodSummary,
  type CommunicationPeriodSummaryData,
  type CommunicationProfileData,
} from "@workspace/db";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { getActiveCredential, runProviderText } from "../aiClient";
import { domainFromEmail } from "./contacts";
import { logger } from "../logger";

/**
 * Resolve the connected organization's email domain from a Microsoft 365
 * mailbox. For a specific owner we use their connected account; for firm-wide
 * dossiers (no owner) we fall back to any active Microsoft 365 connection in
 * the business. Returns a normalized (lowercased) domain or null.
 */
async function resolveOrgDomain(
  businessId: number,
  ownerUserId: number | null,
): Promise<string | null> {
  const parts = [
    eq(userIntegrationsTable.businessId, businessId),
    eq(userIntegrationsTable.provider, "microsoft365"),
    eq(userIntegrationsTable.isActive, true),
    isNotNull(userIntegrationsTable.accountEmail),
  ];
  if (ownerUserId !== null) {
    parts.push(eq(userIntegrationsTable.userId, ownerUserId));
  }
  const [row] = await db
    .select({ accountEmail: userIntegrationsTable.accountEmail })
    .from(userIntegrationsTable)
    .where(and(...parts))
    .limit(1);
  const domain = row?.accountEmail
    ? domainFromEmail(row.accountEmail.toLowerCase())
    : null;
  return domain ? domain.trim().toLowerCase() : null;
}

const STALE_HOURS = 24;
// Read deeply: up to the last 100 emails AND the last 100 Teams DMs, so the
// dossier reflects the full history rather than a small mixed sample.
const MAX_PER_CHANNEL = 100;

function tryParseJson<T>(s: string): T | null {
  const trimmed = s.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

type InteractionRow = {
  channel: string;
  direction: string;
  subject: string | null;
  snippet: string;
  sentAt: Date;
};

type ContactContext = {
  email: string;
  displayName: string | null;
  companyDomain: string | null;
  designation: string | null;
  isColleague: boolean;
};

function deterministicProfile(
  rows: InteractionRow[],
  contact: ContactContext,
): CommunicationProfileData {
  const who = contact.displayName || contact.email;
  if (rows.length === 0) {
    return {
      firstContactAt: null,
      lastContactAt: null,
      relationshipNature: contact.isColleague
        ? `Colleague${contact.designation ? ` — ${contact.designation}` : ""}${
            contact.companyDomain ? ` at ${contact.companyDomain}` : ""
          }`
        : `External contact${
            contact.companyDomain ? ` at ${contact.companyDomain}` : ""
          }`,
      topBusinessTopics: [],
      sentimentTrend30d: [],
      channelMix: { email: 0, teams_dm: 0 },
      responseTimeEstimate: "Unknown",
      summary: contact.isColleague
        ? `${who} is a colleague${
            contact.designation ? ` (${contact.designation})` : ""
          }, but no interactions have been recorded with them yet.`
        : `${who} is an external contact, but no interactions have been recorded with them yet.`,
    };
  }
  const sorted = [...rows].sort(
    (a, b) => a.sentAt.getTime() - b.sentAt.getTime(),
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const channelMix = {
    email: rows.filter((r) => r.channel === "email").length,
    teams_dm: rows.filter((r) => r.channel === "teams_dm").length,
  };
  const relationshipNature = contact.isColleague
    ? `Colleague${contact.designation ? ` — ${contact.designation}` : ""}${
        contact.companyDomain ? ` at ${contact.companyDomain}` : ""
      }`
    : `External contact${
        contact.companyDomain ? ` at ${contact.companyDomain}` : ""
      }`;
  const summary = contact.isColleague
    ? `${who} is a colleague${
        contact.designation ? ` (${contact.designation})` : ""
      } you have exchanged ${rows.length} messages with — ${channelMix.email} email(s) and ${channelMix.teams_dm} Teams DM(s).`
    : `${rows.length} interactions with ${who} across ${channelMix.email} email(s) and ${channelMix.teams_dm} Teams DM(s).`;
  return {
    firstContactAt: first.sentAt.toISOString(),
    lastContactAt: last.sentAt.toISOString(),
    relationshipNature,
    topBusinessTopics: [],
    sentimentTrend30d: [],
    channelMix,
    responseTimeEstimate: "Unknown",
    summary,
  };
}

type ContactRow = typeof communicationContactsTable.$inferSelect;

/**
 * Resolve the contact row plus a relationship context (colleague vs external).
 * Shared by the dossier and the period-summary generators. Returns null when
 * the contact does not exist in the business.
 */
async function resolveContactContext(
  contactId: number,
  businessId: number,
  ownerUserId: number | null,
): Promise<{ contact: ContactRow; ctx: ContactContext } | null> {
  const [contact] = await db
    .select()
    .from(communicationContactsTable)
    .where(
      and(
        eq(communicationContactsTable.id, contactId),
        eq(communicationContactsTable.businessId, businessId),
      ),
    )
    .limit(1);
  if (!contact) return null;

  const [aadIdentity] = await db
    .select({ id: communicationContactIdentitiesTable.id })
    .from(communicationContactIdentitiesTable)
    .where(
      and(
        eq(communicationContactIdentitiesTable.businessId, businessId),
        eq(communicationContactIdentitiesTable.contactId, contactId),
        eq(communicationContactIdentitiesTable.kind, "aad_id"),
      ),
    )
    .limit(1);
  const orgDomain = await resolveOrgDomain(businessId, ownerUserId);
  const contactDomain = contact.companyDomain?.trim().toLowerCase() ?? null;
  const domainMatches = Boolean(
    orgDomain && contactDomain && orgDomain === contactDomain,
  );
  const isColleague = Boolean(aadIdentity) || domainMatches;
  return {
    contact,
    ctx: {
      email: contact.email,
      displayName: contact.displayName,
      companyDomain: contact.companyDomain,
      designation: contact.designation,
      isColleague,
    },
  };
}

export async function getProfile(
  contactId: number,
  businessId: number,
  ownerUserId: number,
): Promise<CommunicationContactProfile | null> {
  const [row] = await db
    .select()
    .from(communicationContactProfilesTable)
    .where(
      and(
        eq(communicationContactProfilesTable.contactId, contactId),
        eq(communicationContactProfilesTable.businessId, businessId),
        eq(communicationContactProfilesTable.ownerUserId, ownerUserId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Build a dossier scoped to a single owner's view of the contact (or firm-wide
 * if `ownerUserId` is null). Firm-wide dossiers are NOT persisted — they are
 * ephemeral admin-only views; only per-owner dossiers go into the cache.
 */
export async function generateProfile(
  contactId: number,
  businessId: number,
  ownerUserId: number | null,
): Promise<CommunicationContactProfile | null> {
  // A contact is treated as an internal colleague when EITHER they have a
  // resolved Azure AD identity (same Microsoft 365 tenant) OR their company
  // email domain matches the connected organization's mailbox domain. The
  // domain fallback catches same-company contacts reached only by email that
  // never got a resolved aad_id.
  const resolved = await resolveContactContext(
    contactId,
    businessId,
    ownerUserId,
  );
  if (!resolved) return null;
  const { contact, ctx: contactCtx } = resolved;
  const isColleague = contactCtx.isColleague;

  const whereParts = (channel: string) => {
    const parts = [
      eq(communicationInteractionsTable.businessId, businessId),
      eq(communicationInteractionsTable.contactId, contactId),
      eq(communicationInteractionsTable.channel, channel),
    ];
    if (ownerUserId !== null) {
      parts.push(eq(communicationInteractionsTable.ownerUserId, ownerUserId));
    }
    return parts;
  };

  const selectChannel = (channel: string) =>
    db
      .select({
        channel: communicationInteractionsTable.channel,
        direction: communicationInteractionsTable.direction,
        subject: communicationInteractionsTable.subject,
        snippet: communicationInteractionsTable.snippet,
        sentAt: communicationInteractionsTable.sentAt,
      })
      .from(communicationInteractionsTable)
      .where(and(...whereParts(channel)))
      .orderBy(desc(communicationInteractionsTable.sentAt))
      .limit(MAX_PER_CHANNEL);

  // Read up to the last 100 emails AND last 100 Teams DMs (separately capped),
  // so neither channel crowds the other out of the analyzed window.
  const [emails, teamsDms] = await Promise.all([
    selectChannel("email"),
    selectChannel("teams_dm"),
  ]);
  const interactions: InteractionRow[] = [...emails, ...teamsDms].sort(
    (a, b) => b.sentAt.getTime() - a.sentAt.getTime(),
  );

  // Always have a deterministic baseline
  let data: CommunicationProfileData = deterministicProfile(
    interactions,
    contactCtx,
  );

  // Optional AI enrichment
  if (interactions.length > 0) {
    const cred = await getActiveCredential(businessId);
    if (cred) {
      try {
        const sys =
          "You are an analyst summarizing a person's own communications with one contact. The reader and the contact may work at the same company (a colleague) or the contact may be external. Be specific and grounded only in the provided messages. Reply with valid JSON only, no markdown.";
        const digest = (rows: InteractionRow[]) =>
          rows
            .map(
              (i) =>
                `[${i.sentAt.toISOString().slice(0, 10)} ${i.direction}] ${
                  i.subject ? `"${i.subject}" — ` : ""
                }${i.snippet.slice(0, 280)}`,
            )
            .join("\n");
        const relationshipHint = isColleague
          ? `This contact is an INTERNAL COLLEAGUE (same organization${
              contactCtx.designation
                ? `, job title: ${contactCtx.designation}`
                : ""
            }). Frame the relationship as a colleague and describe what you collaborate on.`
          : `This contact appears to be EXTERNAL (outside the organization). Frame the relationship as an external business contact.`;
        const user = `Contact: ${contact.displayName ?? ""} <${contact.email}>\nDomain: ${contact.companyDomain ?? "unknown"}\n${relationshipHint}\n\nEMAILS (most recent first, up to ${MAX_PER_CHANNEL}):\n${digest(emails) || "(none)"}\n\nTEAMS MESSAGES (most recent first, up to ${MAX_PER_CHANNEL}):\n${digest(teamsDms) || "(none)"}\n\nReturn strict JSON with this exact shape:\n{\n  "relationshipNature": "one specific sentence. If a colleague: e.g. 'Colleague (Senior Engineer) — collaborate on AI Automation projects'. If external: e.g. 'Acme Corp HR — recurring offshoring client'",\n  "topBusinessTopics": ["3-6 short tag-like phrases of the main themes"],\n  "responseTimeEstimate": "short string like 'usually within 4 hours' or 'within 1 business day'",\n  "summary": "a detailed, multi-paragraph executive summary (at least 4-6 sentences) covering: who this person is and your relationship, the recurring themes and projects discussed, notable recent activity, and the communication cadence/channel preference. Ground every claim in the messages above."\n}`;
        const out = await runProviderText(cred, sys, user, {
          json: true,
          maxTokens: 1200,
        });
        const parsed = tryParseJson<{
          relationshipNature?: string;
          topBusinessTopics?: string[];
          responseTimeEstimate?: string;
          summary?: string;
        }>(out);
        if (parsed) {
          if (typeof parsed.relationshipNature === "string") {
            data.relationshipNature = parsed.relationshipNature;
          }
          if (Array.isArray(parsed.topBusinessTopics)) {
            data.topBusinessTopics = parsed.topBusinessTopics
              .filter((s) => typeof s === "string")
              .slice(0, 6);
          }
          if (typeof parsed.responseTimeEstimate === "string") {
            data.responseTimeEstimate = parsed.responseTimeEstimate;
          }
          if (typeof parsed.summary === "string") {
            data.summary = parsed.summary;
          }
        }
      } catch (err) {
        logger.warn(
          { err: String(err), contactId },
          "generateProfile: AI call failed; using deterministic baseline",
        );
      }
    }
  }

  // Firm-wide (admin-only) dossiers are not persisted — they reflect the
  // union of every owner's interactions and would leak across owners if
  // cached. Return an ephemeral row instead.
  if (ownerUserId === null) {
    return {
      id: 0,
      contactId,
      ownerUserId: 0,
      businessId,
      data,
      interactionCount: interactions.length,
      generatedAt: new Date(),
    } as CommunicationContactProfile;
  }

  const [saved] = await db
    .insert(communicationContactProfilesTable)
    .values({
      contactId,
      ownerUserId,
      businessId,
      data,
      interactionCount: interactions.length,
      generatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        communicationContactProfilesTable.contactId,
        communicationContactProfilesTable.ownerUserId,
      ],
      set: {
        data,
        interactionCount: interactions.length,
        generatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

export function isStale(profile: CommunicationContactProfile | null): boolean {
  if (!profile) return true;
  const ageMs = Date.now() - profile.generatedAt.getTime();
  return ageMs > STALE_HOURS * 3600 * 1000;
}

// ── Relationship-over-time (period) summaries ──────────────────────────────

export type PeriodWindow = "3m" | "6m" | "12m" | "all";

export function isValidWindow(w: string): w is PeriodWindow {
  return w === "3m" || w === "6m" || w === "12m" || w === "all";
}

const WINDOW_MONTHS: Record<Exclude<PeriodWindow, "all">, number> = {
  "3m": 3,
  "6m": 6,
  "12m": 12,
};

const WINDOW_LABEL: Record<PeriodWindow, string> = {
  "3m": "3 months",
  "6m": "6 months",
  "12m": "1 year",
  all: "all time",
};

function monthsAgo(months: number): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d;
}

function cadenceLabel(total: number, firstAt: Date | null, lastAt: Date | null): string {
  if (total <= 1 || !firstAt || !lastAt) return "Too few to gauge";
  const spanDays = Math.max(
    1,
    (lastAt.getTime() - firstAt.getTime()) / (1000 * 60 * 60 * 24),
  );
  const perDay = total / spanDays;
  if (perDay >= 1) return `~${Math.round(perDay)} per day`;
  const perWeek = perDay * 7;
  if (perWeek >= 1) return `~${Math.round(perWeek)} per week`;
  const perMonth = perDay * 30;
  if (perMonth >= 1) return `~${Math.round(perMonth)} per month`;
  return "Occasional";
}

// Full-window deterministic stats via SQL aggregates (NOT the capped sample),
// so displayed counts stay consistent with the trend counts even when a window
// has more than MAX_PER_CHANNEL messages per channel.
async function aggregateWindowStats(
  contactId: number,
  businessId: number,
  ownerUserId: number | null,
  start: Date | null,
): Promise<{
  total: number;
  email: number;
  teams: number;
  inbound: number;
  outbound: number;
  firstAt: Date | null;
  lastAt: Date | null;
}> {
  const parts = [
    eq(communicationInteractionsTable.businessId, businessId),
    eq(communicationInteractionsTable.contactId, contactId),
  ];
  if (ownerUserId !== null) {
    parts.push(eq(communicationInteractionsTable.ownerUserId, ownerUserId));
  }
  if (start) parts.push(gte(communicationInteractionsTable.sentAt, start));
  const [row] = await db
    .select({
      total: sql<number>`COUNT(*)`,
      email: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'email' THEN 1 ELSE 0 END)`,
      teams: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'teams_dm' THEN 1 ELSE 0 END)`,
      inbound: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.direction} = 'inbound' THEN 1 ELSE 0 END)`,
      outbound: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.direction} = 'outbound' THEN 1 ELSE 0 END)`,
      firstAt: sql<Date | null>`MIN(${communicationInteractionsTable.sentAt})`,
      lastAt: sql<Date | null>`MAX(${communicationInteractionsTable.sentAt})`,
    })
    .from(communicationInteractionsTable)
    .where(and(...parts));
  return {
    total: Number(row?.total ?? 0),
    email: Number(row?.email ?? 0),
    teams: Number(row?.teams ?? 0),
    inbound: Number(row?.inbound ?? 0),
    outbound: Number(row?.outbound ?? 0),
    firstAt: row?.firstAt ? new Date(row.firstAt) : null,
    lastAt: row?.lastAt ? new Date(row.lastAt) : null,
  };
}

// Rough response-time estimate from inbound→outbound reply gaps within the
// analyzed rows (capped). Returns "Unknown" when no reply pairs are present.
function responseTimeFromRows(rows: InteractionRow[]): string {
  const asc = [...rows].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime());
  const gapsMs: number[] = [];
  for (let i = 1; i < asc.length; i++) {
    if (asc[i - 1].direction === "inbound" && asc[i].direction === "outbound") {
      gapsMs.push(asc[i].sentAt.getTime() - asc[i - 1].sentAt.getTime());
    }
  }
  if (gapsMs.length === 0) return "Unknown";
  gapsMs.sort((a, b) => a - b);
  const median = gapsMs[Math.floor(gapsMs.length / 2)];
  const hours = median / (1000 * 60 * 60);
  if (hours < 1) return "usually within an hour";
  if (hours < 8) return `usually within ${Math.round(hours)} hours`;
  if (hours < 24) return "usually within a business day";
  const days = Math.round(hours / 24);
  return `usually within ${days} day${days === 1 ? "" : "s"}`;
}

// Count interactions in a half-open [start, end) window, owner-scoped when set.
async function countInWindow(
  contactId: number,
  businessId: number,
  ownerUserId: number | null,
  start: Date | null,
  end: Date | null,
): Promise<number> {
  const parts = [
    eq(communicationInteractionsTable.businessId, businessId),
    eq(communicationInteractionsTable.contactId, contactId),
  ];
  if (ownerUserId !== null) {
    parts.push(eq(communicationInteractionsTable.ownerUserId, ownerUserId));
  }
  if (start) parts.push(gte(communicationInteractionsTable.sentAt, start));
  if (end) parts.push(lt(communicationInteractionsTable.sentAt, end));
  const [row] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(communicationInteractionsTable)
    .where(and(...parts));
  return Number(row?.n ?? 0);
}

export async function getPeriodSummary(
  contactId: number,
  businessId: number,
  ownerUserId: number,
  window: PeriodWindow,
): Promise<CommunicationContactPeriodSummary | null> {
  const [row] = await db
    .select()
    .from(communicationContactPeriodSummariesTable)
    .where(
      and(
        eq(communicationContactPeriodSummariesTable.contactId, contactId),
        eq(communicationContactPeriodSummariesTable.businessId, businessId),
        eq(communicationContactPeriodSummariesTable.ownerUserId, ownerUserId),
        eq(communicationContactPeriodSummariesTable.window, window),
      ),
    )
    .limit(1);
  return row ?? null;
}

export function isPeriodStale(
  summary: CommunicationContactPeriodSummary | null,
): boolean {
  if (!summary) return true;
  const ageMs = Date.now() - summary.generatedAt.getTime();
  return ageMs > STALE_HOURS * 3600 * 1000;
}

/**
 * Generate a "what we discussed" summary scoped to a look-back window (last
 * 3/6/12 months or all time), with deterministic stats and a recent-vs-previous
 * trend. Mirrors the dossier's strict-JSON + graceful-fallback approach. As with
 * the dossier, firm-wide (ownerUserId null) results are NOT persisted.
 */
export async function generatePeriodSummary(
  contactId: number,
  businessId: number,
  ownerUserId: number | null,
  window: PeriodWindow,
): Promise<CommunicationContactPeriodSummary | null> {
  const resolved = await resolveContactContext(
    contactId,
    businessId,
    ownerUserId,
  );
  if (!resolved) return null;
  const { contact, ctx } = resolved;

  const windowStart = window === "all" ? null : monthsAgo(WINDOW_MONTHS[window]);

  const whereParts = (channel: string) => {
    const parts = [
      eq(communicationInteractionsTable.businessId, businessId),
      eq(communicationInteractionsTable.contactId, contactId),
      eq(communicationInteractionsTable.channel, channel),
    ];
    if (ownerUserId !== null) {
      parts.push(eq(communicationInteractionsTable.ownerUserId, ownerUserId));
    }
    if (windowStart) {
      parts.push(gte(communicationInteractionsTable.sentAt, windowStart));
    }
    return parts;
  };
  const selectChannel = (channel: string) =>
    db
      .select({
        channel: communicationInteractionsTable.channel,
        direction: communicationInteractionsTable.direction,
        subject: communicationInteractionsTable.subject,
        snippet: communicationInteractionsTable.snippet,
        sentAt: communicationInteractionsTable.sentAt,
      })
      .from(communicationInteractionsTable)
      .where(and(...whereParts(channel)))
      .orderBy(desc(communicationInteractionsTable.sentAt))
      .limit(MAX_PER_CHANNEL);

  const [emails, teamsDms] = await Promise.all([
    selectChannel("email"),
    selectChannel("teams_dm"),
  ]);
  const rows: InteractionRow[] = [...emails, ...teamsDms].sort(
    (a, b) => b.sentAt.getTime() - a.sentAt.getTime(),
  );

  // Deterministic stats over the FULL window (SQL aggregates), so counts stay
  // consistent with the trend even when the window exceeds the per-channel cap
  // used only for the AI digest.
  const agg = await aggregateWindowStats(
    contactId,
    businessId,
    ownerUserId,
    windowStart,
  );
  const firstAt = agg.firstAt;
  const lastAt = agg.lastAt;

  // Trend: compare this window's count to the equal-length preceding window.
  // "all" has no prior comparable window, so no trend.
  let trend: CommunicationPeriodSummaryData["trend"] = {
    direction: "none",
    label: "",
    currentCount: agg.total,
    previousCount: 0,
  };
  if (window !== "all") {
    const months = WINDOW_MONTHS[window];
    const prevStart = monthsAgo(months * 2);
    const prevEnd = monthsAgo(months);
    const currentCount = agg.total;
    const previousCount = await countInWindow(
      contactId,
      businessId,
      ownerUserId,
      prevStart,
      prevEnd,
    );
    let direction: CommunicationPeriodSummaryData["trend"]["direction"] =
      "steady";
    if (previousCount === 0) {
      direction = currentCount > 0 ? "up" : "steady";
    } else if (currentCount > previousCount * 1.15) {
      direction = "up";
    } else if (currentCount < previousCount * 0.85) {
      direction = "down";
    }
    const priorLabel = `the prior ${WINDOW_LABEL[window]}`;
    const label =
      direction === "up"
        ? `Engagement up vs ${priorLabel}`
        : direction === "down"
          ? `Engagement down vs ${priorLabel}`
          : `Engagement steady vs ${priorLabel}`;
    trend = { direction, label, currentCount, previousCount };
  }

  const who = contact.displayName || contact.email;
  const stats: CommunicationPeriodSummaryData["stats"] = {
    total: agg.total,
    email: agg.email,
    teams: agg.teams,
    inbound: agg.inbound,
    outbound: agg.outbound,
    firstAt: firstAt ? firstAt.toISOString() : null,
    lastAt: lastAt ? lastAt.toISOString() : null,
    responseTimeEstimate: responseTimeFromRows(rows),
    cadence: cadenceLabel(agg.total, firstAt, lastAt),
  };

  // Deterministic baseline summary + topics.
  let summary =
    agg.total === 0
      ? `No recorded communication with ${who} in the ${WINDOW_LABEL[window]} window.`
      : `${agg.total} interaction${agg.total === 1 ? "" : "s"} with ${who} over ${WINDOW_LABEL[window]} — ${agg.email} email(s) and ${agg.teams} Teams DM(s).`;
  let topTopics: string[] = [];

  if (rows.length > 0) {
    const cred = await getActiveCredential(businessId);
    if (cred) {
      try {
        const sys =
          "You are an analyst summarizing a person's own communications with one contact over a specific time window. Be specific and grounded only in the provided messages. Reply with valid JSON only, no markdown.";
        const digest = (list: InteractionRow[]) =>
          list
            .map(
              (i) =>
                `[${i.sentAt.toISOString().slice(0, 10)} ${i.direction}] ${
                  i.subject ? `"${i.subject}" — ` : ""
                }${i.snippet.slice(0, 280)}`,
            )
            .join("\n");
        const relationshipHint = ctx.isColleague
          ? `This contact is an INTERNAL COLLEAGUE${
              ctx.designation ? ` (job title: ${ctx.designation})` : ""
            }.`
          : "This contact appears to be EXTERNAL (outside the organization).";
        const user = `Contact: ${contact.displayName ?? ""} <${contact.email}>\nDomain: ${contact.companyDomain ?? "unknown"}\n${relationshipHint}\nTime window: the last ${WINDOW_LABEL[window]}.\n\nEMAILS (most recent first, up to ${MAX_PER_CHANNEL}):\n${digest(emails) || "(none)"}\n\nTEAMS MESSAGES (most recent first, up to ${MAX_PER_CHANNEL}):\n${digest(teamsDms) || "(none)"}\n\nReturn strict JSON with this exact shape:\n{\n  "summary": "a detailed multi-sentence summary (4-6 sentences) of WHAT WAS DISCUSSED in this window: the main topics, projects, decisions, and how the relationship looked during this period. Ground every claim in the messages above.",\n  "topTopics": ["3-6 short tag-like phrases of the main themes in this window"]\n}`;
        const out = await runProviderText(cred, sys, user, {
          json: true,
          maxTokens: 900,
        });
        const parsed = tryParseJson<{
          summary?: string;
          topTopics?: string[];
        }>(out);
        if (parsed) {
          if (typeof parsed.summary === "string" && parsed.summary.trim()) {
            summary = parsed.summary;
          }
          if (Array.isArray(parsed.topTopics)) {
            topTopics = parsed.topTopics
              .filter((s) => typeof s === "string")
              .slice(0, 6);
          }
        }
      } catch (err) {
        logger.warn(
          { err: String(err), contactId, window },
          "generatePeriodSummary: AI call failed; using deterministic baseline",
        );
      }
    }
  }

  const data: CommunicationPeriodSummaryData = {
    window,
    summary,
    topTopics,
    stats,
    trend,
  };

  if (ownerUserId === null) {
    return {
      id: 0,
      contactId,
      ownerUserId: 0,
      businessId,
      window,
      data,
      interactionCount: agg.total,
      generatedAt: new Date(),
    } as CommunicationContactPeriodSummary;
  }

  const [saved] = await db
    .insert(communicationContactPeriodSummariesTable)
    .values({
      contactId,
      ownerUserId,
      businessId,
      window,
      data,
      interactionCount: agg.total,
      generatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        communicationContactPeriodSummariesTable.ownerUserId,
        communicationContactPeriodSummariesTable.contactId,
        communicationContactPeriodSummariesTable.window,
      ],
      set: {
        data,
        interactionCount: agg.total,
        generatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

import {
  db,
  communicationTriageSummariesTable,
  type CommunicationTriageSummary,
  type CommunicationTriageData,
  type CommunicationTriageItem,
  type CommunicationTriageActionItem,
} from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { getActiveCredential, runProviderText } from "../aiClient";
import { logger } from "../logger";

const STALE_HOURS = 24;

// Cap how many needs-reply conversations we analyze / send to the AI, so the
// prompt stays bounded on busy mailboxes. The most-recently-waiting are kept.
const MAX_ITEMS = 30;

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

type LatestRow = {
  contactId: number;
  email: string;
  displayName: string | null;
  channel: string;
  direction: string;
  subject: string | null;
  snippet: string;
  webLink: string | null;
  sentAt: Date;
};

/**
 * Deterministically find the conversations awaiting the user's reply: the
 * latest interaction with the contact (in scope) is INBOUND. Returns the latest
 * inbound message per such contact, newest-waiting first.
 */
async function findNeedsReply(
  businessId: number,
  ownerUserId: number | null,
): Promise<LatestRow[]> {
  // DISTINCT ON picks the single most recent interaction per contact; we then
  // keep only those whose latest message is inbound (i.e. unanswered).
  const ownerClause =
    ownerUserId !== null
      ? sql`AND i.owner_user_id = ${ownerUserId}`
      : sql``;
  const rows = await db.execute<{
    contact_id: number;
    email: string;
    display_name: string | null;
    channel: string;
    direction: string;
    subject: string | null;
    snippet: string;
    web_link: string | null;
    sent_at: Date;
  }>(sql`
    SELECT DISTINCT ON (i.contact_id)
      i.contact_id,
      c.email,
      c.display_name,
      i.channel,
      i.direction,
      i.subject,
      i.snippet,
      i.web_link,
      i.sent_at
    FROM communication_interactions i
    JOIN communication_contacts c ON c.id = i.contact_id
    WHERE i.business_id = ${businessId}
      ${ownerClause}
    ORDER BY i.contact_id, i.sent_at DESC, i.id DESC
  `);

  const list = (rows.rows ?? rows) as Array<{
    contact_id: number;
    email: string;
    display_name: string | null;
    channel: string;
    direction: string;
    subject: string | null;
    snippet: string;
    web_link: string | null;
    sent_at: Date;
  }>;

  return list
    .filter((r) => r.direction === "inbound")
    .map((r) => ({
      contactId: Number(r.contact_id),
      email: r.email,
      displayName: r.display_name,
      channel: r.channel,
      direction: r.direction,
      subject: r.subject,
      snippet: r.snippet,
      webLink: r.web_link,
      sentAt: new Date(r.sent_at),
    }))
    .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())
    .slice(0, MAX_ITEMS);
}

/**
 * Deterministic priority from how long the message has been waiting. AI may
 * override this, but it is always a sane baseline and the fallback when there is
 * no AI credential.
 */
function priorityFromWait(sentAt: Date): "high" | "medium" | "low" {
  const hours = (Date.now() - sentAt.getTime()) / 3_600_000;
  if (hours >= 72) return "high";
  if (hours >= 24) return "medium";
  return "low";
}

function deterministicReason(row: LatestRow): string {
  const hours = (Date.now() - row.sentAt.getTime()) / 3_600_000;
  const waited =
    hours < 1
      ? "less than an hour"
      : hours < 24
        ? `${Math.round(hours)}h`
        : `${Math.round(hours / 24)}d`;
  const ch = row.channel === "email" ? "email" : "Teams message";
  return `Latest ${ch} is unanswered — waiting ${waited} for your reply.`;
}

const PRIORITY_RANK: Record<"high" | "medium" | "low", number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function buildBaseline(rows: LatestRow[]): CommunicationTriageItem[] {
  return rows.map((r) => ({
    contactId: r.contactId,
    email: r.email,
    displayName: r.displayName,
    channel: r.channel === "email" ? "email" : "teams_dm",
    subject: r.subject,
    snippet: r.snippet,
    webLink: r.webLink,
    waitingSince: r.sentAt.toISOString(),
    priority: priorityFromWait(r.sentAt),
    reason: deterministicReason(r),
  }));
}

function sortItems(items: CommunicationTriageItem[]): CommunicationTriageItem[] {
  return [...items].sort((a, b) => {
    const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (p !== 0) return p;
    // Within a priority, the longest-waiting first.
    return (
      new Date(a.waitingSince).getTime() - new Date(b.waitingSince).getTime()
    );
  });
}

export async function getTriage(
  businessId: number,
  ownerUserId: number,
): Promise<CommunicationTriageSummary | null> {
  const [row] = await db
    .select()
    .from(communicationTriageSummariesTable)
    .where(
      and(
        eq(communicationTriageSummariesTable.businessId, businessId),
        eq(communicationTriageSummariesTable.ownerUserId, ownerUserId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export function isTriageStale(
  row: CommunicationTriageSummary | null,
): boolean {
  if (!row) return true;
  const ageMs = Date.now() - row.generatedAt.getTime();
  return ageMs > STALE_HOURS * 3600 * 1000;
}

/**
 * Build the triage board for one owner's view (or firm-wide when `ownerUserId`
 * is null). Needs-reply detection is deterministic; AI only re-ranks, writes a
 * short grounded reason per item, and extracts consolidated action items. Falls
 * back to the deterministic baseline when no AI credential is configured or the
 * AI call fails. Firm-wide results are NOT persisted (ephemeral admin view).
 */
export async function generateTriage(
  businessId: number,
  ownerUserId: number | null,
): Promise<CommunicationTriageSummary> {
  const rows = await findNeedsReply(businessId, ownerUserId);
  let items = sortItems(buildBaseline(rows));
  let actionItems: CommunicationTriageActionItem[] = [];
  let aiUsed = false;

  if (rows.length > 0) {
    const cred = await getActiveCredential(businessId);
    if (cred) {
      try {
        const byContact = new Map(rows.map((r) => [r.contactId, r]));
        const digest = rows
          .map((r) => {
            const who = r.displayName || r.email;
            const ch = r.channel === "email" ? "Email" : "Teams";
            const subj = r.subject ? ` "${r.subject}"` : "";
            return `#${r.contactId} | ${who} | ${ch}${subj} | sent ${r.sentAt.toISOString()} | ${r.snippet.slice(0, 400)}`;
          })
          .join("\n");
        const sys =
          "You triage a person's unanswered incoming messages (the latest message in each thread is from the other person and awaits the reader's reply). Rank by how urgently the reader should respond and explain why in one short sentence, grounded ONLY in the message content provided. Also extract concrete action items the reader needs to do. Reply with valid JSON only, no markdown.";
        const user = `Today is ${new Date().toISOString()}.\n\nEach line below is one unanswered conversation in the form:\n#contactId | name | channel | subject | sent timestamp | message snippet\n\n${digest}\n\nReturn strict JSON with this exact shape:\n{\n  "items": [\n    { "contactId": <number from the list>, "priority": "high" | "medium" | "low", "reason": "one short sentence, grounded only in the message, on why/whether this needs a reply and how urgent" }\n  ],\n  "actionItems": [\n    { "contactId": <number from the list>, "text": "a concrete to-do for the reader, grounded only in the messages" }\n  ]\n}\n\nRules: Only use contactId values from the list. Base urgency on the message content (explicit deadlines, questions asked, blockers) and how long it has waited. Include every conversation in "items". Only include action items that are clearly implied by the messages — return an empty array if none.`;
        const out = await runProviderText(cred, sys, user, {
          json: true,
          maxTokens: 1500,
        });
        const parsed = tryParseJson<{
          items?: Array<{
            contactId?: number;
            priority?: string;
            reason?: string;
          }>;
          actionItems?: Array<{ contactId?: number; text?: string }>;
        }>(out);
        if (parsed) {
          aiUsed = true;
          if (Array.isArray(parsed.items)) {
            const enrichment = new Map<
              number,
              { priority: "high" | "medium" | "low"; reason: string }
            >();
            for (const it of parsed.items) {
              const cid = Number(it.contactId);
              if (!byContact.has(cid)) continue;
              const priority =
                it.priority === "high" ||
                it.priority === "medium" ||
                it.priority === "low"
                  ? it.priority
                  : priorityFromWait(byContact.get(cid)!.sentAt);
              const reason =
                typeof it.reason === "string" && it.reason.trim()
                  ? it.reason.trim()
                  : deterministicReason(byContact.get(cid)!);
              enrichment.set(cid, { priority, reason });
            }
            items = sortItems(
              items.map((item) => {
                const e = enrichment.get(item.contactId);
                return e
                  ? { ...item, priority: e.priority, reason: e.reason }
                  : item;
              }),
            );
          }
          if (Array.isArray(parsed.actionItems)) {
            actionItems = parsed.actionItems
              .map((a) => {
                const cid = Number(a.contactId);
                const row = byContact.get(cid);
                if (!row || typeof a.text !== "string" || !a.text.trim()) {
                  return null;
                }
                return {
                  text: a.text.trim(),
                  contactId: cid,
                  contactName: row.displayName || row.email,
                };
              })
              .filter((a): a is CommunicationTriageActionItem => a !== null)
              .slice(0, 30);
          }
        }
      } catch (err) {
        logger.warn(
          { err: String(err), businessId },
          "generateTriage: AI call failed; using deterministic baseline",
        );
      }
    }
  }

  const data: CommunicationTriageData = { items, actionItems, aiUsed };

  if (ownerUserId === null) {
    return {
      id: 0,
      ownerUserId: 0,
      businessId,
      data,
      itemCount: items.length,
      generatedAt: new Date(),
    } as CommunicationTriageSummary;
  }

  const [saved] = await db
    .insert(communicationTriageSummariesTable)
    .values({
      ownerUserId,
      businessId,
      data,
      itemCount: items.length,
      generatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [
        communicationTriageSummariesTable.ownerUserId,
        communicationTriageSummariesTable.businessId,
      ],
      set: {
        data,
        itemCount: items.length,
        generatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

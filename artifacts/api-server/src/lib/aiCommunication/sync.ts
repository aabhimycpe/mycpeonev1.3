import {
  db,
  communicationInteractionsTable,
  communicationSyncCursorsTable,
  type UserIntegration,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { graphRequest } from "../microsoftGraph";
import { logger } from "../logger";
import {
  upsertContact,
  normalizeEmail,
  enrichContactFromDirectory,
  listContactsNeedingDirectoryEnrichment,
} from "./contacts";
import { snippetOf } from "./text";

type GraphMessage = {
  id: string;
  subject?: string;
  bodyPreview?: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
  receivedDateTime?: string;
  webLink?: string;
};

type GraphChatMember = {
  userId?: string;
  email?: string;
  displayName?: string;
};

type GraphChat = {
  id: string;
  chatType?: string;
  members?: GraphChatMember[];
  lastUpdatedDateTime?: string;
};

type GraphChatMessage = {
  id: string;
  body?: { content?: string; contentType?: string };
  from?: { user?: { id?: string; displayName?: string } };
  createdDateTime?: string;
  webUrl?: string;
};

async function getCursor(
  userIntegrationId: number,
  channel: string,
): Promise<{ lastSyncedAt: Date | null }> {
  const [row] = await db
    .select()
    .from(communicationSyncCursorsTable)
    .where(
      and(
        eq(communicationSyncCursorsTable.userIntegrationId, userIntegrationId),
        eq(communicationSyncCursorsTable.channel, channel),
      ),
    )
    .limit(1);
  return { lastSyncedAt: row?.lastSyncedAt ?? null };
}

async function setCursor(
  userIntegrationId: number,
  channel: string,
  lastSyncedAt: Date,
): Promise<void> {
  await db
    .insert(communicationSyncCursorsTable)
    .values({ userIntegrationId, channel, lastSyncedAt })
    .onConflictDoUpdate({
      target: [
        communicationSyncCursorsTable.userIntegrationId,
        communicationSyncCursorsTable.channel,
      ],
      set: { lastSyncedAt },
    });
}

/**
 * Per-chat resumable state for teams_dm sync. `head` = newest fully-drained
 * timestamp for that chat; `resume` = Graph @odata.nextLink (path portion)
 * to continue paging an in-progress backfill; `pendingHead` = the newest
 * timestamp captured at the start of the current backfill cycle, promoted
 * to `head` once the cycle drains.
 */
type TeamsChatState = {
  head?: string;
  resume?: string;
  pendingHead?: string;
};
type TeamsCursorJson = { chats?: Record<string, TeamsChatState> };

async function getTeamsCursorJson(
  userIntegrationId: number,
): Promise<TeamsCursorJson> {
  const [row] = await db
    .select()
    .from(communicationSyncCursorsTable)
    .where(
      and(
        eq(communicationSyncCursorsTable.userIntegrationId, userIntegrationId),
        eq(communicationSyncCursorsTable.channel, "teams_dm"),
      ),
    )
    .limit(1);
  if (!row?.cursor) return {};
  try {
    const parsed = JSON.parse(row.cursor);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function setTeamsCursorJson(
  userIntegrationId: number,
  json: TeamsCursorJson,
  lastSyncedAt: Date,
): Promise<void> {
  const cursor = JSON.stringify(json);
  await db
    .insert(communicationSyncCursorsTable)
    .values({
      userIntegrationId,
      channel: "teams_dm",
      cursor,
      lastSyncedAt,
    })
    .onConflictDoUpdate({
      target: [
        communicationSyncCursorsTable.userIntegrationId,
        communicationSyncCursorsTable.channel,
      ],
      set: { cursor, lastSyncedAt },
    });
}

/**
 * Backfill recent emails (last 90 days on first run, since last sync after
 * that) and upsert contacts + interactions. Idempotent by (business, channel,
 * external_id).
 */
export type SyncWindow = "30d" | "90d" | "lifetime";
export type SyncChannel = "email" | "teams";

export function windowToSince(w: SyncWindow): Date | null {
  if (w === "lifetime") return null; // no date filter
  const days = w === "30d" ? 30 : 90;
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

export async function syncEmails(
  integration: UserIntegration,
  opts: { signal?: AbortSignal; sinceOverride?: Date | null } = {},
): Promise<{ inserted: number; hitCap: boolean }> {
  const businessId = integration.businessId;
  const userId = integration.userId;
  const meEmail = (integration.accountEmail ?? "").toLowerCase();

  const { lastSyncedAt } = await getCursor(integration.id, "email");
  const since =
    opts.sinceOverride ??
    lastSyncedAt ??
    new Date(Date.now() - 90 * 24 * 3600 * 1000);
  const sinceIso = since.toISOString();

  let inserted = 0;
  let maxSeenAt: Date | null = null;
  let nextPath: string | null = "/me/messages";
  // Walk oldest-first so the cursor (maxSeenAt) advances monotonically and
  // a capped run never skips the unread tail. Each subsequent run picks up
  // exactly where the previous one stopped.
  let nextQuery: Record<string, string | number> | null = {
    $top: 50,
    $select:
      "id,subject,bodyPreview,from,toRecipients,receivedDateTime,webLink",
    $orderby: "receivedDateTime asc",
    $filter: `receivedDateTime ge ${sinceIso}`,
  };
  // Safety cap on pagination — large backfills resume on the next sync.
  let pages = 0;
  const maxPages = 20;
  let hitCap = false;

  while (nextPath && pages < maxPages) {
    pages += 1;
    const data: { value?: GraphMessage[]; "@odata.nextLink"?: string } =
      await graphRequest(integration, nextPath, {
        query: nextQuery ?? undefined,
        signal: opts.signal,
      });
    const items = data.value ?? [];
    for (const m of items) {
      const fromAddr = (m.from?.emailAddress?.address ?? "").toLowerCase();
      const fromName = m.from?.emailAddress?.name ?? null;
      const tos = (m.toRecipients ?? [])
        .map((r) => ({
          addr: (r.emailAddress?.address ?? "").toLowerCase(),
          name: r.emailAddress?.name ?? null,
        }))
        .filter((r) => r.addr);
      const isOutbound = fromAddr === meEmail;
      const direction = isOutbound ? "outbound" : "inbound";
      // "other party" = the first non-me address; for outbound use first to,
      // for inbound use the from
      let other: { addr: string; name: string | null } | null = null;
      if (isOutbound) {
        other = tos.find((t) => t.addr !== meEmail) ?? tos[0] ?? null;
      } else if (fromAddr) {
        other = { addr: fromAddr, name: fromName };
      }
      if (!other?.addr) continue;
      const sentAt = m.receivedDateTime ? new Date(m.receivedDateTime) : new Date();
      if (!maxSeenAt || sentAt > maxSeenAt) maxSeenAt = sentAt;
      try {
        const contact = await upsertContact({
          businessId,
          email: other.addr,
          displayName: other.name,
          lastInteractionAt: sentAt,
        });
        const result = await db
          .insert(communicationInteractionsTable)
          .values({
            businessId,
            ownerUserId: userId,
            contactId: contact.id,
            channel: "email",
            direction,
            externalId: m.id,
            subject: m.subject ?? null,
            snippet: snippetOf(m.bodyPreview, 800),
            webLink: m.webLink ?? null,
            sentAt,
          })
          .onConflictDoNothing()
          .returning({ id: communicationInteractionsTable.id });
        if (result.length > 0) inserted += 1;
      } catch (err) {
        logger.warn(
          { err: String(err), externalId: m.id },
          "syncEmails: upsert failed",
        );
      }
    }
    const link = data["@odata.nextLink"];
    if (link) {
      // graphRequest only accepts a path relative to MS_GRAPH_BASE. Strip base.
      const idx = link.indexOf("/v1.0");
      nextPath = idx >= 0 ? link.slice(idx + 5) : null;
      nextQuery = null;
    } else {
      nextPath = null;
    }
    if (pages >= maxPages && nextPath) hitCap = true;
  }

  // Cursor = newest message we successfully processed. Because we walked ASC,
  // this is always a safe boundary: the next run filters `ge maxSeenAt` and
  // resumes without skipping. If nothing was returned, still mark progress.
  if (maxSeenAt) {
    await setCursor(integration.id, "email", maxSeenAt);
  } else {
    await setCursor(integration.id, "email", since);
  }
  return { inserted, hitCap };
}

/**
 * Backfill recent Teams 1:1 chat messages.
 */
export async function syncTeamsDms(
  integration: UserIntegration,
  opts: { signal?: AbortSignal; sinceOverride?: Date | null } = {},
): Promise<{ inserted: number; hitCap: boolean }> {
  const businessId = integration.businessId;
  const userId = integration.userId;
  const meEmail = (integration.accountEmail ?? "").toLowerCase();

  // Resolve our AAD id for direction inference
  let myAadId: string | null = null;
  try {
    const me = await graphRequest<{ id?: string }>(integration, "/me", {
      query: { $select: "id" },
      signal: opts.signal,
    });
    myAadId = me?.id ?? null;
  } catch {
    /* ignore */
  }

  const { lastSyncedAt } = await getCursor(integration.id, "teams_dm");
  const cursorJson = await getTeamsCursorJson(integration.id);
  let chatStates: Record<string, TeamsChatState> = { ...(cursorJson.chats ?? {}) };

  // When a window override is given, compute sinceMs from it. For lifetime
  // (null), use 0 (epoch) so no messages are excluded. Clear per-chat head/
  // resume state that would otherwise skip messages older than the cursor.
  let defaultSinceMs: number;
  if (opts.sinceOverride !== undefined) {
    defaultSinceMs =
      opts.sinceOverride === null ? 0 : opts.sinceOverride.getTime();
    // Clear all per-chat cursor state so we re-scan from the override window.
    chatStates = {};
  } else {
    defaultSinceMs =
      (lastSyncedAt ?? new Date(Date.now() - 90 * 24 * 3600 * 1000)).getTime();
  }

  let globalHitCap = false;

  const chatsRes = await graphRequest<{ value?: GraphChat[] }>(
    integration,
    "/me/chats",
    {
      query: {
        $expand: "members",
        $filter: "chatType eq 'oneOnOne'",
        $top: 50,
      },
      signal: opts.signal,
    },
  );
  const chats = chatsRes.value ?? [];
  let inserted = 0;
  let maxSeenAt: Date | null = null;

  for (const chat of chats) {
    // Find the other party (non-me member)
    const members = chat.members ?? [];
    const other = members.find((mem) => {
      const memEmail = (mem.email ?? "").toLowerCase();
      if (myAadId && mem.userId && mem.userId === myAadId) return false;
      if (meEmail && memEmail === meEmail) return false;
      return Boolean(mem.email || mem.userId);
    });
    if (!other) continue;
    const otherEmail = other.email ? normalizeEmail(other.email) : null;
    if (!otherEmail) continue;

    // Per-chat resumable pagination. Graph `/chats/{id}/messages` returns
    // newest-first and does NOT support $orderby. To make capped runs
    // resumable WITHOUT skipping older tails, we persist Graph's @odata.nextLink
    // for that chat and continue paging older messages on the next run.
    // - `state.head`: newest timestamp we've fully drained to.
    // - `state.resume`: nextLink path to continue an in-progress backfill.
    // - `state.pendingHead`: the newest timestamp captured at the start of
    //   the current backfill; promoted to `head` once that cycle drains.
    const state: TeamsChatState = chatStates[chat.id] ?? {};
    const headMs = state.head ? new Date(state.head).getTime() : null;
    const sinceMs = headMs ?? defaultSinceMs;

    let chatMaxSeen: Date | null = null;
    let chatHitCap = false;
    let pages = 0;
    const maxPages = 10;
    const resuming = Boolean(state.resume);
    let nextPath: string | null =
      state.resume ?? `/chats/${encodeURIComponent(chat.id)}/messages`;
    let nextQuery: Record<string, string | number> | null = resuming
      ? null
      : { $top: 50 };

    let contactId: number | null = null;
    perChat: while (nextPath && pages < maxPages) {
      pages += 1;
      let data: {
        value?: GraphChatMessage[];
        "@odata.nextLink"?: string;
      };
      try {
        data = await graphRequest<{
          value?: GraphChatMessage[];
          "@odata.nextLink"?: string;
        }>(integration, nextPath, {
          query: nextQuery ?? undefined,
          signal: opts.signal,
        });
      } catch (err) {
        logger.warn(
          { err: String(err), chatId: chat.id },
          "syncTeamsDms: fetch messages failed",
        );
        chatHitCap = true;
        break;
      }
      const msgs = data.value ?? [];
    for (const m of msgs) {
      const createdAt = m.createdDateTime ? new Date(m.createdDateTime) : null;
      if (!createdAt) continue;
      // Graph returns DESC by default. Once we see an item older than our
      // cursor, every remaining item in this chat is also older — stop.
      if (createdAt.getTime() < sinceMs) {
        nextPath = null;
        break perChat;
      }
      const fromId = m.from?.user?.id ?? null;
      const direction =
        myAadId && fromId === myAadId ? "outbound" : "inbound";
      if (!chatMaxSeen || createdAt > chatMaxSeen) chatMaxSeen = createdAt;

      if (!contactId) {
        const contact = await upsertContact({
          businessId,
          email: otherEmail,
          displayName: other.displayName ?? null,
          aadObjectId: other.userId ?? null,
          lastInteractionAt: createdAt,
        });
        contactId = contact.id;
        // Best-effort directory enrichment (designation + birthday). Only for
        // contacts with a resolved aad_id; throttled by TTL inside the helper.
        // Awaited but never throws, so it cannot break the sync.
        if (other.userId) {
          await enrichContactFromDirectory({
            integration,
            contactId,
            aadId: other.userId,
            signal: opts.signal,
          });
        }
      }

      try {
        const result = await db
          .insert(communicationInteractionsTable)
          .values({
            businessId,
            ownerUserId: userId,
            contactId,
            channel: "teams_dm",
            direction,
            externalId: m.id,
            subject: null,
            snippet: snippetOf(m.body?.content, 800),
            webLink: m.webUrl ?? null,
            chatId: chat.id,
            sentAt: createdAt,
          })
          .onConflictDoNothing()
          .returning({ id: communicationInteractionsTable.id });
        if (result.length > 0) inserted += 1;
      } catch (err) {
        logger.warn(
          { err: String(err), externalId: m.id },
          "syncTeamsDms: upsert failed",
        );
      }
    } // end msgs loop
      const link = data["@odata.nextLink"];
      if (link) {
        const idx = link.indexOf("/v1.0");
        nextPath = idx >= 0 ? link.slice(idx + 5) : null;
        nextQuery = null;
      } else {
        nextPath = null;
      }
      if (pages >= maxPages && nextPath) { chatHitCap = true; globalHitCap = true; }
    } // end pagination loop

    // pendingHead captures the newest message seen during this backfill
    // cycle. Only promoted to `head` once the chat fully drains.
    let pendingHead = state.pendingHead;
    if (chatMaxSeen) {
      const seenIso = chatMaxSeen.toISOString();
      if (!pendingHead || new Date(seenIso) > new Date(pendingHead)) {
        pendingHead = seenIso;
      }
      if (!maxSeenAt || chatMaxSeen > maxSeenAt) maxSeenAt = chatMaxSeen;
    }

    if (chatHitCap && nextPath) {
      // Cycle still in progress — save resume pointer & pendingHead.
      chatStates[chat.id] = {
        head: state.head,
        resume: nextPath,
        pendingHead,
      };
    } else {
      // Drained: promote pendingHead → head and clear resume state. Next
      // run will start fresh from this new boundary.
      chatStates[chat.id] = {
        head: pendingHead ?? state.head,
      };
    }
  }

  // Always persist the per-chat state map. Global `lastSyncedAt` must be
  // monotonically non-decreasing: a run that resumes an older-page backfill
  // can have maxSeenAt < existing lastSyncedAt, and we must NOT regress.
  const candidates: Date[] = [];
  if (maxSeenAt) candidates.push(maxSeenAt);
  if (lastSyncedAt) candidates.push(lastSyncedAt);
  const nextGlobal =
    candidates.length > 0
      ? new Date(Math.max(...candidates.map((d) => d.getTime())))
      : new Date(defaultSinceMs);
  await setTeamsCursorJson(
    integration.id,
    { chats: chatStates },
    nextGlobal,
  );
  return { inserted, hitCap: globalHitCap };
}

export type SyncAllOptions = {
  signal?: AbortSignal;
  /** Which window to scan. Defaults to cursor-based (90d on first run). */
  window?: SyncWindow;
  /** Which channels to sync. Defaults to both. */
  channels?: SyncChannel[];
};

export async function syncAll(
  integration: UserIntegration,
  opts: SyncAllOptions = {},
): Promise<{
  emailInserted: number;
  teamsInserted: number;
  emailHitCap: boolean;
  teamsHitCap: boolean;
  errors: string[];
}> {
  const errors: string[] = [];
  let emailInserted = 0;
  let teamsInserted = 0;
  let emailHitCap = false;
  let teamsHitCap = false;

  // Resolve sinceOverride from the window option.
  // undefined = no override (use cursor-based default)
  // null = no date filter (lifetime)
  // Date = explicit window start
  const sinceOverride: Date | null | undefined =
    opts.window !== undefined ? windowToSince(opts.window) : undefined;

  const channels = opts.channels ?? ["email", "teams"];

  if (channels.includes("email")) {
    try {
      const r = await syncEmails(integration, { signal: opts.signal, sinceOverride });
      emailInserted = r.inserted;
      emailHitCap = r.hitCap;
    } catch (err) {
      errors.push(`emails: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (channels.includes("teams")) {
    try {
      const r = await syncTeamsDms(integration, { signal: opts.signal, sinceOverride });
      teamsInserted = r.inserted;
      teamsHitCap = r.hitCap;
    } catch (err) {
      errors.push(`teams: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Post-sync directory enrichment pass: covers ALL business contacts that have
  // a resolved aad_id but are unenriched / stale, not just those touched by a
  // new Teams message this run (and email-only contacts that gained an aad_id
  // elsewhere). Best-effort, TTL-throttled, capped, and fully non-throwing so
  // it never affects sync results.
  try {
    const pending = await listContactsNeedingDirectoryEnrichment(
      integration.businessId,
    );
    for (const c of pending) {
      if (opts.signal?.aborted) break;
      await enrichContactFromDirectory({
        integration,
        contactId: c.contactId,
        aadId: c.aadId,
        signal: opts.signal,
      });
    }
  } catch (err) {
    logger.warn(
      { err: String(err), businessId: integration.businessId },
      "syncAll: directory enrichment pass failed",
    );
  }

  return { emailInserted, teamsInserted, emailHitCap, teamsHitCap, errors };
}

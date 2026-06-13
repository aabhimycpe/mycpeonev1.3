import { Router, type IRouter } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth } from "../lib/auth";
import {
  db,
  communicationContactsTable,
  communicationContactIdentitiesTable,
  communicationInteractionsTable,
  communicationProfiledContactsTable,
  messageTemplatesTable,
  type UserIntegration,
} from "@workspace/db";
import { and, desc, eq, inArray, or, ilike, asc, sql } from "drizzle-orm";
import { getMicrosoftIntegration, graphRequest } from "../lib/microsoftGraph";
import { syncAll, type SyncWindow, type SyncChannel } from "../lib/aiCommunication/sync";
import {
  generateProfile,
  getProfile,
  isStale,
  generatePeriodSummary,
  getPeriodSummary,
  isPeriodStale,
  isValidWindow,
} from "../lib/aiCommunication/profile";
import {
  sendEmailToContact,
  sendTeamsDmToContact,
} from "../lib/aiCommunication/send";
import {
  generateTriage,
  getTriage,
  isTriageStale,
} from "../lib/aiCommunication/triage";
import { renderForContact } from "../lib/aiCommunication/templates";

const VALID_WINDOWS = new Set<SyncWindow>(["30d", "90d", "lifetime"]);
const VALID_CHANNELS = new Set<SyncChannel>(["email", "teams"]);

const router: IRouter = Router();

async function requireMs(
  userId: number,
  businessId: number,
): Promise<UserIntegration | { error: string }> {
  const row = await getMicrosoftIntegration(userId, businessId, "user");
  if (!row) {
    return {
      error:
        "Microsoft 365 is not connected. Connect your account on the Integrations page first.",
    };
  }
  return row;
}

function isAdmin(role: string | undefined): boolean {
  return role === "business_admin" || role === "superadmin";
}

/**
 * GET /api/ai-communication/contacts?scope=mine|firm
 */
router.get(
  "/ai-communication/contacts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ contacts: [] });
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }

    // Aggregate interactions per contact to derive lastInteractionAt + counts
    const ownerFilter =
      scope === "mine"
        ? eq(communicationInteractionsTable.ownerUserId, user.id)
        : sql`TRUE`;

    const rows = await db
      .select({
        id: communicationContactsTable.id,
        email: communicationContactsTable.email,
        displayName: communicationContactsTable.displayName,
        companyDomain: communicationContactsTable.companyDomain,
        designation: communicationContactsTable.designation,
        birthday: communicationContactsTable.birthday,
        lastInteractionAt: sql<Date | null>`MAX(${communicationInteractionsTable.sentAt})`,
        interactionCount: sql<number>`COUNT(${communicationInteractionsTable.id})`,
        emailCount: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'email' THEN 1 ELSE 0 END)`,
        teamsCount: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'teams_dm' THEN 1 ELSE 0 END)`,
        // Teams-reachable when the contact has an existing Teams thread OR a
        // resolved Microsoft 365 identity (aad_id). External/marketing/no-reply
        // senders have neither, so the UI can hide the Teams DM action.
        teamsReachable: sql<boolean>`(
          SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'teams_dm' THEN 1 ELSE 0 END) > 0
          OR EXISTS (
            SELECT 1 FROM ${communicationContactIdentitiesTable}
            WHERE ${communicationContactIdentitiesTable.contactId} = ${communicationContactsTable.id}
              AND ${communicationContactIdentitiesTable.businessId} = ${user.businessId}
              AND ${communicationContactIdentitiesTable.kind} = 'aad_id'
          )
        )`,
      })
      .from(communicationContactsTable)
      .innerJoin(
        communicationInteractionsTable,
        eq(
          communicationInteractionsTable.contactId,
          communicationContactsTable.id,
        ),
      )
      .where(
        and(
          eq(communicationContactsTable.businessId, user.businessId),
          eq(communicationInteractionsTable.businessId, user.businessId),
          ownerFilter,
        ),
      )
      .groupBy(communicationContactsTable.id)
      .orderBy(sql`MAX(${communicationInteractionsTable.sentAt}) DESC NULLS LAST`)
      .limit(200);

    res.json({
      scope,
      contacts: rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.displayName,
        companyDomain: r.companyDomain,
        designation: r.designation ?? null,
        birthday: r.birthday ?? null,
        lastInteractionAt: r.lastInteractionAt
          ? new Date(r.lastInteractionAt).toISOString()
          : null,
        interactionCount: Number(r.interactionCount ?? 0),
        emailCount: Number(r.emailCount ?? 0),
        teamsCount: Number(r.teamsCount ?? 0),
        teamsReachable: Boolean(r.teamsReachable),
      })),
    });
  }),
);

/**
 * GET /api/ai-communication/contacts/:id?scope=mine|firm
 *
 * Returns the contact only if the caller has at least one interaction with it
 * (scope=mine) or is an admin asking for firm-wide scope. Without this check
 * a member could enumerate any contact in the business by id.
 */
router.get(
  "/ai-communication/contacts/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const [row] = await db
      .select()
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.id, id),
          eq(communicationContactsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!row) return res.status(404).json({ message: "Not found" });
    if (scope === "mine") {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, id),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, user.id),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    res.json({
      contact: {
        id: row.id,
        email: row.email,
        displayName: row.displayName,
        companyDomain: row.companyDomain,
        designation: row.designation ?? null,
        birthday: row.birthday ?? null,
        firstSeenAt: row.firstSeenAt.toISOString(),
        lastInteractionAt: row.lastInteractionAt
          ? row.lastInteractionAt.toISOString()
          : null,
      },
    });
  }),
);

/**
 * GET /api/ai-communication/contacts/:id/timeline?scope=mine|firm&limit=100
 */
router.get(
  "/ai-communication/contacts/:id/timeline",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ interactions: [] });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 100)));
    const ownerFilter =
      scope === "mine"
        ? eq(communicationInteractionsTable.ownerUserId, user.id)
        : sql`TRUE`;

    const rows = await db
      .select()
      .from(communicationInteractionsTable)
      .where(
        and(
          eq(communicationInteractionsTable.contactId, id),
          eq(communicationInteractionsTable.businessId, user.businessId),
          ownerFilter,
        ),
      )
      .orderBy(desc(communicationInteractionsTable.sentAt))
      .limit(limit);

    res.json({
      interactions: rows.map((r) => ({
        id: r.id,
        channel: r.channel,
        direction: r.direction,
        externalId: r.externalId,
        subject: r.subject,
        snippet: r.snippet,
        webLink: r.webLink,
        chatId: r.chatId,
        sentAt: r.sentAt.toISOString(),
      })),
    });
  }),
);

/**
 * GET /api/ai-communication/contacts/:id/message/:interactionId — live fetch full body
 */
router.get(
  "/ai-communication/contacts/:id/message/:interactionId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.status(404).json({ message: "Not found" });
    const contactId = Number(req.params.id);
    const interactionId = Number(req.params.interactionId);
    const [interaction] = await db
      .select()
      .from(communicationInteractionsTable)
      .where(
        and(
          eq(communicationInteractionsTable.id, interactionId),
          eq(communicationInteractionsTable.contactId, contactId),
          eq(communicationInteractionsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!interaction) return res.status(404).json({ message: "Not found" });
    // Owner-only by default for full body
    if (interaction.ownerUserId !== user.id && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const integ = await getMicrosoftIntegration(
      interaction.ownerUserId,
      user.businessId,
      "user",
    );
    if (!integ) {
      return res.json({
        body: interaction.snippet,
        bodyContentType: "text",
        warning: "Microsoft 365 not connected — showing cached snippet only.",
      });
    }
    if (interaction.externalId.startsWith("local:")) {
      return res.json({
        body: interaction.snippet,
        bodyContentType: "text",
      });
    }
    try {
      if (interaction.channel === "email") {
        const data = await graphRequest<{
          body?: { contentType?: string; content?: string };
        }>(integ, `/me/messages/${encodeURIComponent(interaction.externalId)}`, {
          query: { $select: "body" },
        });
        return res.json({
          body: data.body?.content ?? "",
          bodyContentType:
            (data.body?.contentType ?? "").toLowerCase() === "html"
              ? "html"
              : "text",
        });
      } else if (interaction.channel === "teams_dm" && interaction.chatId) {
        const data = await graphRequest<{
          body?: { content?: string; contentType?: string };
        }>(
          integ,
          `/chats/${encodeURIComponent(interaction.chatId)}/messages/${encodeURIComponent(interaction.externalId)}`,
        );
        return res.json({
          body: data.body?.content ?? "",
          bodyContentType:
            (data.body?.contentType ?? "").toLowerCase() === "html"
              ? "html"
              : "text",
        });
      }
      res.json({ body: interaction.snippet, bodyContentType: "text" });
    } catch (err) {
      res.json({
        body: interaction.snippet,
        bodyContentType: "text",
        warning: `Live fetch failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }),
);

/**
 * POST /api/ai-communication/sync
 * Optional body: { window?: '30d'|'90d'|'lifetime', channels?: ('email'|'teams')[] }
 */
router.post(
  "/ai-communication/sync",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const integ = await requireMs(user.id, user.businessId);
    if ("error" in integ) return res.status(409).json({ message: integ.error });

    const body = (req.body ?? {}) as {
      window?: unknown;
      channels?: unknown;
    };
    const window: SyncWindow | undefined =
      typeof body.window === "string" && VALID_WINDOWS.has(body.window as SyncWindow)
        ? (body.window as SyncWindow)
        : undefined;
    const channelsRaw = Array.isArray(body.channels) ? body.channels : undefined;
    const channels: SyncChannel[] | undefined = channelsRaw
      ? channelsRaw.filter((c): c is SyncChannel => VALID_CHANNELS.has(c as SyncChannel))
      : undefined;

    const result = await syncAll(integ, { window, channels });
    res.json(result);
  }),
);

/**
 * POST /api/ai-communication/contacts/:id/sync — sync just for context of one contact
 * For MVP this triggers a full sync (cheap because we use cursors).
 */
router.post(
  "/ai-communication/contacts/:id/sync",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const integ = await requireMs(user.id, user.businessId);
    if ("error" in integ) return res.status(409).json({ message: integ.error });
    const result = await syncAll(integ);
    res.json(result);
  }),
);

/**
 * POST /api/ai-communication/contacts/:id/send
 * Body: { channel: 'email' | 'teams_dm', subject?, body, cc? }
 */
router.post(
  "/ai-communication/contacts/:id/send",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const contactId = Number(req.params.id);
    const integ = await requireMs(user.id, user.businessId);
    if ("error" in integ) return res.status(409).json({ message: integ.error });

    const [contact] = await db
      .select()
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.id, contactId),
          eq(communicationContactsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!contact)
      return res.status(404).json({ message: "Contact not found" });

    const { channel, subject, body, cc, isHtml } = req.body ?? {};
    if (channel !== "email" && channel !== "teams_dm") {
      return res
        .status(400)
        .json({ message: "channel must be 'email' or 'teams_dm'." });
    }
    if (typeof body !== "string" || !body.trim()) {
      return res.status(400).json({ message: "body is required." });
    }
    try {
      if (channel === "email") {
        if (typeof subject !== "string" || !subject.trim()) {
          return res
            .status(400)
            .json({ message: "subject is required for email." });
        }
        const interaction = await sendEmailToContact(integ, {
          contactEmail: contact.email,
          contactDisplayName: contact.displayName,
          subject,
          body,
          isHtml: Boolean(isHtml),
          cc: Array.isArray(cc) ? (cc as string[]) : undefined,
        });
        return res.json({ ok: true, interaction });
      }
      const interaction = await sendTeamsDmToContact(integ, {
        contactEmail: contact.email,
        contactDisplayName: contact.displayName,
        body,
      });
      res.json({ ok: true, interaction });
    } catch (err) {
      res.status(502).json({
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }),
);

/**
 * GET /api/ai-communication/contacts/:id/profile?scope=mine|firm
 *
 * Per-owner dossiers are cached; firm-wide dossiers (admin only) are
 * generated ephemerally to avoid cross-owner data persisting under a
 * shared key.
 */
router.get(
  "/ai-communication/contacts/:id/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    // Ownership guard for scope=mine: a member must have at least one
    // interaction they own with this contact, otherwise we 404 to prevent
    // contact-id enumeration.
    if (ownerUserId !== null) {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, id),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, ownerUserId),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    let profile =
      ownerUserId === null
        ? null
        : await getProfile(id, user.businessId, ownerUserId);
    if (!profile || isStale(profile)) {
      profile = await generateProfile(id, user.businessId, ownerUserId);
    }
    if (!profile) return res.status(404).json({ message: "Not found" });
    res.json({
      profile: {
        contactId: profile.contactId,
        data: profile.data,
        interactionCount: profile.interactionCount,
        generatedAt: profile.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * POST /api/ai-communication/contacts/:id/profile/refresh?scope=mine|firm
 */
router.post(
  "/ai-communication/contacts/:id/profile/refresh",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    if (ownerUserId !== null) {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, id),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, ownerUserId),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    const profile = await generateProfile(id, user.businessId, ownerUserId);
    if (!profile) return res.status(404).json({ message: "Not found" });
    res.json({
      profile: {
        contactId: profile.contactId,
        data: profile.data,
        interactionCount: profile.interactionCount,
        generatedAt: profile.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * GET /api/ai-communication/contacts/:id/period-summary?scope=mine|firm&window=3m|6m|12m|all
 *
 * "Relationship over time" — a look-back-window summary of what was discussed,
 * with deterministic stats and a recent-vs-previous trend. Cached per owner +
 * contact + window; firm-wide (admin only) is generated ephemerally.
 */
router.get(
  "/ai-communication/contacts/:id/period-summary",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    const windowRaw = String(req.query.window ?? "3m");
    if (!isValidWindow(windowRaw)) {
      return res.status(400).json({ message: "Invalid window." });
    }
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    if (ownerUserId !== null) {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, id),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, ownerUserId),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    let summary =
      ownerUserId === null
        ? null
        : await getPeriodSummary(id, user.businessId, ownerUserId, windowRaw);
    if (!summary || isPeriodStale(summary)) {
      summary = await generatePeriodSummary(
        id,
        user.businessId,
        ownerUserId,
        windowRaw,
      );
    }
    if (!summary) return res.status(404).json({ message: "Not found" });
    res.json({
      summary: {
        contactId: summary.contactId,
        window: summary.window,
        data: summary.data,
        interactionCount: summary.interactionCount,
        generatedAt: summary.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * POST /api/ai-communication/contacts/:id/period-summary/refresh?scope=mine|firm&window=3m
 */
router.post(
  "/ai-communication/contacts/:id/period-summary/refresh",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(404).json({ message: "Not found" });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    const windowRaw = String(req.query.window ?? "3m");
    if (!isValidWindow(windowRaw)) {
      return res.status(400).json({ message: "Invalid window." });
    }
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    if (ownerUserId !== null) {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, id),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, ownerUserId),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    const summary = await generatePeriodSummary(
      id,
      user.businessId,
      ownerUserId,
      windowRaw,
    );
    if (!summary) return res.status(404).json({ message: "Not found" });
    res.json({
      summary: {
        contactId: summary.contactId,
        window: summary.window,
        data: summary.data,
        interactionCount: summary.interactionCount,
        generatedAt: summary.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * GET /api/ai-communication/contacts/:id/recent-excerpt?scope=mine|firm
 *
 * Owner-scoped by default. Members CANNOT view other members' interaction
 * snippets via this endpoint.
 */
router.get(
  "/ai-communication/contacts/:id/recent-excerpt",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ interactions: [] });
    const id = Number(req.params.id);
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerFilter =
      scope === "mine"
        ? eq(communicationInteractionsTable.ownerUserId, user.id)
        : sql`TRUE`;
    const rows = await db
      .select()
      .from(communicationInteractionsTable)
      .where(
        and(
          eq(communicationInteractionsTable.contactId, id),
          eq(communicationInteractionsTable.businessId, user.businessId),
          ownerFilter,
        ),
      )
      .orderBy(desc(communicationInteractionsTable.sentAt))
      .limit(20);
    res.json({
      interactions: rows.map((r) => ({
        id: r.id,
        channel: r.channel,
        direction: r.direction,
        subject: r.subject,
        snippet: r.snippet,
        sentAt: r.sentAt.toISOString(),
      })),
    });
  }),
);

/**
 * GET /api/ai-communication/profiled-contacts?scope=mine|firm
 *
 * The curated set of contacts the user has added to the Profiling board. Returns
 * the same shape as the contacts list (with interaction counts). Mine = the
 * caller's saved set; firm (admin only) = every saved contact in the business.
 */
router.get(
  "/ai-communication/profiled-contacts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ scope: "mine", contacts: [] });
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }

    const profiledRows = await db
      .select({ contactId: communicationProfiledContactsTable.contactId })
      .from(communicationProfiledContactsTable)
      .where(
        and(
          eq(communicationProfiledContactsTable.businessId, user.businessId),
          scope === "mine"
            ? eq(communicationProfiledContactsTable.ownerUserId, user.id)
            : sql`TRUE`,
        ),
      );
    const ids = [...new Set(profiledRows.map((r) => r.contactId))];
    if (ids.length === 0) return res.json({ scope, contacts: [] });

    const ownerFilter =
      scope === "mine"
        ? eq(communicationInteractionsTable.ownerUserId, user.id)
        : sql`TRUE`;

    const rows = await db
      .select({
        id: communicationContactsTable.id,
        email: communicationContactsTable.email,
        displayName: communicationContactsTable.displayName,
        companyDomain: communicationContactsTable.companyDomain,
        designation: communicationContactsTable.designation,
        birthday: communicationContactsTable.birthday,
        lastInteractionAt: sql<Date | null>`MAX(${communicationInteractionsTable.sentAt})`,
        interactionCount: sql<number>`COUNT(${communicationInteractionsTable.id})`,
        emailCount: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'email' THEN 1 ELSE 0 END)`,
        teamsCount: sql<number>`SUM(CASE WHEN ${communicationInteractionsTable.channel} = 'teams_dm' THEN 1 ELSE 0 END)`,
      })
      .from(communicationContactsTable)
      .innerJoin(
        communicationInteractionsTable,
        eq(
          communicationInteractionsTable.contactId,
          communicationContactsTable.id,
        ),
      )
      .where(
        and(
          eq(communicationContactsTable.businessId, user.businessId),
          eq(communicationInteractionsTable.businessId, user.businessId),
          inArray(communicationContactsTable.id, ids),
          ownerFilter,
        ),
      )
      .groupBy(communicationContactsTable.id)
      .orderBy(sql`MAX(${communicationInteractionsTable.sentAt}) DESC NULLS LAST`);

    res.json({
      scope,
      contacts: rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.displayName,
        companyDomain: r.companyDomain,
        designation: r.designation ?? null,
        birthday: r.birthday ?? null,
        lastInteractionAt: r.lastInteractionAt
          ? new Date(r.lastInteractionAt).toISOString()
          : null,
        interactionCount: Number(r.interactionCount ?? 0),
        emailCount: Number(r.emailCount ?? 0),
        teamsCount: Number(r.teamsCount ?? 0),
      })),
    });
  }),
);

/**
 * POST /api/ai-communication/profiled-contacts  Body: { contactId }
 *
 * Add a contact to the caller's Profiling board. Idempotent. Members must own at
 * least one interaction with the contact (prevents contact-id enumeration);
 * admins may add any contact in their business.
 */
router.post(
  "/ai-communication/profiled-contacts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const contactId = Number(req.body?.contactId);
    if (!Number.isFinite(contactId)) {
      return res.status(400).json({ message: "contactId is required." });
    }
    const [contact] = await db
      .select({ id: communicationContactsTable.id })
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.id, contactId),
          eq(communicationContactsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    // Identical response for both "doesn't exist" and "not authorized" so the
    // endpoint cannot be used to enumerate contact ids within the tenant.
    if (!contact) return res.status(404).json({ message: "Not found" });
    if (!isAdmin(user.role)) {
      const [hit] = await db
        .select({ id: communicationInteractionsTable.id })
        .from(communicationInteractionsTable)
        .where(
          and(
            eq(communicationInteractionsTable.contactId, contactId),
            eq(communicationInteractionsTable.businessId, user.businessId),
            eq(communicationInteractionsTable.ownerUserId, user.id),
          ),
        )
        .limit(1);
      if (!hit) return res.status(404).json({ message: "Not found" });
    }
    await db
      .insert(communicationProfiledContactsTable)
      .values({
        businessId: user.businessId,
        ownerUserId: user.id,
        contactId,
      })
      .onConflictDoNothing({
        target: [
          communicationProfiledContactsTable.ownerUserId,
          communicationProfiledContactsTable.contactId,
        ],
      });
    res.json({ ok: true });
  }),
);

/**
 * DELETE /api/ai-communication/profiled-contacts/:contactId
 *
 * Remove a contact from the caller's Profiling board.
 */
router.delete(
  "/ai-communication/profiled-contacts/:contactId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const contactId = Number(req.params.contactId);
    if (!Number.isInteger(contactId)) {
      return res.status(400).json({ message: "Invalid contactId." });
    }
    await db
      .delete(communicationProfiledContactsTable)
      .where(
        and(
          eq(communicationProfiledContactsTable.businessId, user.businessId),
          eq(communicationProfiledContactsTable.ownerUserId, user.id),
          eq(communicationProfiledContactsTable.contactId, contactId),
        ),
      );
    res.json({ ok: true });
  }),
);

/**
 * GET /api/ai-communication/triage?scope=mine|firm
 *
 * The AI Triage board: conversations awaiting the caller's reply, ranked by
 * priority, plus consolidated action items. Cached per owner; firm-wide (admin
 * only) is generated ephemerally. Stale cache (>24h) is regenerated on read.
 */
router.get(
  "/ai-communication/triage",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.json({ scope: "mine", triage: null });
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    let row =
      ownerUserId === null
        ? null
        : await getTriage(user.businessId, ownerUserId);
    if (!row || isTriageStale(row)) {
      row = await generateTriage(user.businessId, ownerUserId);
    }
    res.json({
      scope,
      triage: {
        data: row.data,
        itemCount: row.itemCount,
        generatedAt: row.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * POST /api/ai-communication/triage/refresh?scope=mine|firm
 *
 * Force-regenerate the triage board (bypasses the cache).
 */
router.post(
  "/ai-communication/triage/refresh",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const scope = req.query.scope === "firm" ? "firm" : "mine";
    if (scope === "firm" && !isAdmin(user.role)) {
      return res.status(403).json({ message: "Admin only." });
    }
    const ownerUserId = scope === "firm" ? null : user.id;
    const row = await generateTriage(user.businessId, ownerUserId);
    res.json({
      scope,
      triage: {
        data: row.data,
        itemCount: row.itemCount,
        generatedAt: row.generatedAt.toISOString(),
      },
    });
  }),
);

/**
 * GET /api/ai-communication/template-preview?templateId=&contactId=
 *
 * Renders a saved template's subject/body for a single contact, auto-populating
 * known `{{placeholders}}` from the contact's data and returning any unresolved
 * variables so the UI can flag them before sending.
 */
router.get(
  "/ai-communication/template-preview",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const templateId = Number(req.query.templateId);
    const contactId = Number(req.query.contactId);
    if (!Number.isInteger(templateId) || !Number.isInteger(contactId)) {
      return res
        .status(400)
        .json({ message: "templateId and contactId are required." });
    }

    const [template] = await db
      .select()
      .from(messageTemplatesTable)
      .where(
        and(
          eq(messageTemplatesTable.id, templateId),
          eq(messageTemplatesTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!template)
      return res.status(404).json({ message: "Template not found." });

    const [contact] = await db
      .select()
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.id, contactId),
          eq(communicationContactsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!contact)
      return res.status(404).json({ message: "Contact not found." });

    const rendered = renderForContact(template, contact);
    res.json({
      templateId: template.id,
      channel: template.channel,
      ...rendered,
    });
  }),
);

/**
 * POST /api/ai-communication/message-preview
 * Body: { contactId, subject?, body }
 *
 * Renders an ad-hoc (un-saved) message's subject/body for a single contact,
 * auto-populating known `{{placeholders}}` and returning any unresolved
 * variables. Powers the broadcast "write a message" preview without requiring a
 * saved template.
 */
router.post(
  "/ai-communication/message-preview",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });
    const { contactId, subject, body } = req.body ?? {};
    if (!Number.isInteger(contactId)) {
      return res.status(400).json({ message: "contactId is required." });
    }
    if (typeof body !== "string") {
      return res.status(400).json({ message: "body is required." });
    }

    const [contact] = await db
      .select()
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.id, contactId),
          eq(communicationContactsTable.businessId, user.businessId),
        ),
      )
      .limit(1);
    if (!contact)
      return res.status(404).json({ message: "Contact not found." });

    const rendered = renderForContact(
      {
        subjectTemplate: typeof subject === "string" ? subject : null,
        bodyTemplate: body,
      },
      contact,
    );
    res.json(rendered);
  }),
);

/**
 * GET /api/ai-communication/directory?search=&limit=
 *
 * The org-wide contact directory: every contact in the business, searchable by
 * name / email / company domain. Powers the broadcast recipient picker so a user
 * can target anyone in the org, not just their own conversations.
 */
router.get(
  "/ai-communication/directory",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ contacts: [] });
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 50),
    );

    const filters = [eq(communicationContactsTable.businessId, user.businessId)];
    if (search) {
      const like = `%${search}%`;
      filters.push(
        or(
          ilike(communicationContactsTable.email, like),
          ilike(communicationContactsTable.displayName, like),
          ilike(communicationContactsTable.companyDomain, like),
        )!,
      );
    }

    const rows = await db
      .select({
        id: communicationContactsTable.id,
        email: communicationContactsTable.email,
        displayName: communicationContactsTable.displayName,
        companyDomain: communicationContactsTable.companyDomain,
        designation: communicationContactsTable.designation,
      })
      .from(communicationContactsTable)
      .where(and(...filters))
      .orderBy(
        asc(communicationContactsTable.displayName),
        asc(communicationContactsTable.email),
      )
      .limit(limit);

    res.json({
      contacts: rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.displayName,
        companyDomain: r.companyDomain,
        designation: r.designation ?? null,
      })),
    });
  }),
);

/**
 * POST /api/ai-communication/broadcast
 * Body: { templateId, channel: 'email' | 'teams_dm', contactIds: number[] }
 *
 * Sends a template to many org contacts at once, rendering `{{placeholders}}`
 * per recipient and reusing the single-send pipeline from the caller's own
 * connected Microsoft 365 account. Returns a per-recipient success/failure
 * summary. Recipients are org-wide; the send still executes as the current user.
 */
router.post(
  "/ai-communication/broadcast",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId)
      return res.status(400).json({ message: "No business." });

    const { templateId, subject, body, channel, contactIds } = req.body ?? {};
    if (channel !== "email" && channel !== "teams_dm") {
      return res
        .status(400)
        .json({ message: "channel must be 'email' or 'teams_dm'." });
    }
    const ids = Array.isArray(contactIds)
      ? Array.from(
          new Set(
            contactIds
              .map((v: unknown) => Number(v))
              .filter((n) => Number.isInteger(n)),
          ),
        )
      : [];
    if (ids.length === 0) {
      return res
        .status(400)
        .json({ message: "At least one recipient is required." });
    }
    if (ids.length > 100) {
      return res
        .status(400)
        .json({ message: "A broadcast can target at most 100 recipients." });
    }

    // The message source is either a saved template or an ad-hoc message the
    // user typed in the dialog. Both render the same `{{placeholder}}` syntax
    // per recipient, so we resolve to a common shape and reuse renderForContact.
    let source: { subjectTemplate: string | null; bodyTemplate: string };
    if (templateId != null) {
      if (!Number.isInteger(templateId)) {
        return res.status(400).json({ message: "templateId must be an integer." });
      }
      const [template] = await db
        .select()
        .from(messageTemplatesTable)
        .where(
          and(
            eq(messageTemplatesTable.id, templateId),
            eq(messageTemplatesTable.businessId, user.businessId),
          ),
        )
        .limit(1);
      if (!template)
        return res.status(404).json({ message: "Template not found." });

      // The send channel ('email' | 'teams_dm') must match the template's
      // authored channel ('email' | 'teams'). The UI already filters templates by
      // channel; this guards direct API misuse (e.g. an email channel with a
      // Teams template, which has no subject).
      const expectedTemplateChannel = channel === "email" ? "email" : "teams";
      if (template.channel !== expectedTemplateChannel) {
        return res.status(400).json({
          message: `Template is for ${template.channel}, but the broadcast channel is ${channel}.`,
        });
      }
      source = {
        subjectTemplate: template.subjectTemplate,
        bodyTemplate: template.bodyTemplate,
      };
    } else {
      // Ad-hoc message: require a body, and a subject when sending email.
      if (typeof body !== "string" || !body.trim()) {
        return res.status(400).json({ message: "A message body is required." });
      }
      if (channel === "email" && (typeof subject !== "string" || !subject.trim())) {
        return res.status(400).json({ message: "A subject is required for email." });
      }
      source = {
        subjectTemplate: typeof subject === "string" ? subject : null,
        bodyTemplate: body,
      };
    }

    const integ = await requireMs(user.id, user.businessId);
    if ("error" in integ) return res.status(409).json({ message: integ.error });

    const contacts = await db
      .select()
      .from(communicationContactsTable)
      .where(
        and(
          eq(communicationContactsTable.businessId, user.businessId),
          inArray(communicationContactsTable.id, ids),
        ),
      );
    const byId = new Map(contacts.map((c) => [c.id, c]));

    const results: Array<{
      contactId: number;
      email: string | null;
      displayName: string | null;
      ok: boolean;
      error?: string;
    }> = [];

    // Send sequentially to stay within Microsoft Graph rate limits and surface
    // a deterministic per-recipient result order.
    for (const id of ids) {
      const contact = byId.get(id);
      if (!contact) {
        results.push({
          contactId: id,
          email: null,
          displayName: null,
          ok: false,
          error: "Contact not found.",
        });
        continue;
      }
      try {
        const rendered = renderForContact(source, contact);
        if (channel === "email") {
          if (!rendered.subject.trim()) {
            throw new Error("Template has no subject for email.");
          }
          await sendEmailToContact(integ, {
            contactEmail: contact.email,
            contactDisplayName: contact.displayName,
            subject: rendered.subject,
            body: rendered.body,
          });
        } else {
          await sendTeamsDmToContact(integ, {
            contactEmail: contact.email,
            contactDisplayName: contact.displayName,
            body: rendered.body,
          });
        }
        results.push({
          contactId: id,
          email: contact.email,
          displayName: contact.displayName,
          ok: true,
        });
      } catch (err) {
        results.push({
          contactId: id,
          email: contact.email,
          displayName: contact.displayName,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const sentCount = results.filter((r) => r.ok).length;
    res.json({
      channel,
      sentCount,
      failedCount: results.length - sentCount,
      results,
    });
  }),
);

export default router;

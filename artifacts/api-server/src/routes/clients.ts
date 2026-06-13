import { Router, type IRouter } from "express";
import {
  db,
  usersTable,
  candidatesTable,
  clientCompaniesTable,
  clientShortlistItemsTable,
  interviewRequestsTable,
  marketplaceListingsTable,
  hasActiveSubscription,
  type ClientCompany,
} from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  UpdateClientSubscriptionBody,
  UpdateStaffInterviewRequestBody,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";

const router: IRouter = Router();

// --- Staff client management --------------------------------------------
// Mounted behind the recruitment module gate (routes/index.ts). Staff manage
// client companies, grant/revoke subscriptions, and coordinate incoming
// interview requests. Everything is scoped to req.user.businessId for tenant
// isolation.

function serializeCompany(
  company: ClientCompany,
  counts: { userCount: number; shortlistCount: number; interviewRequestCount: number },
) {
  return {
    id: company.id,
    name: company.name,
    subscriptionTier: company.subscriptionTier,
    subscriptionActive: hasActiveSubscription(company),
    subscribedAt: company.subscribedAt ? company.subscribedAt.toISOString() : null,
    subscriptionExpiresAt: company.subscriptionExpiresAt
      ? company.subscriptionExpiresAt.toISOString()
      : null,
    userCount: counts.userCount,
    shortlistCount: counts.shortlistCount,
    interviewRequestCount: counts.interviewRequestCount,
    createdAt: company.createdAt.toISOString(),
  };
}

// GET /clients — list client companies with activity counts.
router.get(
  "/clients",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const companies = await db
      .select()
      .from(clientCompaniesTable)
      .where(eq(clientCompaniesTable.businessId, businessId))
      .orderBy(desc(clientCompaniesTable.createdAt));

    if (companies.length === 0) {
      res.json({ companies: [] });
      return;
    }

    const ids = companies.map((c) => c.id);
    const [users, shortlistItems, requests] = await Promise.all([
      db
        .select({ id: usersTable.id, clientCompanyId: usersTable.clientCompanyId })
        .from(usersTable)
        .where(inArray(usersTable.clientCompanyId, ids)),
      db
        .select({
          id: clientShortlistItemsTable.id,
          clientCompanyId: clientShortlistItemsTable.clientCompanyId,
        })
        .from(clientShortlistItemsTable)
        .where(inArray(clientShortlistItemsTable.clientCompanyId, ids)),
      db
        .select({
          id: interviewRequestsTable.id,
          clientCompanyId: interviewRequestsTable.clientCompanyId,
        })
        .from(interviewRequestsTable)
        .where(inArray(interviewRequestsTable.clientCompanyId, ids)),
    ]);

    const countBy = (rows: { clientCompanyId: number | null }[]) => {
      const m = new Map<number, number>();
      for (const r of rows) {
        if (r.clientCompanyId == null) continue;
        m.set(r.clientCompanyId, (m.get(r.clientCompanyId) ?? 0) + 1);
      }
      return m;
    };
    const userCounts = countBy(users);
    const shortlistCounts = countBy(shortlistItems);
    const requestCounts = countBy(requests);

    res.json({
      companies: companies.map((c) =>
        serializeCompany(c, {
          userCount: userCounts.get(c.id) ?? 0,
          shortlistCount: shortlistCounts.get(c.id) ?? 0,
          interviewRequestCount: requestCounts.get(c.id) ?? 0,
        }),
      ),
    });
  }),
);

// Resolve a single business-scoped interview request joined with the data
// needed to serialize it for staff.
async function loadStaffRequest(businessId: number, id: number) {
  const [row] = await db
    .select()
    .from(interviewRequestsTable)
    .where(
      and(
        eq(interviewRequestsTable.id, id),
        eq(interviewRequestsTable.businessId, businessId),
      ),
    );
  return row ?? null;
}

async function serializeStaffRequest(
  businessId: number,
  row: typeof interviewRequestsTable.$inferSelect,
) {
  const [[company], [candidate], [listing], [requester]] = await Promise.all([
    db
      .select()
      .from(clientCompaniesTable)
      .where(eq(clientCompaniesTable.id, row.clientCompanyId)),
    db
      .select({ name: candidatesTable.name })
      .from(candidatesTable)
      .where(eq(candidatesTable.id, row.candidateId)),
    db
      .select({ roleTitle: marketplaceListingsTable.roleTitle })
      .from(marketplaceListingsTable)
      .where(eq(marketplaceListingsTable.id, row.listingId)),
    db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, row.requestedByUserId)),
  ]);
  void businessId;
  return {
    id: row.id,
    clientCompanyId: row.clientCompanyId,
    clientCompanyName: company?.name ?? "",
    listingId: row.listingId,
    candidateId: row.candidateId,
    candidateName: candidate?.name ?? "",
    roleTitle: listing?.roleTitle ?? "",
    requestedByName: requester?.name ?? null,
    status: row.status,
    note: row.note,
    proposedTimes: row.proposedTimes,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    meetingLink: row.meetingLink ?? null,
    meetingProvider: row.meetingProvider ?? null,
    staffNotes: row.staffNotes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// GET /clients/interview-requests — incoming requests (optional status filter).
router.get(
  "/clients/interview-requests",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const status = (req.query.status as string | undefined)?.trim();

    const rows = await db
      .select()
      .from(interviewRequestsTable)
      .where(
        status
          ? and(
              eq(interviewRequestsTable.businessId, businessId),
              eq(
                interviewRequestsTable.status,
                status as typeof interviewRequestsTable.$inferSelect.status,
              ),
            )
          : eq(interviewRequestsTable.businessId, businessId),
      )
      .orderBy(desc(interviewRequestsTable.createdAt));

    const requests = await Promise.all(
      rows.map((r) => serializeStaffRequest(businessId, r)),
    );
    res.json({ requests });
  }),
);

// PATCH /clients/interview-requests/:id — schedule / update a request.
router.patch(
  "/clients/interview-requests/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const existing = await loadStaffRequest(businessId, Number(req.params.id));
    if (!existing) {
      res.status(404).json({ error: "Interview request not found" });
      return;
    }
    const body = UpdateStaffInterviewRequestBody.parse(req.body);

    const [row] = await db
      .update(interviewRequestsTable)
      .set({
        ...(body.status !== undefined && { status: body.status }),
        ...(body.scheduledAt !== undefined && {
          scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
        }),
        ...(body.meetingLink !== undefined && { meetingLink: body.meetingLink }),
        ...(body.meetingProvider !== undefined && {
          meetingProvider: body.meetingProvider,
        }),
        ...(body.staffNotes !== undefined && { staffNotes: body.staffNotes }),
        updatedAt: new Date(),
      })
      .where(eq(interviewRequestsTable.id, existing.id))
      .returning();

    res.json(await serializeStaffRequest(businessId, row));
  }),
);

// GET /clients/:id — company detail with users + interview requests.
router.get(
  "/clients/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [company] = await db
      .select()
      .from(clientCompaniesTable)
      .where(
        and(
          eq(clientCompaniesTable.id, Number(req.params.id)),
          eq(clientCompaniesTable.businessId, businessId),
        ),
      );
    if (!company) {
      res.status(404).json({ error: "Client company not found" });
      return;
    }

    const [users, shortlistItems, requestRows] = await Promise.all([
      db
        .select({
          id: usersTable.id,
          name: usersTable.name,
          email: usersTable.email,
          createdAt: usersTable.createdAt,
        })
        .from(usersTable)
        .where(eq(usersTable.clientCompanyId, company.id)),
      db
        .select({ id: clientShortlistItemsTable.id })
        .from(clientShortlistItemsTable)
        .where(eq(clientShortlistItemsTable.clientCompanyId, company.id)),
      db
        .select()
        .from(interviewRequestsTable)
        .where(eq(interviewRequestsTable.clientCompanyId, company.id))
        .orderBy(desc(interviewRequestsTable.createdAt)),
    ]);

    const interviewRequests = await Promise.all(
      requestRows.map((r) => serializeStaffRequest(businessId, r)),
    );

    res.json({
      company: serializeCompany(company, {
        userCount: users.length,
        shortlistCount: shortlistItems.length,
        interviewRequestCount: requestRows.length,
      }),
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        createdAt: u.createdAt.toISOString(),
      })),
      interviewRequests,
    });
  }),
);

// PATCH /clients/:id/subscription — grant or revoke a subscription.
router.patch(
  "/clients/:id/subscription",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [company] = await db
      .select()
      .from(clientCompaniesTable)
      .where(
        and(
          eq(clientCompaniesTable.id, Number(req.params.id)),
          eq(clientCompaniesTable.businessId, businessId),
        ),
      );
    if (!company) {
      res.status(404).json({ error: "Client company not found" });
      return;
    }
    const body = UpdateClientSubscriptionBody.parse(req.body);

    const subscribing = body.tier === "subscribed";
    const [row] = await db
      .update(clientCompaniesTable)
      .set({
        subscriptionTier: body.tier,
        subscriptionSource: "manual",
        // Stamp subscribedAt on (re)grant; clear it when reverting to free.
        subscribedAt: subscribing
          ? (company.subscribedAt ?? new Date())
          : null,
        subscriptionExpiresAt: subscribing
          ? body.expiresAt
            ? new Date(body.expiresAt)
            : null
          : null,
        updatedAt: new Date(),
      })
      .where(eq(clientCompaniesTable.id, company.id))
      .returning();

    const [counts] = await Promise.all([
      Promise.all([
        db
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.clientCompanyId, company.id)),
        db
          .select({ id: clientShortlistItemsTable.id })
          .from(clientShortlistItemsTable)
          .where(eq(clientShortlistItemsTable.clientCompanyId, company.id)),
        db
          .select({ id: interviewRequestsTable.id })
          .from(interviewRequestsTable)
          .where(eq(interviewRequestsTable.clientCompanyId, company.id)),
      ]),
    ]);
    const [userRows, shortlistRows, requestRows] = counts;

    res.json(
      serializeCompany(row, {
        userCount: userRows.length,
        shortlistCount: shortlistRows.length,
        interviewRequestCount: requestRows.length,
      }),
    );
  }),
);

export default router;

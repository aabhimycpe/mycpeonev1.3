import { Router, type IRouter } from "express";
import {
  db,
  candidatesTable,
  marketplaceListingsTable,
  clientShortlistItemsTable,
  interviewRequestsTable,
  type Candidate,
  type MarketplaceListing,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import {
  AddToClientShortlistBody,
  CreateClientInterviewRequestBody,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { requireActiveSubscription } from "../lib/auth";
import { serializeTeaser, serializeFull } from "../lib/marketplaceSerialize";

const router: IRouter = Router();

// --- Client portal -------------------------------------------------------
// All routes here run after requireClient (mounted in routes/index.ts), so
// req.user is guaranteed to be a "client" with businessId + clientCompanyId.
// Teaser-vs-full visibility is enforced SERVER-SIDE off the live subscription
// snapshot: clients without an active subscription only ever receive teaser
// fields. Shortlist + interview-request writes additionally require an active
// subscription (requireActiveSubscription → 402).

type Pair = { listing: MarketplaceListing; candidate: Candidate };

// Shape a listing for the client. When `unlocked`, attach the full (PII)
// detail block; otherwise leave it null and mark it locked. Full detail here
// deliberately excludes internal-only staff fields (rate, internal notes,
// qualification internals) — only client-safe candidate detail is exposed.
function serializeClientListing(pair: Pair, unlocked: boolean) {
  const teaser = serializeTeaser(pair.listing);
  if (!unlocked) {
    return { ...teaser, locked: true, full: null };
  }
  const full = serializeFull(pair.listing, pair.candidate);
  return {
    ...teaser,
    locked: false,
    full: {
      candidateName: full.candidateName,
      candidateEmail: full.candidateEmail,
      candidatePhone: full.candidatePhone,
      candidateLocation: full.candidateLocation,
      workHistory: full.workHistory,
      resumeAvailable: full.resumeAvailable,
      aiSummary: full.aiSummary,
    },
  };
}

function uniqSorted(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean))).sort();
}

function scoreQuery(
  listing: MarketplaceListing,
  candidate: Candidate,
  tokens: string[],
  unlocked: boolean,
): number {
  if (tokens.length === 0) return 0;
  // Search only over fields the client can actually see at their tier, so
  // teaser searches never leak the existence of PII-only matches.
  const parts = [
    listing.roleTitle,
    listing.seniority,
    listing.industry,
    listing.headline,
    listing.skills.join(" "),
  ];
  if (unlocked) parts.push(listing.aiSummary, candidate.name);
  const haystack = parts.join(" ").toLowerCase();
  let score = 0;
  for (const t of tokens) if (haystack.includes(t)) score += 1;
  return score;
}

// Load all listed (publicly visible) listings for the client's business,
// paired with their candidate. Only `listed` listings are ever exposed to
// clients — withheld ones stay internal.
async function loadListedPairs(businessId: number): Promise<Pair[]> {
  const rows = await db
    .select()
    .from(marketplaceListingsTable)
    .where(
      and(
        eq(marketplaceListingsTable.businessId, businessId),
        eq(marketplaceListingsTable.listed, true),
      ),
    )
    .orderBy(desc(marketplaceListingsTable.qualifiedAt));
  if (rows.length === 0) return [];
  const candidates = await db
    .select()
    .from(candidatesTable)
    .where(eq(candidatesTable.businessId, businessId));
  const candById = new Map(candidates.map((c) => [c.id, c]));
  return rows
    .map((listing) => ({ listing, candidate: candById.get(listing.candidateId) }))
    .filter((p): p is Pair => p.candidate != null);
}

async function loadListedPair(
  businessId: number,
  id: number,
): Promise<Pair | null> {
  const [listing] = await db
    .select()
    .from(marketplaceListingsTable)
    .where(
      and(
        eq(marketplaceListingsTable.id, id),
        eq(marketplaceListingsTable.businessId, businessId),
        eq(marketplaceListingsTable.listed, true),
      ),
    );
  if (!listing) return null;
  const [candidate] = await db
    .select()
    .from(candidatesTable)
    .where(
      and(
        eq(candidatesTable.id, listing.candidateId),
        eq(candidatesTable.businessId, businessId),
      ),
    );
  if (!candidate) return null;
  return { listing, candidate };
}

// GET /client/me — company + subscription snapshot for the portal header.
router.get(
  "/client/me",
  asyncHandler(async (req, res) => {
    const u = req.user!;
    res.json({
      clientCompanyId: u.clientCompanyId,
      clientCompanyName: u.clientCompanyName,
      businessName: u.businessName,
      subscription: u.subscription ?? {
        tier: "free",
        active: false,
        expiresAt: null,
      },
    });
  }),
);

// GET /client/marketplace — browse the talent pool (teaser unless subscribed).
router.get(
  "/client/marketplace",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const unlocked = Boolean(req.user!.subscription?.active);
    const pairs = await loadListedPairs(businessId);

    const facets = {
      industries: uniqSorted(pairs.map((p) => p.listing.industry)),
      skills: uniqSorted(pairs.flatMap((p) => p.listing.skills)),
      seniorities: uniqSorted(pairs.map((p) => p.listing.seniority)),
      timeZones: uniqSorted(pairs.map((p) => p.listing.timeZone)),
      availabilities: uniqSorted(pairs.map((p) => p.listing.availability)),
      engagementModels: uniqSorted(pairs.map((p) => p.listing.engagementModel)),
      counts: {
        all: pairs.length,
        listed: pairs.length,
        withheld: 0,
      },
    };

    const industry = (req.query.industry as string | undefined)?.trim();
    const skill = (req.query.skill as string | undefined)?.trim().toLowerCase();
    const seniority = (req.query.seniority as string | undefined)?.trim();
    const availability = (req.query.availability as string | undefined)?.trim();
    const engagementModel = (req.query.engagementModel as string | undefined)?.trim();
    const timeZone = (req.query.timeZone as string | undefined)?.trim();
    const q = (req.query.q as string | undefined)?.trim() ?? "";
    const sort = (req.query.sort as string | undefined)?.trim() ?? "relevance";
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);

    let filtered = pairs.filter(({ listing }) => {
      if (industry && listing.industry !== industry) return false;
      if (seniority && listing.seniority !== seniority) return false;
      if (availability && listing.availability !== availability) return false;
      if (engagementModel && listing.engagementModel !== engagementModel) return false;
      if (timeZone && listing.timeZone !== timeZone) return false;
      if (skill && !listing.skills.some((s) => s.toLowerCase() === skill)) return false;
      return true;
    });

    if (tokens.length > 0) {
      filtered = filtered
        .map((p) => ({ p, score: scoreQuery(p.listing, p.candidate, tokens, unlocked) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.p);
    } else if (sort === "experience") {
      filtered = [...filtered].sort(
        (a, b) => b.listing.yearsExperience - a.listing.yearsExperience,
      );
    } else if (sort === "recent") {
      filtered = [...filtered].sort(
        (a, b) => b.listing.createdAt.getTime() - a.listing.createdAt.getTime(),
      );
    }

    res.json({
      listings: filtered.map((p) => serializeClientListing(p, unlocked)),
      facets,
      total: filtered.length,
      subscriptionActive: unlocked,
    });
  }),
);

// GET /client/marketplace/:id — single listing (teaser unless subscribed).
router.get(
  "/client/marketplace/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const unlocked = Boolean(req.user!.subscription?.active);
    const pair = await loadListedPair(businessId, Number(req.params.id));
    if (!pair) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    res.json(serializeClientListing(pair, unlocked));
  }),
);

// GET /client/shortlist — the company's saved listings (teaser/full by tier).
router.get(
  "/client/shortlist",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const clientCompanyId = req.user!.clientCompanyId!;
    const unlocked = Boolean(req.user!.subscription?.active);

    const items = await db
      .select()
      .from(clientShortlistItemsTable)
      .where(
        and(
          eq(clientShortlistItemsTable.businessId, businessId),
          eq(clientShortlistItemsTable.clientCompanyId, clientCompanyId),
        ),
      )
      .orderBy(desc(clientShortlistItemsTable.addedAt));

    const pairs = await loadListedPairs(businessId);
    const pairById = new Map(pairs.map((p) => [p.listing.id, p]));

    const result = items
      .map((item) => {
        const pair = pairById.get(item.listingId);
        if (!pair) return null;
        return {
          id: item.id,
          listingId: item.listingId,
          addedAt: item.addedAt.toISOString(),
          listing: serializeClientListing(pair, unlocked),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);

    res.json({ items: result });
  }),
);

// POST /client/shortlist — add a listing (subscription required).
router.post(
  "/client/shortlist",
  requireActiveSubscription,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const clientCompanyId = req.user!.clientCompanyId!;
    const unlocked = Boolean(req.user!.subscription?.active);
    const body = AddToClientShortlistBody.parse(req.body);

    const pair = await loadListedPair(businessId, body.listingId);
    if (!pair) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }

    const [item] = await db
      .insert(clientShortlistItemsTable)
      .values({
        businessId,
        clientCompanyId,
        listingId: body.listingId,
        createdByUserId: req.user!.id,
      })
      .onConflictDoUpdate({
        target: [
          clientShortlistItemsTable.clientCompanyId,
          clientShortlistItemsTable.listingId,
        ],
        set: { addedAt: new Date() },
      })
      .returning();

    res.status(201).json({
      id: item.id,
      listingId: item.listingId,
      addedAt: item.addedAt.toISOString(),
      listing: serializeClientListing(pair, unlocked),
    });
  }),
);

// DELETE /client/shortlist/:listingId — remove a listing from the shortlist.
router.delete(
  "/client/shortlist/:listingId",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const clientCompanyId = req.user!.clientCompanyId!;
    await db
      .delete(clientShortlistItemsTable)
      .where(
        and(
          eq(clientShortlistItemsTable.businessId, businessId),
          eq(clientShortlistItemsTable.clientCompanyId, clientCompanyId),
          eq(clientShortlistItemsTable.listingId, Number(req.params.listingId)),
        ),
      );
    res.status(204).end();
  }),
);

// GET /client/interview-requests — the company's interview requests.
router.get(
  "/client/interview-requests",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const clientCompanyId = req.user!.clientCompanyId!;
    const unlocked = Boolean(req.user!.subscription?.active);

    const rows = await db
      .select()
      .from(interviewRequestsTable)
      .where(
        and(
          eq(interviewRequestsTable.businessId, businessId),
          eq(interviewRequestsTable.clientCompanyId, clientCompanyId),
        ),
      )
      .orderBy(desc(interviewRequestsTable.createdAt));

    const pairs = await loadListedPairs(businessId);
    const pairById = new Map(pairs.map((p) => [p.listing.id, p]));

    const items = rows.map((r) => {
      const pair = pairById.get(r.listingId);
      // Candidate identity is only surfaced to a still-subscribed client.
      const candidateName =
        unlocked && pair ? pair.candidate.name : null;
      return {
        id: r.id,
        listingId: r.listingId,
        candidateId: r.candidateId,
        roleTitle: pair?.listing.roleTitle ?? "",
        candidateName,
        status: r.status,
        note: r.note,
        proposedTimes: r.proposedTimes,
        scheduledAt: r.scheduledAt ? r.scheduledAt.toISOString() : null,
        meetingLink: r.meetingLink ?? null,
        createdAt: r.createdAt.toISOString(),
      };
    });

    res.json({ items });
  }),
);

// POST /client/interview-requests — request an interview (subscription req'd).
router.post(
  "/client/interview-requests",
  requireActiveSubscription,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const clientCompanyId = req.user!.clientCompanyId!;
    const body = CreateClientInterviewRequestBody.parse(req.body);

    const pair = await loadListedPair(businessId, body.listingId);
    if (!pair) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }

    const [row] = await db
      .insert(interviewRequestsTable)
      .values({
        businessId,
        clientCompanyId,
        listingId: body.listingId,
        candidateId: pair.listing.candidateId,
        requestedByUserId: req.user!.id,
        note: body.note?.trim() ?? "",
        proposedTimes: body.proposedTimes ?? [],
      })
      .returning();

    res.status(201).json({
      id: row.id,
      listingId: row.listingId,
      candidateId: row.candidateId,
      roleTitle: pair.listing.roleTitle,
      candidateName: pair.candidate.name,
      status: row.status,
      note: row.note,
      proposedTimes: row.proposedTimes,
      scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
      meetingLink: row.meetingLink ?? null,
      createdAt: row.createdAt.toISOString(),
    });
  }),
);

export default router;

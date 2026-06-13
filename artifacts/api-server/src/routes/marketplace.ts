import { Router, type IRouter } from "express";
import {
  db,
  candidatesTable,
  marketplaceConfigTable,
  marketplaceListingsTable,
  type Candidate,
  type MarketplaceListing,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import {
  PromoteToMarketplaceBody,
  SearchMarketplaceBody,
  UpdateMarketplaceListingBody,
  UpdateMarketplaceConfigBody,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { serializeFull } from "../lib/marketplaceSerialize";
import { runCandidateSearch } from "../lib/candidateSearch";
import {
  computeListed,
  generateListingBlurb,
  getMarketplaceConfig,
  recomputeBusinessMarketplace,
  syncMarketplaceListing,
} from "../lib/marketplaceQualification";

const router: IRouter = Router();

// Load a listing + its candidate, both scoped to the business. Returns null if
// either is missing (or cross-tenant), so callers can 404 uniformly.
async function loadListing(
  businessId: number,
  id: number,
): Promise<{ listing: MarketplaceListing; candidate: Candidate } | null> {
  const [listing] = await db
    .select()
    .from(marketplaceListingsTable)
    .where(
      and(
        eq(marketplaceListingsTable.id, id),
        eq(marketplaceListingsTable.businessId, businessId),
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

function uniqSorted(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean))).sort();
}

// Lightweight deterministic relevance score for the optional `q` search:
// case-insensitive token matching across the curated listing text.
function scoreQuery(
  listing: MarketplaceListing,
  candidate: Candidate,
  tokens: string[],
): number {
  if (tokens.length === 0) return 0;
  const haystack = [
    listing.roleTitle,
    listing.seniority,
    listing.industry,
    listing.headline,
    listing.aiSummary,
    listing.skills.join(" "),
    candidate.name,
    candidate.currentTitle ?? "",
  ]
    .join(" ")
    .toLowerCase();
  let score = 0;
  for (const t of tokens) if (haystack.includes(t)) score += 1;
  return score;
}

type PairedListing = { listing: MarketplaceListing; candidate: Candidate };

// Load every listing in the business paired with its candidate, plus the
// facets/visibility counts computed over the full (pre-filter) set so the UI
// can render all available filter values regardless of the active filters.
async function loadPairedListings(businessId: number): Promise<{
  paired: PairedListing[];
  facets: {
    industries: string[];
    skills: string[];
    seniorities: string[];
    timeZones: string[];
    availabilities: string[];
    engagementModels: string[];
    counts: { all: number; listed: number; withheld: number };
  };
}> {
  const rows = await db
    .select()
    .from(marketplaceListingsTable)
    .where(eq(marketplaceListingsTable.businessId, businessId))
    .orderBy(desc(marketplaceListingsTable.qualifiedAt));

  const candidates =
    rows.length > 0
      ? await db
          .select()
          .from(candidatesTable)
          .where(eq(candidatesTable.businessId, businessId))
      : [];
  const candById = new Map(candidates.map((c) => [c.id, c]));

  const paired = rows
    .map((listing) => ({ listing, candidate: candById.get(listing.candidateId) }))
    .filter((p): p is PairedListing => p.candidate != null);

  const facets = {
    industries: uniqSorted(paired.map((p) => p.listing.industry)),
    skills: uniqSorted(paired.flatMap((p) => p.listing.skills)),
    seniorities: uniqSorted(paired.map((p) => p.listing.seniority)),
    timeZones: uniqSorted(paired.map((p) => p.listing.timeZone)),
    availabilities: uniqSorted(paired.map((p) => p.listing.availability)),
    engagementModels: uniqSorted(paired.map((p) => p.listing.engagementModel)),
    counts: {
      all: paired.length,
      listed: paired.filter((p) => p.listing.listed).length,
      withheld: paired.filter((p) => !p.listing.listed).length,
    },
  };

  return { paired, facets };
}

type FacetFilters = {
  visibility?: string | null;
  industry?: string | null;
  skill?: string | null;
  seniority?: string | null;
  availability?: string | null;
  engagementModel?: string | null;
  timeZone?: string | null;
};

// Apply visibility scoping + facet filters. Visibility defaults to "listed" so
// withheld listings never leak into the default view.
function applyFacetFilters(
  paired: PairedListing[],
  f: FacetFilters,
): PairedListing[] {
  const visibility = (f.visibility ?? "listed").trim() || "listed";
  const industry = f.industry?.trim();
  const skill = f.skill?.trim().toLowerCase();
  const seniority = f.seniority?.trim();
  const availability = f.availability?.trim();
  const engagementModel = f.engagementModel?.trim();
  const timeZone = f.timeZone?.trim();

  return paired.filter(({ listing }) => {
    if (visibility === "listed" && !listing.listed) return false;
    if (visibility === "withheld" && listing.listed) return false;
    if (industry && listing.industry !== industry) return false;
    if (seniority && listing.seniority !== seniority) return false;
    if (availability && listing.availability !== availability) return false;
    if (engagementModel && listing.engagementModel !== engagementModel) return false;
    if (timeZone && listing.timeZone !== timeZone) return false;
    if (skill && !listing.skills.some((s) => s.toLowerCase() === skill)) return false;
    return true;
  });
}

// GET /marketplace — staff browse the full-tier talent pool with filters/facets.
router.get(
  "/marketplace",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const { paired, facets } = await loadPairedListings(businessId);

    let filtered = applyFacetFilters(paired, {
      visibility: req.query.visibility as string | undefined,
      industry: req.query.industry as string | undefined,
      skill: req.query.skill as string | undefined,
      seniority: req.query.seniority as string | undefined,
      availability: req.query.availability as string | undefined,
      engagementModel: req.query.engagementModel as string | undefined,
      timeZone: req.query.timeZone as string | undefined,
    });

    const q = (req.query.q as string | undefined)?.trim() ?? "";
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      filtered = filtered
        .map((p) => ({ ...p, _score: scoreQuery(p.listing, p.candidate, tokens) }))
        .filter((p) => p._score > 0)
        .sort((a, b) => b._score - a._score);
    }

    res.json({
      listings: filtered.map((p) => serializeFull(p.listing, p.candidate)),
      facets,
      total: filtered.length,
    });
  }),
);

// POST /marketplace/search — smart semantic search over the talent pool.
// Reuses the candidate embedding/search engine (every listing links 1:1 to a
// candidate via candidateId), then maps ranked candidates back to listings,
// respecting visibility scoping and the same facet filters as the browse view.
router.post(
  "/marketplace/search",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = SearchMarketplaceBody.parse(req.body);

    const { paired, facets } = await loadPairedListings(businessId);
    const filteredPaired = applyFacetFilters(paired, body);

    const query = body.query.trim();
    if (!query) {
      res.json({ query: body.query, model: "none", listings: [], facets, total: 0 });
      return;
    }

    // Rank candidates semantically, then keep only those that map to a listing
    // surviving the visibility + facet filters. Order listings by match score.
    const search = await runCandidateSearch({
      businessId,
      query,
      limit: Math.min(50, Math.max(1, body.limit ?? 50)),
    });
    const scoreByCandidate = new Map(
      search.results.map((r) => [r.candidate.id, r.score]),
    );

    const ranked = filteredPaired
      .map((p) => ({ ...p, score: scoreByCandidate.get(p.candidate.id) }))
      .filter(
        (p): p is PairedListing & { score: number } => p.score !== undefined,
      )
      .sort((a, b) => b.score - a.score);

    res.json({
      query,
      model: search.model,
      listings: ranked.map((p) => ({
        ...serializeFull(p.listing, p.candidate),
        matchScore: p.score,
      })),
      facets,
      total: ranked.length,
    });
  }),
);

// GET /marketplace/config — business qualification configuration.
router.get(
  "/marketplace/config",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const config = await getMarketplaceConfig(businessId);
    res.json({
      minQuizScore: config.minQuizScore,
      requireAssessmentPass: config.requireAssessmentPass,
      minStage: config.minStage,
      requireStage: config.requireStage,
      autoList: config.autoList,
      defaultEngagementModel: config.defaultEngagementModel,
    });
  }),
);

// PUT /marketplace/config — upsert the singleton config for the business.
router.put(
  "/marketplace/config",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = UpdateMarketplaceConfigBody.parse(req.body);
    const current = await getMarketplaceConfig(businessId);
    const merged = {
      minQuizScore: body.minQuizScore ?? current.minQuizScore,
      requireAssessmentPass:
        body.requireAssessmentPass ?? current.requireAssessmentPass,
      minStage: body.minStage ?? current.minStage,
      requireStage: body.requireStage ?? current.requireStage,
      autoList: body.autoList ?? current.autoList,
      defaultEngagementModel:
        body.defaultEngagementModel ?? current.defaultEngagementModel,
    };
    const [row] = await db
      .insert(marketplaceConfigTable)
      .values({ businessId, ...merged })
      .onConflictDoUpdate({
        target: marketplaceConfigTable.businessId,
        set: { ...merged, updatedAt: new Date() },
      })
      .returning();
    res.json({
      minQuizScore: row.minQuizScore,
      requireAssessmentPass: row.requireAssessmentPass,
      minStage: row.minStage,
      requireStage: row.requireStage,
      autoList: row.autoList,
      defaultEngagementModel: row.defaultEngagementModel,
    });
  }),
);

// POST /marketplace/recompute — re-evaluate every candidate (backfill/manual).
router.post(
  "/marketplace/recompute",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const result = await recomputeBusinessMarketplace(businessId);
    res.json(result);
  }),
);

// POST /marketplace — manually promote a candidate into the pool.
router.post(
  "/marketplace",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = PromoteToMarketplaceBody.parse(req.body);

    const [candidate] = await db
      .select()
      .from(candidatesTable)
      .where(
        and(
          eq(candidatesTable.id, body.candidateId),
          eq(candidatesTable.businessId, businessId),
        ),
      );
    if (!candidate) {
      res.status(404).json({ message: "Candidate not found" });
      return;
    }

    // Reconcile from signals first so the listing reflects real qualification,
    // then force-promote (override) so it is visible regardless of threshold.
    await syncMarketplaceListing(businessId, body.candidateId);
    let pair = await db
      .select()
      .from(marketplaceListingsTable)
      .where(
        and(
          eq(marketplaceListingsTable.businessId, businessId),
          eq(marketplaceListingsTable.candidateId, body.candidateId),
        ),
      );

    if (pair.length === 0) {
      // Candidate didn't auto-create a listing (not yet qualified / autoList
      // off). Seed a withheld-by-default listing then promote it.
      const blurb = await generateListingBlurb(businessId, {
        roleTitle: candidate.currentTitle ?? "",
        seniority: "",
        yearsExperience: candidate.yearsOfExperience ?? 0,
        skills: candidate.parsedResume?.skills ?? [],
        industry: candidate.industry ?? "",
        englishProficiency: "",
        timeZone: "",
        workingHoursOverlap: "",
        engagementModel: (await getMarketplaceConfig(businessId))
          .defaultEngagementModel,
        availability: "available",
      });
      await db
        .insert(marketplaceListingsTable)
        .values({
          businessId,
          candidateId: body.candidateId,
          roleTitle: candidate.currentTitle ?? "",
          yearsExperience: candidate.yearsOfExperience ?? 0,
          skills: candidate.parsedResume?.skills ?? [],
          industry: candidate.industry ?? "",
          headline: blurb.headline,
          aiSummary: blurb.summary,
          availability: "available",
        })
        .onConflictDoNothing({ target: marketplaceListingsTable.candidateId });
    }

    const [row] = await db
      .update(marketplaceListingsTable)
      .set({ override: "promote", listed: true })
      .where(
        and(
          eq(marketplaceListingsTable.businessId, businessId),
          eq(marketplaceListingsTable.candidateId, body.candidateId),
        ),
      )
      .returning();
    res.status(201).json(serializeFull(row, candidate));
  }),
);

// GET /marketplace/:id — full-tier listing detail.
router.get(
  "/marketplace/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const found = await loadListing(businessId, Number(req.params.id));
    if (!found) {
      res.status(404).json({ message: "Listing not found" });
      return;
    }
    res.json(serializeFull(found.listing, found.candidate));
  }),
);

// PATCH /marketplace/:id — staff curate the listing.
router.patch(
  "/marketplace/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const found = await loadListing(businessId, Number(req.params.id));
    if (!found) {
      res.status(404).json({ message: "Listing not found" });
      return;
    }
    const body = UpdateMarketplaceListingBody.parse(req.body);

    const nextOverride =
      body.override !== undefined ? body.override : found.listing.override;
    const listed = computeListed(found.listing.qualified, nextOverride ?? null);

    const [row] = await db
      .update(marketplaceListingsTable)
      .set({
        ...(body.availability !== undefined && { availability: body.availability }),
        ...(body.availableFrom !== undefined && {
          availableFrom: body.availableFrom ? new Date(body.availableFrom) : null,
        }),
        ...(body.override !== undefined && { override: body.override }),
        ...(body.roleTitle !== undefined && { roleTitle: body.roleTitle }),
        ...(body.seniority !== undefined && { seniority: body.seniority }),
        ...(body.yearsExperience !== undefined && {
          yearsExperience: body.yearsExperience,
        }),
        ...(body.skills !== undefined && { skills: body.skills }),
        ...(body.industry !== undefined && { industry: body.industry }),
        ...(body.englishProficiency !== undefined && {
          englishProficiency: body.englishProficiency,
        }),
        ...(body.timeZone !== undefined && { timeZone: body.timeZone }),
        ...(body.workingHoursOverlap !== undefined && {
          workingHoursOverlap: body.workingHoursOverlap,
        }),
        ...(body.engagementModel !== undefined && {
          engagementModel: body.engagementModel,
        }),
        ...(body.ratePlaceholder !== undefined && {
          ratePlaceholder: body.ratePlaceholder,
        }),
        ...(body.internalNotes !== undefined && { internalNotes: body.internalNotes }),
        ...(body.headline !== undefined && { headline: body.headline }),
        ...(body.aiSummary !== undefined && { aiSummary: body.aiSummary }),
        listed,
        updatedAt: new Date(),
      })
      .where(eq(marketplaceListingsTable.id, found.listing.id))
      .returning();
    res.json(serializeFull(row, found.candidate));
  }),
);

// POST /marketplace/:id/summarize — regenerate the AI blurb from current fields.
router.post(
  "/marketplace/:id/summarize",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const found = await loadListing(businessId, Number(req.params.id));
    if (!found) {
      res.status(404).json({ message: "Listing not found" });
      return;
    }
    const { listing } = found;
    const blurb = await generateListingBlurb(businessId, {
      roleTitle: listing.roleTitle,
      seniority: listing.seniority,
      yearsExperience: listing.yearsExperience,
      skills: listing.skills,
      industry: listing.industry,
      englishProficiency: listing.englishProficiency,
      timeZone: listing.timeZone,
      workingHoursOverlap: listing.workingHoursOverlap,
      engagementModel: listing.engagementModel,
      availability: listing.availability,
    });
    const [row] = await db
      .update(marketplaceListingsTable)
      .set({ headline: blurb.headline, aiSummary: blurb.summary, updatedAt: new Date() })
      .where(eq(marketplaceListingsTable.id, listing.id))
      .returning();
    res.json(serializeFull(row, found.candidate));
  }),
);

export default router;

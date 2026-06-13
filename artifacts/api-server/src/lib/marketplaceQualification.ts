import {
  db,
  applicationsTable,
  assessmentAttemptsTable,
  candidatesTable,
  marketplaceConfigTable,
  marketplaceListingsTable,
  STAGE_RANK,
  type Candidate,
  type MarketplaceConfig,
  type MarketplaceListing,
} from "@workspace/db";
import { and, desc, eq, ne } from "drizzle-orm";
import { aiSummarizeMarketplaceProfile } from "./aiClient";
import { summarizeMarketplaceProfile } from "./mockAI";
import { logger } from "./logger";

export type QualificationResult = {
  qualified: boolean;
  reasons: string[];
};

const DEFAULT_CONFIG: Omit<MarketplaceConfig, "id" | "businessId" | "createdAt" | "updatedAt"> = {
  minQuizScore: 70,
  requireAssessmentPass: true,
  minStage: "selected",
  requireStage: false,
  autoList: true,
  defaultEngagementModel: "full_time",
};

// Load the per-business marketplace config, falling back to defaults when the
// business has not customized it yet.
export async function getMarketplaceConfig(
  businessId: number,
): Promise<MarketplaceConfig> {
  const [row] = await db
    .select()
    .from(marketplaceConfigTable)
    .where(eq(marketplaceConfigTable.businessId, businessId));
  if (row) return row;
  return {
    id: 0,
    businessId,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...DEFAULT_CONFIG,
  };
}

// Derive whether a candidate organically qualifies for the talent pool from the
// configurable criteria: the assessment signal (a completed attempt that is
// `qualified` OR scored >= minQuizScore) and the interview-outcome proxy (a
// non-rejected application at minStage or beyond).
export async function evaluateQualification(
  businessId: number,
  candidateId: number,
  config?: MarketplaceConfig,
): Promise<QualificationResult> {
  const cfg = config ?? (await getMarketplaceConfig(businessId));
  const reasons: string[] = [];

  // --- Assessment signal ---
  const attempts = await db
    .select()
    .from(assessmentAttemptsTable)
    .where(
      and(
        eq(assessmentAttemptsTable.businessId, businessId),
        eq(assessmentAttemptsTable.candidateId, candidateId),
        eq(assessmentAttemptsTable.status, "completed"),
      ),
    );
  const bestScore = attempts.reduce<number | null>((max, a) => {
    if (a.quizScore == null) return max;
    return max == null ? a.quizScore : Math.max(max, a.quizScore);
  }, null);
  const hasQualifiedAttempt = attempts.some((a) => a.qualified);
  const assessmentSignal =
    hasQualifiedAttempt ||
    (bestScore != null && bestScore >= cfg.minQuizScore);
  if (hasQualifiedAttempt) {
    reasons.push("Passed an assessment (marked qualified).");
  } else if (bestScore != null && bestScore >= cfg.minQuizScore) {
    reasons.push(`Top assessment score ${bestScore}% ≥ ${cfg.minQuizScore}% threshold.`);
  } else if (bestScore != null) {
    reasons.push(`Top assessment score ${bestScore}% below ${cfg.minQuizScore}% threshold.`);
  } else {
    reasons.push("No completed assessment on record.");
  }

  // --- Interview-outcome proxy (application stage) ---
  const minRank = STAGE_RANK[cfg.minStage] ?? STAGE_RANK.selected;
  const apps = await db
    .select()
    .from(applicationsTable)
    .where(
      and(
        eq(applicationsTable.businessId, businessId),
        eq(applicationsTable.candidateId, candidateId),
        ne(applicationsTable.stage, "rejected"),
      ),
    );
  const bestRank = apps.reduce(
    (max, a) => Math.max(max, STAGE_RANK[a.stage] ?? 0),
    0,
  );
  const stageSignal = bestRank >= minRank;
  if (stageSignal) {
    reasons.push(`Reached the "${cfg.minStage}" pipeline stage or beyond.`);
  } else if (bestRank > 0) {
    reasons.push(`Furthest pipeline stage is below "${cfg.minStage}".`);
  } else {
    reasons.push("No active pipeline application.");
  }

  // --- Combine per config ---
  let qualified: boolean;
  if (cfg.requireAssessmentPass && cfg.requireStage) {
    qualified = assessmentSignal && stageSignal;
  } else if (cfg.requireAssessmentPass) {
    qualified = assessmentSignal;
  } else if (cfg.requireStage) {
    qualified = stageSignal;
  } else {
    qualified = assessmentSignal || stageSignal;
  }

  return { qualified, reasons };
}

// Effective visibility: a manual override wins over the computed signal.
export function computeListed(
  qualified: boolean,
  override: MarketplaceListing["override"] | null,
): boolean {
  if (override === "withhold") return false;
  if (override === "promote") return true;
  return qualified;
}

function seniorityFromYoe(yoe: number): string {
  if (yoe >= 8) return "lead";
  if (yoe >= 5) return "senior";
  if (yoe >= 2) return "mid";
  return "junior";
}

// Build the curated offshore fields for a brand-new listing, seeded from the
// candidate's profile. Staff edit these afterwards.
function seedFieldsFromCandidate(
  candidate: Candidate,
  config: MarketplaceConfig,
) {
  const skills = candidate.parsedResume?.skills ?? [];
  const yoe = candidate.yearsOfExperience ?? 0;
  return {
    roleTitle: candidate.currentTitle ?? "",
    seniority: seniorityFromYoe(yoe),
    yearsExperience: yoe,
    skills,
    industry: candidate.industry ?? "",
    englishProficiency: "",
    timeZone: "",
    workingHoursOverlap: "",
    engagementModel: config.defaultEngagementModel,
  };
}

// Generate the teaser headline + staff summary for a listing, preferring the AI
// helper and falling back to the deterministic generator.
export async function generateListingBlurb(
  businessId: number,
  fields: {
    roleTitle: string;
    seniority: string;
    yearsExperience: number;
    skills: string[];
    industry: string;
    englishProficiency: string;
    timeZone: string;
    workingHoursOverlap: string;
    engagementModel: string;
    availability: string;
  },
): Promise<{ headline: string; summary: string }> {
  const ai = await aiSummarizeMarketplaceProfile(businessId, fields);
  if (ai && (ai.headline || ai.summary)) {
    const fallback = summarizeMarketplaceProfile(fields);
    return {
      headline: ai.headline || fallback.headline,
      summary: ai.summary || fallback.summary,
    };
  }
  return summarizeMarketplaceProfile(fields);
}

// Recompute a candidate's qualification and reconcile their marketplace listing.
// Creates a listing (seeded + blurbed) when the candidate newly qualifies and
// autoList is on; updates qualified/listed/reasons on an existing listing while
// preserving staff-curated fields and overrides. Idempotent.
export async function syncMarketplaceListing(
  businessId: number,
  candidateId: number,
): Promise<MarketplaceListing | null> {
  try {
    const [candidate] = await db
      .select()
      .from(candidatesTable)
      .where(
        and(
          eq(candidatesTable.id, candidateId),
          eq(candidatesTable.businessId, businessId),
        ),
      );
    if (!candidate) return null;

    const config = await getMarketplaceConfig(businessId);
    const { qualified, reasons } = await evaluateQualification(
      businessId,
      candidateId,
      config,
    );

    const [existing] = await db
      .select()
      .from(marketplaceListingsTable)
      .where(
        and(
          eq(marketplaceListingsTable.businessId, businessId),
          eq(marketplaceListingsTable.candidateId, candidateId),
        ),
      );

    if (existing) {
      const listed = computeListed(qualified, existing.override ?? null);
      const [row] = await db
        .update(marketplaceListingsTable)
        .set({
          qualified,
          listed,
          qualificationReasons: reasons,
          qualifiedAt:
            qualified && !existing.qualifiedAt
              ? new Date()
              : existing.qualifiedAt,
        })
        .where(eq(marketplaceListingsTable.id, existing.id))
        .returning();
      return row;
    }

    // No listing yet. Only auto-create when the candidate qualifies and the
    // business has auto-listing enabled.
    if (!qualified || !config.autoList) return null;

    const seeded = seedFieldsFromCandidate(candidate, config);
    const blurb = await generateListingBlurb(businessId, {
      ...seeded,
      availability: "available",
    });
    const [row] = await db
      .insert(marketplaceListingsTable)
      .values({
        businessId,
        candidateId,
        qualified: true,
        listed: true,
        qualificationReasons: reasons,
        qualifiedAt: new Date(),
        availability: "available",
        ...seeded,
        headline: blurb.headline,
        aiSummary: blurb.summary,
      })
      .onConflictDoNothing({ target: marketplaceListingsTable.candidateId })
      .returning();
    return row ?? null;
  } catch (err) {
    logger.warn(
      { err: String(err), businessId, candidateId },
      "syncMarketplaceListing failed",
    );
    return null;
  }
}

// Recompute every candidate in the business (backfill / manual refresh).
export async function recomputeBusinessMarketplace(
  businessId: number,
): Promise<{ scanned: number; listed: number }> {
  const candidates = await db
    .select({ id: candidatesTable.id })
    .from(candidatesTable)
    .where(eq(candidatesTable.businessId, businessId));
  let listed = 0;
  for (const c of candidates) {
    const row = await syncMarketplaceListing(businessId, c.id);
    if (row?.listed) listed += 1;
  }
  return { scanned: candidates.length, listed };
}

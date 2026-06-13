import type { Candidate, MarketplaceListing } from "@workspace/db";

// Serializers that materialize the teaser vs full visibility tiers defined on
// the schema (MARKETPLACE_TEASER_FIELDS / MARKETPLACE_FULL_ONLY_FIELDS). Staff
// always receive the full tier; the teaser tier is anonymized (no PII) and is
// what the Phase 5 client portal will be allowed to serve before an unlock.

export type TeaserListing = {
  id: number;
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
  availableFrom: string | null;
  headline: string;
};

export type FullListing = TeaserListing & {
  candidateId: number;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateLocation: string | null;
  workHistory: Array<{
    title: string;
    company: string;
    startYear: number;
    endYear: number | null;
  }>;
  resumeAvailable: boolean;
  aiSummary: string;
  ratePlaceholder: string;
  internalNotes: string;
  qualified: boolean;
  listed: boolean;
  override: "promote" | "withhold" | null;
  qualificationReasons: string[];
  qualifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function serializeTeaser(listing: MarketplaceListing): TeaserListing {
  return {
    id: listing.id,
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
    availableFrom: listing.availableFrom
      ? listing.availableFrom.toISOString()
      : null,
    headline: listing.headline,
  };
}

export function serializeFull(
  listing: MarketplaceListing,
  candidate: Candidate,
): FullListing {
  return {
    ...serializeTeaser(listing),
    candidateId: listing.candidateId,
    candidateName: candidate.name,
    candidateEmail: candidate.email,
    candidatePhone: candidate.phone,
    candidateLocation: candidate.location,
    workHistory: candidate.parsedResume?.workHistory ?? [],
    resumeAvailable: Boolean(candidate.resumeFileName),
    aiSummary: listing.aiSummary,
    ratePlaceholder: listing.ratePlaceholder,
    internalNotes: listing.internalNotes,
    qualified: listing.qualified,
    listed: listing.listed,
    override: listing.override ?? null,
    qualificationReasons: listing.qualificationReasons,
    qualifiedAt: listing.qualifiedAt ? listing.qualifiedAt.toISOString() : null,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  };
}

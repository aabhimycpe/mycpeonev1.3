import { getActiveCredential, runProviderText } from "./aiClient";
import { logger } from "./logger";
import type { LlmScoreBreakdown } from "@workspace/db";

export type { LlmScoreBreakdown };

export type LlmRankResult = {
  candidateId: number;
  llmScore: number;
  llmReasoning: string;
  llmBreakdown: LlmScoreBreakdown;
};

export type LlmJobInput = {
  title: string;
  skills: string[];
  experienceMin: number | null;
  description: string | null;
};

export type LlmCandidateInput = {
  id: number;
  name: string;
  currentTitle: string | null;
  skills: string[];
  yearsOfExperience: number | null;
  workHistorySummary: string;
};

const SYSTEM_PROMPT = `You are an expert technical recruiter scoring candidates against a job description.
You use the full 0-100 range to clearly differentiate candidate quality. Be decisive — do not cluster scores near 40-50.

Scoring bands:
- 85-100: Exceptional — nearly all required skills, seniority match, directly relevant domain
- 70-84: Strong — most required skills, close experience level, relevant background
- 55-69: Good — several required skills, reasonable experience, some domain overlap
- 40-54: Partial — some relevant skills or experience but notable gaps
- 20-39: Weak — limited overlap, significant skill or seniority gaps
- 0-19: Poor — very little relevant background

Respond ONLY with valid JSON. No markdown, no explanation outside the JSON.`;

function buildUserPrompt(job: LlmJobInput, candidate: LlmCandidateInput): string {
  const requiredSkills = job.skills.join(", ") || "Not specified";
  const minExp = job.experienceMin ? `${job.experienceMin}+ years required` : "Not specified";
  const desc = (job.description ?? "").replace(/\s+/g, " ").slice(0, 600);

  return `## Job
Title: ${job.title}
Required Skills: ${requiredSkills}
Minimum Experience: ${minExp}
Description: ${desc}

## Candidate
Name: ${candidate.name}
Current Title: ${candidate.currentTitle ?? "Unknown"}
Skills: ${candidate.skills.join(", ") || "Not listed"}
Years of Experience: ${candidate.yearsOfExperience ?? "Unknown"}
Work History: ${candidate.workHistorySummary || "Not available"}

## Task
Score this candidate against the job. Return JSON in this exact format:
{
  "score": <integer 0-100>,
  "breakdown": {
    "skillsMatch": <integer 0-100>,
    "seniorityFit": <integer 0-100>,
    "domainExperience": <integer 0-100>,
    "overallFit": <integer 0-100>
  },
  "reasoning": "<1-2 sentences citing specific evidence from the candidate's background>"
}`;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

async function scoreOneCandidate(
  cred: Awaited<ReturnType<typeof getActiveCredential>> & object,
  job: LlmJobInput,
  candidate: LlmCandidateInput,
): Promise<LlmRankResult | null> {
  try {
    const raw = await runProviderText(
      cred,
      SYSTEM_PROMPT,
      buildUserPrompt(job, candidate),
      { json: true, maxTokens: 350 },
    );

    let parsed: {
      score?: unknown;
      breakdown?: {
        skillsMatch?: unknown;
        seniorityFit?: unknown;
        domainExperience?: unknown;
        overallFit?: unknown;
      };
      reasoning?: unknown;
    };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("No JSON in LLM response");
      parsed = JSON.parse(jsonMatch[0]) as typeof parsed;
    }

    const score = clamp(Number(parsed.score) || 0);
    const bd = parsed.breakdown ?? {};
    const breakdown: LlmScoreBreakdown = {
      skillsMatch: clamp(Number(bd.skillsMatch) || score),
      seniorityFit: clamp(Number(bd.seniorityFit) || score),
      domainExperience: clamp(Number(bd.domainExperience) || score),
      overallFit: clamp(Number(bd.overallFit) || score),
    };
    const reasoning = String(parsed.reasoning ?? "").trim().slice(0, 600);

    return { candidateId: candidate.id, llmScore: score, llmReasoning: reasoning, llmBreakdown: breakdown };
  } catch (err) {
    logger.warn({ err: String(err), candidateId: candidate.id }, "LLM re-rank failed for candidate");
    return null;
  }
}

export async function llmRerank(
  businessId: number,
  job: LlmJobInput,
  candidates: LlmCandidateInput[],
): Promise<Map<number, LlmRankResult>> {
  const results = new Map<number, LlmRankResult>();
  if (candidates.length === 0) return results;

  const cred = await getActiveCredential(businessId);
  if (!cred) {
    logger.info({ businessId }, "No AI credential configured, skipping LLM re-rank");
    return results;
  }

  const CONCURRENCY = 5;
  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((c) => scoreOneCandidate(cred, job, c)),
    );
    for (const r of settled) {
      if (r.status === "fulfilled" && r.value) {
        results.set(r.value.candidateId, r.value);
      }
    }
  }

  logger.info(
    { businessId, scored: results.size, total: candidates.length },
    "LLM re-rank complete",
  );
  return results;
}

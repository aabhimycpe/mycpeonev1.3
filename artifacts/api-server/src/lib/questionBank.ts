import crypto from "node:crypto";
import {
  db,
  questionBankItemsTable,
  assessmentProfileItemsTable,
  type QuizQuestion,
  type QuestionBankItem,
} from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";

export type SourceMode = "auto" | "bank";

export function isSourceMode(v: unknown): v is SourceMode {
  return v === "auto" || v === "bank";
}

// Normalize a persisted profile source mode for serialization. Stale/legacy
// values no longer in the contract (e.g. the retired "hybrid") collapse to
// "auto" so the API never emits an out-of-contract enum value if a row predates
// the boot-time backfill.
export function normalizeSourceMode(v: string | null | undefined): SourceMode {
  return isSourceMode(v) ? v : "auto";
}

// Same normalization for the nullable assessment override (`quiz_source`), where
// null is meaningful ("inherit from profile") and must be preserved.
export function normalizeQuizSource(
  v: string | null | undefined,
): SourceMode | null {
  if (v == null) return null;
  return normalizeSourceMode(v);
}

export type Difficulty = "easy" | "medium" | "hard";
export type DifficultyTargets = { easy: number; medium: number; hard: number };

// Turn a profile's raw difficulty mix (e.g. { easy: 2, medium: 2, hard: 1 })
// into an effective per-difficulty target that sums to EXACTLY `count`. This is
// the single source of truth for "what difficulty split should this quiz have",
// used identically by AI generation (Auto) and bank selection (Bank).
//
// Rules: sanitize to non-negative integers; a total of 0 means "no preference"
// (returns null); otherwise scale the ratios proportionally to `count` using
// largest-remainder rounding so the parts always add up to `count` even when the
// configured totals differ from the quiz length.
export function resolveDifficultyTargets(
  mix: Record<string, number> | null | undefined,
  count: number,
): DifficultyTargets | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  const easy = Math.max(0, Math.floor(Number(mix?.easy) || 0));
  const medium = Math.max(0, Math.floor(Number(mix?.medium) || 0));
  const hard = Math.max(0, Math.floor(Number(mix?.hard) || 0));
  const sum = easy + medium + hard;
  if (sum === 0) return null;

  const raw = {
    easy: (easy / sum) * count,
    medium: (medium / sum) * count,
    hard: (hard / sum) * count,
  };
  const targets: DifficultyTargets = {
    easy: Math.floor(raw.easy),
    medium: Math.floor(raw.medium),
    hard: Math.floor(raw.hard),
  };
  let remaining = count - (targets.easy + targets.medium + targets.hard);
  // Hand out the leftover slots to the difficulties with the largest fractional
  // remainder, so rounding is fair and the parts sum to `count`.
  const order: Difficulty[] = ["easy", "medium", "hard"];
  order.sort((a, b) => raw[b] - targets[b] - (raw[a] - targets[a]));
  for (let i = 0; remaining > 0; i++, remaining--) {
    targets[order[i % order.length]] += 1;
  }
  return targets;
}

// Resolution order: assessment override → profile default → legacy "auto".
export function resolveSourceMode(
  assessmentQuizSource: string | null | undefined,
  profileSourceMode: string | null | undefined,
): SourceMode {
  if (isSourceMode(assessmentQuizSource)) return assessmentQuizSource;
  if (isSourceMode(profileSourceMode)) return profileSourceMode;
  return "auto";
}

// Stable dedup hash of an MCQ question. Normalizes whitespace/case of the stem
// and options (order-sensitive, since correctIndex is positional).
export function contentHash(question: string, options: string[]): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const payload = JSON.stringify([norm(question), options.map(norm)]);
  return crypto.createHash("sha256").update(payload).digest("hex");
}

// Stable dedup hash for a simulation item. Hashes the canonical interactive
// spec + answer key so semantically identical items collide regardless of object
// key order. `itemType` is part of the hash so an MCQ and a simulation can never
// alias each other.
export function simulationContentHash(
  itemType: string,
  payload: unknown,
  answerKey: unknown,
): string {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === "object") {
      return Object.keys(v as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = canonical((v as Record<string, unknown>)[k]);
          return acc;
        }, {});
    }
    if (typeof v === "string") return v.trim().toLowerCase().replace(/\s+/g, " ");
    return v;
  };
  const data = JSON.stringify([itemType, canonical(payload), canonical(answerKey)]);
  return crypto.createHash("sha256").update(data).digest("hex");
}

// Deterministic-but-varied shuffle of a question's options that keeps the
// correct answer mapping intact. Returns a fresh QuizQuestion.
export function shuffleOptions(q: QuizQuestion, seed: number): QuizQuestion {
  // Only MCQ has positional options to shuffle; simulation items carry their own
  // (separately shufflable) layout in `payload` and are returned untouched here.
  if (q.itemType && q.itemType !== "mcq") return q;
  if (q.correctIndex == null) return q;
  const idx = q.options.map((_, i) => i);
  // Fisher–Yates seeded by a simple LCG so option order varies per attempt
  // without ever corrupting which option is correct.
  let s = (seed + 1) * 2654435761;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const options = idx.map((i) => q.options[i]);
  const correctIndex = idx.indexOf(q.correctIndex);
  return { question: q.question, options, correctIndex, skill: q.skill };
}

function itemToQuizQuestion(item: QuestionBankItem): QuizQuestion {
  const itemType = item.itemType === "matching" ? "matching" : "mcq";
  if (itemType === "matching") {
    return {
      itemType,
      question: item.question,
      options: [],
      correctIndex: null,
      skill: item.skill,
      payload: item.payload as QuizQuestion["payload"],
      answerKey: item.answerKey as QuizQuestion["answerKey"],
      gradingConfig: item.gradingConfig as Record<string, unknown>,
    };
  }
  return {
    itemType,
    question: item.question,
    options: item.options,
    correctIndex: item.correctIndex,
    skill: item.skill,
  };
}

// Load the curated, APPROVED bank items for a profile (the pool an assessment
// using that profile draws from).
export async function loadCuratedApprovedItems(
  businessId: number,
  profileId: number,
): Promise<QuestionBankItem[]> {
  const links = await db
    .select({ itemId: assessmentProfileItemsTable.itemId })
    .from(assessmentProfileItemsTable)
    .where(
      and(
        eq(assessmentProfileItemsTable.businessId, businessId),
        eq(assessmentProfileItemsTable.profileId, profileId),
      ),
    );
  const itemIds = links.map((l) => l.itemId);
  if (itemIds.length === 0) return [];
  const items = await db
    .select()
    .from(questionBankItemsTable)
    .where(
      and(
        eq(questionBankItemsTable.businessId, businessId),
        inArray(questionBankItemsTable.id, itemIds),
        eq(questionBankItemsTable.status, "approved"),
      ),
    );
  return items;
}

// Pick up to `count` questions from a curated pool, honoring an optional
// difficulty mix as a soft preference, then randomizing option order. Returns
// the selected questions, how many short of `count` the pool fell, and the
// per-difficulty breakdown of what was actually picked (so callers can fill the
// remaining slots by difficulty deficit rather than re-splitting blindly).
export function selectFromPool(
  pool: QuestionBankItem[],
  count: number,
  difficultyMix?: Record<string, number> | null,
): {
  questions: QuizQuestion[];
  shortfall: number;
  pickedByDifficulty: DifficultyTargets;
} {
  if (pool.length === 0) {
    return {
      questions: [],
      shortfall: count,
      pickedByDifficulty: { easy: 0, medium: 0, hard: 0 },
    };
  }

  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  let picked: QuestionBankItem[] = [];
  // Same effective difficulty split that AI generation uses, scaled to `count`.
  const targets = resolveDifficultyTargets(difficultyMix, count);
  if (targets) {
    const byDiff = new Map<string, QuestionBankItem[]>();
    for (const it of shuffledPool) {
      const arr = byDiff.get(it.difficulty) ?? [];
      arr.push(it);
      byDiff.set(it.difficulty, arr);
    }
    for (const diff of ["easy", "medium", "hard"] as const) {
      const avail = byDiff.get(diff) ?? [];
      picked.push(...avail.slice(0, targets[diff]));
    }
    // Top up from anything remaining if the pool can't meet the split exactly.
    if (picked.length < count) {
      const pickedIds = new Set(picked.map((p) => p.id));
      picked.push(
        ...shuffledPool.filter((p) => !pickedIds.has(p.id)),
      );
    }
  } else {
    picked = shuffledPool;
  }

  const chosen = picked.slice(0, count);
  const pickedByDifficulty: DifficultyTargets = { easy: 0, medium: 0, hard: 0 };
  for (const it of chosen) {
    if (
      it.difficulty === "easy" ||
      it.difficulty === "medium" ||
      it.difficulty === "hard"
    ) {
      pickedByDifficulty[it.difficulty] += 1;
    }
  }
  const questions = chosen.map((it, i) =>
    shuffleOptions(itemToQuizQuestion(it), i),
  );
  return {
    questions,
    shortfall: Math.max(0, count - questions.length),
    pickedByDifficulty,
  };
}

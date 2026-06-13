import type {
  QuizQuestion,
  QuizAnswer,
  MatchingResponse,
  MatchingAnswerKey,
  TableConstructionResponse,
  TableConstructionAnswerKey,
  SimulationSlotResponse,
  StructuredFormAnswerKey,
  OrderingResponse,
  OrderingAnswerKey,
  AnnotationResponse,
  AnnotationAnswerKey,
  StatefulLabResponse,
  StatefulLabAnswerKey,
  Assertion,
} from "@workspace/db";

export type QuizBreakdownEntry = {
  question: string;
  skill: string;
  // Open string — accommodates "mcq", "matching", and any future simulation
  // type registered in the adapter registry below.
  itemType: string;
  // Points earned / available for this item (MCQ is always out of 1).
  earned: number;
  max: number;
  // Fully correct (used for strong/weak skill rollups). For matching this means
  // every pair was correct, not just partial credit.
  correct: boolean;
  // MCQ-only review fields (omitted for simulation items).
  options?: string[];
  correctIndex?: number | null;
  selectedIndex?: number | null;
};

export type GradedQuiz = {
  score: number; // 0-100
  correctCount: number;
  total: number;
  breakdown: QuizBreakdownEntry[];
  strongSkills: string[];
  weakSkills: string[];
};

// ── Grader adapter registry ───────────────────────────────────────────────
// Each simulation type registers a GraderAdapter so new types can be added
// without modifying gradeQuiz. MCQ grading is handled inline in gradeQuiz
// (not via the registry) because it predates the simulation engine.
export type GraderAdapter = {
  grade(
    q: QuizQuestion,
    a: QuizAnswer | undefined,
  ): { earned: number; max: number };
};

export const adapterRegistry = new Map<string, GraderAdapter>();

// ── Matching adapter ──────────────────────────────────────────────────────

function isMatchingResponse(a: QuizAnswer | undefined): a is MatchingResponse {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as MatchingResponse).pairs)
  );
}

const matchingAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as MatchingAnswerKey | undefined;
    const keyPairs = key?.pairs ?? [];
    const max = keyPairs.reduce((sum, p) => sum + (p.points ?? 1), 0);
    if (max <= 0) return { earned: 0, max: 0 };

    const response = isMatchingResponse(answer) ? answer : { pairs: [] };
    const chosen = new Map(response.pairs.map((p) => [p.leftId, p.rightId]));
    let earned = 0;
    let allCorrect = true;
    for (const p of keyPairs) {
      if (chosen.get(p.leftId) === p.rightId) earned += p.points ?? 1;
      else allCorrect = false;
    }
    if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
      return { earned: allCorrect ? max : 0, max };
    }
    return { earned, max };
  },
};

adapterRegistry.set("matching", matchingAdapter);

// ── Table Construction adapter ────────────────────────────────────────────

function isTableConstructionResponse(
  a: QuizAnswer | undefined,
): a is TableConstructionResponse {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as TableConstructionResponse).rows)
  );
}

function rowCellsMatch(
  candidate: Record<string, unknown>,
  expected: Record<string, unknown>,
  colIds: string[],
): boolean {
  for (const colId of colIds) {
    const c = String(candidate[colId] ?? "").trim().toLowerCase();
    const e = String(expected[colId] ?? "").trim().toLowerCase();
    if (c !== e) return false;
  }
  return true;
}

const tableConstructionAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as TableConstructionAnswerKey | undefined;
    const expectedRows = key?.expectedRows ?? [];
    const rules = key?.validationRules ?? [];
    // Each expected row = 1 point; each validation rule = 1 point.
    const max = expectedRows.length + rules.length;
    if (max === 0) return { earned: 0, max: 0 };

    const response = isTableConstructionResponse(answer) ? answer : { rows: [] };
    const colIds = (
      q.payload as { columns?: { id: string }[] } | undefined
    )?.columns?.map((c) => c.id) ?? [];

    let earned = 0;

    // Grade rows: strict order when orderMatters = true, best-fit otherwise.
    if (key?.orderMatters) {
      for (let i = 0; i < expectedRows.length; i++) {
        const cr = response.rows[i];
        if (
          cr &&
          rowCellsMatch(
            cr.cells as Record<string, unknown>,
            expectedRows[i].cells as Record<string, unknown>,
            colIds,
          )
        ) {
          earned += 1;
        }
      }
    } else {
      const remaining = [...response.rows];
      for (const expectedRow of expectedRows) {
        const idx = remaining.findIndex((cr) =>
          rowCellsMatch(
            cr.cells as Record<string, unknown>,
            expectedRow.cells as Record<string, unknown>,
            colIds,
          ),
        );
        if (idx !== -1) {
          earned += 1;
          remaining.splice(idx, 1);
        }
      }
    }

    // Grade validation rules: each rule that passes earns 1 bonus point.
    for (const rule of rules) {
      if (rule.type === "sum_equal") {
        // Signed sum: colIds[0] − colIds[1] − colIds[2] − … = expected
        // For debit/credit balance: [debit, credit] with expected:0 passes when
        // Σdebit − Σcredit = 0 (i.e. the two column totals are equal).
        const colSums = rule.colIds.map((cid) =>
          response.rows.reduce((acc, r) => {
            return acc + (parseFloat(String((r.cells as Record<string, unknown>)[cid] ?? 0)) || 0);
          }, 0),
        );
        const signedTotal = colSums.reduce((acc, v, i) => acc + (i === 0 ? v : -v), 0);
        if (Math.abs(signedTotal - rule.expected) < 0.001) earned += 1;
      } else if (rule.type === "min_rows") {
        if (response.rows.length >= rule.n) earned += 1;
      }
    }

    if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
      return { earned: earned === max ? max : 0, max };
    }
    return { earned, max };
  },
};

adapterRegistry.set("table_construction", tableConstructionAdapter);

// ── Structured Form adapter ───────────────────────────────────────────────

function isSimulationSlotResponse(
  a: QuizAnswer | undefined,
): a is SimulationSlotResponse {
  return (
    !!a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    "slots" in (a as object) &&
    typeof (a as SimulationSlotResponse).slots === "object" &&
    (a as SimulationSlotResponse).slots !== null
  );
}

const structuredFormAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as StructuredFormAnswerKey | undefined;
    const slots = key?.slots ?? {};
    const slotEntries = Object.entries(slots);
    const max = slotEntries.reduce((sum, [, s]) => sum + s.points, 0);
    if (max === 0) return { earned: 0, max: 0 };

    const response = isSimulationSlotResponse(answer) ? answer.slots : {};
    let earned = 0;
    for (const [slotId, spec] of slotEntries) {
      const candidate = String(response[slotId] ?? "").trim();
      let correct = false;
      if (spec.comparator === "numeric") {
        const cv = parseFloat(candidate);
        const ev = parseFloat(spec.expected);
        const tol = spec.tolerance ?? 0.01;
        correct = !isNaN(cv) && !isNaN(ev) && Math.abs(cv - ev) <= tol;
      } else {
        correct =
          candidate.toLowerCase() === spec.expected.trim().toLowerCase();
      }
      if (correct) earned += spec.points;
    }
    if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
      return { earned: earned === max ? max : 0, max };
    }
    return { earned, max };
  },
};

adapterRegistry.set("structured_form", structuredFormAdapter);

// ── Ordering adapter ──────────────────────────────────────────────────────

function isOrderingResponse(
  a: QuizAnswer | undefined,
): a is OrderingResponse {
  return (
    !!a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    "order" in (a as object) &&
    Array.isArray((a as OrderingResponse).order)
  );
}

const orderingAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as OrderingAnswerKey | undefined;
    const correctOrder = key?.correctOrder ?? [];
    const gradingMode = key?.gradingMode ?? "exact_position";
    const pointsPerItem = key?.pointsPerItem ?? 1;
    const n = correctOrder.length;
    if (n === 0) return { earned: 0, max: 0 };

    const response = isOrderingResponse(answer) ? answer.order : [];

    if (gradingMode === "all_or_nothing") {
      const exact =
        n === response.length &&
        correctOrder.every((id, i) => response[i] === id);
      const max = n * pointsPerItem;
      return { earned: exact ? max : 0, max };
    }

    if (gradingMode === "adjacent_pairs") {
      // n-1 consecutive pairs are possible.
      const max = Math.max(0, n - 1) * pointsPerItem;
      if (max === 0) return { earned: 0, max: 0 };
      let earned = 0;
      for (let i = 0; i < correctOrder.length - 1; i++) {
        const respIdx = response.indexOf(correctOrder[i]);
        if (
          respIdx !== -1 &&
          response[respIdx + 1] === correctOrder[i + 1]
        ) {
          earned += pointsPerItem;
        }
      }
      return { earned, max };
    }

    // exact_position (default)
    const max = n * pointsPerItem;
    let earned = 0;
    for (let i = 0; i < correctOrder.length; i++) {
      if (response[i] === correctOrder[i]) earned += pointsPerItem;
    }
    return { earned, max };
  },
};

adapterRegistry.set("ordering", orderingAdapter);

// ── Annotation & Selection adapter ───────────────────────────────────────────

function isAnnotationResponse(
  a: QuizAnswer | undefined,
): a is AnnotationResponse {
  return (
    !!a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    "selectedSpanIds" in (a as object) &&
    Array.isArray((a as AnnotationResponse).selectedSpanIds)
  );
}

const annotationSelectAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as AnnotationAnswerKey | undefined;
    const targetIds = new Set(key?.targetSpanIds ?? []);
    const n = targetIds.size;
    if (n === 0) return { earned: 0, max: 0 };

    const penalty = key?.falsePositivePenalty ?? 0;
    // Deduplicate to prevent score inflation via repeated span IDs.
    const rawSelected = isAnnotationResponse(answer)
      ? answer.selectedSpanIds
      : [];
    const selected = [...new Set(rawSelected)];

    const hits = Math.min(
      selected.filter((id) => targetIds.has(id)).length,
      n,
    );
    const fps = selected.filter((id) => !targetIds.has(id)).length;

    if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
      const exact = hits === n && fps === 0;
      return { earned: exact ? n : 0, max: n };
    }

    const earned = Math.max(0, Math.min(hits - fps * penalty, n));
    return { earned, max: n };
  },
};

adapterRegistry.set("annotation_select", annotationSelectAdapter);

// ── Stateful Lab adapter ──────────────────────────────────────────────────────

function isStatefulLabResponse(
  a: QuizAnswer | undefined,
): a is StatefulLabResponse {
  return (
    !!a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    "state" in (a as object) &&
    typeof (a as StatefulLabResponse).state === "object" &&
    !Array.isArray((a as StatefulLabResponse).state)
  );
}

function passesAssertion(
  assertion: Assertion,
  state: Record<string, unknown>,
): boolean {
  const raw = state[assertion.slotId];
  const actual = raw == null ? "" : String(raw);
  const expected = assertion.expected;
  switch (assertion.operator) {
    case "eq":
      return actual === expected;
    case "not_eq":
      return actual !== expected;
    case "contains":
      return actual.includes(expected);
    case "regex": {
      try {
        return new RegExp(expected).test(actual);
      } catch {
        return false;
      }
    }
    default:
      return false;
  }
}

const statefulLabAdapter: GraderAdapter = {
  grade(q, answer) {
    const key = q.answerKey as StatefulLabAnswerKey | undefined;
    const assertions = key?.assertions ?? [];
    const max = assertions.reduce((sum, a) => sum + (a.points ?? 1), 0);
    if (max <= 0) return { earned: 0, max: 0 };

    const state = isStatefulLabResponse(answer) ? answer.state : {};

    if ((key?.partialCredit ?? "proportional") === "all_or_nothing") {
      const allPass = assertions.every((a) => passesAssertion(a, state));
      return { earned: allPass ? max : 0, max };
    }

    const earned = assertions.reduce(
      (sum, a) => sum + (passesAssertion(a, state) ? (a.points ?? 1) : 0),
      0,
    );
    return { earned: Math.max(0, Math.min(earned, max)), max };
  },
};

adapterRegistry.set("stateful_lab", statefulLabAdapter);

// ── Main grading function ─────────────────────────────────────────────────

/**
 * Auto-grade an attempt. Dispatches per item type via the adapter registry.
 * MCQ compares the selected option index against the stored `correctIndex`
 * (1 point each). Simulation types look up their registered adapter; unknown
 * types fall through to a zero-score stub so legacy data never throws.
 * Score is round(total earned / total available * 100). Also returns a
 * per-item breakdown plus the distinct skills the candidate got fully right
 * (strong) and not (weak).
 */
export function gradeQuiz(
  questions: QuizQuestion[],
  answers: QuizAnswer[],
): GradedQuiz {
  const breakdown: QuizBreakdownEntry[] = questions.map((q, i) => {
    const answer = answers[i];
    const type = q.itemType ?? "mcq";

    if (type !== "mcq") {
      const adapter = adapterRegistry.get(type);
      if (adapter) {
        const { earned, max } = adapter.grade(q, answer);
        return {
          question: q.question,
          skill: q.skill,
          itemType: type,
          earned,
          max,
          correct: max > 0 && earned === max,
        };
      }
      // Unknown simulation type: zero points (graceful degradation; avoids
      // breaking existing attempts if an adapter is not yet registered).
      return {
        question: q.question,
        skill: q.skill,
        itemType: type,
        earned: 0,
        max: 0,
        correct: false,
      };
    }

    const selectedIndex = typeof answer === "number" ? answer : null;
    const correct =
      q.correctIndex != null && selectedIndex === q.correctIndex;
    return {
      question: q.question,
      skill: q.skill,
      itemType: "mcq",
      earned: correct ? 1 : 0,
      max: 1,
      correct,
      options: q.options,
      correctIndex: q.correctIndex,
      selectedIndex,
    };
  });

  const total = questions.length;
  const correctCount = breakdown.filter((b) => b.correct).length;
  const earnedTotal = breakdown.reduce((s, b) => s + b.earned, 0);
  const maxTotal = breakdown.reduce((s, b) => s + b.max, 0);
  const score = maxTotal > 0 ? Math.round((earnedTotal / maxTotal) * 100) : 0;
  const strongSkills = dedupe(
    breakdown.filter((b) => b.correct).map((b) => b.skill),
  );
  const weakSkills = dedupe(
    breakdown.filter((b) => !b.correct).map((b) => b.skill),
  );
  return { score, correctCount, total, breakdown, strongSkills, weakSkills };
}

function dedupe(arr: string[]): string[] {
  return Array.from(new Set(arr.filter((s) => s && s.length > 0)));
}

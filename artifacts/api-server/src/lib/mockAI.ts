import type { ParsedResumeData, QuizQuestion } from "@workspace/db";
import {
  buildWorkflowDraft,
  type GeneratedWorkflowDraft,
  type WorkflowAgentSummary,
} from "./workflowDraft";

const FIRST_PARAGRAPHS = [
  "We are seeking an exceptional",
  "Join our growing team as a",
  "Our company is hiring an experienced",
];

export function generateJobDescription(input: {
  title: string;
  seniority?: string | null;
  skills: string[];
}): string {
  const lead = FIRST_PARAGRAPHS[input.title.length % FIRST_PARAGRAPHS.length];
  const seniority = input.seniority ?? "mid-level";
  const skillsLine = input.skills.length
    ? input.skills.join(", ")
    : "modern engineering practices";
  return `${lead} ${seniority} ${input.title} to help shape the future of our product organization.

About the role
You will collaborate closely with cross-functional partners across product, design, and engineering. Your work will directly impact roadmaps, customer outcomes, and the technical foundation we are building for the next decade.

What you will do
- Lead the design, implementation, and delivery of high-impact initiatives end to end
- Partner with senior stakeholders to translate ambiguous problems into shipped solutions
- Mentor teammates, raise the engineering bar, and contribute to a culture of craftsmanship
- Own quality, observability, and operational excellence in everything you ship

What we are looking for
- Strong, demonstrable experience as a ${input.title}
- Hands-on expertise in ${skillsLine}
- A bias for action, clear written communication, and a track record of taking ideas from zero to one
- The ability to navigate ambiguity and bring others along with you

Why you'll love it here
- A talented, mission-driven team that genuinely enjoys working together
- Generous compensation, equity, and benefits
- Remote-friendly with quarterly in-person offsites
- Real ownership of the problems you choose to solve`;
}

const SKILL_BANK = [
  "JavaScript",
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Go",
  "Rust",
  "Kubernetes",
  "AWS",
  "GCP",
  "Terraform",
  "PostgreSQL",
  "Redis",
  "GraphQL",
  "REST APIs",
  "System Design",
  "Distributed Systems",
  "CI/CD",
  "Docker",
  "Microservices",
  "Next.js",
  "Vue",
  "Tailwind CSS",
  "Figma",
  "Product Strategy",
  "Agile",
  "Scrum",
  "OKRs",
  "Data Modeling",
  "Machine Learning",
];

export function parseResume(input: {
  resumeText?: string | null;
  currentTitle?: string | null;
  currentCompany?: string | null;
}): ParsedResumeData {
  const text = (input.resumeText ?? "").toLowerCase();
  const detected = SKILL_BANK.filter((s) => text.includes(s.toLowerCase()));
  const fallback = SKILL_BANK.slice(0, 6);
  const skills = detected.length >= 3 ? detected : fallback;
  const yoe = Math.min(15, Math.max(2, Math.round(text.length / 400) || 5));
  const currentYear = new Date().getFullYear();
  return {
    skills,
    yearsOfExperience: yoe,
    education: [
      {
        degree: "B.Tech, Computer Science",
        institution: "Indian Institute of Technology",
        year: currentYear - yoe - 4,
      },
    ],
    workHistory: [
      {
        title: input.currentTitle ?? "Software Engineer",
        company: input.currentCompany ?? "Confidential",
        startYear: currentYear - Math.min(yoe, 4),
        endYear: null,
      },
      {
        title: "Software Engineer",
        company: "Acme Corp",
        startYear: currentYear - yoe,
        endYear: currentYear - Math.min(yoe, 4),
      },
    ],
  };
}

export function computeMatchScore(
  candidateSkills: string[],
  jobSkills: string[],
  candidateYoe: number,
  jobMinYoe: number,
): number {
  if (jobSkills.length === 0) return 70;
  const candSet = new Set(candidateSkills.map((s) => s.toLowerCase()));
  const matched = jobSkills.filter((s) => candSet.has(s.toLowerCase())).length;
  const skillScore = Math.round((matched / jobSkills.length) * 80);
  const yoeBonus = candidateYoe >= jobMinYoe ? 20 : Math.max(0, 20 - (jobMinYoe - candidateYoe) * 5);
  return Math.min(100, Math.max(15, skillScore + yoeBonus));
}

const SUMMARY_TEMPLATES = [
  "Strong technical screen. Candidate demonstrated solid fundamentals and asked thoughtful questions about the team.",
  "Excellent culture fit. Candidate is motivated by impact and has experience scaling teams from 5 to 30+ engineers.",
  "Promising profile but compensation expectations are above the band. Worth a follow-up with the hiring manager.",
  "Candidate is exploring multiple offers. Decision expected within 10 days. Recommend fast-tracking the loop.",
];

const KEY_POINTS = [
  ["Deep experience with the target stack", "Open to relocation", "Available in 4 weeks"],
  ["Looking for staff-level scope", "Strong systems thinking", "Comp expectations on the higher end"],
  ["Recently led a 0→1 product launch", "Direct experience in our domain", "Excited about the mission"],
  ["Has competing offer from a FAANG", "Prefers remote-first", "Wants visibility into roadmap"],
];

// ─────────────────────────────────────────────────────────────────────
// Assessments (Phase 2). Deterministic fallbacks used when no AI credential
// is configured, mirroring the live AI generators in aiClient.ts.
// ─────────────────────────────────────────────────────────────────────

const QUIZ_TEMPLATES: Array<{
  q: (skill: string) => string;
  correct: (skill: string) => string;
  distractors: string[];
}> = [
  {
    q: (s) => `Which statement best describes a strong practice when working with ${s}?`,
    correct: (s) => `Apply ${s} with clear, well-tested, maintainable patterns`,
    distractors: [
      "Avoid documentation to move faster",
      "Skip code review whenever possible",
      "Hard-code configuration values everywhere",
    ],
  },
  {
    q: (s) => `When debugging an issue involving ${s}, what is the best first step?`,
    correct: () => "Reproduce the problem and isolate its root cause",
    distractors: [
      "Rewrite the whole module from scratch",
      "Disable error logging to reduce noise",
      "Push directly to production to test",
    ],
  },
  {
    q: (s) => `What most improves long-term quality in a ${s} codebase?`,
    correct: () => "Automated tests and consistent conventions",
    distractors: [
      "Removing all comments and types",
      "Deploying without any review",
      "Duplicating logic across files",
    ],
  },
  {
    q: (s) => `Which approach scales best when a ${s} workload grows?`,
    correct: () => "Measure first, then optimize the proven bottleneck",
    distractors: [
      "Add servers blindly without metrics",
      "Cache everything indefinitely",
      "Ignore performance until users complain",
    ],
  },
];

function pseudoShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateQuizQuestions}.
 * Builds `count` multiple-choice questions seeded from the provided skills so the
 * candidate always gets a gradeable quiz even without an AI credential.
 */
export function generateQuizQuestions(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["problem solving", "communication", "attention to detail"];
  const questions: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const tpl = QUIZ_TEMPLATES[i % QUIZ_TEMPLATES.length];
    const correct = tpl.correct(skill);
    const options = pseudoShuffle([correct, ...tpl.distractors], i + skill.length);
    questions.push({
      question: tpl.q(skill),
      options,
      correctIndex: options.indexOf(correct),
      skill,
    });
  }
  return questions;
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateMatchingItems}.
 * Builds `count` "matching" simulation items seeded from the provided skills so a
 * candidate always gets a gradeable simulation even without an AI credential.
 * Each item asks the candidate to pair four terms with their correct category.
 */
export function generateMatchingItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["problem solving", "communication", "attention to detail"];
  const categories = ["Foundational", "Intermediate", "Advanced", "Expert"];
  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    // Four left terms, each correctly paired to one of four right categories.
    const left = categories.map((_c, k) => ({
      id: `l${k + 1}`,
      label: `${skill} concept ${i * 4 + k + 1}`,
    }));
    const right = categories.map((c, k) => ({ id: `r${k + 1}`, label: `${c} level` }));
    const pairs = left.map((l, k) => ({ leftId: l.id, rightId: right[k].id }));
    items.push({
      itemType: "matching",
      question: `Match each ${skill} concept to its proficiency level`,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        prompt: `Match each ${skill} concept to its proficiency level`,
        left,
        // Present the right column shuffled so the answer isn't positional.
        right: pseudoShuffle(right, i + skill.length),
        ui: { shuffleLeft: false, shuffleRight: true },
      },
      answerKey: { pairs, partialCredit: "proportional" },
      gradingConfig: {},
    });
  }
  return items;
}

/**
 * Deterministic, no-AI fallback for the assessment summary. Grounded in the real
 * quiz score and per-skill breakdown plus the number of video responses.
 */
export function summarizeAssessment(input: {
  quizEnabled: boolean;
  quizScore: number | null;
  strongSkills: string[];
  weakSkills: string[];
  videoCount: number;
  passScore: number;
  videoEvaluations?: Array<{ score: number | null; transcript: string | null }>;
}): string {
  const parts: string[] = [];
  if (input.quizEnabled && input.quizScore != null) {
    const verdict =
      input.quizScore >= input.passScore
        ? `meets the ${input.passScore}% qualifying bar`
        : `is below the ${input.passScore}% qualifying bar`;
    parts.push(`Scored ${input.quizScore}% on the auto-graded quiz, which ${verdict}.`);
    if (input.strongSkills.length > 0) {
      parts.push(`Strongest areas: ${input.strongSkills.slice(0, 4).join(", ")}.`);
    }
    if (input.weakSkills.length > 0) {
      parts.push(`Needs review: ${input.weakSkills.slice(0, 4).join(", ")}.`);
    }
  }
  const evals = input.videoEvaluations ?? [];
  const scored = evals.filter((e) => typeof e.score === "number") as Array<{
    score: number;
  }>;
  if (scored.length > 0) {
    const avg =
      scored.reduce((sum, e) => sum + e.score, 0) / scored.length;
    parts.push(
      `Video answers averaged ${avg.toFixed(1)}/5 across ${scored.length} AI-evaluated ${scored.length === 1 ? "response" : "responses"}.`,
    );
  } else if (input.videoCount > 0) {
    parts.push(
      `Recorded ${input.videoCount} video ${input.videoCount === 1 ? "response" : "responses"} available for reviewer playback.`,
    );
  }
  return parts.join(" ") || "Assessment completed.";
}

const TABLE_CONSTRUCTION_SCENARIOS = [
  {
    topic: "Accrued Salaries",
    prompt: "Record the journal entry for accrued salaries of $15,000 at month-end.",
    rows: [
      { cells: { account: "Salaries Expense", debit: "15000", credit: "" } },
      { cells: { account: "Salaries Payable", debit: "", credit: "15000" } },
    ],
  },
  {
    topic: "Prepaid Insurance",
    prompt: "Record the adjusting entry for $2,400 prepaid insurance (1 month used of 12).",
    rows: [
      { cells: { account: "Insurance Expense", debit: "200", credit: "" } },
      { cells: { account: "Prepaid Insurance", debit: "", credit: "200" } },
    ],
  },
  {
    topic: "Depreciation Expense",
    prompt: "Record straight-line depreciation of $5,000 on equipment for the period.",
    rows: [
      { cells: { account: "Depreciation Expense", debit: "5000", credit: "" } },
      { cells: { account: "Accumulated Depreciation", debit: "", credit: "5000" } },
    ],
  },
  {
    topic: "Unearned Revenue",
    prompt: "Record the earned portion of $3,000 unearned revenue for services delivered.",
    rows: [
      { cells: { account: "Unearned Revenue", debit: "3000", credit: "" } },
      { cells: { account: "Service Revenue", debit: "", credit: "3000" } },
    ],
  },
  {
    topic: "Interest Receivable",
    prompt: "Record accrued interest receivable of $800 on a note receivable at month-end.",
    rows: [
      { cells: { account: "Interest Receivable", debit: "800", credit: "" } },
      { cells: { account: "Interest Revenue", debit: "", credit: "800" } },
    ],
  },
];

const TABLE_CONSTRUCTION_COLUMNS = [
  { id: "account", label: "Account", inputType: "text" as const },
  { id: "debit", label: "Debit ($)", inputType: "number" as const },
  { id: "credit", label: "Credit ($)", inputType: "number" as const },
];

/**
 * Deterministic, no-AI fallback for aiGenerateTableConstructionItems.
 * Returns journal-entry table construction exercises seeded from the
 * provided skills so a candidate always gets a gradeable exercise even
 * without an AI credential.
 */
export function generateTableConstructionItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["accounting", "financial reporting"];

  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const scenario = TABLE_CONSTRUCTION_SCENARIOS[i % TABLE_CONSTRUCTION_SCENARIOS.length];
    items.push({
      itemType: "table_construction",
      question: scenario.prompt,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        version: 1,
        type: "table_construction",
        prompt: scenario.prompt,
        columns: TABLE_CONSTRUCTION_COLUMNS,
        contextRows: [],
        validationRules: [
          { type: "sum_equal", colIds: ["debit", "credit"], expected: 0 },
        ],
      },
      answerKey: {
        expectedRows: scenario.rows,
        orderMatters: false,
        partialCredit: "proportional",
        validationRules: [],
      },
      gradingConfig: {},
    });
  }
  return items;
}

// ── Structured Form mock data ─────────────────────────────────────────────

const STRUCTURED_FORM_SCENARIOS = [
  {
    topic: "Federal Income Tax",
    prompt:
      "Calculate the federal income tax liability for the taxpayer shown below. Enter the Tax Due amount.",
    fields: [
      {
        id: "gross_income",
        label: "Gross Income ($)",
        inputType: "number" as const,
        prefillValue: "80000",
        prefix: "$",
      },
      {
        id: "deductions",
        label: "Standard Deduction ($)",
        inputType: "number" as const,
        prefillValue: "13850",
        prefix: "$",
      },
      {
        id: "taxable_income",
        label: "Taxable Income ($)",
        inputType: "number" as const,
        formula: "{gross_income} - {deductions}",
        prefix: "$",
      },
      {
        id: "rate",
        label: "Tax Rate (%)",
        inputType: "number" as const,
        prefillValue: "22",
        suffix: "%",
      },
      {
        id: "tax_due",
        label: "Tax Due ($)",
        inputType: "number" as const,
        inputSlotId: "tax_due",
        prefix: "$",
      },
    ],
    // taxable = 80000 - 13850 = 66150; tax = 66150 * 0.22 = 14553
    slots: {
      tax_due: {
        expected: "14553",
        points: 2,
        tolerance: 1,
        comparator: "numeric" as const,
      },
    },
  },
  {
    topic: "Net Income Calculation",
    prompt:
      "Complete the income statement below. Calculate and enter the Net Income.",
    fields: [
      {
        id: "revenue",
        label: "Revenue ($)",
        inputType: "number" as const,
        prefillValue: "250000",
        prefix: "$",
      },
      {
        id: "cogs",
        label: "Cost of Goods Sold ($)",
        inputType: "number" as const,
        prefillValue: "130000",
        prefix: "$",
      },
      {
        id: "gross_profit",
        label: "Gross Profit ($)",
        inputType: "number" as const,
        formula: "{revenue} - {cogs}",
        prefix: "$",
      },
      {
        id: "expenses",
        label: "Operating Expenses ($)",
        inputType: "number" as const,
        prefillValue: "45000",
        prefix: "$",
      },
      {
        id: "net_income",
        label: "Net Income ($)",
        inputType: "number" as const,
        inputSlotId: "net_income",
        prefix: "$",
      },
    ],
    // net = 250000 - 130000 - 45000 = 75000
    slots: {
      net_income: {
        expected: "75000",
        points: 2,
        tolerance: 1,
        comparator: "numeric" as const,
      },
    },
  },
  {
    topic: "Sales Tax Calculation",
    prompt:
      "Calculate the total amount due including applicable sales tax for the invoice below.",
    fields: [
      {
        id: "subtotal",
        label: "Subtotal ($)",
        inputType: "number" as const,
        prefillValue: "1200",
        prefix: "$",
      },
      {
        id: "tax_rate",
        label: "Sales Tax Rate (%)",
        inputType: "number" as const,
        prefillValue: "8.5",
        suffix: "%",
      },
      {
        id: "tax_amount",
        label: "Tax Amount ($)",
        inputType: "number" as const,
        formula: "{subtotal} * {tax_rate} / 100",
        prefix: "$",
      },
      {
        id: "total",
        label: "Total Due ($)",
        inputType: "number" as const,
        inputSlotId: "total",
        prefix: "$",
      },
    ],
    // total = 1200 + 1200 * 0.085 = 1302
    slots: {
      total: {
        expected: "1302",
        points: 2,
        tolerance: 1,
        comparator: "numeric" as const,
      },
    },
  },
];

/**
 * Deterministic, no-AI fallback for aiGenerateStructuredFormItems.
 * Returns structured-form calculation exercises seeded from the provided skills
 * so a candidate always gets a gradeable form even without an AI credential.
 */
export function generateStructuredFormItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["accounting", "finance", "tax preparation"];

  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const scenario =
      STRUCTURED_FORM_SCENARIOS[i % STRUCTURED_FORM_SCENARIOS.length];
    items.push({
      itemType: "structured_form",
      question: scenario.prompt,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        version: 1,
        type: "structured_form",
        prompt: scenario.prompt,
        fields: scenario.fields,
      },
      answerKey: {
        slots: scenario.slots,
        partialCredit: "proportional",
      },
      gradingConfig: {},
    });
  }
  return items;
}

// ── Ordering scenarios ────────────────────────────────────────────────────

const ORDERING_SCENARIOS: Array<{
  prompt: string;
  items: Array<{ id: string; label: string }>;
  correctOrder: string[];
}> = [
  {
    prompt:
      "Arrange the following steps of a month-end close in the correct order.",
    items: [
      { id: "s1", label: "Post journal entries" },
      { id: "s2", label: "Reconcile subsidiary ledgers to the general ledger" },
      { id: "s3", label: "Adjust prepaid expenses and accruals" },
      { id: "s4", label: "Prepare trial balance" },
      { id: "s5", label: "Issue financial statements" },
    ],
    correctOrder: ["s1", "s2", "s3", "s4", "s5"],
  },
  {
    prompt:
      "Arrange the following audit procedures in the correct sequence.",
    items: [
      { id: "a1", label: "Engagement acceptance and planning" },
      { id: "a2", label: "Risk assessment and internal control evaluation" },
      { id: "a3", label: "Substantive testing of account balances" },
      { id: "a4", label: "Forming the audit opinion" },
      { id: "a5", label: "Issuing the audit report" },
    ],
    correctOrder: ["a1", "a2", "a3", "a4", "a5"],
  },
  {
    prompt:
      "Arrange the steps to reconcile a bank statement in the correct order.",
    items: [
      { id: "b1", label: "Obtain the bank statement and book cash balance" },
      { id: "b2", label: "Identify outstanding cheques and deposits in transit" },
      { id: "b3", label: "Adjust the bank balance for outstanding items" },
      { id: "b4", label: "Adjust the book balance for errors and bank charges" },
      { id: "b5", label: "Confirm adjusted balances agree and prepare journal entries" },
    ],
    correctOrder: ["b1", "b2", "b3", "b4", "b5"],
  },
  {
    prompt:
      "Arrange the following phases of the accounts payable cycle in order.",
    items: [
      { id: "p1", label: "Purchase requisition issued" },
      { id: "p2", label: "Purchase order sent to vendor" },
      { id: "p3", label: "Goods or services received and inspected" },
      { id: "p4", label: "Vendor invoice matched and approved" },
      { id: "p5", label: "Payment processed and remittance advice sent" },
    ],
    correctOrder: ["p1", "p2", "p3", "p4", "p5"],
  },
  {
    prompt:
      "Place the following steps of preparing an individual income tax return in the correct order.",
    items: [
      { id: "t1", label: "Gather income documents (W-2s, 1099s)" },
      { id: "t2", label: "Determine filing status and exemptions" },
      { id: "t3", label: "Calculate gross income and adjustments" },
      { id: "t4", label: "Determine deductions and taxable income" },
      { id: "t5", label: "Calculate tax liability and apply credits" },
    ],
    correctOrder: ["t1", "t2", "t3", "t4", "t5"],
  },
];

/**
 * Deterministic, no-AI fallback for aiGenerateOrderingItems.
 * Returns ordering exercises seeded from the provided skills so a candidate
 * always gets a gradeable sequencing task even without an AI credential.
 */
export function generateOrderingItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["accounting", "audit", "tax preparation"];

  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const scenario =
      ORDERING_SCENARIOS[i % ORDERING_SCENARIOS.length];
    items.push({
      itemType: "ordering",
      question: scenario.prompt,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        version: 1,
        type: "ordering",
        prompt: scenario.prompt,
        items: scenario.items,
      },
      answerKey: {
        correctOrder: scenario.correctOrder,
        gradingMode: "exact_position",
        pointsPerItem: 1,
      },
      gradingConfig: {},
    });
  }
  return items;
}

// ── Annotation & Selection mock data ─────────────────────────────────────────

type AnnotationScenario = {
  prompt: string;
  documentText: string;
  spans: Array<{ id: string; start: number; end: number; label?: string }>;
  targetSpanIds: string[];
};

const ANNOTATION_SCENARIOS: AnnotationScenario[] = [
  {
    prompt:
      "Identify all spans that contain an accounting error in the following memo.",
    documentText:
      "The inventory balance of $45,000 was debited to the Accounts Payable account. " +
      "Depreciation of $3,200 was recorded as a credit to Accumulated Depreciation and a " +
      "debit to Depreciation Expense. The prepaid insurance of $1,800 was expensed in full " +
      "during the period without adjustment for the unexpired portion.",
    spans: [
      { id: "sp1", start: 26, end: 88, label: "Span A" },
      { id: "sp2", start: 90, end: 193, label: "Span B" },
      { id: "sp3", start: 195, end: 301, label: "Span C" },
    ],
    targetSpanIds: ["sp1", "sp3"],
  },
  {
    prompt:
      "Select the clause(s) in this audit report extract that do not comply with ISA 700 requirements.",
    documentText:
      "We have audited the financial statements of ABC Ltd as at 31 December. " +
      "Our responsibility is to express an opinion based on our audit. " +
      "We conducted the audit in accordance with generally accepted principles. " +
      "In our opinion, the financial statements present a true and fair view.",
    spans: [
      { id: "c1", start: 0, end: 72, label: "Clause 1" },
      { id: "c2", start: 73, end: 135, label: "Clause 2" },
      { id: "c3", start: 136, end: 213, label: "Clause 3" },
      { id: "c4", start: 214, end: 288, label: "Clause 4" },
    ],
    targetSpanIds: ["c3"],
  },
  {
    prompt:
      "Identify the tax return items below that have been incorrectly classified.",
    documentText:
      "Employment income: $82,000. " +
      "Capital gain on shares held 8 months: $5,400 (reported as long-term). " +
      "Rental income net of expenses: $12,300 (reported on Schedule C). " +
      "Qualified dividend income: $1,200 (taxed at ordinary rates).",
    spans: [
      { id: "t1", start: 0, end: 26, label: "Item 1" },
      { id: "t2", start: 28, end: 98, label: "Item 2" },
      { id: "t3", start: 100, end: 163, label: "Item 3" },
      { id: "t4", start: 165, end: 222, label: "Item 4" },
    ],
    targetSpanIds: ["t2", "t3", "t4"],
  },
  {
    prompt:
      "Select every transaction entry below that violates the matching principle.",
    documentText:
      "Salaries payable of $9,500 were recorded as an expense when paid in January for December work. " +
      "Revenue of $14,000 was recognised when cash was received in advance before delivery. " +
      "Equipment costing $30,000 was expensed in full in the year of purchase rather than capitalised. " +
      "Bad debt expense of $800 was recorded in the same period as the related revenue.",
    spans: [
      { id: "e1", start: 0, end: 95, label: "Entry 1" },
      { id: "e2", start: 97, end: 183, label: "Entry 2" },
      { id: "e3", start: 185, end: 281, label: "Entry 3" },
      { id: "e4", start: 283, end: 363, label: "Entry 4" },
    ],
    targetSpanIds: ["e1", "e2", "e3"],
  },
  {
    prompt:
      "Identify all provisions in this contract clause that expose the business to unlimited liability.",
    documentText:
      "The supplier shall not be liable for indirect or consequential damages. " +
      "The client agrees to indemnify the supplier for any and all losses arising from use of the service. " +
      "Liability is capped at the contract value for direct damages only. " +
      "Either party may terminate with 30 days written notice.",
    spans: [
      { id: "p1", start: 0, end: 71, label: "Provision 1" },
      { id: "p2", start: 73, end: 174, label: "Provision 2" },
      { id: "p3", start: 176, end: 243, label: "Provision 3" },
      { id: "p4", start: 245, end: 299, label: "Provision 4" },
    ],
    targetSpanIds: ["p2"],
  },
];

/**
 * Deterministic, no-AI fallback for aiGenerateAnnotationSelectItems.
 * Returns annotation exercises seeded from the provided skills so a candidate
 * always gets a gradeable spot-the-error task even without an AI credential.
 */
export function generateAnnotationSelectItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["accounting", "audit", "tax compliance"];

  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const scenario = ANNOTATION_SCENARIOS[i % ANNOTATION_SCENARIOS.length];
    items.push({
      itemType: "annotation_select",
      question: scenario.prompt,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        version: 1,
        type: "annotation_select",
        prompt: scenario.prompt,
        documentText: scenario.documentText,
        spans: scenario.spans,
        explanationRequired: false,
      },
      answerKey: {
        targetSpanIds: scenario.targetSpanIds,
        falsePositivePenalty: 0,
        partialCredit: "proportional",
      },
      gradingConfig: {},
    });
  }
  return items;
}

const STATEFUL_LAB_SCENARIOS: Array<{
  labType: "config_panel" | "code_fix" | "cli_steps";
  prompt: string;
  schema: Array<{
    id: string;
    label: string;
    fieldType: "text" | "number" | "boolean" | "select" | "code" | "cli";
    options?: string[];
    editable: boolean;
    prefillValue?: string;
  }>;
  initialState: Record<string, unknown>;
  assertions: Array<{ id: string; slotId: string; operator: "eq" | "contains" | "regex" | "not_eq"; expected: string; points: number }>;
  partialCredit: "proportional" | "all_or_nothing";
}> = [
  {
    labType: "config_panel",
    prompt:
      "A web server is failing to serve HTTPS traffic. Review the firewall configuration below and fix it so HTTPS (port 443) is allowed from any source.",
    schema: [
      { id: "rule_ssh", label: "SSH (port 22)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "allow" },
      { id: "rule_http", label: "HTTP (port 80)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "allow" },
      { id: "rule_https", label: "HTTPS (port 443)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "deny" },
      { id: "rule_ftp", label: "FTP (port 21)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "deny" },
    ],
    initialState: { rule_ssh: "allow", rule_http: "allow", rule_https: "deny", rule_ftp: "deny" },
    assertions: [
      { id: "a1", slotId: "rule_https", operator: "eq", expected: "allow", points: 2 },
    ],
    partialCredit: "proportional",
  },
  {
    labType: "code_fix",
    prompt:
      "The Python function below is supposed to return the sum of all even numbers in a list, but it has a bug. Fix the code so it produces the correct result.",
    schema: [
      {
        id: "code",
        label: "Python function",
        fieldType: "code",
        editable: true,
        prefillValue:
          "def sum_evens(numbers):\n    total = 0\n    for n in numbers:\n        if n % 2 != 0:  # Bug: should be == 0\n            total += n\n    return total",
      },
    ],
    initialState: {
      code: "def sum_evens(numbers):\n    total = 0\n    for n in numbers:\n        if n % 2 != 0:  # Bug: should be == 0\n            total += n\n    return total",
    },
    assertions: [
      { id: "a1", slotId: "code", operator: "contains", expected: "% 2 == 0", points: 2 },
      { id: "a2", slotId: "code", operator: "not_eq", expected: "if n % 2 != 0:", points: 1 },
    ],
    partialCredit: "proportional",
  },
  {
    labType: "cli_steps",
    prompt:
      "A new user 'alice' needs to be created on a Linux server and added to the 'sudo' group. Enter the two CLI commands required, one per field, in the correct order.",
    schema: [
      { id: "cmd1", label: "Command 1 — create user", fieldType: "cli", editable: true, prefillValue: "" },
      { id: "cmd2", label: "Command 2 — add to sudo group", fieldType: "cli", editable: true, prefillValue: "" },
    ],
    initialState: { cmd1: "", cmd2: "" },
    assertions: [
      { id: "a1", slotId: "cmd1", operator: "contains", expected: "useradd", points: 1 },
      { id: "a2", slotId: "cmd1", operator: "contains", expected: "alice", points: 1 },
      { id: "a3", slotId: "cmd2", operator: "contains", expected: "sudo", points: 1 },
      { id: "a4", slotId: "cmd2", operator: "contains", expected: "alice", points: 1 },
    ],
    partialCredit: "proportional",
  },
  {
    labType: "config_panel",
    prompt:
      "A database server needs to allow connections only on the PostgreSQL default port (5432) from the application subnet. Update the network access configuration accordingly.",
    schema: [
      { id: "port_5432", label: "Port 5432 (PostgreSQL)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "deny" },
      { id: "port_3306", label: "Port 3306 (MySQL)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "deny" },
      { id: "port_22", label: "Port 22 (SSH)", fieldType: "select", options: ["allow", "deny"], editable: true, prefillValue: "allow" },
      { id: "source_subnet", label: "Allowed source", fieldType: "text", editable: true, prefillValue: "0.0.0.0/0" },
    ],
    initialState: { port_5432: "deny", port_3306: "deny", port_22: "allow", source_subnet: "0.0.0.0/0" },
    assertions: [
      { id: "a1", slotId: "port_5432", operator: "eq", expected: "allow", points: 2 },
      { id: "a2", slotId: "port_3306", operator: "eq", expected: "deny", points: 1 },
      { id: "a3", slotId: "source_subnet", operator: "regex", expected: "^10\\.", points: 1 },
    ],
    partialCredit: "proportional",
  },
  {
    labType: "code_fix",
    prompt:
      "The JavaScript function below is supposed to return the largest number in an array, but it crashes when the array is empty. Fix it so it returns null for an empty array.",
    schema: [
      {
        id: "code",
        label: "JavaScript function",
        fieldType: "code",
        editable: true,
        prefillValue:
          "function findMax(arr) {\n  // Bug: no check for empty array\n  return arr.reduce((max, n) => n > max ? n : max);\n}",
      },
    ],
    initialState: {
      code: "function findMax(arr) {\n  // Bug: no check for empty array\n  return arr.reduce((max, n) => n > max ? n : max);\n}",
    },
    assertions: [
      { id: "a1", slotId: "code", operator: "contains", expected: "length === 0", points: 2 },
      { id: "a2", slotId: "code", operator: "contains", expected: "null", points: 1 },
    ],
    partialCredit: "proportional",
  },
];

/**
 * Deterministic, no-AI fallback for aiGenerateStatefulLabItems.
 * Returns interactive lab exercises seeded from the provided skills so a
 * candidate always gets a gradeable config/code/cli task even without AI.
 */
export function generateStatefulLabItems(input: {
  skills: string[];
  industry?: string | null;
  additionalContext?: string | null;
  count: number;
  difficulty?: "easy" | "medium" | "hard" | null;
}): QuizQuestion[] {
  const count = Math.max(1, Math.min(20, input.count));
  const pool =
    input.skills.length > 0
      ? input.skills
      : ["Linux administration", "networking", "Python"];

  const items: QuizQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const skill = pool[i % pool.length];
    const scenario = STATEFUL_LAB_SCENARIOS[i % STATEFUL_LAB_SCENARIOS.length];
    items.push({
      itemType: "stateful_lab",
      question: scenario.prompt,
      options: [],
      correctIndex: null,
      skill,
      payload: {
        version: 1,
        type: "stateful_lab",
        prompt: scenario.prompt,
        labType: scenario.labType,
        initialState: { ...scenario.initialState },
        schema: scenario.schema,
      },
      answerKey: {
        assertions: scenario.assertions,
        partialCredit: scenario.partialCredit,
      },
      gradingConfig: {},
    });
  }
  return items;
}

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiEvaluateVideoResponses}.
 * Scores each answer 0-5 from transcript content (length + lexical variety) so
 * that recorded answers always carry a reviewer-facing signal even without an AI
 * credential. Answers with no transcript score 0.
 */
export function evaluateVideoResponses(input: {
  responses: Array<{ questionIndex: number; question: string; transcript: string | null }>;
}): Array<{ questionIndex: number; score: number; comment: string }> {
  return input.responses.map((r) => {
    const transcript = (r.transcript ?? "").trim();
    if (transcript.length === 0) {
      return {
        questionIndex: r.questionIndex,
        score: 0,
        comment: "No transcript available; review the recording manually.",
      };
    }
    const words = transcript.split(/\s+/).filter(Boolean);
    const unique = new Set(words.map((w) => w.toLowerCase())).size;
    // Reward longer, more varied answers, capped at 5.
    const lengthScore = Math.min(3, Math.floor(words.length / 25));
    const varietyScore = Math.min(2, Math.floor(unique / 20));
    const score = Math.max(1, Math.min(5, lengthScore + varietyScore));
    const comment =
      score >= 4
        ? "Detailed, substantive spoken answer."
        : score >= 2
          ? "Adequate spoken answer; some depth."
          : "Brief spoken answer; limited detail.";
    return { questionIndex: r.questionIndex, score, comment };
  });
}

/**
 * Deterministic, no-AI fallback for
 * {@link import("./aiClient").aiSummarizeMarketplaceProfile}. Builds an
 * anonymized teaser headline (no PII) and a staff-facing summary purely from the
 * curated offshore-profile facts, so every pooled candidate always carries a
 * blurb even without an AI credential.
 */
export function summarizeMarketplaceProfile(input: {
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
}): { headline: string; summary: string } {
  const role = input.roleTitle.trim() || "Offshore professional";
  const sen = input.seniority.trim();
  const topSkills = input.skills.filter(Boolean).slice(0, 4);
  const yoe = input.yearsExperience;

  const headlineBits = [
    [sen, role].filter(Boolean).join(" "),
    yoe > 0 ? `${yoe} yr${yoe === 1 ? "" : "s"}` : "",
    input.workingHoursOverlap.trim(),
  ].filter(Boolean);
  const headline = headlineBits.join(" • ") || role;

  const parts: string[] = [];
  const lead = [sen, role].filter(Boolean).join(" ") || role;
  parts.push(
    `${lead}${yoe > 0 ? ` with ${yoe} year${yoe === 1 ? "" : "s"} of experience` : ""}${input.industry.trim() ? ` in ${input.industry.trim()}` : ""}.`,
  );
  if (topSkills.length > 0) {
    parts.push(`Core skills: ${topSkills.join(", ")}.`);
  }
  const logistics: string[] = [];
  if (input.englishProficiency.trim()) logistics.push(`${input.englishProficiency.trim()} English`);
  if (input.timeZone.trim()) logistics.push(input.timeZone.trim());
  if (input.engagementModel.trim()) logistics.push(input.engagementModel.trim().replace(/_/g, " "));
  if (logistics.length > 0) parts.push(`${logistics.join(", ")}.`);
  parts.push(
    input.availability === "available"
      ? "Currently available for engagement."
      : input.availability === "placed"
        ? "Currently placed."
        : "Not currently available.",
  );

  return { headline, summary: parts.join(" ") };
}

export function summarizeCall(input: { title: string; transcript?: string | null }) {
  const seed = (input.title.length + (input.transcript?.length ?? 0)) % SUMMARY_TEMPLATES.length;
  const sentiments = ["positive", "neutral", "positive", "neutral"] as const;
  return {
    summary: SUMMARY_TEMPLATES[seed],
    keyPoints: KEY_POINTS[seed],
    sentiment: sentiments[seed],
  };
}

const WORKFLOW_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "your", "you",
  "are", "our", "all", "any", "can", "will", "should", "would", "when", "then",
  "each", "every", "use", "using", "via", "via", "make", "want", "need", "needs",
  "create", "build", "workflow", "agent", "agents", "step", "steps", "auto",
  "automatically", "automate", "automation", "new", "out", "get",
]);

/**
 * Deterministic, no-AI fallback for {@link import("./aiClient").aiGenerateWorkflow}.
 * Picks the best-matching EXISTING agents for the prompt (keyword overlap with
 * each agent's name/department/description) and chains them sequentially. When
 * nothing matches, it seeds a short starter chain from the first few agents so
 * the user still gets an editable scaffold. Returns null only when there are no
 * agents at all.
 */
export function generateWorkflowDraft(input: {
  prompt: string;
  agents: WorkflowAgentSummary[];
}): GeneratedWorkflowDraft | null {
  if (input.agents.length === 0) return null;
  const prompt = input.prompt.trim();
  const tokens = (prompt.toLowerCase().match(/[a-z0-9]+/g) ?? ([] as string[])).filter(
    (t) => t.length >= 3 && !WORKFLOW_STOPWORDS.has(t),
  );
  const tokenSet = new Set(tokens);

  const scored = input.agents.map((a) => {
    const hay = `${a.name} ${a.department} ${a.description}`.toLowerCase();
    let score = 0;
    for (const t of tokenSet) if (hay.includes(t)) score += 1;
    return { agent: a, score };
  });
  const matched = scored
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((s) => s.agent);
  const chosen = (matched.length > 0 ? matched : input.agents.slice(0, 3)).slice(0, 4);

  const name = prompt ? `Draft: ${prompt.slice(0, 60)}` : "New workflow";
  const raw = {
    name,
    description: prompt
      ? `Starter workflow built from your agents for: "${prompt.slice(0, 200)}". Review and adjust each step before saving.`
      : "Starter workflow built from your agents. Review and adjust each step before saving.",
    triggerType: "manual",
    triggerConfig: {},
    steps: chosen.map((a, i) => ({
      ref: `s${i}`,
      agentId: a.id,
      instruction: prompt
        ? `Use ${a.name} to handle part of: ${prompt.slice(0, 160)}`
        : "",
      approvalRequired: false,
    })),
    edges: [
      { from: null as string | null, to: "s0" },
      ...chosen.slice(1).map((_, i) => ({ from: `s${i}`, to: `s${i + 1}` })),
    ],
  };

  return buildWorkflowDraft(raw, input.agents, name);
}

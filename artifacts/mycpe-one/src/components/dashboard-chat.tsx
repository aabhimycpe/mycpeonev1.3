import { useEffect, useRef, useState, type ComponentType, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  Send,
  Sparkles,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Check,
  MapPin,
  Briefcase,
  ExternalLink,
  Mail,
  Copy,
  GitCompare,
  HelpCircle,
  Search,
  SlidersHorizontal,
  FileText,
  Bookmark,
  Wand2,
  Mic,
  MicOff,
  Building,
  GraduationCap,
  Calculator,
  ShieldAlert,
  ChevronDown,
  Globe,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useCandidateQuickView } from "@/components/candidate-quick-view-dialog";
import { ResumeViewerDialog } from "@/components/ResumeViewerDialog";
import type { VoiceSessionAPI, VoiceState } from "@/components/use-voice-session";
import type { BusinessAgent } from "@workspace/api-client-react";
import { useCreateJob } from "@workspace/api-client-react";
import type {
  CandidateResumeBlock,
  ChatCandidate,
  ChatHook,
  ChatMsg,
  ChatStep,
  ClarifyBlock,
  ComparisonBlock,
  EmailsBlock,
  ExtractionBlock,
  FileArtifactBlock,
  JobPostingItem,
  JobPostingsBlock,
  OutreachBlock,
  UiBlock,
} from "./use-dashboard-chat";
import { FileSpreadsheet, FileText as FileTextIcon, FileType as FilePdfIcon, Download } from "lucide-react";

type DeptMeta = {
  label: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
};

const DEPT_META: Record<string, DeptMeta> = {
  recruitment: { label: "Recruitment", icon: Briefcase, tone: "text-primary" },
  hr: { label: "HR & Admin", icon: Building, tone: "text-violet-500" },
  ld: { label: "Learning & Development", icon: GraduationCap, tone: "text-amber-500" },
  finance: { label: "Finance", icon: Calculator, tone: "text-emerald-500" },
  it: { label: "IT", icon: ShieldAlert, tone: "text-sky-500" },
  general: { label: "General", icon: Wand2, tone: "text-muted-foreground" },
};
const DEPT_ORDER = ["recruitment", "hr", "ld", "finance", "it", "general"] as const;

function deptMetaFor(dep: string): DeptMeta {
  return DEPT_META[dep] ?? DEPT_META.general;
}

type ToolMeta = { icon: ComponentType<{ className?: string }>; label: string };

const TOOL_META: Record<string, ToolMeta> = {
  search_candidates:        { icon: Search,             label: "Searching candidates" },
  refine_search:            { icon: SlidersHorizontal,  label: "Refining results" },
  get_candidate_detail:     { icon: FileText,           label: "Reading profile" },
  get_candidate_resume:     { icon: FileText,           label: "Fetching resume" },
  compare_candidates:       { icon: GitCompare,         label: "Comparing candidates" },
  list_open_jobs:           { icon: Briefcase,          label: "Looking up jobs" },
  get_job_detail:           { icon: Briefcase,          label: "Looking up jobs" },
  save_shortlist:           { icon: Bookmark,           label: "Saving shortlist" },
  draft_outreach_email:     { icon: Mail,               label: "Drafting outreach" },
  summarize_candidate_notes:{ icon: Sparkles,           label: "Summarizing notes" },
  clarify_with_user:        { icon: HelpCircle,         label: "Asking a clarifying question" },
};

const DEFAULT_META: ToolMeta = { icon: Wand2, label: "Thinking" };

type ViewProps = {
  chat: ChatHook;
  variant: "compact" | "fullpage";
  voice: VoiceSessionAPI;
  voiceReadiness: { ready: boolean; reason?: string; message?: string };
  onMicClick: () => void | Promise<void>;
  onStopVoiceAndReturn: () => void;
  onEnterFullpage?: () => void;
  onExitFullpage?: () => void;
  // Optional module-flavored copy overrides. When omitted the component
  // falls back to the original recruitment ("Hiring Copilot") strings so
  // the Recruitment dashboard behavior is unchanged.
  compactPlaceholder?: string;
  fullpagePlaceholder?: string;
  headerTitle?: string;
  emptyTitle?: string;
  emptyText?: string;
  suggestions?: string[];
  // Programmatically pre-fill the composer input. Bumping `key` re-applies
  // the value (so clicking the same quick-action twice still re-seeds).
  seedInput?: { value: string; key: number } | null;
  // Agent picker. When `agents` has 2+ entries the header renders a
  // dropdown grouped by department; with one (or zero) entries it falls
  // back to a static label so the picker doesn't get in the way.
  agents?: BusinessAgent[];
  selectedAgentId?: number | null;
  onAgentChange?: (agentId: number) => void;
};

function AgentPicker({
  agents,
  selectedAgentId,
  onAgentChange,
  fallbackTitle,
  compact,
}: {
  agents: BusinessAgent[];
  selectedAgentId: number | null | undefined;
  onAgentChange?: (agentId: number) => void;
  fallbackTitle: string;
  compact?: boolean;
}) {
  const selected =
    agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null;
  const meta = selected ? deptMetaFor(selected.department) : null;
  const Icon = meta?.icon ?? Sparkles;
  const iconTone = meta?.tone ?? "text-primary";
  const label = selected?.name ?? fallbackTitle;

  // Group active agents by department, in canonical department order.
  const grouped = DEPT_ORDER.map((dep) => ({
    dep,
    meta: deptMetaFor(dep),
    list: agents.filter((a) => a.department === dep),
  })).filter((g) => g.list.length > 0);

  if (agents.length < 2 || !onAgentChange || !selected) {
    return (
      <div
        className={`inline-flex items-center gap-2 ${compact ? "text-sm" : "text-lg font-semibold"}`}
        data-testid="dashboard-agent-label"
      >
        <Icon className={`${compact ? "h-4 w-4" : "h-5 w-5"} ${iconTone}`} />
        <span className={compact ? "font-medium text-foreground" : ""}>
          {label}
        </span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "sm" : "default"}
          className={`gap-2 px-2 ${compact ? "h-7" : "h-8 -ml-1"}`}
          data-testid="dashboard-agent-picker"
          aria-label={`Switch agent (current: ${selected.name})`}
        >
          <Icon className={`${compact ? "h-4 w-4" : "h-5 w-5"} ${iconTone}`} />
          <span
            className={
              compact ? "text-sm font-medium" : "text-lg font-semibold"
            }
          >
            {selected.name}
          </span>
          <ChevronDown
            className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} text-muted-foreground`}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {grouped.map((g, gi) => (
          <div key={g.dep}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {g.meta.label}
            </DropdownMenuLabel>
            {g.list.map((a) => {
              const ItemIcon = deptMetaFor(a.department).icon;
              const itemTone = deptMetaFor(a.department).tone;
              const isSelected = a.id === selected.id;
              return (
                <DropdownMenuItem
                  key={a.id}
                  onSelect={() => onAgentChange(a.id)}
                  data-testid={`dashboard-agent-option-${a.id}`}
                  className="gap-2"
                >
                  <ItemIcon className={`h-4 w-4 ${itemTone}`} />
                  <span className="flex-1 truncate">{a.name}</span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const DEFAULT_SUGGESTIONS = [
  "Senior tax accountant with 5+ years US tax provision experience",
  "CPA-qualified audit senior, Big 4 background",
  "Offshore tax associate with Form 5471/5472 experience",
  "Manager-level accountant fluent in US GAAP and IFRS",
];

function StepIcon({ tool, status, settled }: { tool?: string; status: "running" | "done"; settled: boolean }) {
  const meta = (tool && TOOL_META[tool]) || DEFAULT_META;
  const Icon = meta.icon;
  if (status === "done") {
    return (
      <span
        className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ${
          settled ? "" : "chat-check-pop"
        }`}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center h-6 w-6 rounded-full bg-primary/15 text-primary ${
        settled ? "" : "chat-icon-pulse"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

function ShimmerText({ children, active }: { children: ReactNode; active: boolean }) {
  if (!active) return <span className="text-foreground">{children}</span>;
  return <span className="chat-shimmer-text">{children}</span>;
}

// Live elapsed-time badge for the currently-running step. A long tool call
// (e.g. a multi-page crawl can run 1-2 minutes) otherwise looks frozen — this
// keeps a visible, ticking sign of life and, past ~20s, a reassuring hint.
// Mount it keyed by the running step's id so it resets per step.
export function StepElapsed() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (secs < 3) return null;
  const mm = Math.floor(secs / 60);
  const ss = secs % 60;
  const time = mm > 0 ? `${mm}m ${String(ss).padStart(2, "0")}s` : `${ss}s`;
  return (
    <span className="ml-auto flex items-center gap-1.5 pl-2 text-[11px] text-muted-foreground tabular-nums">
      <span>{time}</span>
      {secs >= 20 && (
        <span className="hidden sm:inline text-muted-foreground/70">
          · this can take a minute or two
        </span>
      )}
    </span>
  );
}

function StepRow({ step, settled }: { step: ChatStep; settled: boolean }) {
  const meta = (step.tool && TOOL_META[step.tool]) || null;
  const label = meta?.label ?? step.label;
  const isDone = step.status === "done";
  const running = !isDone && !settled;
  return (
    <div
      className={`flex items-center gap-2.5 text-xs ${settled ? "" : "chat-row-enter"}`}
    >
      <StepIcon tool={step.tool} status={step.status} settled={settled} />
      <ShimmerText active={running}>{label}</ShimmerText>
      {running && <StepElapsed key={step.id} />}
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-muted/40 px-4 py-2.5 w-fit chat-row-enter">
      <span className="text-xs text-muted-foreground">Thinking</span>
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="h-1.5 w-1.5 rounded-full bg-primary chat-dot chat-dot-1" />
        <span className="h-1.5 w-1.5 rounded-full bg-primary chat-dot chat-dot-2" />
        <span className="h-1.5 w-1.5 rounded-full bg-primary chat-dot chat-dot-3" />
      </span>
    </div>
  );
}

function FinalAnswerSkeleton({ leaving = false }: { leaving?: boolean }) {
  return (
    <div
      className={`rounded-2xl bg-muted/40 px-4 py-3 space-y-2 ${leaving ? "chat-skeleton-leave" : "chat-row-enter"}`}
      aria-label="Composing answer"
    >
      <div className="h-2.5 rounded-full bg-muted-foreground/15 chat-shimmer-bar w-[88%]" />
      <div className="h-2.5 rounded-full bg-muted-foreground/15 chat-shimmer-bar w-[72%]" />
      <div className="h-2.5 rounded-full bg-muted-foreground/15 chat-shimmer-bar w-[55%]" />
      <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
        <Sparkles className="h-3 w-3 text-primary" />
        <span>Composing answer…</span>
      </div>
    </div>
  );
}

function scoreColor(pct: number): string {
  if (pct >= 80) return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
  if (pct >= 60) return "bg-primary/15 text-primary border-primary/30";
  if (pct >= 40) return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30";
  return "bg-muted text-muted-foreground border-border";
}

function CandidateCard({ c }: { c: ChatCandidate }) {
  const { open } = useCandidateQuickView();
  return (
    <button
      type="button"
      onClick={() => open(c.id)}
      className="group block w-full text-left rounded-xl border bg-card p-3 hover:border-primary/50 hover:shadow-sm transition-all"
      data-testid={`chat-candidate-${c.id}`}
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-sm font-semibold text-primary">
          {c.avatarUrl ? (
            <img src={c.avatarUrl} alt={c.name} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            c.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-sm truncate group-hover:text-primary transition-colors">
              {c.name}
            </div>
            <div className={`text-xs font-semibold rounded-md border px-1.5 py-0.5 ${scoreColor(c.matchPct)}`}>
              {c.matchPct}%
            </div>
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            {c.title && (
              <span className="flex items-center gap-1 truncate">
                <Briefcase className="h-3 w-3 flex-shrink-0" />
                <span className="truncate">
                  {c.title}{c.company ? ` · ${c.company}` : ""}
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            {c.location && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {c.location}
              </span>
            )}
            {c.yearsOfExperience > 0 && <span>{c.yearsOfExperience} yrs exp</span>}
          </div>
          {c.topSnippet && (
            <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 italic">
              "{c.topSnippet}"
            </p>
          )}
        </div>
        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-1" />
      </div>
    </button>
  );
}

function CandidateComparisonCard({ block }: { block: ComparisonBlock }) {
  const { open } = useCandidateQuickView();
  const cands = block.candidates;
  if (cands.length === 0) return null;
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30 text-xs font-medium text-muted-foreground">
        <GitCompare className="h-3.5 w-3.5" />
        <span>
          Comparing {cands.length} candidates
          {block.job ? ` for ${block.job.title}` : ""}
          {block.focus ? ` — focus: ${block.focus}` : ""}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x">
        {cands.slice(0, 3).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => open(c.id)}
            className="block w-full text-left p-3 hover:bg-accent/5 transition-colors"
            data-testid={`comparison-candidate-${c.id}`}
          >
            <div className="font-semibold text-sm truncate">{c.name}</div>
            <div className="text-xs text-muted-foreground truncate mt-0.5">
              {c.currentTitle ?? "—"}
              {c.currentCompany ? ` · ${c.currentCompany}` : ""}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {c.location ?? "—"} · {c.yearsOfExperience} yrs
            </div>
            {c.matchedRequiredSkills.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                  Matches
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.matchedRequiredSkills.slice(0, 6).map((s) => (
                    <span
                      key={s}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {c.missingRequiredSkills.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                  Missing
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.missingRequiredSkills.slice(0, 4).map((s) => (
                    <span
                      key={s}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {c.recentRoles.length > 0 && (
              <div className="mt-2 text-[11px] text-muted-foreground line-clamp-2">
                {c.recentRoles[0].title} at {c.recentRoles[0].company}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function OutreachDraftCard({ block }: { block: OutreachBlock }) {
  const [copied, setCopied] = useState<"subject" | "body" | "all" | null>(null);
  const handleCopy = async (val: string, kind: "subject" | "body" | "all") => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1400);
    } catch {
      // ignore
    }
  };
  const fullEmail = `Subject: ${block.subject}\n\n${block.body}`;
  return (
    <div className="rounded-xl border bg-card overflow-hidden" data-testid={`outreach-${block.candidateId}`}>
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b bg-muted/30">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground min-w-0">
          <Mail className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="truncate">
            Draft for <span className="text-foreground font-semibold">{block.candidateName}</span>
            {block.jobTitle ? ` · ${block.jobTitle}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => {
              const mailto =
                `mailto:${block.candidateEmail}` +
                `?subject=${encodeURIComponent(block.subject)}` +
                `&body=${encodeURIComponent(block.body)}`;
              window.location.href = mailto;
            }}
            title="Opens your default email app (e.g. Outlook) with this draft pre-filled"
            data-testid="outreach-open-in-outlook"
          >
            <ExternalLink className="h-3 w-3 mr-1" />
            Open in Outlook
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => handleCopy(fullEmail, "all")}
            data-testid="outreach-copy-all"
          >
            <Copy className="h-3 w-3 mr-1" />
            {copied === "all" ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      <div className="p-3 space-y-2">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">To</div>
          <div className="text-xs font-mono text-foreground">{block.candidateEmail}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Subject</div>
          <button
            type="button"
            onClick={() => handleCopy(block.subject, "subject")}
            className="text-sm text-foreground text-left w-full hover:bg-accent/30 rounded px-1 -mx-1 py-0.5 transition-colors"
            title="Click to copy"
          >
            {block.subject}
            {copied === "subject" && (
              <span className="ml-2 text-[10px] text-emerald-600 dark:text-emerald-400">copied</span>
            )}
          </button>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Body</div>
          <button
            type="button"
            onClick={() => handleCopy(block.body, "body")}
            className="text-sm text-foreground whitespace-pre-wrap text-left w-full hover:bg-accent/30 rounded px-2 -mx-2 py-1.5 transition-colors leading-relaxed"
            title="Click to copy"
          >
            {block.body}
            {copied === "body" && (
              <span className="block mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">copied</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ClarifyCard({
  block,
  onPick,
  disabled,
}: {
  block: ClarifyBlock;
  onPick: (text: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="rounded-xl border bg-primary/5 border-primary/20 p-3" data-testid="clarify-block">
      <div className="flex items-start gap-2">
        <HelpCircle className="h-4 w-4 mt-0.5 text-primary flex-shrink-0" />
        <p className="text-sm text-foreground">{block.question}</p>
      </div>
      {block.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3 pl-6">
          {block.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => onPick(s)}
              className="text-xs px-2.5 py-1 rounded-full border bg-card hover:border-primary/50 hover:bg-primary/5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              data-testid={`clarify-chip-${s.slice(0, 14)}`}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatEmailDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function EmailsCard({ block }: { block: EmailsBlock }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    if (block.items.length === 1 && block.items[0]) {
      return { [block.items[0].id]: true };
    }
    return {};
  });
  if (block.items.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-3 text-xs text-muted-foreground">
        No emails found
        {block.contact ? ` for "${block.contact}"` : block.folder ? ` in ${block.folder}` : ""}.
      </div>
    );
  }
  const heading = block.contact
    ? `Emails for "${block.contact}"`
    : `Recent emails${block.folder ? ` · ${block.folder}` : ""}`;
  return (
    <div className="rounded-xl border bg-card overflow-hidden" data-testid="emails-block">
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30 text-xs font-medium text-muted-foreground">
        <Mail className="h-3.5 w-3.5 flex-shrink-0" />
        <span className="truncate">
          {heading} <span className="text-foreground">({block.items.length})</span>
        </span>
      </div>
      <ul className="divide-y">
        {block.items.map((e) => {
          const isOpen = !!expanded[e.id];
          const sender = e.fromName || e.fromAddress || "Unknown sender";
          return (
            <li key={e.id} className="p-3" data-testid={`email-${e.id}`}>
              <button
                type="button"
                className="w-full text-left"
                onClick={() =>
                  setExpanded((p) => ({ ...p, [e.id]: !p[e.id] }))
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground truncate">
                        {sender}
                      </span>
                      {e.fromAddress && e.fromName && (
                        <span className="text-[10px] font-mono truncate hidden sm:inline">
                          &lt;{e.fromAddress}&gt;
                        </span>
                      )}
                      <span className="ml-auto text-[11px] flex-shrink-0">
                        {formatEmailDate(e.receivedAt)}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-foreground mt-0.5 truncate">
                      {e.subject}
                    </div>
                    {!isOpen && (
                      <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {e.bodyText.slice(0, 220)}
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground flex-shrink-0 mt-1 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </div>
              </button>
              {isOpen && (
                <div className="mt-3 space-y-2">
                  <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto rounded border bg-muted/20 p-3">
                    {e.bodyText || "(empty body)"}
                  </div>
                  {e.webLink && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                        className="h-7 text-xs"
                      >
                        <a
                          href={e.webLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`email-open-${e.id}`}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          Open in Outlook
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function UiBlockRenderer({
  block,
  onPickClarify,
  onOpenResume,
  disabled,
}: {
  block: UiBlock;
  onPickClarify: (text: string) => void;
  onOpenResume: (r: CandidateResumeBlock) => void;
  disabled: boolean;
}) {
  if (block.kind === "candidates") {
    const items = block.payload.items;
    if (items.length === 0) return null;
    return (
      <div className="grid grid-cols-1 gap-2">
        {items.map((c) => (
          <CandidateCard key={c.id} c={c} />
        ))}
      </div>
    );
  }
  if (block.kind === "comparison") {
    return <CandidateComparisonCard block={block.payload} />;
  }
  if (block.kind === "outreach") {
    return <OutreachDraftCard block={block.payload} />;
  }
  if (block.kind === "clarify") {
    return <ClarifyCard block={block.payload} onPick={onPickClarify} disabled={disabled} />;
  }
  if (block.kind === "candidate_detail") {
    return <CandidateDetailBlock block={block.payload} />;
  }
  if (block.kind === "candidate_resume") {
    return <ResumeCard block={block.payload} onOpen={onOpenResume} />;
  }
  if (block.kind === "file_artifact") {
    return <FileArtifactCard block={block.payload} />;
  }
  if (block.kind === "emails") {
    return <EmailsCard block={block.payload} />;
  }
  if (block.kind === "job_postings") {
    return <JobPostingsCard block={block.payload} />;
  }
  if (block.kind === "extraction") {
    return <ExtractionCard block={block.payload} />;
  }
  return null;
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function ExtractionCard({ block }: { block: ExtractionBlock }) {
  if (!block.items || block.items.length === 0) return null;
  const columns = block.columns ?? [];

  const downloadCsv = () => {
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = [...columns.map((c) => c.label), "Source"].map(escape).join(",");
    const rows = block.items.map((item) =>
      [...columns.map((c) => cellText(item[c.key])), cellText(item.sourceUrl)]
        .map(escape)
        .join(","),
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${block.noun.replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border bg-card overflow-hidden" data-testid="extraction-block">
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30 text-xs font-medium text-muted-foreground">
        <Globe className="h-3.5 w-3.5 flex-shrink-0" />
        <span className="truncate">
          Found <span className="text-foreground font-semibold">{block.items.length}</span>{" "}
          {block.noun} from <span className="text-foreground">{block.sourceUrl}</span>
        </span>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto h-7 text-xs flex-shrink-0"
          onClick={downloadCsv}
          data-testid="extraction-export-csv"
        >
          <Download className="h-3 w-3 mr-1" />
          CSV
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/10 text-left text-xs text-muted-foreground">
              {columns.map((c) => (
                <th key={c.key} className="px-3 py-2 font-medium whitespace-nowrap">
                  {c.label}
                </th>
              ))}
              <th className="px-3 py-2 font-medium whitespace-nowrap">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {block.items.map((item, i) => {
              const src = cellText(item.sourceUrl);
              return (
                <tr key={i} className="align-top">
                  {columns.map((c) => {
                    const text = cellText(item[c.key]);
                    const isEmail = c.key === "email" && text;
                    return (
                      <td key={c.key} className="px-3 py-2">
                        {isEmail ? (
                          <a
                            href={`mailto:${text}`}
                            className="text-primary hover:underline break-all"
                          >
                            {text}
                          </a>
                        ) : (
                          <span className="break-words">{text || "—"}</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2">
                    {src ? (
                      <a
                        href={src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted-foreground hover:text-foreground"
                        title={src}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function JobPostingCard({ posting }: { posting: JobPostingItem }) {
  const createJob = useCreateJob();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    setError(null);
    createJob.mutate(
      {
        data: {
          title: posting.title,
          department: "General",
          location: posting.location || "Unspecified",
          employmentType: posting.employmentType || "Full-time",
          experienceMin: 0,
          experienceMax: 0,
          description: posting.summary
            ? `${posting.summary}\n\nSource: ${posting.sourceUrl}`
            : `Imported from ${posting.sourceUrl}`,
          skills: [],
          status: "draft",
        },
      },
      {
        onSuccess: () => setSaved(true),
        onError: () => setError("Could not save. Please try again."),
      },
    );
  };

  return (
    <div className="rounded-xl border bg-card p-3" data-testid={`job-posting-${posting.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground truncate">{posting.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {posting.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {posting.location}
              </span>
            )}
            {posting.employmentType && (
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3 w-3" />
                {posting.employmentType}
              </span>
            )}
          </div>
        </div>
        <Button
          size="sm"
          variant={saved ? "ghost" : "secondary"}
          className="h-7 text-xs flex-shrink-0"
          onClick={handleSave}
          disabled={createJob.isPending || saved}
          data-testid={`save-job-posting-${posting.id}`}
        >
          {saved ? (
            <>
              <Check className="h-3 w-3 mr-1" />
              Saved draft
            </>
          ) : createJob.isPending ? (
            <>
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              Saving
            </>
          ) : (
            <>
              <Plus className="h-3 w-3 mr-1" />
              Save as draft
            </>
          )}
        </Button>
      </div>
      {posting.summary && (
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed line-clamp-4">
          {posting.summary}
        </p>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <a
          href={posting.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline truncate"
        >
          <ExternalLink className="h-3 w-3 flex-shrink-0" />
          <span className="truncate">View source</span>
        </a>
        {error && <span className="text-[11px] text-destructive">{error}</span>}
      </div>
    </div>
  );
}

function JobPostingsCard({ block }: { block: JobPostingsBlock }) {
  if (!block.items || block.items.length === 0) return null;
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30 text-xs font-medium text-muted-foreground">
        <Globe className="h-3.5 w-3.5 flex-shrink-0" />
        <span className="truncate">
          Found <span className="text-foreground font-semibold">{block.items.length}</span> job
          {block.items.length === 1 ? "" : "s"} from{" "}
          <span className="text-foreground">{block.sourceUrl}</span>
        </span>
      </div>
      <div className="p-2 grid grid-cols-1 gap-2">
        {block.items.map((p) => (
          <JobPostingCard key={p.id} posting={p} />
        ))}
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function iconForArtifact(kind: string, mimeType: string) {
  if (kind === "excel" || mimeType.includes("spreadsheetml") || kind === "csv") {
    return FileSpreadsheet;
  }
  if (kind === "pdf" || mimeType === "application/pdf") {
    return FilePdfIcon;
  }
  return FileTextIcon;
}

function FileArtifactCard({ block }: { block: FileArtifactBlock }) {
  const [url, setUrl] = useState<string>(block.downloadUrl);
  const [urlExpiresAt, setUrlExpiresAt] = useState<string>(block.urlExpiresAt);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = iconForArtifact(block.kind, block.mimeType);

  const isUrlFresh = () => {
    const exp = Date.parse(urlExpiresAt);
    if (!Number.isFinite(exp)) return false;
    // refresh if the link has <60s left
    return exp - Date.now() > 60_000;
  };

  const refreshUrl = async (): Promise<string | null> => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/agents/artifacts/${block.artifactId}/download`, {
        credentials: "include",
      });
      if (!res.ok) {
        const t = await res.text().catch(() => "");
        throw new Error(t || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { downloadUrl: string; urlExpiresAt: string };
      setUrl(data.downloadUrl);
      setUrlExpiresAt(data.urlExpiresAt);
      return data.downloadUrl;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setRefreshing(false);
    }
  };

  const handleDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isUrlFresh()) return; // let the anchor follow `url`
    e.preventDefault();
    const fresh = await refreshUrl();
    if (fresh) {
      window.location.href = fresh;
    }
  };

  return (
    <div
      className="rounded-xl border bg-card p-3 flex items-center gap-3"
      data-testid={`file-artifact-${block.artifactId}`}
    >
      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-foreground truncate" title={block.filename}>
          {block.filename}
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
          <span>{formatBytes(block.sizeBytes)}</span>
          {typeof block.rowCount === "number" && (
            <>
              <span>·</span>
              <span>
                {block.rowCount.toLocaleString()} row{block.rowCount === 1 ? "" : "s"}
              </span>
            </>
          )}
          {typeof block.columnCount === "number" && (
            <>
              <span>·</span>
              <span>
                {block.columnCount} col{block.columnCount === 1 ? "" : "s"}
              </span>
            </>
          )}
        </div>
        {error && (
          <div className="text-[11px] text-destructive mt-1 truncate" title={error}>
            {error}
          </div>
        )}
      </div>
      <a
        href={url}
        onClick={handleDownload}
        download={block.filename}
        className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border bg-background hover:bg-accent transition-colors flex-shrink-0"
        data-testid={`file-artifact-download-${block.artifactId}`}
      >
        {refreshing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        Download
      </a>
    </div>
  );
}

function ResumeCard({
  block,
  onOpen,
}: {
  block: CandidateResumeBlock;
  onOpen: (r: CandidateResumeBlock) => void;
}) {
  const disabled = !block.hasFile;
  const fileLabel = block.fileName ?? "Resume.pdf";
  return (
    <button
      type="button"
      onClick={() => !disabled && onOpen(block)}
      disabled={disabled}
      className={`group flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition-all ${
        disabled
          ? "opacity-60 cursor-not-allowed"
          : "hover:border-primary/50 hover:shadow-sm cursor-pointer"
      }`}
      data-testid={`resume-card-${block.candidateId}`}
    >
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FileText className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-sm truncate group-hover:text-primary transition-colors">
          {block.candidateName}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {disabled ? "No resume on file" : fileLabel}
        </div>
      </div>
      {!disabled && (
        <span className="text-xs font-medium text-primary shrink-0 inline-flex items-center gap-1">
          View resume
          <ExternalLink className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}

function CandidateDetailBlock({ block: d }: { block: import("./use-dashboard-chat").CandidateDetailBlock }) {
  const { open } = useCandidateQuickView();
  return (
    <button
      type="button"
      onClick={() => open(d.id)}
      className="group block w-full text-left rounded-xl border bg-card p-3 hover:border-primary/50 hover:shadow-sm transition-all"
      data-testid={`candidate-detail-${d.id}`}
    >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-sm group-hover:text-primary transition-colors">
              {d.name}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {d.currentTitle ?? "—"}
              {d.currentCompany ? ` · ${d.currentCompany}` : ""}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {d.location ?? "—"} · {d.yearsOfExperience} yrs · {d.skills.length} skills
            </div>
          </div>
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
        {d.skills.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {d.skills.slice(0, 8).map((s) => (
              <span
                key={s}
                className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground border"
              >
                {s}
              </span>
            ))}
          </div>
        )}
    </button>
  );
}

function VoicePill({ state }: { state: VoiceState }) {
  const label =
    state === "connecting"
      ? "Connecting…"
      : state === "user_speaking"
        ? "Listening…"
        : state === "thinking"
          ? "Thinking…"
          : state === "assistant_speaking"
            ? "Speaking…"
            : state === "error"
              ? "Voice error"
              : "Voice on — start talking";
  const dotClass =
    state === "user_speaking"
      ? "bg-primary"
      : state === "thinking"
        ? "bg-amber-500"
        : state === "assistant_speaking"
          ? "bg-emerald-500"
          : state === "error"
            ? "bg-destructive"
            : "bg-muted-foreground/60";
  return (
    <div className="flex items-center gap-2 text-sm text-foreground" data-testid="voice-pill">
      <span className="relative inline-flex h-2 w-2">
        <span className={`absolute inline-flex h-full w-full rounded-full ${dotClass} opacity-75 animate-ping`} />
        <span className={`relative inline-flex h-2 w-2 rounded-full ${dotClass}`} />
      </span>
      <span className="truncate">{label}</span>
    </div>
  );
}

function renderInlineMarkdown(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) {
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    }
    return <span key={i}>{p}</span>;
  });
}

const TYPEWRITER_TICK_MS = 22;

function AssistantTurn({
  m,
  onPickClarify,
  onOpenResume,
  disabled,
}: {
  m: ChatMsg;
  onPickClarify: (text: string) => void;
  onOpenResume: (r: CandidateResumeBlock) => void;
  disabled: boolean;
}) {
  const hasSteps = m.steps && m.steps.length > 0;
  const hasBlocks = m.uiBlocks && m.uiBlocks.length > 0;
  const hasContent = m.content.length > 0;
  // If the only ui block is a clarify, hide the duplicated assistant text
  // (we already showed the question inside the ClarifyCard).
  const onlyClarify =
    hasBlocks && m.uiBlocks!.length === 1 && m.uiBlocks![0].kind === "clarify";
  const settled = m.phase === "done" || m.phase === undefined;
  const showThinking = m.phase === "thinking" && !hasSteps && !hasBlocks && !hasContent;
  const wantsComposing =
    m.phase === "composing_answer" && !hasContent && !onlyClarify;

  // Keep the skeleton mounted briefly after the first delta so it can
  // cross-fade out instead of pop-disappearing.
  const [skeletonLeaving, setSkeletonLeaving] = useState(false);
  const [showComposing, setShowComposing] = useState(false);
  useEffect(() => {
    if (wantsComposing) {
      setShowComposing(true);
      setSkeletonLeaving(false);
      return undefined;
    }
    if (showComposing && !skeletonLeaving) {
      setSkeletonLeaving(true);
      const t = setTimeout(() => setShowComposing(false), 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [wantsComposing, showComposing, skeletonLeaving]);

  // Typewriter: reveal content word-by-word while streaming, flush instantly when done.
  // Past messages (settled at mount) show full content immediately without animation.
  // We split revealed content into { settled, fresh } so newly added words can fade in
  // independently via .chat-word-appear while older text stays stable.
  const initiallySettled = useRef(settled).current;
  const [displayState, setDisplayState] = useState<{ settled: string; fresh: string }>(
    initiallySettled ? { settled: m.content, fresh: "" } : { settled: "", fresh: "" },
  );
  const contentRef = useRef(m.content);
  const settledRef = useRef(settled);
  const displayLenRef = useRef(initiallySettled ? m.content.length : 0);
  contentRef.current = m.content;
  settledRef.current = settled;

  useEffect(() => {
    if (initiallySettled) return undefined; // past message — already shown in full
    const timer = setInterval(() => {
      if (settledRef.current) {
        // Phase done: flush any remaining content immediately, no fade for final flush
        setDisplayState({ settled: contentRef.current, fresh: "" });
        displayLenRef.current = contentRef.current.length;
        clearInterval(timer);
        return;
      }
      const source = contentRef.current;
      if (displayLenRef.current >= source.length) return;
      // Advance to the end of the next word (next space boundary)
      const remaining = source.slice(displayLenRef.current);
      const spaceIdx = remaining.indexOf(" ");
      const advance = spaceIdx === -1 ? remaining.length : spaceIdx + 1;
      const oldLen = displayLenRef.current;
      displayLenRef.current += advance;
      // settled = everything shown before this tick; fresh = the newly added word(s)
      setDisplayState({
        settled: source.slice(0, oldLen),
        fresh: source.slice(oldLen, displayLenRef.current),
      });
    }, TYPEWRITER_TICK_MS);
    return () => clearInterval(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally mount-only — refs keep it current

  // Safety flush: if settled changes to true (e.g. tab was backgrounded and the
  // interval ran slowly), ensure the complete final content is shown at once.
  useEffect(() => {
    if (settled) {
      setDisplayState({ settled: m.content, fresh: "" });
      displayLenRef.current = m.content.length;
    }
  }, [settled, m.content]);

  const displayedContent = displayState.settled + displayState.fresh;
  const showContent = displayedContent.length > 0 && !onlyClarify;
  const showCursor = !settled && showContent;

  return (
    <div className="space-y-3">
      {showThinking && <ThinkingIndicator />}
      {hasSteps && (
        <div className="rounded-xl border bg-muted/30 px-3 py-2.5 space-y-2">
          {m.steps!.map((s) => (
            <StepRow key={s.id} step={s} settled={settled} />
          ))}
        </div>
      )}
      {hasBlocks &&
        m.uiBlocks!.map((b, i) => (
          <UiBlockRenderer
            key={i}
            block={b}
            onPickClarify={onPickClarify}
            onOpenResume={onOpenResume}
            disabled={disabled}
          />
        ))}
      {showComposing && <FinalAnswerSkeleton leaving={skeletonLeaving} />}
      {showContent && (
        <div className="rounded-2xl bg-muted px-4 py-2.5 text-sm text-foreground whitespace-pre-wrap break-words">
          {renderInlineMarkdown(displayState.settled)}
          {displayState.fresh && (
            <span
              key={displayState.settled.length}
              className="chat-word-appear"
            >
              {displayState.fresh}
            </span>
          )}
          {showCursor && <span className="chat-cursor" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}

export function DashboardChat({
  chat,
  variant,
  voice,
  voiceReadiness,
  onMicClick,
  onStopVoiceAndReturn,
  onEnterFullpage,
  onExitFullpage,
  compactPlaceholder,
  fullpagePlaceholder,
  headerTitle,
  emptyTitle,
  emptyText,
  suggestions,
  seedInput,
  agents,
  selectedAgentId,
  onAgentChange,
}: ViewProps) {
  const [input, setInput] = useState("");
  // Re-apply external seed value whenever the seed `key` bumps. Quick-action
  // cards on the department dashboard use this to drop a starter prompt into
  // the composer without auto-submitting (gives the user a chance to edit).
  const seedKey = seedInput?.key;
  useEffect(() => {
    if (seedInput && seedInput.value) setInput(seedInput.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);
  const resolvedHeaderTitle = headerTitle ?? "Hiring Copilot";
  const resolvedEmptyTitle = emptyTitle ?? "Your in-house hiring expert";
  const resolvedEmptyText =
    emptyText ??
    "Find candidates, compare profiles, save shortlists and draft outreach — all grounded in your firm's existing database.";
  const resolvedSuggestions = suggestions ?? DEFAULT_SUGGESTIONS;
  const resolvedCompactPlaceholder =
    compactPlaceholder ??
    "Ask the hiring copilot — find candidates, compare, draft outreach";
  const resolvedFullpagePlaceholder =
    fullpagePlaceholder ??
    "Refine your search, compare candidates, or draft outreach…";
  const [openResume, setOpenResume] = useState<CandidateResumeBlock | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastUserMsgRef = useRef<HTMLDivElement | null>(null);
  // Spacer appended at the bottom of the message list. We set its height via
  // direct DOM mutation (not React state) so it takes effect synchronously
  // before the scroll rAF fires — avoiding React's async batching delay.
  const spacerRef = useRef<HTMLDivElement | null>(null);
  // Track which user-message index we last scrolled to, so we only trigger once
  // per new user turn (send() adds both user + assistant placeholder atomically,
  // so the array never ends on "user" — we must track by index, not by tail role).
  const lastScrolledUserIdxRef = useRef(-1);

  // Scroll the user's own message bubble to the top of the chat area whenever a
  // new user turn appears. During AI streaming we leave the viewport alone so the
  // answer builds naturally below the question.
  //
  // Root cause of previous failures: at send time the only content below the new
  // user bubble is a tiny assistant placeholder, so the container's maxScrollTop
  // is too small to place the bubble at the top — the browser silently clamps it.
  // Fix: inject a full-height spacer synchronously (direct DOM write) before the
  // rAF fires, expanding the scroll range to guarantee the target is reachable.
  useEffect(() => {
    if (variant !== "fullpage") return;
    const msgs = chat.messages;

    // Find the index of the most recent user message
    const currentLastUserIdx = msgs.reduce(
      (acc, msg, idx) => (msg.role === "user" ? idx : acc),
      -1,
    );

    if (
      currentLastUserIdx !== -1 &&
      currentLastUserIdx !== lastScrolledUserIdxRef.current
    ) {
      lastScrolledUserIdxRef.current = currentLastUserIdx;
      const container = scrollRef.current;
      if (!container) return;
      // Expand scroll range synchronously before any rAF runs.
      if (spacerRef.current) {
        spacerRef.current.style.height = `${container.clientHeight}px`;
      }
      // Double-rAF: layout is complete by the second frame.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = lastUserMsgRef.current;
          if (!container || !el) return;
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const targetScrollTop =
            container.scrollTop + (elRect.top - containerRect.top) - 16;
          container.scrollTo({ top: targetScrollTop, behavior: "smooth" });
        });
      });
    }
  }, [chat.messages, variant]);

  // Collapse the spacer once the assistant turn finishes streaming so it
  // doesn't leave a permanent gap at the bottom of the conversation.
  useEffect(() => {
    if (!chat.isStreaming && spacerRef.current) {
      spacerRef.current.style.height = "0px";
    }
  }, [chat.isStreaming]);

  const submit = (text: string) => {
    if (!text.trim() || chat.isStreaming) return;
    setInput("");
    chat.send(text, variant === "compact" ? onEnterFullpage : undefined);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit(input);
    }
  };

  const micDisabled = !voiceReadiness.ready || (chat.isStreaming && !voice.isActive);
  const micTitle = voice.isActive
    ? "Stop voice mode (Esc)"
    : voiceReadiness.ready
      ? "Start voice conversation"
      : voiceReadiness.message ?? "Voice unavailable";

  const inputBar = (
    <div className="chat-bar-wrap" data-streaming={chat.isStreaming ? "true" : "false"}>
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <defs>
          <linearGradient id="chat-spark-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="hsl(var(--accent))" />
          </linearGradient>
        </defs>
      </svg>
      <div className="chat-bar-glow" aria-hidden="true" />
      <div className="chat-bar-border">
        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 rounded-[0.7rem] bg-card p-2 shadow-sm transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-ring/60 focus-within:ring-offset-0"
        >
          <Sparkles
            className="h-4 w-4 ml-2 mb-2.5 flex-shrink-0 chat-icon-gradient"
            strokeWidth={2.25}
          />
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              voice.isActive
                ? "Voice mode is active — speak to the copilot, or stop voice to type"
                : variant === "compact"
                  ? resolvedCompactPlaceholder
                  : resolvedFullpagePlaceholder
            }
            rows={1}
            disabled={chat.isStreaming || voice.isActive}
            data-testid="chat-input"
            className="flex-1 resize-none bg-transparent px-1 py-2 text-sm placeholder:text-muted-foreground focus:outline-none disabled:opacity-60 max-h-40"
          />
          <Button
            type="button"
            size="sm"
            variant={voice.isActive ? "default" : "ghost"}
            onClick={onMicClick}
            disabled={micDisabled}
            data-testid="chat-mic"
            title={micTitle}
            aria-label={micTitle}
            className={`rounded-lg ${voice.isActive ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground" : ""}`}
          >
            {voice.isActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!input.trim() || chat.isStreaming || voice.isActive}
            data-testid="chat-send"
            className="rounded-lg chat-send-gradient text-primary-foreground border-0"
          >
            {chat.isStreaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </div>
      {voice.error && (
        <div className="mt-1 px-2 text-[11px] text-destructive">{voice.error}</div>
      )}
    </div>
  );

  if (variant === "compact") {
    const showCompactPicker = agents && agents.length > 0;
    if (!showCompactPicker) return inputBar;
    return (
      <div className="space-y-1.5">
        <div className="px-1">
          <AgentPicker
            agents={agents}
            selectedAgentId={selectedAgentId}
            onAgentChange={onAgentChange}
            fallbackTitle={resolvedHeaderTitle}
            compact
          />
        </div>
        {inputBar}
      </div>
    );
  }

  const ghost = chat.voiceUi.ghostUser;
  const announcerText = chat.voiceUi.announcerText;
  const backLabel = voice.isActive ? "Stop voice & return" : "Back to Dashboard";
  const handleBack = () => {
    if (voice.isActive) {
      onStopVoiceAndReturn();
    } else {
      onExitFullpage?.();
    }
  };
  const handleResetConversation = () => {
    if (voice.isActive) onStopVoiceAndReturn();
    chat.reset();
  };

  return (
    <div className="flex flex-col h-[calc(100vh-7rem)] -mx-2">
      <div className="flex items-center justify-between mb-3 px-2">
        <div className="flex items-center gap-2 min-w-0">
          {agents && agents.length > 0 ? (
            <AgentPicker
              agents={agents}
              selectedAgentId={selectedAgentId}
              onAgentChange={onAgentChange}
              fallbackTitle={resolvedHeaderTitle}
            />
          ) : (
            <>
              <Sparkles className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">{resolvedHeaderTitle}</h2>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {chat.messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetConversation}
              data-testid="chat-new"
            >
              New conversation
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={handleBack} data-testid="chat-exit">
            <ArrowLeft className="h-4 w-4 mr-1" /> {backLabel}
          </Button>
        </div>
      </div>

      {/* Sticky voice status strip — only mounted while voice is active so
          it doesn't reserve layout space in normal text mode. */}
      {voice.isActive && (
        <div
          className="sticky top-0 z-10 mx-2 mb-2 rounded-lg border bg-card/95 backdrop-blur px-3 py-2 shadow-sm flex items-center justify-between gap-3"
          data-testid="voice-strip"
        >
          <VoicePill state={voice.state} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onStopVoiceAndReturn}
            data-testid="voice-strip-stop"
          >
            <MicOff className="h-3.5 w-3.5 mr-1" /> Stop voice
          </Button>
        </div>
      )}

      {/* Polite live region so SR users hear voice state transitions. */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid="voice-announcer"
      >
        {announcerText}
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto rounded-xl border bg-card/30 p-4 space-y-4"
      >
        {chat.messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-12">
            <div className="rounded-full bg-primary/10 p-3">
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium">{resolvedEmptyTitle}</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md">
                {resolvedEmptyText}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-2xl">
              {resolvedSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  className="text-left text-xs px-3 py-2 rounded-lg border bg-card hover:border-primary/50 hover:bg-accent/5 transition-colors"
                  data-testid={`chat-suggestion-${s.slice(0, 12)}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (() => {
          // Find the index of the most recent user message to attach the scroll ref
          const lastUserIdx = chat.messages.reduce(
            (acc, msg, idx) => (msg.role === "user" ? idx : acc),
            -1,
          );
          return chat.messages.map((m, i) => (
            <div
              key={i}
              ref={i === lastUserIdx ? lastUserMsgRef : undefined}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "user" ? (
                <div
                  className="max-w-[80%] rounded-2xl bg-primary text-primary-foreground px-4 py-2.5 text-sm whitespace-pre-wrap break-words"
                  data-source={m.source ?? "text"}
                >
                  {m.source === "voice" && (
                    <span
                      className="inline-flex items-center gap-1 mr-1.5 text-[10px] uppercase tracking-wide opacity-80 align-middle"
                      title="Spoken via voice mode"
                    >
                      <Mic className="h-3 w-3" />
                      Voice
                    </span>
                  )}
                  {m.content}
                </div>
              ) : (
                <div className="max-w-[88%] w-full">
                  {m.source === "voice" && (
                    <div
                      className="inline-flex items-center gap-1 mb-1 text-[10px] uppercase tracking-wide text-muted-foreground"
                      title="Spoken response from voice mode"
                    >
                      <Mic className="h-3 w-3" />
                      Voice
                    </div>
                  )}
                  <AssistantTurn
                    m={m}
                    onPickClarify={(text) => submit(text)}
                    onOpenResume={(r) => setOpenResume(r)}
                    disabled={chat.isStreaming}
                  />
                </div>
              )}
            </div>
          ));
        })()}
        {ghost && (
          <div className="flex justify-end" data-testid="voice-ghost-user">
            <div className="max-w-[80%] rounded-2xl bg-primary/30 text-primary-foreground/90 px-4 py-2.5 text-sm italic flex items-center gap-2 chat-row-enter">
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide opacity-80">
                <Mic className="h-3 w-3" />
                Voice
              </span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground/80 chat-dot chat-dot-1" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground/80 chat-dot chat-dot-2" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground/80 chat-dot chat-dot-3" />
              </span>
              <span className="opacity-90">Listening…</span>
            </div>
          </div>
        )}
        {chat.error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <span>{chat.error}</span>
          </div>
        )}
        {/* Spacer that expands the scroll range on send so the user bubble can
            reach the top of the container. Height is controlled via direct DOM
            mutation in the scroll effect to bypass React's async batching. */}
        <div ref={spacerRef} aria-hidden="true" style={{ height: 0 }} />
      </div>

      <div className="mt-3 px-2">{inputBar}</div>
      {openResume && (
        <ResumeViewerDialog
          candidateId={openResume.candidateId}
          candidateName={openResume.candidateName}
          avatarUrl={openResume.avatarUrl ?? undefined}
          open={true}
          onOpenChange={(o) => {
            if (!o) setOpenResume(null);
          }}
        />
      )}
    </div>
  );
}

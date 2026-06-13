import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  Workflow as WorkflowIcon,
  Building,
  GraduationCap,
  Calculator,
  ClipboardList,
  ShieldCheck,
  BookOpen,
  TrendingUp,
  FileText,
  Search,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useListAgents } from "@workspace/api-client-react";
import { DashboardChat } from "@/components/dashboard-chat";
import { useDashboardChat } from "@/components/use-dashboard-chat";
import { useVoiceSession } from "@/components/use-voice-session";

export type DepartmentKey = "hr" | "ld" | "finance";

type Stat = { label: string; value: string; hint?: string; icon: React.ElementType; tone: string };
type Quick = {
  label: string;
  description: string;
  icon: React.ElementType;
  agentName: string;
  prompt: string;
};

type DepartmentMeta = {
  title: string;
  subtitle: string;
  icon: React.ElementType;
  accent: string;
  bg: string;
  deptKey: string;
  copilotTitle: string;
  composerPlaceholder: string;
  emptyTitle: string;
  emptyText: string;
  suggestions: string[];
  stats: Stat[];
  quickActions: Quick[];
};

export const META: Record<DepartmentKey, DepartmentMeta> = {
  hr: {
    title: "HR & Admin",
    subtitle: "Onboarding, policy Q&A, and compliance — staffed by AI agents.",
    icon: Building,
    accent: "text-violet-500",
    bg: "bg-violet-500/10",
    deptKey: "hr",
    copilotTitle: "HR Copilot",
    composerPlaceholder: "Ask the HR copilot — onboarding, policy, compliance",
    emptyTitle: "Your HR & Admin copilot",
    emptyText:
      "Walk new hires through onboarding, answer policy questions, and surface compliance issues — grounded in your firm's HR knowledge.",
    suggestions: [
      "Walk a new hire through I-9 and W-4 paperwork",
      "What's our policy on remote work and equipment?",
      "List employees with overdue compliance training",
      "Summarize PTO balance and policy for a manager review",
    ],
    stats: [
      { label: "Open onboarding tasks", value: "7", hint: "across 3 new hires", icon: ClipboardList, tone: "text-violet-500" },
      { label: "Policy queries this week", value: "24", hint: "+18% vs last week", icon: Search, tone: "text-blue-500" },
      { label: "Active employees", value: "142", hint: "4 onboarding", icon: Users, tone: "text-emerald-500" },
      { label: "Compliance flags", value: "3", hint: "1 high severity", icon: ShieldCheck, tone: "text-amber-500" },
    ],
    quickActions: [],
  },
  ld: {
    title: "Learning & Development",
    subtitle: "Course recommendations, skills-gap analysis, and learner progress tracking.",
    icon: GraduationCap,
    accent: "text-amber-500",
    bg: "bg-amber-500/10",
    deptKey: "ld",
    copilotTitle: "L&D Copilot",
    composerPlaceholder: "Ask the L&D copilot — learning paths, skills gaps, progress",
    emptyTitle: "Your Learning & Development copilot",
    emptyText:
      "Recommend learning paths, surface skills gaps, and report on learner progress across the firm.",
    suggestions: [
      "Recommend a learning path for a new tax associate",
      "Where are our biggest skills gaps for audit seniors?",
      "Summarize YTD training hours for the tax team",
      "Which courses have the highest completion rate this quarter?",
    ],
    stats: [
      { label: "Active learners", value: "38", hint: "this month", icon: Users, tone: "text-amber-500" },
      { label: "Courses in progress", value: "62", hint: "across the firm", icon: BookOpen, tone: "text-blue-500" },
      { label: "Avg YTD training hours", value: "36", hint: "per learner", icon: TrendingUp, tone: "text-emerald-500" },
      { label: "Skills gaps identified", value: "11", hint: "across 4 roles", icon: ClipboardList, tone: "text-violet-500" },
    ],
    quickActions: [],
  },
  finance: {
    title: "Finance & Admin",
    subtitle: "Report generation and document repository agents for finance and admin teams.",
    icon: Calculator,
    accent: "text-emerald-500",
    bg: "bg-emerald-500/10",
    deptKey: "finance",
    copilotTitle: "Finance Copilot",
    composerPlaceholder: "Ask the Finance copilot — reports, documents, balances",
    emptyTitle: "Your Finance & Admin copilot",
    emptyText:
      "Generate reports, search the document repository, and answer questions about balances and budgets.",
    suggestions: [
      "Generate a P&L for the last quarter",
      "Show me AR aging over 30 days",
      "Find the vendor contract for our cloud provider",
      "Budget vs actuals for the tax practice YTD",
    ],
    stats: [
      { label: "Reports generated this month", value: "18", hint: "+5 vs last month", icon: FileText, tone: "text-emerald-500" },
      { label: "Documents in repository", value: "1,284", hint: "across 6 categories", icon: FileText, tone: "text-blue-500" },
      { label: "AR balance", value: "$612K", hint: "30-day aging", icon: TrendingUp, tone: "text-violet-500" },
      { label: "AP balance", value: "$184K", hint: "due within 14 days", icon: TrendingUp, tone: "text-amber-500" },
    ],
    quickActions: [],
  },
};

const VOICE_PIN_KEY = "voiceUiPinned";

export function DepartmentDashboard({ dept }: { dept: DepartmentKey }) {
  const meta = META[dept];
  const Icon = meta.icon;
  const { data } = useListAgents();
  const deptAgents = useMemo(
    () => (data?.agents ?? []).filter((a) => a.department === meta.deptKey && a.isActive),
    [data?.agents, meta.deptKey],
  );

  // Chat state — selected agent drives which agent the next message goes to.
  const [selectedAgentId, setSelectedAgentId] = useState<number | null>(null);
  const [seedInput, setSeedInput] = useState<{ value: string; key: number } | null>(null);
  const [fullpage, setFullpage] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(VOICE_PIN_KEY) === "1";
  });

  const chat = useDashboardChat({ agentId: selectedAgentId });
  const voice = useVoiceSession(chat);

  // Default the selected agent to the first available dept agent, and honor
  // ?agent=<name> deep links (used by legacy /hr/conversations?agent=... URLs).
  useEffect(() => {
    if (selectedAgentId != null || deptAgents.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("agent");
    const match = wanted ? deptAgents.find((a) => a.name === wanted) : undefined;
    setSelectedAgentId((match ?? deptAgents[0]).id);
    if (wanted && match) setFullpage(true);
  }, [deptAgents, selectedAgentId]);

  // Voice readiness — same pattern as recruitment dashboard.
  const [voiceReadiness, setVoiceReadiness] = useState<{
    ready: boolean;
    reason?: string;
    message?: string;
  }>({ ready: true });
  useEffect(() => {
    let cancelled = false;
    fetch("/api/me/voice-readiness", { credentials: "include" })
      .then((r) =>
        r.json().catch(() => ({
          ready: false,
          reason: "unavailable",
          message: "Voice unavailable",
        })),
      )
      .then((data: { ready?: boolean; reason?: string; message?: string }) => {
        if (cancelled) return;
        setVoiceReadiness({
          ready: Boolean(data.ready),
          reason: data.reason,
          message: data.message,
        });
      })
      .catch(() => {
        if (!cancelled)
          setVoiceReadiness({
            ready: false,
            reason: "unavailable",
            message: "Voice unavailable",
          });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stopVoiceAndExit = useCallback(() => {
    if (voice.isActive) voice.stop();
    sessionStorage.removeItem(VOICE_PIN_KEY);
    setFullpage(false);
  }, [voice]);

  const onMicClick = useCallback(async () => {
    if (!voiceReadiness.ready) return;
    if (voice.isActive) {
      stopVoiceAndExit();
      return;
    }
    sessionStorage.setItem(VOICE_PIN_KEY, "1");
    setFullpage(true);
    await voice.start();
  }, [voice, voiceReadiness.ready, stopVoiceAndExit]);

  // Promote to fullpage as soon as a voice session resumes after refresh.
  useEffect(() => {
    if (voice.isActive || voice.state === "connecting") {
      sessionStorage.setItem(VOICE_PIN_KEY, "1");
      setFullpage(true);
    }
  }, [voice.isActive, voice.state]);

  useEffect(() => {
    if (!fullpage) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && voice.isActive) {
        e.preventDefault();
        stopVoiceAndExit();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [fullpage, voice.isActive, stopVoiceAndExit]);

  // Quick-action click: switch agent (resetting any in-flight thread), drop a
  // starter prompt into the composer, and promote to the fullpage chat view.
  // We intentionally don't auto-submit so the user can edit the prompt first.
  const pickAgentAndSeed = useCallback(
    (agentName: string | null, prompt: string | null) => {
      const target = agentName
        ? deptAgents.find((a) => a.name === agentName) ?? deptAgents[0]
        : deptAgents[0];
      if (!target) return;
      if (target.id !== selectedAgentId) {
        chat.reset();
        setSelectedAgentId(target.id);
      }
      if (prompt) {
        setSeedInput({ value: prompt, key: Date.now() });
      }
      setFullpage(true);
    },
    [deptAgents, selectedAgentId, chat],
  );

  const showFullpage = fullpage || voice.isActive || voice.state === "connecting";

  if (showFullpage) {
    return (
      <div data-testid={`dept-dashboard-${dept}`}>
        <DashboardChat
          chat={chat}
          variant="fullpage"
          voice={voice}
          voiceReadiness={voiceReadiness}
          onMicClick={onMicClick}
          onStopVoiceAndReturn={stopVoiceAndExit}
          onExitFullpage={() => {
            sessionStorage.removeItem(VOICE_PIN_KEY);
            setFullpage(false);
          }}
          headerTitle={meta.copilotTitle}
          compactPlaceholder={meta.composerPlaceholder}
          fullpagePlaceholder={meta.composerPlaceholder}
          emptyTitle={meta.emptyTitle}
          emptyText={meta.emptyText}
          suggestions={meta.suggestions}
          seedInput={seedInput}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid={`dept-dashboard-${dept}`}>
      <div className="flex items-start gap-4">
        <span className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${meta.bg}`}>
          <Icon className={`h-6 w-6 ${meta.accent}`} />
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{meta.title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{meta.subtitle}</p>
        </div>
      </div>

      <DashboardChat
        chat={chat}
        variant="compact"
        voice={voice}
        voiceReadiness={voiceReadiness}
        onMicClick={onMicClick}
        onStopVoiceAndReturn={stopVoiceAndExit}
        onEnterFullpage={() => setFullpage(true)}
        headerTitle={meta.copilotTitle}
        compactPlaceholder={meta.composerPlaceholder}
        fullpagePlaceholder={meta.composerPlaceholder}
        emptyTitle={meta.emptyTitle}
        emptyText={meta.emptyText}
        suggestions={meta.suggestions}
        seedInput={seedInput}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {meta.stats.map((s) => {
          const SIcon = s.icon;
          return (
            <div key={s.label} className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {s.label}
                </span>
                <SIcon className={`h-4 w-4 ${s.tone}`} />
              </div>
              <div className="mt-2 text-2xl font-bold">{s.value}</div>
              {s.hint && <div className="text-[11px] text-muted-foreground mt-1">{s.hint}</div>}
            </div>
          );
        })}
      </div>

      {meta.quickActions.length > 0 && (
        <section className="rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Quick actions</h2>
            <span className="text-xs text-muted-foreground">Drops a starter prompt into the copilot</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {meta.quickActions.map((q) => {
              const QIcon = q.icon;
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => pickAgentAndSeed(q.agentName, q.prompt)}
                  data-testid={`quick-${dept}-${q.label.replace(/\s+/g, "-").toLowerCase()}`}
                  className="text-left cursor-pointer rounded-lg border p-4 hover:border-primary/40 hover:shadow-sm transition"
                >
                  <div className="flex items-center gap-2">
                    <QIcon className={`h-4 w-4 ${meta.accent}`} />
                    <span className="font-medium text-sm">{q.label}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">{q.description}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Available agents</h2>
          {deptAgents.length > 0 && (
            <span className="text-xs text-muted-foreground">
              <WorkflowIcon className="inline h-3 w-3 mr-1" />
              {deptAgents.length} active
            </span>
          )}
        </div>
        {deptAgents.length === 0 ? (
          <div className="text-sm text-muted-foreground py-6 text-center">
            No agents seeded yet for this module.
          </div>
        ) : (
          <ul className="divide-y">
            {deptAgents.map((a) => (
              <li key={a.id} className="py-3 flex items-start gap-3">
                <span className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${meta.bg} flex-shrink-0`}>
                  <Bot className={`h-4 w-4 ${meta.accent}`} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{a.name}</div>
                  {a.description && (
                    <div className="text-xs text-muted-foreground mt-0.5">{a.description}</div>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => pickAgentAndSeed(a.name, null)}
                  data-testid={`dept-agent-pick-${a.id}`}
                >
                  Chat
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function HrDashboard() {
  return <DepartmentDashboard dept="hr" />;
}
export function LdDashboard() {
  return <DepartmentDashboard dept="ld" />;
}
export function FinanceDashboard() {
  return <DepartmentDashboard dept="finance" />;
}

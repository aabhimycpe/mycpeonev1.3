import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useGetDashboardSummary,
  useGetRecentActivity,
  useListAgents,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Briefcase, Users, TrendingUp, UserPlus, Activity as ActivityIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { DashboardChat } from "@/components/dashboard-chat";
import { useDashboardChat } from "@/components/use-dashboard-chat";
import { useVoiceSession } from "@/components/use-voice-session";
import { useAuth } from "@/lib/auth-context";

const VOICE_PIN_KEY = "voiceUiPinned";
const AGENT_KEY_PREFIX = "mycpe:dashboard:agentId:b";
const THREAD_KEY_PREFIX = "mycpe:dashboard:threadId:b";

// Read the persisted thread id for this business once at mount time.
// We deliberately use sessionStorage (not local) so closing the tab
// drops the thread — that matches the existing "fresh start per tab"
// behavior while letting hard refresh and tab-restore rehydrate.
function readPersistedThreadId(businessId: number | null): number | null {
  if (businessId == null || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${THREAD_KEY_PREFIX}${businessId}`);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export default function Dashboard() {
  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary();
  const { data: activity, isLoading: isActivityLoading } = useGetRecentActivity();
  const { user } = useAuth();
  const businessId = user?.businessId ?? null;

  const { data: agentsData } = useListAgents();
  const activeAgents = useMemo(
    () => (agentsData?.agents ?? []).filter((a) => a.isActive),
    [agentsData],
  );

  const storageKey = businessId ? `${AGENT_KEY_PREFIX}${businessId}` : null;
  const [selectedAgentId, setSelectedAgentId] = useState<number | null>(null);

  // Resolve selected agent once agents + business are known. Prefer the
  // value persisted for this business; fall back to the system Hiring
  // Copilot, then the first active agent.
  useEffect(() => {
    if (!storageKey || activeAgents.length === 0) return;
    if (
      selectedAgentId !== null &&
      activeAgents.some((a) => a.id === selectedAgentId)
    ) {
      return;
    }
    let next: number | null = null;
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && activeAgents.some((a) => a.id === parsed)) {
        next = parsed;
      }
    }
    if (next === null) {
      const systemAgent = activeAgents.find((a) => a.isSystem);
      next = systemAgent?.id ?? activeAgents[0].id;
    }
    setSelectedAgentId(next);
  }, [storageKey, activeAgents, selectedAgentId]);

  // Resolve the persisted thread id once per mount so that a refresh during
  // a chat (including after a file_artifact chip was emitted) rehydrates
  // the conversation — including persisted ui_blocks — from the server.
  const [initialThreadId] = useState<number | null>(() => readPersistedThreadId(businessId));
  const chat = useDashboardChat({ agentId: selectedAgentId, initialThreadId });
  const voice = useVoiceSession(chat);

  // Persist the active thread id whenever it changes so a hard refresh
  // can restore it on next mount. We mirror reset() by clearing the key
  // when chat.threadId returns to null.
  useEffect(() => {
    if (businessId == null || typeof window === "undefined") return;
    const key = `${THREAD_KEY_PREFIX}${businessId}`;
    try {
      if (chat.threadId != null) {
        window.sessionStorage.setItem(key, String(chat.threadId));
      } else {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // sessionStorage may be unavailable (e.g. privacy mode) — ignore.
    }
  }, [chat.threadId, businessId]);

  const selectedAgent = useMemo(
    () =>
      activeAgents.find((a) => a.id === selectedAgentId) ??
      activeAgents.find((a) => a.isSystem) ??
      activeAgents[0] ??
      null,
    [activeAgents, selectedAgentId],
  );
  // Only override the component's default placeholders for non-Hiring-Copilot
  // agents — keep the recruitment-flavored copy verbatim when the seeded
  // Hiring Copilot is selected, to avoid regressing the original experience.
  const isHiringCopilot =
    selectedAgent?.isSystem === true &&
    selectedAgent.department === "recruitment";
  const compactPlaceholder =
    selectedAgent && !isHiringCopilot
      ? `Ask ${selectedAgent.name}…`
      : undefined;
  const fullpagePlaceholder =
    selectedAgent && !isHiringCopilot
      ? `Message ${selectedAgent.name}…`
      : undefined;

  const handleAgentChange = useCallback(
    (agentId: number) => {
      if (agentId === selectedAgentId) return;
      if (storageKey && typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, String(agentId));
      }
      // Reset the active thread so the next message is sent under the new
      // agent (the thread route is bound to its original agentId).
      chat.reset();
      setSelectedAgentId(agentId);
    },
    [selectedAgentId, storageKey, chat],
  );

  // Lazy init from sessionStorage so a refresh during a voice call lands
  // back in the full-page view immediately (matches resumable voice session).
  const [fullpage, setFullpage] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(VOICE_PIN_KEY) === "1";
  });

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
    // Pin BEFORE start so a fast refresh during the connect handshake still
    // resumes into the full-page view.
    sessionStorage.setItem(VOICE_PIN_KEY, "1");
    setFullpage(true);
    await voice.start();
  }, [voice, voiceReadiness.ready, stopVoiceAndExit]);

  // Promote to fullpage as soon as voice activity begins from any path
  // (e.g. resumed voice session on remount).
  useEffect(() => {
    if (voice.isActive || voice.state === "connecting") {
      sessionStorage.setItem(VOICE_PIN_KEY, "1");
      setFullpage(true);
    }
  }, [voice.isActive, voice.state]);

  // Esc: stop voice and return to dashboard from full-page view.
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

  const showFullpage = fullpage || voice.isActive || voice.state === "connecting";

  if (showFullpage) {
    return (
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
        agents={activeAgents}
        selectedAgentId={selectedAgentId}
        onAgentChange={handleAgentChange}
        compactPlaceholder={compactPlaceholder}
        fullpagePlaceholder={fullpagePlaceholder}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Overview</h2>
        <p className="text-muted-foreground">Here's what's happening with your recruitment pipeline today.</p>
      </div>

      <DashboardChat
        chat={chat}
        variant="compact"
        voice={voice}
        voiceReadiness={voiceReadiness}
        onMicClick={onMicClick}
        onStopVoiceAndReturn={stopVoiceAndExit}
        onEnterFullpage={() => setFullpage(true)}
        agents={activeAgents}
        selectedAgentId={selectedAgentId}
        onAgentChange={handleAgentChange}
        compactPlaceholder={compactPlaceholder}
        fullpagePlaceholder={fullpagePlaceholder}
      />

      {isSummaryLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-4 rounded-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16 mb-2" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : summary ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Jobs</CardTitle>
              <Briefcase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.totalJobs}</div>
              <p className="text-xs text-muted-foreground">
                <span className="text-emerald-500 font-medium">{summary.publishedJobs}</span> active, {summary.draftJobs} draft
              </p>
            </CardContent>
          </Card>
          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Candidates</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.totalCandidates}</div>
              <p className="text-xs text-muted-foreground">Across all pipelines</p>
            </CardContent>
          </Card>
          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">New This Week</CardTitle>
              <UserPlus className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.newCandidatesThisWeek}</div>
              <p className="text-xs text-muted-foreground">
                <span className="text-emerald-500 font-medium flex items-center inline-flex">
                  <TrendingUp className="h-3 w-3 mr-1" /> +12%
                </span> from last week
              </p>
            </CardContent>
          </Card>
          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Avg Match Score</CardTitle>
              <ActivityIcon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.avgMatchScore}%</div>
              <p className="text-xs text-muted-foreground">Based on skill requirements</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Pipeline Breakdown</CardTitle>
            <CardDescription>Candidates currently in each stage</CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            {summary?.pipeline && (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.pipeline}>
                    <XAxis 
                      dataKey="stage" 
                      stroke="#888888" 
                      fontSize={12} 
                      tickLine={false} 
                      axisLine={false} 
                      tickFormatter={(value) => value.charAt(0).toUpperCase() + value.slice(1)}
                    />
                    <YAxis 
                      stroke="#888888" 
                      fontSize={12} 
                      tickLine={false} 
                      axisLine={false} 
                      tickFormatter={(value) => `${value}`} 
                    />
                    <Tooltip 
                      cursor={{fill: 'var(--color-muted)'}}
                      contentStyle={{ borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-card)' }}
                    />
                    <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest actions across your team</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {isActivityLoading ? (
                Array(4).fill(0).map((_, i) => (
                  <div key={i} className="flex items-center space-x-4">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-[200px]" />
                      <Skeleton className="h-3 w-[100px]" />
                    </div>
                  </div>
                ))
              ) : activity?.slice(0, 4).map((act) => (
                <div key={act.id} className="flex items-start space-x-4">
                  <div className="bg-muted rounded-full p-2">
                    {act.type.includes('job') ? <Briefcase className="h-4 w-4 text-primary" /> : <Users className="h-4 w-4 text-accent" />}
                  </div>
                  <div className="flex-1 space-y-1">
                    <p className="text-sm font-medium leading-none">
                      <span className="font-semibold">{act.actor}</span> {act.message}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(act.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {!isActivityLoading && (activity?.length ?? 0) > 0 && (
              <div className="mt-6 pt-4 border-t">
                <Link href="/activity" className="text-sm text-primary hover:underline font-medium">
                  View All Activity →
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

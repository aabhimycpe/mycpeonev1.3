import { useMemo } from "react";
import { Link } from "wouter";
import {
  Briefcase,
  Building,
  GraduationCap,
  Calculator,
  ShieldAlert,
  Users,
  Sparkles,
  MessagesSquare,
  ArrowRight,
  Activity as ActivityIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  useGetDashboardSummary,
  getGetDashboardSummaryQueryKey,
  useGetRecentActivity,
  getGetRecentActivityQueryKey,
  useListBusinessUsers,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import { MODULE_ORDER } from "@/lib/home-route";
import { META as DEPT_META, type DepartmentKey } from "@/pages/department-dashboard";

type ModuleStatus = "live" | "sample" | "soon";

type ModuleCardMeta = {
  name: string;
  icon: React.ElementType;
  tone: string;
  bg: string;
  rootHref: string;
  status: ModuleStatus;
};

const CARD_META: Record<string, ModuleCardMeta> = {
  recruitment: {
    name: "Recruitment",
    icon: Briefcase,
    tone: "text-primary",
    bg: "bg-primary/10",
    rootHref: "/recruitment",
    status: "live",
  },
  hr: {
    name: "HR & Admin",
    icon: Building,
    tone: "text-violet-500",
    bg: "bg-violet-500/10",
    rootHref: "/hr",
    status: "sample",
  },
  ld: {
    name: "Learning & Dev",
    icon: GraduationCap,
    tone: "text-amber-500",
    bg: "bg-amber-500/10",
    rootHref: "/ld",
    status: "sample",
  },
  finance: {
    name: "Finance & Admin",
    icon: Calculator,
    tone: "text-emerald-500",
    bg: "bg-emerald-500/10",
    rootHref: "/finance",
    status: "sample",
  },
  it: {
    name: "IT",
    icon: ShieldAlert,
    tone: "text-sky-500",
    bg: "bg-sky-500/10",
    rootHref: "/modules/it",
    status: "soon",
  },
};

type CardStat = { label: string; value: string };

function StatusBadge({ status }: { status: ModuleStatus }) {
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Live
      </span>
    );
  }
  if (status === "sample") {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
        Sample data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
      Coming soon
    </span>
  );
}

const QUICK_ACTIONS = [
  {
    label: "Manage Users",
    description: "Invite teammates and control module access",
    href: "/users",
    icon: Users,
    tone: "text-primary",
    bg: "bg-primary/10",
  },
  {
    label: "AI Agentic World",
    description: "Configure agents, workflows and integrations",
    href: "/agent-settings",
    icon: Sparkles,
    tone: "text-violet-500",
    bg: "bg-violet-500/10",
  },
  {
    label: "AI Communication",
    description: "Triage and reply across connected channels",
    href: "/ai-communication",
    icon: MessagesSquare,
    tone: "text-sky-500",
    bg: "bg-sky-500/10",
  },
  {
    label: "Copilot",
    description: "Ask the assistant to get things done",
    href: "/copilot",
    icon: Sparkles,
    tone: "text-amber-500",
    bg: "bg-amber-500/10",
  },
] as const;

export default function HomePage() {
  const { user } = useAuth();
  const allowed = useMemo(() => new Set(user?.allowedModules ?? []), [user?.allowedModules]);
  const hasRecruitment = allowed.has("recruitment");

  const { data: summary, isLoading: isSummaryLoading } = useGetDashboardSummary({
    query: { enabled: hasRecruitment, queryKey: getGetDashboardSummaryQueryKey() },
  });
  const { data: activity, isLoading: isActivityLoading } = useGetRecentActivity({
    query: { enabled: hasRecruitment, queryKey: getGetRecentActivityQueryKey() },
  });
  const { data: users } = useListBusinessUsers();

  const enabledModules = MODULE_ORDER.filter((m) => allowed.has(m));
  const firstName = user?.name?.split(" ")[0] ?? "there";

  const totalSeats = users?.length ?? 0;
  const adminSeats = users?.filter((u) => u.role === "business_admin").length ?? 0;

  function statsForModule(key: string): CardStat[] {
    if (key === "recruitment") {
      if (!summary) return [];
      return [
        { label: "Open jobs", value: String(summary.publishedJobs) },
        { label: "Candidates", value: String(summary.totalCandidates) },
        { label: "New this week", value: String(summary.newCandidatesThisWeek) },
      ];
    }
    if (key === "hr" || key === "ld" || key === "finance") {
      return DEPT_META[key as DepartmentKey].stats
        .slice(0, 3)
        .map((s) => ({ label: s.label, value: s.value }));
    }
    return [];
  }

  return (
    <div className="space-y-6" data-testid="business-admin-home">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {firstName}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {user?.businessName ? `${user.businessName} · ` : ""}
            Here's an overview of everything across your business.
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          {enabledModules.length} module{enabledModules.length === 1 ? "" : "s"} active
        </span>
      </div>

      {/* Module summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {enabledModules.map((key) => {
          const meta = CARD_META[key];
          if (!meta) return null;
          const Icon = meta.icon;
          const stats = statsForModule(key);
          const loadingStats = key === "recruitment" && isSummaryLoading;
          return (
            <Card key={key} className="flex flex-col hover:border-primary/40 transition-colors" data-testid={`home-module-${key}`}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${meta.bg}`}>
                      <Icon className={`h-5 w-5 ${meta.tone}`} />
                    </span>
                    <CardTitle className="text-base">{meta.name}</CardTitle>
                  </div>
                  <StatusBadge status={meta.status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col">
                {meta.status === "soon" ? (
                  <p className="text-sm text-muted-foreground flex-1">
                    This module isn't available yet. We'll let you know when it's ready.
                  </p>
                ) : loadingStats ? (
                  <div className="grid grid-cols-3 gap-2 flex-1">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="space-y-2">
                        <Skeleton className="h-6 w-10" />
                        <Skeleton className="h-3 w-14" />
                      </div>
                    ))}
                  </div>
                ) : stats.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 flex-1">
                    {stats.map((s) => (
                      <div key={s.label}>
                        <div className="text-xl font-bold leading-tight">{s.value}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">{s.label}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground flex-1">No data yet.</p>
                )}
                {meta.status !== "soon" && (
                  <Link
                    href={meta.rootHref}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    data-testid={`home-open-${key}`}
                  >
                    Open {meta.name}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Activity + quick actions / team */}
      <div className="grid gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
            <CardDescription>Latest actions across your business</CardDescription>
          </CardHeader>
          <CardContent>
            {!hasRecruitment ? (
              <div className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
                <ActivityIcon className="h-4 w-4" />
                Activity will appear here as your team works across modules.
              </div>
            ) : isActivityLoading ? (
              <div className="space-y-5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-[220px]" />
                      <Skeleton className="h-3 w-[90px]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (activity?.length ?? 0) === 0 ? (
              <div className="py-6 text-sm text-muted-foreground">No recent activity yet.</div>
            ) : (
              <div className="space-y-5">
                {activity?.slice(0, 5).map((act) => (
                  <div key={act.id} className="flex items-start gap-4">
                    <div className="bg-muted rounded-full p-2">
                      {act.type.includes("job") ? (
                        <Briefcase className="h-4 w-4 text-primary" />
                      ) : (
                        <Users className="h-4 w-4 text-accent" />
                      )}
                    </div>
                    <div className="flex-1 space-y-1">
                      <p className="text-sm leading-none">
                        <span className="font-semibold">{act.actor}</span> {act.message}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(act.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-3 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Team</CardTitle>
              <CardDescription>People in {user?.businessName ?? "your business"}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3">
                  <div className="text-2xl font-bold">{totalSeats}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Total members</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-2xl font-bold">{adminSeats}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">Admins</div>
                </div>
              </div>
              <Link
                href="/users"
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Manage users
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {QUICK_ACTIONS.map((q) => {
                const QIcon = q.icon;
                return (
                  <Link
                    key={q.label}
                    href={q.href}
                    className="flex items-center gap-3 rounded-lg border p-3 hover:border-primary/40 hover:bg-accent/5 transition-colors"
                    data-testid={`home-quick-${q.label.replace(/\s+/g, "-").toLowerCase()}`}
                  >
                    <span className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${q.bg} flex-shrink-0`}>
                      <QIcon className={`h-4 w-4 ${q.tone}`} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{q.label}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{q.description}</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

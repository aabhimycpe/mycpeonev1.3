import { useState } from "react";
import { useParams, useSearch, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  RefreshCw,
  Sparkles,
  Mail,
  MessageSquare,
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  Reply,
  ExternalLink,
  Plus,
  Briefcase,
  Cake,
  History,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import {
  type Channel,
  type Interaction,
  apiGet,
  apiPost,
  decodeEntities,
  openInteractionLink,
  formatStamp,
  buildReplyDraft,
  ComposeDialog,
  FullEmailDialog,
  type ComposeInitial,
} from "@/components/ai-communication/messaging";

type Contact = {
  id: number;
  email: string;
  displayName: string | null;
  companyDomain: string | null;
  designation: string | null;
  birthday: string | null;
  lastInteractionAt: string | null;
  interactionCount: number;
  emailCount: number;
  teamsCount: number;
};

type ProfileData = {
  firstContactAt: string | null;
  lastContactAt: string | null;
  relationshipNature: string;
  topBusinessTopics: string[];
  channelMix: { email: number; teams_dm: number };
  responseTimeEstimate: string;
  summary: string;
};

type PeriodWindow = "3m" | "6m" | "12m" | "all";

const PERIOD_WINDOWS: { value: PeriodWindow; label: string }[] = [
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "12m", label: "1 year" },
  { value: "all", label: "All time" },
];

type PeriodSummaryData = {
  window: PeriodWindow;
  summary: string;
  topTopics: string[];
  stats: {
    total: number;
    email: number;
    teams: number;
    inbound: number;
    outbound: number;
    firstAt: string | null;
    lastAt: string | null;
    responseTimeEstimate: string;
    cadence: string;
  };
  trend: {
    direction: "up" | "down" | "steady" | "none";
    label: string;
    currentCount: number;
    previousCount: number;
  };
};

function initialsFor(email: string, displayName: string | null): string {
  return (displayName || email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function fmtDate(d: string | null): string {
  return d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—";
}

// Birthday arrives as a date-only "YYYY-MM-DD" string. Render month + day
// (year is rarely meaningful for a birthday). Parse explicitly to avoid the
// UTC-vs-local off-by-one that `new Date("YYYY-MM-DD")` can cause.
function fmtBirthday(d: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "long", day: "numeric" });
}

function TrendBadge({
  trend,
}: {
  trend: PeriodSummaryData["trend"];
}) {
  const styles =
    trend.direction === "up"
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
      : trend.direction === "down"
        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
        : "bg-muted text-muted-foreground";
  const Icon =
    trend.direction === "up"
      ? TrendingUp
      : trend.direction === "down"
        ? TrendingDown
        : Minus;
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${styles}`}
      data-testid="period-trend"
    >
      <Icon className="h-4 w-4" />
      <span>{trend.label}</span>
      <span className="opacity-70">
        ({trend.currentCount} vs {trend.previousCount})
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm font-medium text-foreground">{value}</div>
    </div>
  );
}

export default function AiCommunicationProfileDetailPage() {
  const { contactId } = useParams<{ contactId: string }>();
  const searchStr = useSearch();
  const scope: "mine" | "firm" =
    new URLSearchParams(searchStr).get("scope") === "firm" ? "firm" : "mine";
  const id = Number(contactId);
  const { toast } = useToast();
  const qc = useQueryClient();

  const profiledQ = useQuery({
    queryKey: ["ai-comm-profiled", scope],
    queryFn: () =>
      apiGet<{ contacts: Contact[] }>(
        `/api/ai-communication/profiled-contacts?scope=${scope}`,
      ),
  });
  const contact = profiledQ.data?.contacts.find((c) => c.id === id) ?? null;

  // The profiled-contacts endpoint doesn't expose teamsReachable, so pull it
  // from the contacts list (same source the Conversation page uses) where it is
  // derived from Teams history OR a resolved Microsoft 365 identity (aad_id).
  const contactsQ = useQuery({
    queryKey: ["ai-comm-contacts", scope],
    queryFn: () =>
      apiGet<{ contacts: { id: number; teamsReachable: boolean }[] }>(
        `/api/ai-communication/contacts?scope=${scope}`,
      ),
  });

  const profileQ = useQuery({
    queryKey: ["ai-comm-profile", id, scope],
    queryFn: () =>
      apiGet<{
        profile: {
          contactId: number;
          data: ProfileData;
          interactionCount: number;
          generatedAt: string;
        };
      }>(`/api/ai-communication/contacts/${id}/profile?scope=${scope}`),
    enabled: Number.isFinite(id),
  });

  const timelineQ = useQuery({
    queryKey: ["ai-comm-timeline", id, scope],
    queryFn: () =>
      apiGet<{ interactions: Interaction[] }>(
        `/api/ai-communication/contacts/${id}/timeline?scope=${scope}&limit=150`,
      ),
    enabled: Number.isFinite(id),
  });

  const refreshMut = useMutation({
    mutationFn: () =>
      apiPost(
        `/api/ai-communication/contacts/${id}/profile/refresh?scope=${scope}`,
      ),
    onSuccess: () => {
      toast({ title: "Profile refreshed" });
      qc.invalidateQueries({ queryKey: ["ai-comm-profile", id] });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Refresh failed",
        description: err.message,
      }),
  });

  // "Relationship over time" — look-back-window summaries.
  const [periodWindow, setPeriodWindow] = useState<PeriodWindow>("3m");
  const periodQ = useQuery({
    queryKey: ["ai-comm-period", id, scope, periodWindow],
    queryFn: () =>
      apiGet<{
        summary: {
          contactId: number;
          window: PeriodWindow;
          data: PeriodSummaryData;
          interactionCount: number;
          generatedAt: string;
        };
      }>(
        `/api/ai-communication/contacts/${id}/period-summary?scope=${scope}&window=${periodWindow}`,
      ),
    enabled: Number.isFinite(id),
  });
  const periodRefreshMut = useMutation({
    mutationFn: () =>
      apiPost(
        `/api/ai-communication/contacts/${id}/period-summary/refresh?scope=${scope}&window=${periodWindow}`,
      ),
    onSuccess: () => {
      toast({ title: "Summary refreshed" });
      qc.invalidateQueries({
        queryKey: ["ai-comm-period", id, scope, periodWindow],
      });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Refresh failed",
        description: err.message,
      }),
  });

  // Compose / reply dialog state and the full-email viewer.
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeInitial, setComposeInitial] = useState<ComposeInitial>({
    channel: "email",
    subject: "",
    body: "",
  });
  const [fullEmail, setFullEmail] = useState<Interaction | null>(null);

  function openCompose(ch: Channel) {
    setComposeInitial({ channel: ch, subject: "", body: "" });
    setComposeOpen(true);
  }

  function openReply(interaction: Interaction) {
    const senderName = contact?.displayName || contact?.email || "them";
    setComposeInitial({
      ...buildReplyDraft(interaction, senderName),
      focusBodyTop: true,
    });
    setFullEmail(null);
    setComposeOpen(true);
  }

  const profile = profileQ.data?.profile;
  const interactions = timelineQ.data?.interactions ?? [];
  const emailItems = interactions.filter((i) => i.channel === "email");
  const teamsItems = interactions.filter((i) => i.channel === "teams_dm");
  // Prefer the backend-derived reachability (Teams history OR aad_id identity);
  // fall back to "has Teams history" until the contacts list resolves.
  const teamsReachable =
    contactsQ.data?.contacts.find((c) => c.id === id)?.teamsReachable ??
    (contact?.teamsCount ?? 0) > 0;
  const channelMix = profile
    ? `${profile.data.channelMix.email} email · ${profile.data.channelMix.teams_dm} Teams`
    : "—";

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-2">
      <Link
        href={`/ai-communication/profiling?scope=${scope}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        data-testid="link-back-to-board"
      >
        <ArrowLeft className="h-4 w-4" /> Back to board
      </Link>

      {/* Contact header */}
      <div className="flex items-start gap-5">
        <Avatar className="h-20 w-20 ring-1 ring-border">
          <AvatarFallback className="bg-primary/10 text-xl font-medium text-primary">
            {contact ? initialsFor(contact.email, contact.displayName) : "…"}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0 pt-1">
          <h1 className="text-2xl font-semibold tracking-tight truncate">
            {contact?.displayName || contact?.email || `Contact #${id}`}
          </h1>
          {contact && (
            <p className="mt-0.5 text-sm text-muted-foreground truncate">
              {contact.email}
              {contact.companyDomain ? ` · ${contact.companyDomain}` : ""}
            </p>
          )}
          {contact && (contact.designation || contact.birthday) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {contact.designation && (
                <span
                  className="inline-flex items-center gap-1.5 truncate"
                  data-testid="text-contact-designation"
                >
                  <Briefcase className="h-4 w-4 shrink-0" />
                  <span className="truncate text-foreground">
                    {contact.designation}
                  </span>
                </span>
              )}
              {contact.birthday && fmtBirthday(contact.birthday) && (
                <span
                  className="inline-flex items-center gap-1.5"
                  data-testid="text-contact-birthday"
                >
                  <Cake className="h-4 w-4 shrink-0" />
                  <span className="text-foreground">
                    {fmtBirthday(contact.birthday)}
                  </span>
                </span>
              )}
            </div>
          )}
          {contact && (
            <div className="mt-3 flex items-center gap-5 text-sm">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Mail className="h-4 w-4" />
                <span className="font-medium text-foreground">
                  {contact.emailCount}
                </span>{" "}
                emails
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <MessageSquare className="h-4 w-4" />
                <span className="font-medium text-foreground">
                  {contact.teamsCount}
                </span>{" "}
                Teams DMs
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => refreshMut.mutate()}
            disabled={refreshMut.isPending || !Number.isFinite(id)}
            data-testid="button-refresh-profile"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${refreshMut.isPending ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {refreshMut.isPending ? (
            <span
              className="text-[11px] text-muted-foreground"
              data-testid="text-last-refreshed"
            >
              Refreshing…
            </span>
          ) : (
            profile && (
              <span
                className="text-[11px] text-muted-foreground"
                data-testid="text-last-refreshed"
              >
                Last refreshed{" "}
                {new Date(profile.generatedAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            )
          )}
        </div>
      </div>

      {/* AI Dossier */}
      <Card className="overflow-hidden border-border/60 shadow-sm">
        <div className="flex items-center gap-2 border-b border-border/60 bg-muted/30 px-6 py-3.5">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight">AI Dossier</h2>
          {profile && (
            <span className="ml-auto text-xs text-muted-foreground">
              Built from {profile.interactionCount} interactions
            </span>
          )}
        </div>

        {profileQ.isLoading ? (
          <p className="px-6 py-8 text-sm text-muted-foreground">
            Building dossier…
          </p>
        ) : !profile ? (
          <p className="px-6 py-8 text-sm text-muted-foreground">
            No dossier available.
          </p>
        ) : (
          <div className="space-y-6 px-6 py-6">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Relationship
              </div>
              <p
                className="mt-1.5 text-base font-medium leading-snug"
                data-testid="profile-relationship"
              >
                {profile.data.relationshipNature}
              </p>
            </div>

            {profile.data.summary && (
              <p
                className="text-[15px] leading-relaxed text-foreground/90"
                data-testid="profile-summary"
              >
                {profile.data.summary}
              </p>
            )}

            {profile.data.topBusinessTopics.length > 0 && (
              <div>
                <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Top topics
                </div>
                <div className="flex flex-wrap gap-2">
                  {profile.data.topBusinessTopics.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border/60 pt-5 sm:grid-cols-4">
              <Stat label="First contact" value={fmtDate(profile.data.firstContactAt)} />
              <Stat label="Last contact" value={fmtDate(profile.data.lastContactAt)} />
              <Stat label="Response time" value={profile.data.responseTimeEstimate} />
              <Stat label="Channel mix" value={channelMix} />
            </div>
          </div>
        )}
      </Card>

      {/* Relationship over time */}
      <Card className="overflow-hidden border-border/60 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/30 px-6 py-3.5">
          <History className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight">
            Relationship over time
          </h2>
          <div className="ml-auto flex items-center gap-1.5">
            <div className="flex rounded-md border border-border/60 p-0.5">
              {PERIOD_WINDOWS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => setPeriodWindow(w.value)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    periodWindow === w.value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid={`period-window-${w.value}`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => periodRefreshMut.mutate()}
              disabled={periodRefreshMut.isPending || !Number.isFinite(id)}
              data-testid="button-refresh-period"
              title="Regenerate this window"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${periodRefreshMut.isPending ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </div>

        {periodQ.isLoading || periodRefreshMut.isPending ? (
          <p className="px-6 py-8 text-sm text-muted-foreground">
            Analyzing this period…
          </p>
        ) : !periodQ.data ? (
          <p className="px-6 py-8 text-sm text-muted-foreground">
            No summary available.
          </p>
        ) : (
          (() => {
            const p = periodQ.data.summary.data;
            const windowLabel =
              PERIOD_WINDOWS.find((w) => w.value === p.window)?.label ?? "";
            if (p.stats.total === 0) {
              return (
                <p className="px-6 py-8 text-sm text-muted-foreground">
                  No recorded communication in the last {windowLabel.toLowerCase()}.
                </p>
              );
            }
            return (
              <div className="space-y-6 px-6 py-6">
                {p.trend.direction !== "none" && (
                  <TrendBadge trend={p.trend} />
                )}

                <p
                  className="text-[15px] leading-relaxed text-foreground/90"
                  data-testid="period-summary"
                >
                  {p.summary}
                </p>

                {p.topTopics.length > 0 && (
                  <div>
                    <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Discussed
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {p.topTopics.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border/60 pt-5 sm:grid-cols-4">
                  <Stat label="Messages" value={String(p.stats.total)} />
                  <Stat
                    label="Channels"
                    value={`${p.stats.email} email · ${p.stats.teams} Teams`}
                  />
                  <Stat
                    label="Sent / received"
                    value={`${p.stats.outbound} / ${p.stats.inbound}`}
                  />
                  <Stat label="Cadence" value={p.stats.cadence} />
                  <Stat label="First in window" value={fmtDate(p.stats.firstAt)} />
                  <Stat label="Last in window" value={fmtDate(p.stats.lastAt)} />
                  <Stat
                    label="Response time"
                    value={p.stats.responseTimeEstimate}
                  />
                </div>
              </div>
            );
          })()
        )}
      </Card>

      {/* Channel cards */}
      <div className="grid gap-6 md:grid-cols-2">
        <ChannelCard
          channel="email"
          title="Outlook"
          icon={Mail}
          accent="blue"
          emptyLabel="No Outlook messages"
          loading={timelineQ.isLoading}
          items={emailItems}
          onViewFull={(i) => setFullEmail(i)}
          onReply={openReply}
          onCompose={() => openCompose("email")}
          composeLabel="New email"
        />
        <ChannelCard
          channel="teams_dm"
          title="Teams"
          icon={MessageSquare}
          accent="violet"
          emptyLabel="No Teams messages"
          loading={timelineQ.isLoading}
          items={teamsItems}
          onViewFull={(i) => setFullEmail(i)}
          onReply={openReply}
          onCompose={teamsReachable ? () => openCompose("teams_dm") : undefined}
          composeLabel="New Teams DM"
        />
      </div>

      {contact && (
        <ComposeDialog
          open={composeOpen}
          onOpenChange={setComposeOpen}
          contactId={id}
          contactEmail={contact.email}
          contactDisplayName={contact.displayName}
          initial={composeInitial}
        />
      )}

      {contact && (
        <FullEmailDialog
          open={fullEmail != null}
          onOpenChange={(open) => {
            if (!open) setFullEmail(null);
          }}
          contactId={id}
          contactEmail={contact.email}
          contactDisplayName={contact.displayName}
          interaction={fullEmail}
          onReply={openReply}
        />
      )}
    </div>
  );
}

const ACCENTS = {
  blue: {
    headerIcon: "text-blue-600 dark:text-blue-400",
    bar: "bg-blue-50/60 dark:bg-blue-950/30",
    rail: "border-blue-100 dark:border-blue-900/50",
    action:
      "text-blue-700 hover:bg-blue-100/70 dark:text-blue-300 dark:hover:bg-blue-400/15",
  },
  violet: {
    headerIcon: "text-violet-600 dark:text-violet-400",
    bar: "bg-violet-50/60 dark:bg-violet-950/30",
    rail: "border-violet-100 dark:border-violet-900/50",
    action:
      "text-violet-700 hover:bg-violet-100/70 dark:text-violet-300 dark:hover:bg-violet-400/15",
  },
} as const;

function ChannelCard({
  channel,
  title,
  icon: Icon,
  accent,
  emptyLabel,
  loading,
  items,
  onViewFull,
  onReply,
  onCompose,
  composeLabel,
}: {
  channel: Channel;
  title: string;
  icon: typeof Mail;
  accent: keyof typeof ACCENTS;
  emptyLabel: string;
  loading: boolean;
  items: Interaction[];
  onViewFull: (i: Interaction) => void;
  onReply: (i: Interaction) => void;
  onCompose?: () => void;
  composeLabel: string;
}) {
  const a = ACCENTS[accent];
  const isEmail = channel === "email";
  return (
    <Card className="flex flex-col overflow-hidden border-border/60 shadow-sm">
      <div
        className={`flex items-center gap-2 border-b border-border/60 px-5 py-3.5 ${a.bar}`}
      >
        <Icon className={`h-4 w-4 ${a.headerIcon}`} />
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        <span className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {items.length} {items.length === 1 ? "message" : "messages"}
          </span>
          {onCompose && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={onCompose}
              data-testid={`compose-${channel}`}
              title={composeLabel}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              {isEmail ? "New" : "New DM"}
            </Button>
          )}
        </span>
      </div>

      <div className="flex-1 px-5 py-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="space-y-4">
            {items.map((i) => {
              const outbound = i.direction === "outbound";
              return (
                <li
                  key={i.id}
                  className={`border-l-2 pl-3 ${a.rail}`}
                  data-testid={`interaction-${i.id}`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        outbound ? "text-primary" : "text-emerald-600"
                      }`}
                    >
                      {outbound ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownLeft className="h-3 w-3" />
                      )}
                      {outbound ? "Sent" : "Received"}
                    </span>
                    <span>·</span>
                    <span>{formatStamp(i.sentAt)}</span>
                  </div>
                  {isEmail && i.subject && (
                    <div className="mt-1 text-sm font-medium leading-snug">
                      {decodeEntities(i.subject)}
                    </div>
                  )}
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                    {decodeEntities(i.snippet) || "(no preview)"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
                    {isEmail && (
                      <button
                        type="button"
                        onClick={() => onViewFull(i)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${a.action}`}
                        data-testid={`view-email-${i.id}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View full email
                      </button>
                    )}
                    {isEmail && (
                      <button
                        type="button"
                        onClick={() => onReply(i)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${a.action}`}
                        data-testid={`reply-email-${i.id}`}
                      >
                        <Reply className="h-3.5 w-3.5" />
                        Reply
                      </button>
                    )}
                    {i.webLink && (
                      <a
                        href={i.webLink}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          openInteractionLink(channel, i.webLink!);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${a.action}`}
                        data-testid={`open-external-${i.id}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open in {isEmail ? "Outlook" : "Teams"}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  RefreshCw,
  Mail,
  MessageSquare,
  Users,
  User,
  Inbox,
  ListChecks,
  Sparkles,
  Clock,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import {
  apiGet,
  apiPost,
  decodeEntities,
  openInteractionLink,
} from "@/components/ai-communication/messaging";

type Priority = "high" | "medium" | "low";

type TriageItem = {
  contactId: number;
  email: string;
  displayName: string | null;
  channel: "email" | "teams_dm";
  subject: string | null;
  snippet: string;
  webLink: string | null;
  waitingSince: string;
  priority: Priority;
  reason: string;
};

type ActionItem = {
  text: string;
  contactId: number;
  contactName: string;
};

type TriageData = {
  items: TriageItem[];
  actionItems: ActionItem[];
  aiUsed: boolean;
};

type TriageResponse = {
  scope: "mine" | "firm";
  triage: {
    data: TriageData;
    itemCount: number;
    generatedAt: string;
  } | null;
};

type Scope = "mine" | "firm";

function initialsFor(name: string): string {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function waitingLabel(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d`;
  const mo = Math.floor(d / 30);
  return `${mo}mo`;
}

function generatedAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

const PRIORITY_STYLES: Record<
  Priority,
  { dot: string; badge: string; label: string }
> = {
  high: {
    dot: "bg-red-500",
    badge:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/60",
    label: "High",
  },
  medium: {
    dot: "bg-amber-500",
    badge:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60",
    label: "Medium",
  },
  low: {
    dot: "bg-slate-400",
    badge:
      "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300 dark:border-slate-800",
    label: "Low",
  },
};

function TriageRow({ item }: { item: TriageItem }) {
  const who = item.displayName || item.email;
  const styles = PRIORITY_STYLES[item.priority];
  const isEmail = item.channel === "email";
  return (
    <Card
      className="flex items-start gap-3 border-border/60 p-4 shadow-sm transition-colors hover:border-primary/30"
      data-testid={`triage-item-${item.contactId}`}
    >
      <span
        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${styles.dot}`}
        aria-hidden
      />
      <Avatar className="h-10 w-10 shrink-0">
        <AvatarFallback className="text-[11px] font-medium">
          {initialsFor(who)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link
            href={`/ai-communication/conversation`}
            className="truncate text-sm font-semibold hover:underline"
            data-testid={`triage-contact-${item.contactId}`}
          >
            {who}
          </Link>
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${styles.badge}`}
          >
            {styles.label}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
            {isEmail ? (
              <Mail className="h-3 w-3" />
            ) : (
              <MessageSquare className="h-3 w-3" />
            )}
            {isEmail ? "Email" : "Teams"}
          </span>
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
            <Clock className="h-3 w-3" />
            {waitingLabel(item.waitingSince)}
          </span>
        </div>
        {item.subject && (
          <div className="mt-0.5 truncate text-xs font-medium text-foreground/80">
            {decodeEntities(item.subject)}
          </div>
        )}
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
          {decodeEntities(item.snippet) || "(no preview)"}
        </p>
        <div className="mt-2 flex items-start gap-1.5 rounded-md bg-muted/50 px-2.5 py-1.5">
          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
          <span className="text-[11px] leading-relaxed text-foreground/80">
            {item.reason}
          </span>
        </div>
      </div>
      {item.webLink && (
        <button
          type="button"
          onClick={() => openInteractionLink(item.channel, item.webLink!)}
          className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title="Open message"
          data-testid={`triage-open-${item.contactId}`}
        >
          <ExternalLink className="h-4 w-4" />
        </button>
      )}
    </Card>
  );
}

export default function AiCommunicationTriagePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAdmin = user?.role === "business_admin" || user?.role === "superadmin";
  const [scope, setScope] = useState<Scope>("mine");

  const triageQ = useQuery({
    queryKey: ["ai-comm-triage", scope],
    queryFn: () =>
      apiGet<TriageResponse>(`/api/ai-communication/triage?scope=${scope}`),
  });

  const refreshMut = useMutation({
    mutationFn: () =>
      apiPost<TriageResponse>(
        `/api/ai-communication/triage/refresh?scope=${scope}`,
      ),
    onSuccess: (data) => {
      qc.setQueryData(["ai-comm-triage", scope], data);
      toast({
        title: "Triage refreshed",
        description: `${data.triage?.itemCount ?? 0} conversation(s) awaiting reply.`,
      });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Refresh failed",
        description: err.message,
      }),
  });

  const data = triageQ.data?.triage?.data ?? null;
  const items = data?.items ?? [];
  const actionItems = data?.actionItems ?? [];
  const generatedAt = triageQ.data?.triage?.generatedAt ?? null;

  const counts = useMemo(() => {
    const c = { high: 0, medium: 0, low: 0 };
    for (const i of items) c[i.priority] += 1;
    return c;
  }, [items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Triage</h1>
          <p className="text-sm text-muted-foreground">
            Conversations awaiting your reply, ranked by priority.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <div
              role="tablist"
              aria-label="Triage view"
              className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1"
            >
              <button
                role="tab"
                aria-selected={scope === "mine"}
                onClick={() => setScope("mine")}
                data-testid="triage-scope-mine"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  scope === "mine"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <User className="h-3.5 w-3.5" /> Mine
              </button>
              <button
                role="tab"
                aria-selected={scope === "firm"}
                onClick={() => setScope("firm")}
                data-testid="triage-scope-firm"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  scope === "firm"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Firm
              </button>
            </div>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-9"
            onClick={() => refreshMut.mutate()}
            disabled={refreshMut.isPending || triageQ.isLoading}
            data-testid="triage-refresh"
          >
            <RefreshCw
              className={`h-4 w-4 mr-1.5 ${refreshMut.isPending ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {generatedAt && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" /> {counts.high}{" "}
            high
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />{" "}
            {counts.medium} medium
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400" /> {counts.low}{" "}
            low
          </span>
          <span className="mx-1">·</span>
          <span>Updated {generatedAgo(generatedAt)}</span>
          {data && !data.aiUsed && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5">
              AI not configured — basic ranking
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {triageQ.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="h-28 animate-pulse bg-muted/30" />
            ))
          ) : items.length === 0 ? (
            <Card className="p-12 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500/60" />
              <h2 className="text-base font-medium">You're all caught up</h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {scope === "firm"
                  ? "No one on your firm has conversations awaiting a reply."
                  : "No conversations are waiting on your reply. Sync on the Conversation page to pull the latest messages."}
              </p>
            </Card>
          ) : (
            items.map((item) => (
              <TriageRow key={item.contactId} item={item} />
            ))
          )}
        </div>

        <div className="space-y-3">
          <Card className="border-border/60 p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold tracking-tight">
                Action items
              </h2>
            </div>
            {triageQ.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-8 animate-pulse rounded bg-muted/40"
                  />
                ))}
              </div>
            ) : actionItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                <Inbox className="mx-auto mb-2 h-7 w-7 text-muted-foreground/40" />
                {data?.aiUsed
                  ? "No action items detected."
                  : "Action items appear once an AI key is configured."}
              </div>
            ) : (
              <ul className="space-y-2">
                {actionItems.map((a, i) => (
                  <li
                    key={i}
                    className="rounded-md border border-border/50 p-2.5"
                    data-testid={`action-item-${i}`}
                  >
                    <p className="text-xs leading-relaxed text-foreground/90">
                      {a.text}
                    </p>
                    <Link
                      href={`/ai-communication/conversation`}
                      className="mt-1 inline-block text-[11px] font-medium text-primary hover:underline"
                    >
                      {a.contactName}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

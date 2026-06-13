import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Users,
  User,
  Inbox,
  ExternalLink,
  Eye,
  Reply,
  Megaphone,
  AlertTriangle,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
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
import { BroadcastDialog } from "@/components/ai-communication/broadcast";

type Contact = {
  id: number;
  email: string;
  displayName: string | null;
  companyDomain: string | null;
  lastInteractionAt: string | null;
  interactionCount: number;
  emailCount: number;
  teamsCount: number;
  teamsReachable: boolean;
};

type Scope = "mine" | "firm";

function initialsFor(c: Contact): string {
  const base = c.displayName || c.email;
  return base
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function timeAgo(iso: string | null): string {
  if (!iso) return "—";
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

function bubbleClasses(channel: Channel, outbound: boolean): string {
  if (channel === "email") {
    return outbound
      ? "bg-blue-600 text-white dark:bg-blue-600"
      : "bg-blue-50 text-blue-950 border border-blue-100 dark:bg-blue-950/50 dark:text-blue-50 dark:border-blue-900/60";
  }
  return outbound
    ? "bg-violet-600 text-white dark:bg-violet-600"
    : "bg-violet-50 text-violet-950 border border-violet-100 dark:bg-violet-950/50 dark:text-violet-50 dark:border-violet-900/60";
}

function linkClasses(channel: Channel, outbound: boolean): string {
  if (outbound) return "text-white/90 hover:text-white underline-offset-2";
  return channel === "email"
    ? "text-blue-700 dark:text-blue-300"
    : "text-violet-700 dark:text-violet-300";
}

// Ghost-style pill button for the message action toolbar. Colors adapt to the
// bubble: light/translucent on the saturated outbound bubbles, tinted on the
// soft inbound bubbles.
function actionButtonClasses(channel: Channel, outbound: boolean): string {
  if (outbound) {
    return "text-white/85 hover:text-white hover:bg-white/15";
  }
  return channel === "email"
    ? "text-blue-700 hover:bg-blue-100/80 dark:text-blue-300 dark:hover:bg-blue-400/15"
    : "text-violet-700 hover:bg-violet-100/80 dark:text-violet-300 dark:hover:bg-violet-400/15";
}

// Subtle divider above the action toolbar, tuned per bubble variant.
function actionDividerClasses(outbound: boolean): string {
  return outbound
    ? "border-white/20"
    : "border-black/5 dark:border-white/10";
}

export default function AiCommunicationConversationPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAdmin = user?.role === "business_admin" || user?.role === "superadmin";
  const [scope, setScope] = useState<Scope>("mine");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeInitial, setComposeInitial] = useState<ComposeInitial>({
    channel: "email",
    subject: "",
    body: "",
  });
  // The email interaction whose full formatted body is open in the popup.
  const [fullEmailId, setFullEmailId] = useState<number | null>(null);

  const contactsQ = useQuery({
    queryKey: ["ai-comm-contacts", scope],
    queryFn: () =>
      apiGet<{ contacts: Contact[] }>(
        `/api/ai-communication/contacts?scope=${scope}`,
      ),
  });

  const filtered = useMemo(() => {
    const list = contactsQ.data?.contacts ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.email.toLowerCase().includes(q) ||
        (c.displayName ?? "").toLowerCase().includes(q) ||
        (c.companyDomain ?? "").toLowerCase().includes(q),
    );
  }, [contactsQ.data, search]);

  useEffect(() => {
    if (selectedId == null && filtered.length > 0) setSelectedId(filtered[0].id);
  }, [filtered, selectedId]);

  const selected = filtered.find((c) => c.id === selectedId) ?? null;

  // Close the compose modal if the selected contact is no longer in view
  // (e.g. after a scope switch or filtered-out search) to avoid sending to a
  // stale recipient.
  useEffect(() => {
    if (composeOpen && !selected) setComposeOpen(false);
  }, [composeOpen, selected]);

  const timelineQ = useQuery({
    queryKey: ["ai-comm-timeline", selectedId, scope],
    queryFn: () =>
      apiGet<{ interactions: Interaction[] }>(
        `/api/ai-communication/contacts/${selectedId}/timeline?scope=${scope}&limit=150`,
      ),
    enabled: selectedId != null,
  });

  // API returns newest-first; reverse a copy so the thread reads oldest → newest
  // (latest at the bottom, chat-style). Do not mutate the cached query data.
  const orderedInteractions = useMemo(
    () => [...(timelineQ.data?.interactions ?? [])].reverse(),
    [timelineQ.data],
  );

  // Close the full-email popup when switching contacts so a stale message
  // doesn't stay open against a new thread.
  useEffect(() => {
    setFullEmailId(null);
  }, [selectedId]);

  // The interaction currently open in the full-email popup, if any.
  const fullEmailInteraction = useMemo(
    () => orderedInteractions.find((i) => i.id === fullEmailId) ?? null,
    [orderedInteractions, fullEmailId],
  );

  // Keep the thread pinned to the latest message: scroll to the bottom when the
  // contact changes, when the timeline loads, and after a new message arrives.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [selectedId, orderedInteractions]);

  type SyncWindow = "30d" | "90d" | "lifetime";
  type SyncChannel = "email" | "teams";

  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [syncWindow, setSyncWindow] = useState<SyncWindow>("90d");
  const [syncChannels, setSyncChannels] = useState<Set<SyncChannel>>(
    new Set(["email", "teams"]),
  );

  const syncMut = useMutation({
    mutationFn: (opts: { window: SyncWindow; channels: SyncChannel[] }) =>
      apiPost("/api/ai-communication/sync", opts),
    onSuccess: (data: unknown) => {
      const d = data as {
        emailInserted?: number;
        teamsInserted?: number;
        emailHitCap?: boolean;
        teamsHitCap?: boolean;
        errors?: string[];
      };
      const errs = d.errors ?? [];
      const emailIn = d.emailInserted ?? 0;
      const teamsIn = d.teamsInserted ?? 0;
      const inserted = emailIn + teamsIn;
      const capParts: string[] = [];
      if (d.emailHitCap) capParts.push("emails");
      if (d.teamsHitCap) capParts.push("Teams");
      const capNote =
        capParts.length > 0
          ? ` (${capParts.join(" & ")} hit the scan cap — sync again to continue)`
          : "";
      const parts: string[] = [];
      if (emailIn > 0) parts.push(`${emailIn} email${emailIn !== 1 ? "s" : ""}`);
      if (teamsIn > 0) parts.push(`${teamsIn} Teams message${teamsIn !== 1 ? "s" : ""}`);
      const summary =
        inserted === 0 ? "No new messages." : `${parts.join(" and ")} imported.`;
      toast({
        title: errs.length > 0 ? "Sync finished with warnings" : "Sync complete",
        description: summary + capNote + (errs.length > 0 ? ` ${errs.join("; ")}` : ""),
      });
      qc.invalidateQueries({ queryKey: ["ai-comm-contacts"] });
      qc.invalidateQueries({ queryKey: ["ai-comm-timeline"] });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Sync failed",
        description: err.message,
      }),
  });

  function runSync() {
    setSyncDialogOpen(false);
    syncMut.mutate({ window: syncWindow, channels: [...syncChannels] });
  }

  function toggleChannel(ch: SyncChannel) {
    setSyncChannels((prev) => {
      const next = new Set(prev);
      if (next.has(ch)) {
        if (next.size === 1) return prev; // must keep at least one
        next.delete(ch);
      } else {
        next.add(ch);
      }
      return next;
    });
  }

  // Upper-bound estimate shown before sync runs
  function syncEstimate(w: SyncWindow, chs: Set<SyncChannel>): string {
    const parts: string[] = [];
    if (chs.has("email")) {
      const emailCount = w === "30d" ? "up to 1,000" : w === "90d" ? "up to 1,000" : "up to 1,000 per run";
      parts.push(`${emailCount} emails`);
    }
    if (chs.has("teams")) {
      parts.push("up to 500 Teams messages");
    }
    return parts.join(" and ");
  }

  function openCompose(ch: Channel) {
    setComposeInitial({ channel: ch, subject: "", body: "" });
    setComposeOpen(true);
  }

  function openReply(interaction: Interaction) {
    const senderName = selected?.displayName || selected?.email || "them";
    setComposeInitial({ ...buildReplyDraft(interaction, senderName), focusBodyTop: true });
    setFullEmailId(null);
    setComposeOpen(true);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-5 h-[calc(100vh-7rem)]">
      {/* Contacts pane */}
      <Card className="flex flex-col overflow-hidden border-border/60 shadow-sm">
        <div className="px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Contacts</h2>
              <p className="text-[11px] text-muted-foreground">
                {scope === "mine" ? "Your conversations" : "Across the firm"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                onClick={() => setBroadcastOpen(true)}
                title="Broadcast a template to many contacts"
                data-testid="button-broadcast"
              >
                <Megaphone className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                onClick={() => setSyncDialogOpen(true)}
                disabled={syncMut.isPending}
                title="Sync emails & Teams messages"
                data-testid="button-sync"
              >
                <RefreshCw className={`h-4 w-4 ${syncMut.isPending ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {isAdmin && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <button
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  scope === "mine"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => setScope("mine")}
                data-testid="scope-mine"
              >
                <User className="h-3.5 w-3.5" /> Mine
              </button>
              <button
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  scope === "firm"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => setScope("firm")}
                data-testid="scope-firm"
              >
                <Users className="h-3.5 w-3.5" /> Firm
              </button>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search contacts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9 text-sm"
              data-testid="input-search-contacts"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {contactsQ.isLoading ? (
            <div className="space-y-1.5 px-2 pt-1">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg p-2">
                  <div className="h-9 w-9 rounded-full bg-muted animate-pulse" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-2/3 rounded bg-muted animate-pulse" />
                    <div className="h-2.5 w-1/2 rounded bg-muted animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-3 pt-6 text-center text-xs text-muted-foreground space-y-2">
              <Inbox className="h-8 w-8 mx-auto text-muted-foreground/40" />
              <p className="font-medium text-foreground/80">No contacts yet</p>
              <p className="leading-relaxed">
                Connect Microsoft 365 on the{" "}
                <a className="text-primary underline" href="/agent-settings/integrations">
                  Integrations
                </a>{" "}
                page, then sync to import your recent emails and Teams DMs.
              </p>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((c) => {
                const active = selectedId === c.id;
                return (
                  <li key={c.id}>
                    <button
                      onClick={() => setSelectedId(c.id)}
                      className={`group w-full text-left rounded-lg p-2.5 transition-colors ${
                        active
                          ? "bg-primary/10 ring-1 ring-primary/20"
                          : "hover:bg-accent/40"
                      }`}
                      data-testid={`contact-${c.id}`}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          <AvatarFallback
                            className={`text-[11px] font-medium ${
                              active ? "bg-primary/15 text-primary" : ""
                            }`}
                          >
                            {initialsFor(c)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium truncate">
                              {c.displayName || c.email}
                            </span>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {timeAgo(c.lastInteractionAt)}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {c.email}
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>

      {/* Timeline pane */}
      <Card className="flex flex-col overflow-hidden border-border/60 shadow-sm">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
            <div className="text-center max-w-sm space-y-3 px-6">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                <Inbox className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <p className="font-medium text-foreground/80">No conversation selected</p>
              <p className="text-xs leading-relaxed">
                Pick a contact to see the unified Outlook + Teams timeline, then
                reply by email or Teams.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="border-b border-border/60 px-5 py-3.5 flex items-center gap-3">
              <Avatar className="h-11 w-11">
                <AvatarFallback className="font-medium">
                  {initialsFor(selected)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold truncate">
                    {selected.displayName || selected.email}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Mail className="h-3 w-3" /> {selected.emailCount}
                    <span className="mx-0.5">·</span>
                    <MessageSquare className="h-3 w-3" /> {selected.teamsCount}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {selected.email}
                </div>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {timelineQ.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading…</p>
              ) : orderedInteractions.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center">
                  <div className="space-y-1 text-muted-foreground">
                    <p className="text-sm font-medium text-foreground/70">
                      No messages yet
                    </p>
                    <p className="text-xs">
                      Start the conversation with the Email or Teams DM button below.
                    </p>
                  </div>
                </div>
              ) : (
                orderedInteractions.map((i) => {
                  const outbound = i.direction === "outbound";
                  const isEmail = i.channel === "email";
                  return (
                    <div
                      key={i.id}
                      className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                      data-testid={`interaction-${i.id}`}
                    >
                      <div className="max-w-[78%] space-y-1">
                        <div
                          className={`flex items-center gap-1.5 text-[10px] text-muted-foreground px-1 ${
                            outbound ? "justify-end" : "justify-start"
                          }`}
                        >
                          {i.channel === "email" ? (
                            <Mail className="h-3 w-3" />
                          ) : (
                            <MessageSquare className="h-3 w-3" />
                          )}
                          <span className="font-medium uppercase tracking-wide">
                            {i.channel === "email" ? "Email" : "Teams"}
                          </span>
                          <span>·</span>
                          <span>{formatStamp(i.sentAt)}</span>
                        </div>
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm shadow-sm ${bubbleClasses(
                            i.channel,
                            outbound,
                          )} ${outbound ? "rounded-br-md" : "rounded-bl-md"}`}
                        >
                          {i.subject && (
                            <div className="font-semibold text-[13px] mb-1 break-words">
                              {decodeEntities(i.subject)}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap break-words leading-relaxed">
                            {decodeEntities(i.snippet) || "(no preview)"}
                          </div>
                          {(isEmail || i.webLink) && (
                            <div
                              className={`mt-2 flex flex-wrap items-center gap-0.5 border-t pt-1.5 ${actionDividerClasses(
                                outbound,
                              )}`}
                            >
                              {isEmail && (
                                <button
                                  type="button"
                                  onClick={() => setFullEmailId(i.id)}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${actionButtonClasses(
                                    i.channel,
                                    outbound,
                                  )}`}
                                  data-testid={`toggle-email-${i.id}`}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Show full email
                                </button>
                              )}
                              {isEmail && (
                                <button
                                  type="button"
                                  onClick={() => openReply(i)}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${actionButtonClasses(
                                    i.channel,
                                    outbound,
                                  )}`}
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
                                    openInteractionLink(i.channel, i.webLink!);
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${actionButtonClasses(
                                    i.channel,
                                    outbound,
                                  )}`}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  Open in {i.channel === "email" ? "Outlook" : "Teams"}
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Action bar — pinned below the conversation */}
            <div className="border-t border-border/60 px-5 py-3 flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-9 flex-1"
                onClick={() => openCompose("email")}
                data-testid="compose-email"
              >
                <Mail className="h-4 w-4 mr-1.5" /> Email
              </Button>
              {selected.teamsReachable && (
                <Button
                  size="sm"
                  className="h-9 flex-1"
                  onClick={() => openCompose("teams_dm")}
                  data-testid="compose-teams"
                >
                  <MessageSquare className="h-4 w-4 mr-1.5" /> Teams DM
                </Button>
              )}
            </div>
          </>
        )}
      </Card>

      {/* Compose modal */}
      {selected && (
        <ComposeDialog
          open={composeOpen}
          onOpenChange={setComposeOpen}
          contactId={selected.id}
          contactEmail={selected.email}
          contactDisplayName={selected.displayName}
          initial={composeInitial}
        />
      )}

      {/* Full email popup */}
      {selected && (
        <FullEmailDialog
          open={fullEmailInteraction != null}
          onOpenChange={(open) => {
            if (!open) setFullEmailId(null);
          }}
          contactId={selected.id}
          contactEmail={selected.email}
          contactDisplayName={selected.displayName}
          interaction={fullEmailInteraction}
          onReply={openReply}
        />
      )}

      {/* Broadcast modal */}
      <BroadcastDialog open={broadcastOpen} onOpenChange={setBroadcastOpen} />

      {/* Sync options dialog */}
      <Dialog open={syncDialogOpen} onOpenChange={setSyncDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary" />
              Sync messages
            </DialogTitle>
            <DialogDescription>
              Choose how far back to scan and which channels to include.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Window */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                Time window
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: "30d", label: "Last 30 days", sub: "~30 days of mail" },
                    { value: "90d", label: "Last 90 days", sub: "Default" },
                    { value: "lifetime", label: "All time", sub: "Batches of 1,000" },
                  ] as const
                ).map(({ value, label, sub }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSyncWindow(value)}
                    className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      syncWindow === value
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border hover:border-primary/40 text-foreground"
                    }`}
                  >
                    <div className="font-medium">{label}</div>
                    <div className="text-muted-foreground mt-0.5">{sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Channels */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                Channels
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: "email" as const, label: "Emails", icon: Mail },
                    { value: "teams" as const, label: "Teams DMs", icon: MessageSquare },
                  ]
                ).map(({ value, label, icon: Icon }) => {
                  const active = syncChannels.has(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleChannel(value)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        active
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:border-primary/40 text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 flex-shrink-0" />
                      <div className="text-left">
                        <div className="font-medium text-foreground">{label}</div>
                        <div className={active ? "text-primary/70" : "text-muted-foreground"}>
                          {active ? "Included" : "Excluded"}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Estimate */}
            <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex-shrink-0">📊</span>
                <span>
                  This will scan{" "}
                  <span className="font-medium text-foreground">
                    {syncEstimate(syncWindow, syncChannels)}
                  </span>
                  . Actual import may be lower due to deduplication.
                </span>
              </div>
              {syncWindow === "lifetime" && (
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-amber-500" />
                  <span className="text-amber-600 dark:text-amber-400">
                    Large histories import in batches of 1,000 — press sync again
                    to continue where it left off.
                  </span>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSyncDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={runSync}
              disabled={syncChannels.size === 0}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Start sync
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

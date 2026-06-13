import { useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Megaphone,
  Mail,
  MessageSquare,
  Loader2,
  Search,
  X,
  Check,
  AlertTriangle,
  Send,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Users,
  Sparkles,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  apiGet,
  apiPost,
  type Channel,
  useMessageTemplates,
  templateChannelFor,
} from "@/components/ai-communication/messaging";

type DirectoryContact = {
  id: number;
  email: string;
  displayName: string | null;
  companyDomain: string | null;
  designation: string | null;
};

type BroadcastResult = {
  contactId: number;
  email: string | null;
  displayName: string | null;
  ok: boolean;
  error?: string;
};

type BroadcastResponse = {
  channel: Channel;
  sentCount: number;
  failedCount: number;
  results: BroadcastResult[];
};

type RenderedPreview = {
  subject: string;
  body: string;
  unresolved: string[];
};

type Step = "compose" | "review" | "results";
type Mode = "template" | "write";

// Variables a user can drop into an ad-hoc message; each is filled per recipient
// from their contact data (server resolves several aliases for each of these).
const VARIABLES: ReadonlyArray<{ key: string; label: string }> = [
  { key: "name", label: "Full name" },
  { key: "firstName", label: "First name" },
  { key: "company", label: "Company" },
  { key: "title", label: "Job title" },
  { key: "email", label: "Email" },
];

function labelFor(c: DirectoryContact): string {
  return c.displayName?.trim() || c.email;
}

export function BroadcastDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>("compose");
  const [channel, setChannel] = useState<Channel>("email");
  const [mode, setMode] = useState<Mode>("template");
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Map<number, DirectoryContact>>(
    new Map(),
  );
  const [response, setResponse] = useState<BroadcastResponse | null>(null);

  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  // Which ad-hoc field last had focus, so a variable chip inserts in the right
  // place. Defaults to the body.
  const lastFocused = useRef<"subject" | "body">("body");

  function reset() {
    setStep("compose");
    setChannel("email");
    setMode("template");
    setTemplateId(null);
    setSubject("");
    setBody("");
    setSearch("");
    setSelected(new Map());
    setResponse(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  const templatesQ = useMessageTemplates(open);
  const availableTemplates = useMemo(
    () =>
      (templatesQ.data?.templates ?? []).filter(
        (t) => t.channel === templateChannelFor(channel),
      ),
    [templatesQ.data, channel],
  );

  // Reset the template when switching channels, since templates are channel-typed.
  function onChangeChannel(next: Channel) {
    setChannel(next);
    setTemplateId(null);
  }

  function insertVariable(key: string) {
    const token = `{{${key}}}`;
    const useSubject = lastFocused.current === "subject" && channel === "email";
    const target = useSubject ? subjectRef.current : bodyRef.current;
    const current = useSubject ? subject : body;
    const setValue = useSubject ? setSubject : setBody;

    if (!target) {
      setValue(current + token);
      return;
    }
    const start = target.selectionStart ?? current.length;
    const end = target.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      target.focus();
      const pos = start + token.length;
      target.setSelectionRange(pos, pos);
    });
  }

  const directoryQ = useQuery({
    queryKey: ["ai-comm-directory", search],
    queryFn: () =>
      apiGet<{ contacts: DirectoryContact[] }>(
        `/api/ai-communication/directory?search=${encodeURIComponent(search.trim())}&limit=50`,
      ),
    enabled: open,
  });

  function toggle(contact: DirectoryContact) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(contact.id)) next.delete(contact.id);
      else next.set(contact.id, contact);
      return next;
    });
  }

  const selectedList = useMemo(() => Array.from(selected.values()), [selected]);

  const messageReady =
    mode === "template"
      ? templateId != null
      : body.trim().length > 0 &&
        (channel !== "email" || subject.trim().length > 0);
  const canReview = messageReady && selectedList.length > 0;

  // Personalized preview against the first recipient, so the user sees exactly
  // what a representative recipient will get, including unresolved flags. Works
  // for both saved templates and ad-hoc messages.
  const firstRecipient = selectedList[0] ?? null;
  const previewQ = useQuery({
    queryKey: [
      "ai-comm-broadcast-preview",
      mode,
      templateId,
      mode === "write" ? subject : "",
      mode === "write" ? body : "",
      firstRecipient?.id,
    ],
    queryFn: () =>
      mode === "template"
        ? apiGet<RenderedPreview>(
            `/api/ai-communication/template-preview?templateId=${templateId}&contactId=${firstRecipient!.id}`,
          )
        : apiPost<RenderedPreview>("/api/ai-communication/message-preview", {
            contactId: firstRecipient!.id,
            subject: channel === "email" ? subject : undefined,
            body,
          }),
    enabled: step === "review" && messageReady && firstRecipient != null,
  });

  const broadcastMut = useMutation({
    mutationFn: () =>
      apiPost<BroadcastResponse>("/api/ai-communication/broadcast", {
        channel,
        contactIds: selectedList.map((c) => c.id),
        ...(mode === "template"
          ? { templateId }
          : { subject: channel === "email" ? subject : undefined, body }),
      }),
    onSuccess: (data) => {
      setResponse(data);
      setStep("results");
      qc.invalidateQueries({ queryKey: ["ai-comm-timeline"] });
      qc.invalidateQueries({ queryKey: ["ai-comm-contacts"] });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Broadcast failed",
        description: err.message,
      }),
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            Broadcast a message
          </DialogTitle>
          <DialogDescription>
            {step === "compose" &&
              "Pick a channel, write or choose a message, and the people across your org to reach."}
            {step === "review" &&
              "Review the personalized message and recipients before sending."}
            {step === "results" && "Here's how each message went out."}
          </DialogDescription>
        </DialogHeader>

        {step === "compose" && (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Channel
                </label>
                <Select
                  value={channel}
                  onValueChange={(v) => onChangeChannel(v as Channel)}
                >
                  <SelectTrigger className="h-9" data-testid="broadcast-channel">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">Email (Outlook)</SelectItem>
                    <SelectItem value="teams_dm">Teams DM</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Message
                </label>
                <div className="inline-flex h-9 w-full rounded-md border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setMode("template")}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded text-xs font-medium transition ${
                      mode === "template"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    data-testid="broadcast-mode-template"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Template
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("write")}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded text-xs font-medium transition ${
                      mode === "write"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    data-testid="broadcast-mode-write"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Write
                  </button>
                </div>
              </div>
            </div>

            {mode === "template" ? (
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                  Template
                </label>
                <Select
                  value={templateId != null ? String(templateId) : ""}
                  onValueChange={(v) => setTemplateId(Number(v))}
                >
                  <SelectTrigger className="h-9" data-testid="broadcast-template">
                    <SelectValue placeholder="Choose a template…" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTemplates.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        No {channel === "email" ? "email" : "Teams"} templates
                        yet. Switch to “Write” to compose one.
                      </div>
                    ) : (
                      availableTemplates.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                {channel === "email" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Subject
                    </label>
                    <Input
                      ref={subjectRef}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      onFocus={() => (lastFocused.current = "subject")}
                      placeholder="e.g. A quick note for {{firstName}}"
                      className="h-9 text-sm"
                      data-testid="broadcast-subject"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Message
                  </label>
                  <Textarea
                    ref={bodyRef}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    onFocus={() => (lastFocused.current = "body")}
                    placeholder={"Hi {{firstName}},\n\nWrite your message here…"}
                    className="min-h-[120px] text-sm"
                    data-testid="broadcast-body"
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] text-muted-foreground">
                    Insert a variable — it’s filled in for each recipient:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {VARIABLES.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => insertVariable(v.key)}
                        className="inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 text-[11px] hover:bg-muted"
                        title={`Insert ${v.label}`}
                        data-testid={`broadcast-var-${v.key}`}
                      >
                        {`{{${v.key}}}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {selectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedList.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary"
                  >
                    {labelFor(c)}
                    <button
                      type="button"
                      onClick={() => toggle(c)}
                      className="hover:text-primary/70"
                      aria-label={`Remove ${labelFor(c)}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Recipients (org-wide)
                </span>
                <span>{selectedList.length} selected</span>
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search everyone in your organization by name…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-9 text-sm"
                  data-testid="broadcast-search"
                />
              </div>
              <div className="rounded-md border max-h-64 overflow-y-auto divide-y">
                {directoryQ.isLoading ? (
                  <div className="flex items-center justify-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                ) : (directoryQ.data?.contacts ?? []).length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    No contacts found.
                  </div>
                ) : (
                  (directoryQ.data?.contacts ?? []).map((c) => {
                    const checked = selected.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggle(c)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/40"
                        data-testid={`broadcast-contact-${c.id}`}
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            checked
                              ? "bg-primary border-primary text-primary-foreground"
                              : "border-muted-foreground/40"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium truncate">
                            {labelFor(c)}
                          </span>
                          <span className="block text-[11px] text-muted-foreground truncate">
                            {c.email}
                            {c.designation ? ` · ${c.designation}` : ""}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {step === "review" && (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 py-1">
            <div className="rounded-md border p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                {channel === "email" ? (
                  <Mail className="h-3.5 w-3.5" />
                ) : (
                  <MessageSquare className="h-3.5 w-3.5" />
                )}
                Preview for {firstRecipient ? labelFor(firstRecipient) : "—"}
                {selectedList.length > 1 && (
                  <span className="text-muted-foreground/70">
                    (+{selectedList.length - 1} more, each personalized)
                  </span>
                )}
              </div>
              {previewQ.isLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Rendering…
                </div>
              ) : previewQ.isError || !previewQ.data ? (
                <p className="text-sm text-destructive">
                  Couldn't render the preview.
                </p>
              ) : (
                <div className="space-y-2">
                  {channel === "email" && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">Subject: </span>
                      <span className="font-medium">
                        {previewQ.data.subject || "(no subject)"}
                      </span>
                    </div>
                  )}
                  <div className="whitespace-pre-wrap break-words rounded bg-muted/40 p-3 text-sm leading-relaxed">
                    {previewQ.data.body || "(empty)"}
                  </div>
                  {previewQ.data.unresolved.length > 0 && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <span>
                        Unfilled for this recipient:{" "}
                        {previewQ.data.unresolved
                          .map((v) => `{{${v}}}`)
                          .join(", ")}
                        . Other recipients may differ. These stay as-is in the
                        sent message.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Sending to {selectedList.length} recipient
                {selectedList.length === 1 ? "" : "s"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedList.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px]"
                  >
                    {labelFor(c)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === "results" && response && (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 py-1">
            <div className="flex items-center gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400">
                <CheckCircle2 className="h-4 w-4" />
                {response.sentCount} sent
              </span>
              {response.failedCount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-destructive">
                  <XCircle className="h-4 w-4" />
                  {response.failedCount} failed
                </span>
              )}
            </div>
            <div className="rounded-md border divide-y max-h-72 overflow-y-auto">
              {response.results.map((r) => (
                <div
                  key={r.contactId}
                  className="flex items-start gap-2.5 px-3 py-2"
                  data-testid={`broadcast-result-${r.contactId}`}
                >
                  {r.ok ? (
                    <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-green-600 dark:text-green-400" />
                  ) : (
                    <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">
                      {r.displayName || r.email || `Contact ${r.contactId}`}
                    </div>
                    {!r.ok && r.error && (
                      <div className="text-[11px] text-destructive break-words">
                        {r.error}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="shrink-0">
          {step === "compose" && (
            <>
              <Button variant="ghost" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => setStep("review")}
                disabled={!canReview}
                data-testid="broadcast-to-review"
              >
                Review ({selectedList.length})
              </Button>
            </>
          )}
          {step === "review" && (
            <>
              <Button variant="ghost" onClick={() => setStep("compose")}>
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Back
              </Button>
              <Button
                onClick={() => broadcastMut.mutate()}
                disabled={broadcastMut.isPending}
                data-testid="broadcast-send"
              >
                {broadcastMut.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-1.5" />
                )}
                {broadcastMut.isPending
                  ? "Sending…"
                  : `Send to ${selectedList.length}`}
              </Button>
            </>
          )}
          {step === "results" && (
            <Button onClick={() => handleOpenChange(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

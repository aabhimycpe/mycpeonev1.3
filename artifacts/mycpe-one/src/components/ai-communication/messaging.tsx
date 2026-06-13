import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import DOMPurify from "dompurify";
import {
  Mail,
  MessageSquare,
  Send,
  Loader2,
  Reply,
  AlertTriangle,
  Sparkles,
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
  DialogClose,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export type Channel = "email" | "teams_dm";

export type TemplateChannel = "email" | "teams";

export type MessageTemplate = {
  id: number;
  name: string;
  channel: TemplateChannel;
  subjectTemplate: string;
  bodyTemplate: string;
  variables: string[];
};

export type TemplatePreview = {
  templateId: number;
  channel: TemplateChannel;
  subject: string;
  body: string;
  unresolved: string[];
};

/** Map a compose/send channel to the template channel used by saved templates. */
export function templateChannelFor(channel: Channel): TemplateChannel {
  return channel === "email" ? "email" : "teams";
}

/** Fetch saved message templates for the current business. */
export function useMessageTemplates(enabled: boolean) {
  return useQuery({
    queryKey: ["message-templates"],
    queryFn: () =>
      apiGet<{ templates: MessageTemplate[] }>("/api/message-templates"),
    enabled,
    staleTime: 60 * 1000,
  });
}

export type Interaction = {
  id: number;
  channel: Channel;
  direction: "inbound" | "outbound";
  externalId: string;
  subject: string | null;
  snippet: string;
  webLink: string | null;
  chatId?: string | null;
  sentAt: string;
};

export type FullMessage = {
  body: string;
  bodyContentType: "html" | "text";
  warning?: string;
};

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json();
}
export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json();
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

// Defensively decode HTML entities for rows synced before the server-side fix,
// so historical snippets/subjects render cleanly. Output is rendered as text.
export function decodeEntities(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : _m;
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : _m;
    })
    .replace(/&(nbsp|amp|lt|gt|quot|apos);/g, (m, name) => NAMED_ENTITIES[name] ?? m);
}

/**
 * Convert a Microsoft Teams web URL (https://teams.microsoft.com/l/...) into a
 * desktop deep link (msteams:/l/...). Returns null when the URL isn't a Teams
 * web link we can safely rewrite.
 */
export function teamsAppLink(webLink: string): string | null {
  try {
    const u = new URL(webLink);
    if (u.protocol === "https:" && u.hostname === "teams.microsoft.com") {
      return "msteams:" + webLink.slice(u.origin.length);
    }
  } catch {
    // ignore malformed URLs
  }
  return null;
}

/**
 * Open an interaction's external link. Email always opens on the web (Microsoft
 * provides no reliable desktop deep link to a specific message). Teams attempts
 * the desktop app first; if no app handles the link, it falls back to the web.
 */
export function openInteractionLink(channel: Channel, webLink: string): void {
  if (channel === "teams_dm") {
    const appUrl = teamsAppLink(webLink);
    if (appUrl) {
      let leftPage = false;
      const mark = () => {
        leftPage = true;
      };
      window.addEventListener("blur", mark, { once: true });
      document.addEventListener("visibilitychange", mark, { once: true });
      window.location.href = appUrl;
      window.setTimeout(() => {
        window.removeEventListener("blur", mark);
        document.removeEventListener("visibilitychange", mark);
        if (!leftPage && !document.hidden) {
          window.location.href = webLink;
        }
      }, 1500);
      return;
    }
  }
  window.open(webLink, "_blank", "noopener,noreferrer");
}

export function formatStamp(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

// Force every link in sanitized email HTML to open in a new tab AND drop its
// reference to the app window, preventing reverse-tabnabbing. Registered once at
// module load; DOMPurify hooks are global.
let emailLinkHookRegistered = false;
function ensureEmailLinkHook() {
  if (emailLinkHookRegistered) return;
  emailLinkHookRegistered = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.nodeName === "A") {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
}

/**
 * Render sanitized email HTML inside a sandboxed iframe so the email's own
 * markup/CSS is style-isolated from the app (and vice-versa). Sanitized with
 * DOMPurify first; the iframe also has no `allow-scripts`. Auto-sizes to its
 * content height on load.
 */
export function SanitizedHtmlFrame({ html }: { html: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);

  const srcDoc = useMemo(() => {
    ensureEmailLinkHook();
    const clean = DOMPurify.sanitize(html, {
      ADD_ATTR: ["target", "rel"],
      FORBID_TAGS: ["script", "iframe", "object", "embed", "form"],
    });
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>
      html,body{margin:0;padding:14px;background:#ffffff;color:#1a1a1a;
        font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
        font-size:14px;line-height:1.55;word-wrap:break-word;overflow-wrap:anywhere;}
      img{max-width:100%;height:auto;}
      a{color:#2563eb;}
      table{max-width:100%;border-collapse:collapse;}
      blockquote{margin:0 0 0 12px;padding-left:12px;border-left:3px solid #e5e7eb;color:#4b5563;}
      pre{white-space:pre-wrap;word-wrap:break-word;}
      *{max-width:100%;box-sizing:border-box;}
    </style></head><body>${clean}</body></html>`;
  }, [html]);

  function measure() {
    const doc = frameRef.current?.contentDocument;
    if (doc) {
      const h = Math.max(
        doc.body?.scrollHeight ?? 0,
        doc.documentElement?.scrollHeight ?? 0,
      );
      if (h > 0) setHeight(h + 8);
    }
  }

  return (
    <iframe
      ref={frameRef}
      title="Email message"
      srcDoc={srcDoc}
      onLoad={() => {
        measure();
        window.setTimeout(measure, 350);
      }}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      style={{ height }}
      className="w-full block bg-white"
      data-testid="email-html-frame"
    />
  );
}

/**
 * Lazily fetches and renders the full body of an email interaction (HTML or
 * plain text). Falls back to the cached snippet if the live fetch fails.
 */
export function EmailFullBody({
  contactId,
  interaction,
}: {
  contactId: number;
  interaction: Interaction;
}) {
  const q = useQuery({
    queryKey: ["ai-comm-message", contactId, interaction.id],
    queryFn: () =>
      apiGet<FullMessage>(
        `/api/ai-communication/contacts/${contactId}/message/${interaction.id}`,
      ),
    staleTime: 5 * 60 * 1000,
  });

  if (q.isLoading) {
    return (
      <div className="mt-2 flex items-center gap-2 rounded-xl border border-border/60 bg-background px-3 py-3 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading full email…
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div className="mt-2 rounded-xl border border-border/60 bg-background p-3 text-sm">
        <p className="text-[11px] text-destructive">
          Couldn't load the full email — showing the saved preview.
        </p>
        <div className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
          {decodeEntities(interaction.snippet) || "(no preview)"}
        </div>
      </div>
    );
  }

  const data = q.data;
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-background">
      {data.warning && (
        <div className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
          {data.warning}
        </div>
      )}
      {data.bodyContentType === "html" ? (
        <SanitizedHtmlFrame html={data.body} />
      ) : (
        <div className="whitespace-pre-wrap break-words p-3 text-sm leading-relaxed text-foreground/90">
          {decodeEntities(data.body) || "(empty message)"}
        </div>
      )}
    </div>
  );
}

/**
 * Build the prefilled subject/body for replying to an email interaction, with a
 * quoted copy of the original snippet — same format the Conversation page uses.
 */
export function buildReplyDraft(
  interaction: Interaction,
  senderName: string,
): { channel: Channel; subject: string; body: string } {
  const original = decodeEntities(interaction.subject).trim();
  const subject = /^re:/i.test(original)
    ? original
    : `Re: ${original || "(no subject)"}`;
  const quotedSource = decodeEntities(interaction.snippet).trim() || "(no preview)";
  const quoted = quotedSource
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  const quoteHeader = `On ${formatStamp(interaction.sentAt)}, ${senderName} wrote:`;
  return { channel: "email", subject, body: `\n\n${quoteHeader}\n${quoted}` };
}

export type ComposeInitial = {
  channel: Channel;
  subject: string;
  body: string;
  focusBodyTop?: boolean;
};

/**
 * Self-contained compose / reply dialog. Manages its own subject/body state and
 * the send mutation, so it can be reused across pages. The channel is fixed for
 * the lifetime of an open (set via `initial.channel`). On success it invalidates
 * the shared timeline + contacts queries.
 */
export function ComposeDialog({
  open,
  onOpenChange,
  contactId,
  contactEmail,
  contactDisplayName,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: number;
  contactEmail: string;
  contactDisplayName: string | null;
  initial: ComposeInitial;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [channel, setChannel] = useState<Channel>(initial.channel);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [unresolved, setUnresolved] = useState<string[]>([]);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Sync internal draft from `initial` each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setChannel(initial.channel);
    setSubject(initial.subject);
    setBody(initial.body);
    setTemplateId(null);
    setUnresolved([]);
    if (initial.focusBodyTop) {
      window.setTimeout(() => {
        const el = bodyRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(0, 0);
        }
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const templatesQ = useMessageTemplates(open);
  const availableTemplates = useMemo(
    () =>
      (templatesQ.data?.templates ?? []).filter(
        (t) => t.channel === templateChannelFor(channel),
      ),
    [templatesQ.data, channel],
  );

  // Editing the draft after applying a template means it's no longer a verbatim
  // render of that template, so drop the template selection + unresolved flags.
  function onEditSubject(v: string) {
    setSubject(v);
    if (templateId !== null) {
      setTemplateId(null);
      setUnresolved([]);
    }
  }
  function onEditBody(v: string) {
    setBody(v);
    if (templateId !== null) {
      setTemplateId(null);
      setUnresolved([]);
    }
  }

  const applyTemplateMut = useMutation({
    mutationFn: (id: number) =>
      apiGet<TemplatePreview>(
        `/api/ai-communication/template-preview?templateId=${id}&contactId=${contactId}`,
      ),
    onSuccess: (preview) => {
      setTemplateId(preview.templateId);
      if (channel === "email") setSubject(preview.subject);
      setBody(preview.body);
      setUnresolved(preview.unresolved);
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Couldn't apply template",
        description: err.message,
      }),
  });

  const sendMut = useMutation({
    mutationFn: () =>
      apiPost(`/api/ai-communication/contacts/${contactId}/send`, {
        channel,
        subject: channel === "email" ? subject : undefined,
        body,
      }),
    onSuccess: () => {
      toast({
        title: "Sent",
        description: `Message sent via ${channel === "email" ? "Email" : "Teams"}.`,
      });
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["ai-comm-timeline"] });
      qc.invalidateQueries({ queryKey: ["ai-comm-contacts"] });
    },
    onError: (err: Error) =>
      toast({ variant: "destructive", title: "Send failed", description: err.message }),
  });

  const sendDisabled =
    sendMut.isPending || !body.trim() || (channel === "email" && !subject.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {channel === "email" ? (
              <Mail className="h-5 w-5 text-primary" />
            ) : (
              <MessageSquare className="h-5 w-5 text-primary" />
            )}
            {channel === "email" ? "New email" : "New Teams DM"}
          </DialogTitle>
          <DialogDescription>
            To {contactDisplayName || contactEmail}
            {channel === "email" ? ` · ${contactEmail}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {availableTemplates.length > 0 && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                Start from a template
              </label>
              <div className="flex items-center gap-2">
                <Select
                  value={templateId != null ? String(templateId) : ""}
                  onValueChange={(v) => applyTemplateMut.mutate(Number(v))}
                >
                  <SelectTrigger
                    className="h-9"
                    data-testid="select-template"
                  >
                    <SelectValue placeholder="Choose a template…" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTemplates.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {applyTemplateMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Placeholders are auto-filled from this contact's details.
              </p>
            </div>
          )}

          {unresolved.length > 0 && (
            <div
              className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
              data-testid="unresolved-warning"
            >
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>
                Couldn't fill {unresolved.length} placeholder
                {unresolved.length === 1 ? "" : "s"}:{" "}
                {unresolved.map((v) => `{{${v}}}`).join(", ")}. Edit the draft
                before sending.
              </span>
            </div>
          )}

          {channel === "email" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Subject
              </label>
              <Input
                placeholder="Subject"
                value={subject}
                onChange={(e) => onEditSubject(e.target.value)}
                className="h-9"
                data-testid="input-subject"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Message
            </label>
            <Textarea
              ref={bodyRef}
              placeholder={`Write your ${channel === "email" ? "email" : "Teams DM"}…`}
              value={body}
              onChange={(e) => onEditBody(e.target.value)}
              rows={8}
              className="resize-none"
              data-testid="input-body"
              autoFocus
            />
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" data-testid="compose-cancel">
              Cancel
            </Button>
          </DialogClose>
          <Button
            onClick={() => sendMut.mutate()}
            disabled={sendDisabled}
            data-testid="button-send"
          >
            <Send className="h-4 w-4 mr-1.5" />
            {sendMut.isPending ? "Sending…" : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Full-email viewer dialog. Renders the live-fetched formatted body and offers a
 * Reply action.
 */
export function FullEmailDialog({
  open,
  onOpenChange,
  contactId,
  contactEmail,
  contactDisplayName,
  interaction,
  onReply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: number;
  contactEmail: string;
  contactDisplayName: string | null;
  interaction: Interaction | null;
  onReply: (interaction: Interaction) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 break-words">
            <Mail className="h-5 w-5 text-primary shrink-0" />
            {interaction?.subject ? decodeEntities(interaction.subject) : "Email"}
          </DialogTitle>
          {interaction && (
            <DialogDescription>
              {contactDisplayName || contactEmail}
              {" · "}
              {formatStamp(interaction.sentAt)}
            </DialogDescription>
          )}
        </DialogHeader>

        {interaction && (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <EmailFullBody contactId={contactId} interaction={interaction} />
          </div>
        )}

        {interaction && (
          <DialogFooter className="shrink-0">
            <Button onClick={() => onReply(interaction)} data-testid="reply-from-popup">
              <Reply className="h-4 w-4 mr-1.5" />
              Reply
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

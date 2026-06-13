import { useEffect, useState } from "react";
import {
  Loader2,
  Trash2,
  Plus,
  Mail,
  MessagesSquare,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

type MessageTemplate = {
  id: number;
  name: string;
  channel: "email" | "teams";
  subjectTemplate: string;
  bodyTemplate: string;
  variables: string[];
  createdAt: string;
  updatedAt: string;
};

async function api<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("application/json") ? await res.json() : null;
  if (!res.ok) {
    const msg =
      (data && typeof data === "object" && "message" in data
        ? String((data as { message: unknown }).message)
        : null) ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export default function AgentsMessageTemplatesPage() {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<MessageTemplate[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<MessageTemplate | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const r = await api<{ templates: MessageTemplate[] }>(
        "/api/message-templates",
      );
      setTemplates(r.templates ?? []);
    } catch (err) {
      toast({
        title: "Couldn't load message templates",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const remove = async (id: number) => {
    try {
      await api(`/api/message-templates/${id}`, { method: "DELETE" });
      toast({ title: "Template deleted" });
      void reload();
    } catch (err) {
      toast({
        title: "Couldn't delete",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    }
  };

  const list = templates ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <MessagesSquare className="h-6 w-6 text-primary" />
            Message Templates
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Reusable email or Teams messages with{" "}
            <code>{"{{variable}}"}</code> placeholders. Your AI agents can fill
            in the blanks and send them on your behalf.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4 mr-1.5" />
          New template
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <section className="rounded-xl border bg-card p-5">
          {list.length === 0 ? (
            <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
              No templates yet. Create one to give your agents a consistent
              voice for announcements and outreach.
            </div>
          ) : (
            <ul className="divide-y rounded-md border">
              {list.map((t) => (
                <li
                  key={t.id}
                  className="flex items-start justify-between gap-3 p-3 hover:bg-muted/30"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {t.channel === "email" ? (
                      <Mail className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                    ) : (
                      <MessagesSquare className="h-4 w-4 text-violet-500 mt-0.5 flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {t.channel === "email" && t.subjectTemplate
                          ? `Subject: ${t.subjectTemplate}`
                          : t.bodyTemplate.slice(0, 80)}
                        {t.bodyTemplate.length > 80 ? "…" : ""}
                      </div>
                      {t.variables.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {t.variables.map((v) => (
                            <span
                              key={v}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-muted border"
                            >
                              {`{{${v}}}`}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => setEditing(t)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-destructive hover:text-destructive"
                      onClick={() => remove(t.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(creating || editing) && (
        <TemplateDialog
          existing={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

function TemplateDialog({
  existing,
  onClose,
  onSaved,
}: {
  existing: MessageTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const [name, setName] = useState(existing?.name ?? "");
  const [channel, setChannel] = useState<"email" | "teams">(
    existing?.channel ?? "email",
  );
  const [subject, setSubject] = useState(existing?.subjectTemplate ?? "");
  const [body, setBody] = useState(existing?.bodyTemplate ?? "");
  const [pending, setPending] = useState(false);

  const detectedVars = Array.from(
    new Set(
      (`${subject}\n${body}`.match(/\{\{\s*([\w.-]+)\s*\}\}/g) ?? []).map((m) =>
        m.replace(/[{}\s]/g, ""),
      ),
    ),
  );

  const save = async () => {
    if (!name.trim() || !body.trim()) {
      toast({ title: "Name and body are required.", variant: "destructive" });
      return;
    }
    setPending(true);
    try {
      const path = isEdit
        ? `/api/message-templates/${existing!.id}`
        : "/api/message-templates";
      await api(path, {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify({
          name: name.trim(),
          channel,
          subjectTemplate: subject,
          bodyTemplate: body,
        }),
      });
      toast({ title: isEdit ? "Template updated" : "Template created" });
      onSaved();
    } catch (err) {
      toast({
        title: "Couldn't save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit template" : "New template"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name">Name</Label>
              <Input
                id="tpl-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekly hiring update"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-channel">Channel</Label>
              <Select
                value={channel}
                onValueChange={(v) => setChannel(v as "email" | "teams")}
              >
                <SelectTrigger id="tpl-channel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="email">Email (Outlook)</SelectItem>
                  <SelectItem value="teams">Teams channel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {channel === "email" && (
            <div className="space-y-1.5">
              <Label htmlFor="tpl-subject">Subject</Label>
              <Input
                id="tpl-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Hiring update for {{week}}"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="tpl-body">Body</Label>
            <Textarea
              id="tpl-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              className="font-mono text-xs"
              placeholder={
                "Hi team,\n\nHere's the {{week}} hiring update from {{recruiter}}…"
              }
            />
            <p className="text-[11px] text-muted-foreground">
              Use <code>{"{{name}}"}</code> for variables. Detected:{" "}
              {detectedVars.length === 0
                ? "none"
                : detectedVars.map((v) => `{{${v}}}`).join(", ")}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

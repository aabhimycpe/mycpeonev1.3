import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Bot,
  Send,
  Loader2,
  Sparkles,
  Briefcase,
  Building,
  GraduationCap,
  Calculator,
  ShieldAlert,
  Wand2,
  Plus,
  Check,
  AlertCircle,
  Workflow as WorkflowIcon,
  Play,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useListAgents,
  type BusinessAgent,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  useDashboardChat,
  type ChatMsg,
  type ChatStep,
} from "@/components/use-dashboard-chat";
import { UiBlockRenderer, StepElapsed } from "@/components/dashboard-chat";

const DEPT_META: Record<
  string,
  { label: string; icon: React.ElementType; tone: string }
> = {
  recruitment: { label: "Recruitment", icon: Briefcase, tone: "text-primary" },
  hr: { label: "HR & Admin", icon: Building, tone: "text-violet-500" },
  ld: { label: "Learning & Development", icon: GraduationCap, tone: "text-amber-500" },
  finance: { label: "Finance", icon: Calculator, tone: "text-emerald-500" },
  it: { label: "IT", icon: ShieldAlert, tone: "text-sky-500" },
  general: { label: "General", icon: Wand2, tone: "text-muted-foreground" },
};

export default function AgentConversationsPage() {
  const { data, isLoading } = useListAgents();
  const agents = useMemo(
    () => (data?.agents ?? []).filter((a) => a.isActive),
    [data?.agents],
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    if (selectedId == null && agents.length > 0) {
      setSelectedId(agents[0].id);
    }
  }, [agents, selectedId]);

  const selected = agents.find((a) => a.id === selectedId) ?? null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (agents.length === 0) {
    return (
      <div className="rounded-xl border bg-muted/20 p-10 text-center">
        <Bot className="h-10 w-10 mx-auto text-muted-foreground/60" />
        <h2 className="mt-3 font-semibold">No agents available yet</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
          An admin needs to create an AI agent before you can start a conversation.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-9rem)]">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Talking to
        </div>
        <Select
          value={selectedId != null ? String(selectedId) : ""}
          onValueChange={(v) => setSelectedId(Number(v))}
        >
          <SelectTrigger
            className="w-[320px] max-w-full"
            data-testid="agent-picker"
          >
            <SelectValue placeholder="Pick an agent" />
          </SelectTrigger>
          <SelectContent>
            {agents.map((a) => {
              const meta = DEPT_META[a.department] ?? DEPT_META.general;
              const Icon = meta.icon;
              return (
                <SelectItem
                  key={a.id}
                  value={String(a.id)}
                  data-testid={`agent-pick-${a.id}`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`h-3.5 w-3.5 ${meta.tone}`} />
                    <span className="font-medium">{a.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      · {meta.label}
                    </span>
                  </div>
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
        {selected?.description && (
          <div className="text-xs text-muted-foreground truncate flex-1 min-w-0">
            {selected.description}
          </div>
        )}
      </div>

      {selected ? (
        <ChatPanel key={selected.id} agent={selected} />
      ) : (
        <div className="flex-1 flex items-center justify-center text-muted-foreground">
          Pick an agent to start chatting.
        </div>
      )}
    </div>
  );
}

type WorkflowSummary = {
  id: number;
  name: string;
  description: string;
  triggerType: string;
  isActive: boolean;
};

const AGENT_THREAD_KEY_PREFIX = "mycpe:agent-conv:threadId:a";

export function ChatPanel({ agent }: { agent: BusinessAgent }) {
  // Restore the thread id we last used with THIS agent so a hard refresh
  // brings back the conversation — including persisted file_artifact
  // download chips — instead of dropping back to an empty composer.
  const [initialThreadId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(`${AGENT_THREAD_KEY_PREFIX}${agent.id}`);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });
  const chat = useDashboardChat({ agentId: agent.id, initialThreadId });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = `${AGENT_THREAD_KEY_PREFIX}${agent.id}`;
    try {
      if (chat.threadId != null) {
        window.sessionStorage.setItem(key, String(chat.threadId));
      } else {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
  }, [chat.threadId, agent.id]);
  const [input, setInput] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const meta = DEPT_META[agent.department] ?? DEPT_META.general;
  const Icon = meta.icon;
  const { toast } = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: wfData } = useQuery<{ workflows: WorkflowSummary[] }>({
    queryKey: ["/api/workflows"],
    queryFn: async () => {
      const r = await fetch("/api/workflows", { credentials: "include" });
      if (!r.ok) return { workflows: [] };
      return r.json();
    },
  });
  const workflows = useMemo(
    () => (wfData?.workflows ?? []).filter((w) => w.isActive && w.triggerType === "manual"),
    [wfData],
  );

  const runWorkflow = useMutation({
    mutationFn: async ({ id, triggerInput }: { id: number; triggerInput: string }) => {
      const r = await fetch(`/api/workflows/${id}/run`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ triggerInput }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.message || "Run failed");
      return json;
    },
    onSuccess: (_data, vars) => {
      const wf = workflows.find((w) => w.id === vars.id);
      toast({
        title: `Started workflow "${wf?.name ?? "#" + vars.id}"`,
        description: "Track progress in the Workflows → Runs view.",
      });
    },
    onError: (err) => {
      toast({
        title: "Workflow failed to start",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [chat.messages]);

  // Parse messages like "Run [Workflow Name]" or "run workflow Foo"
  // and dispatch as a workflow trigger instead of a chat message.
  const tryParseRunCommand = (text: string): WorkflowSummary | null => {
    const trimmed = text.trim();
    const match =
      /^run\s+(?:workflow\s+)?["']?(.+?)["']?$/i.exec(trimmed) ??
      /^\/run\s+(.+)$/i.exec(trimmed);
    if (!match) return null;
    const name = match[1].trim().toLowerCase();
    return workflows.find((w) => w.name.toLowerCase() === name) ?? null;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chat.isStreaming) return;
    const wf = tryParseRunCommand(input);
    if (wf) {
      runWorkflow.mutate({ id: wf.id, triggerInput: "" });
      setInput("");
      return;
    }
    chat.send(input);
    setInput("");
  };

  const triggerWorkflow = (wf: WorkflowSummary) => {
    setPickerOpen(false);
    runWorkflow.mutate({ id: wf.id, triggerInput: input.trim() });
    setInput("");
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as FormEvent);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border bg-card overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
            <Icon className={`h-4.5 w-4.5 ${meta.tone}`} />
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate flex items-center gap-2">
              {agent.name}
              <span className="text-[11px] text-muted-foreground font-normal">
                · {meta.label}
              </span>
            </div>
            {agent.description && (
              <div className="text-xs text-muted-foreground truncate">
                {agent.description}
              </div>
            )}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={chat.reset} data-testid="new-conversation">
          <Plus className="h-3.5 w-3.5 mr-1" /> New
        </Button>
      </header>

      <div ref={scrollerRef} className="flex-1 overflow-auto px-4 py-4 space-y-4">
        {chat.messages.length === 0 && (
          <div className="text-center py-12">
            <Sparkles className="h-8 w-8 mx-auto text-primary/60" />
            <p className="text-sm text-muted-foreground mt-2">
              Start the conversation. Ask {agent.name} anything.
            </p>
          </div>
        )}
        {chat.messages.map((m, i) => (
          <MessageBubble
            key={i}
            m={m}
            disabled={chat.isStreaming}
            onPickClarify={(text) => chat.send(text)}
            onOpenResume={(r) => {
              if (r.hasFile && r.candidateId) {
                window.open(`/api/candidates/${r.candidateId}/resume`, "_blank");
              }
            }}
          />
        ))}
        {chat.error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <div>{chat.error}</div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t bg-card px-3 py-3 flex items-end gap-2 flex-shrink-0"
      >
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={workflows.length === 0 || runWorkflow.isPending}
              title={
                workflows.length === 0
                  ? "No active manual workflows"
                  : "Run a workflow"
              }
              data-testid="run-workflow-picker"
            >
              {runWorkflow.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <WorkflowIcon className="h-4 w-4 text-fuchsia-500" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2" align="start">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground px-2 pt-1 pb-2">
              Run a workflow
            </div>
            {workflows.length === 0 ? (
              <div className="text-xs text-muted-foreground px-2 py-3">
                No active manual workflows. Create one in{" "}
                <Link href="/agent-settings/workflows" className="underline">
                  Workflows
                </Link>
                .
              </div>
            ) : (
              <div className="max-h-72 overflow-auto">
                {workflows.map((wf) => (
                  <button
                    key={wf.id}
                    onClick={() => triggerWorkflow(wf)}
                    className="w-full text-left rounded-md px-2 py-1.5 hover:bg-accent/50 text-sm flex items-start gap-2"
                    data-testid={`run-workflow-${wf.id}`}
                  >
                    <Play className="h-3.5 w-3.5 mt-0.5 text-emerald-500 flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{wf.name}</div>
                      {wf.description && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {wf.description}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="text-[10px] text-muted-foreground px-2 pt-2 border-t mt-1">
              Tip: type <code className="font-mono bg-muted px-1 rounded">Run [name]</code> to launch.
            </div>
          </PopoverContent>
        </Popover>
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder={`Message ${agent.name}… (or type "Run [workflow name]")`}
          rows={1}
          className="min-h-[40px] max-h-[160px] resize-none"
          data-testid="agent-chat-input"
        />
        <Button
          type="submit"
          disabled={!input.trim() || chat.isStreaming}
          data-testid="agent-chat-send"
        >
          {chat.isStreaming ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </form>
    </section>
  );
}

function MessageBubble({
  m,
  disabled,
  onPickClarify,
  onOpenResume,
}: {
  m: ChatMsg;
  disabled: boolean;
  onPickClarify: (text: string) => void;
  onOpenResume: (r: import("@/components/use-dashboard-chat").CandidateResumeBlock) => void;
}) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="rounded-2xl bg-primary text-primary-foreground px-4 py-2 max-w-[80%] text-sm whitespace-pre-wrap">
          {m.content}
        </div>
      </div>
    );
  }
  const hasBlocks = m.uiBlocks && m.uiBlocks.length > 0;
  const steps = m.steps ?? [];
  const completedSteps = steps.filter((s) => s.status === "done");
  const runningStep = steps.find((s) => s.status === "running");
  const isActive = m.phase !== undefined && m.phase !== "done";
  // The bare "Thinking…" only shows at the very start, before any step has
  // arrived. Once a step is running we show its label prominently instead, and
  // once every step is done but no answer text has streamed yet we show
  // "Composing answer…" so the user is never staring at a frozen "Thinking…".
  const showThinking =
    isActive && m.content.length === 0 && !hasBlocks && !runningStep && completedSteps.length === 0;
  const showComposing =
    isActive &&
    m.content.length === 0 &&
    !hasBlocks &&
    !runningStep &&
    completedSteps.length > 0;
  return (
    <div className="flex flex-col items-start gap-2 max-w-[85%] w-full">
      {completedSteps.length > 0 && (
        <div className="space-y-1">
          {completedSteps.map((s) => (
            <StepLine key={s.id} step={s} />
          ))}
        </div>
      )}
      {runningStep && (
        <div className="rounded-xl bg-primary/8 border border-primary/15 px-4 py-2.5 flex items-center gap-3 text-sm min-w-[280px] max-w-full">
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          <span className="text-foreground/80">{runningStep.label}</span>
          <StepElapsed key={runningStep.id} />
        </div>
      )}
      {showThinking && (
        <div className="rounded-2xl bg-muted/50 px-4 py-2 text-xs text-muted-foreground inline-flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
        </div>
      )}
      {showComposing && (
        <div className="rounded-2xl bg-muted/50 px-4 py-2 text-xs text-muted-foreground inline-flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> Composing answer…
        </div>
      )}
      {m.content.length > 0 && (
        <div className="rounded-2xl bg-muted/40 px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed">
          {m.content}
        </div>
      )}
      {hasBlocks && (
        <div className="space-y-2 w-full">
          {m.uiBlocks!.map((b, i) => (
            <UiBlockRenderer
              key={i}
              block={b}
              onPickClarify={onPickClarify}
              onOpenResume={onOpenResume}
              disabled={disabled}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StepLine({ step }: { step: ChatStep }) {
  const done = step.status === "done";
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      {done ? (
        <Check className="h-3 w-3 text-emerald-500" strokeWidth={3} />
      ) : (
        <Loader2 className="h-3 w-3 animate-spin" />
      )}
      <span className={done ? "" : "italic"}>{step.label}</span>
    </div>
  );
}

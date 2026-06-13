import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Search } from "lucide-react";
import {
  Bot,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Sparkles,
  Briefcase,
  Building,
  GraduationCap,
  Calculator,
  ShieldAlert,
  Wand2,
  Check,
  Lock,
  Send,
  PlayCircle,
  Info,
  MessageSquare,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useListAgents,
  useListAgentTools,
  useListAgentTemplates,
  useCreateAgent,
  useUpdateAgent,
  useDeleteAgent,
  useAgentAiDraftTurn,
  getListAgentsQueryKey,
  type BusinessAgent,
  type AgentTool,
  type AgentTemplate,
  type AgentDraft,
  type AgentAiDraftMessage,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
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
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const DEPARTMENTS = [
  { value: "recruitment", label: "Recruitment", icon: Briefcase, tone: "text-primary" },
  { value: "hr", label: "HR & Admin", icon: Building, tone: "text-violet-500" },
  { value: "ld", label: "Learning & Development", icon: GraduationCap, tone: "text-amber-500" },
  { value: "finance", label: "Finance", icon: Calculator, tone: "text-emerald-500" },
  { value: "it", label: "IT", icon: ShieldAlert, tone: "text-sky-500" },
  { value: "general", label: "General", icon: Wand2, tone: "text-muted-foreground" },
] as const;

const DEFAULT_PROMPT =
  "You are a helpful assistant for our team.\n\nAlways be concise, factual, and ask clarifying questions when the user's request is ambiguous.";

const STEPS = ["Identity", "Behaviour", "Tools", "Model", "Test"] as const;
type StepKey = (typeof STEPS)[number];

type ProviderInfo = {
  provider: string;
  defaultModel: string;
  models: string[];
  isDefault: boolean;
};

type AiProvidersResponse = { providers: ProviderInfo[] };

type IntegrationsResponse = {
  providers: Record<string, { configured: boolean; message: string | null }>;
  userIntegrations: Array<{ provider: string; scope: string }>;
  sharedIntegrations: Array<{ provider: string; scope: string }>;
};

function useIntegrations() {
  return useQuery<IntegrationsResponse>({
    queryKey: ["/api/integrations"],
    queryFn: async () => {
      const r = await fetch("/api/integrations", { credentials: "include" });
      if (!r.ok) {
        return { providers: {}, userIntegrations: [], sharedIntegrations: [] };
      }
      return r.json();
    },
  });
}

function isIntegrationConnected(
  data: IntegrationsResponse | undefined,
  provider: string,
): boolean {
  if (!data) return false;
  return (
    data.userIntegrations.some((r) => r.provider === provider) ||
    data.sharedIntegrations.some((r) => r.provider === provider)
  );
}

function useAiProviders() {
  return useQuery<AiProvidersResponse>({
    queryKey: ["/api/me/ai-providers"],
    queryFn: async () => {
      const r = await fetch("/api/me/ai-providers", { credentials: "include" });
      if (!r.ok) return { providers: [] };
      return r.json();
    },
  });
}

type LlmProvider = "openai" | "anthropic" | "gemini";

type FormState = {
  name: string;
  department: string;
  description: string;
  systemPromptTemplate: string;
  enabledTools: string[];
  llmProvider: LlmProvider;
  llmModel: string;
  maxSteps: number;
  isActive: boolean;
};

function emptyForm(): FormState {
  return {
    name: "",
    department: "general",
    description: "",
    systemPromptTemplate: DEFAULT_PROMPT,
    enabledTools: [],
    llmProvider: "openai",
    llmModel: "gpt-4o-mini",
    maxSteps: 6,
    isActive: true,
  };
}

function deptMeta(dep: string) {
  return DEPARTMENTS.find((d) => d.value === dep) ?? DEPARTMENTS[5];
}

function formFromTemplate(t: AgentTemplate): FormState {
  return {
    name: t.name,
    department: t.department,
    description: t.description,
    systemPromptTemplate: t.systemPromptTemplate,
    enabledTools: t.enabledTools,
    llmProvider: (["openai", "anthropic", "gemini"].includes(t.llmProvider)
      ? (t.llmProvider as LlmProvider)
      : "openai"),
    llmModel: t.llmModel,
    maxSteps: t.maxSteps,
    isActive: true,
  };
}

export default function AgentsPage() {
  const { data: agentsData, isLoading } = useListAgents();
  const { data: toolsData } = useListAgentTools();
  const { data: templatesData } = useListAgentTemplates();
  const agents = agentsData?.agents ?? [];
  const tools = toolsData?.tools ?? [];
  const templates = templatesData?.templates ?? [];

  const [editing, setEditing] = useState<BusinessAgent | null>(null);
  const [creating, setCreating] = useState(false);
  const [templateInitial, setTemplateInitial] = useState<FormState | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<BusinessAgent | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const { user } = useAuth();
  const isAdmin = user?.role === "superadmin" || user?.role === "business_admin";
  const providersQuery = useAiProviders();
  const hasProvider = (providersQuery.data?.providers ?? []).length > 0;

  // When navigated to from the Library tab (/agent-settings/agents?template=<slug>),
  // open the New Agent dialog pre-filled with the template, then strip the
  // query string so a refresh doesn't re-trigger the dialog.
  const [, setLocation] = useLocation();
  const handledTemplateRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (templates.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("template");
    if (!slug || handledTemplateRef.current === slug) return;
    const tpl = templates.find((t) => t.slug === slug);
    if (!tpl) return;
    handledTemplateRef.current = slug;
    setTemplateInitial(formFromTemplate(tpl));
    setCreating(true);
    setLocation("/agent-settings/agents", { replace: true });
  }, [templates, setLocation]);

  const grouped = useMemo(() => {
    const map = new Map<string, BusinessAgent[]>();
    for (const a of agents) {
      const k = a.department;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(a);
    }
    return map;
  }, [agents]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">AI Agents</h1>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="About AI Agents"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-xs">
                Department-specific AI assistants for your team. Each agent has its own
                instructions, tools and model.
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAiOpen(true)}
                      disabled={!hasProvider}
                      data-testid="create-agent-with-ai"
                    >
                      <Sparkles className="h-4 w-4 mr-1.5" />
                      Create with AI
                    </Button>
                  </span>
                </TooltipTrigger>
                {!hasProvider && (
                  <TooltipContent className="max-w-xs text-xs">
                    Add an AI provider in Settings → AI Keys to use this.
                  </TooltipContent>
                )}
              </Tooltip>
            )}
            <Button
              size="sm"
              onClick={() => setCreating(true)}
              data-testid="new-agent"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              New Agent
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-8">
            {[0, 1].map((g) => (
              <section key={g} className="space-y-3">
                <div className="border-t pt-3">
                  <div className="h-3 w-28 rounded bg-muted animate-pulse" />
                </div>
                <ul className="divide-y rounded-xl border bg-card">
                  {[0, 1, 2].map((r) => (
                    <li
                      key={r}
                      className="flex items-center gap-3 px-4 py-3.5"
                    >
                      <div className="h-7 w-7 rounded-md bg-muted animate-pulse" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-40 rounded bg-muted animate-pulse" />
                        <div className="h-2.5 w-64 rounded bg-muted/70 animate-pulse" />
                      </div>
                      <div className="h-3 w-32 rounded bg-muted/70 animate-pulse" />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : agents.length === 0 ? (
          <div className="rounded-2xl border bg-card/40 p-12 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
              <Bot className="h-5 w-5 text-muted-foreground" />
            </div>
            <h2 className="mt-4 text-base font-medium">No agents yet</h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
              Create your first AI agent — for example, an HR onboarding assistant or an
              L&D tutor — and your team can chat with it from the Copilot.
            </p>
            <Button
              size="sm"
              className="mt-5"
              onClick={() => setCreating(true)}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Create your first agent
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            {DEPARTMENTS.map((d) => {
              const list = grouped.get(d.value) ?? [];
              if (list.length === 0) return null;
              return (
                <section key={d.value} className="space-y-3">
                  <div className="flex items-baseline gap-2 border-t pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {d.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground/60">
                      {list.length}
                    </span>
                  </div>
                  <ul className="divide-y rounded-xl border bg-card overflow-hidden">
                    {list.map((a) => (
                      <AgentRow
                        key={a.id}
                        agent={a}
                        toolCount={
                          a.enabledTools.filter((k) =>
                            tools.some((t) => t.key === k),
                          ).length
                        }
                        onEdit={() => setEditing(a)}
                        onDelete={() => setConfirmDelete(a)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        {(creating || editing) && (
          <AgentFormDialog
            tools={tools}
            existing={editing}
            initialForm={editing ? null : templateInitial}
            onClose={() => {
              setCreating(false);
              setEditing(null);
              setTemplateInitial(null);
            }}
          />
        )}

        <DeleteAgentDialog
          agent={confirmDelete}
          onClose={() => setConfirmDelete(null)}
        />

        {aiOpen && (
          <CreateAgentWithAiDialog
            onClose={() => setAiOpen(false)}
            onAccept={(draft) => {
              setAiOpen(false);
              setTemplateInitial(draftToForm(draft));
              setCreating(true);
            }}
          />
        )}
      </div>
    </TooltipProvider>
  );
}

function draftToForm(d: AgentDraft): FormState {
  const allowed: LlmProvider[] = ["openai", "anthropic", "gemini"];
  return {
    name: d.name,
    department: d.department,
    description: d.description,
    systemPromptTemplate: d.systemPromptTemplate,
    enabledTools: d.enabledTools,
    llmProvider: allowed.includes(d.llmProvider as LlmProvider)
      ? (d.llmProvider as LlmProvider)
      : "openai",
    llmModel: d.llmModel,
    maxSteps: d.maxSteps,
    isActive: d.isActive,
  };
}

function AgentRow({
  agent,
  toolCount,
  onEdit,
  onDelete,
}: {
  agent: BusinessAgent;
  toolCount: number;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = deptMeta(agent.department);
  const Icon = meta.icon;
  const qc = useQueryClient();
  const { toast } = useToast();
  const update = useUpdateAgent({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAgentsQueryKey() });
      },
      onError: (err: unknown) =>
        toast({
          title: "Couldn't update agent",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "destructive",
        }),
    },
  });
  const description = agent.description?.trim() || "No description";
  const toolSummary =
    toolCount === 0
      ? "No tools"
      : `${toolCount} tool${toolCount === 1 ? "" : "s"}`;

  return (
    <li
      className={`group relative flex items-center gap-3 px-4 py-3.5 hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset transition-colors cursor-pointer ${
        agent.isActive ? "" : "opacity-60"
      }`}
      role="button"
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
      aria-label={`Edit ${agent.name}`}
      data-testid={`agent-card-${agent.id}`}
    >
      <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-md flex-shrink-0">
        <Icon className={`h-4 w-4 ${meta.tone}`} />
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-card ${
            agent.isActive ? "bg-emerald-500" : "bg-muted-foreground/40"
          }`}
        />
      </span>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-sm truncate">{agent.name}</span>
          {agent.isSystem && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Lock
                  className="h-3 w-3 text-muted-foreground/70 flex-shrink-0"
                  aria-label="System agent"
                />
              </TooltipTrigger>
              <TooltipContent className="text-xs">
                System agent — name and department are fixed.
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5">
          {description}
        </div>
      </div>

      <div className="hidden md:flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
        <span>{toolSummary}</span>
        <span className="opacity-50">·</span>
        <span>{agent.llmModel}</span>
      </div>

      <div
        className="flex items-center gap-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center mr-1">
              <Switch
                checked={agent.isActive}
                disabled={update.isPending}
                onCheckedChange={(v) =>
                  update.mutate({ id: agent.id, data: { isActive: v } })
                }
                data-testid={`agent-toggle-${agent.id}`}
                aria-label={agent.isActive ? "Disable agent" : "Enable agent"}
              />
            </span>
          </TooltipTrigger>
          <TooltipContent className="text-xs">
            {agent.isActive ? "Disable agent" : "Enable agent"}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              onClick={onEdit}
              data-testid={`agent-edit-${agent.id}`}
              aria-label="Edit agent"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="text-xs">Edit</TooltipContent>
        </Tooltip>
        {!agent.isSystem && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                onClick={onDelete}
                data-testid={`agent-delete-${agent.id}`}
                aria-label="Delete agent"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="text-xs">Delete</TooltipContent>
          </Tooltip>
        )}
      </div>
    </li>
  );
}

function DeleteAgentDialog({
  agent,
  onClose,
}: {
  agent: BusinessAgent | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const del = useDeleteAgent({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAgentsQueryKey() });
        toast({ title: "Agent deleted" });
        onClose();
      },
      onError: (err: unknown) => {
        toast({
          title: "Couldn't delete agent",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "destructive",
        });
      },
    },
  });
  return (
    <Dialog open={!!agent} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete agent?</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          This will permanently delete <strong>{agent?.name}</strong>. Existing conversations
          with this agent will be kept but you won't be able to start new ones.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={del.isPending}
            onClick={() => agent && del.mutate({ id: agent.id })}
            data-testid="confirm-delete-agent"
          >
            {del.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AgentFormDialog({
  tools,
  existing,
  initialForm,
  onClose,
}: {
  tools: AgentTool[];
  existing: BusinessAgent | null;
  initialForm?: FormState | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const isEdit = !!existing;
  const [step, setStep] = useState<StepKey>("Identity");
  const providersQuery = useAiProviders();
  const integrationsQuery = useIntegrations();
  const providers = providersQuery.data?.providers ?? [];
  const [form, setForm] = useState<FormState>(() =>
    existing
      ? {
          name: existing.name,
          department: existing.department,
          description: existing.description,
          systemPromptTemplate: existing.systemPromptTemplate,
          enabledTools: existing.enabledTools,
          llmProvider: (["openai", "anthropic", "gemini"].includes(
            existing.llmProvider,
          )
            ? (existing.llmProvider as LlmProvider)
            : "openai"),
          llmModel: existing.llmModel,
          maxSteps: existing.maxSteps,
          isActive: existing.isActive,
        }
      : initialForm ?? emptyForm(),
  );

  const create = useCreateAgent({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAgentsQueryKey() });
        toast({ title: "Agent created" });
        onClose();
      },
      onError: (err: unknown) =>
        toast({
          title: "Couldn't create agent",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "destructive",
        }),
    },
  });
  const update = useUpdateAgent({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAgentsQueryKey() });
        toast({ title: "Agent updated" });
        onClose();
      },
      onError: (err: unknown) =>
        toast({
          title: "Couldn't update agent",
          description: err instanceof Error ? err.message : "Try again.",
          variant: "destructive",
        }),
    },
  });
  const isPending = create.isPending || update.isPending;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const providerDefaultedRef = useRef(false);
  useEffect(() => {
    if (isEdit) return;
    // When opening from a library template, preserve the template's
    // provider/model — the admin can change them but we never silently
    // overwrite them with business defaults.
    if (initialForm) return;
    if (providerDefaultedRef.current) return;
    if (providers.length === 0) return;
    const supported = providers.filter((p) =>
      ["openai", "anthropic", "gemini"].includes(p.provider),
    );
    if (supported.length === 0) return;
    const def = supported.find((p) => p.isDefault) ?? supported[0];
    providerDefaultedRef.current = true;
    setForm((f) => ({
      ...f,
      llmProvider: def.provider as LlmProvider,
      llmModel: def.defaultModel || def.models[0] || f.llmModel,
    }));
  }, [providers, isEdit]);

  const canAdvance =
    step === "Identity"
      ? form.name.trim().length > 0
      : step === "Behaviour"
        ? form.systemPromptTemplate.trim().length > 0
        : true;

  const handleSave = () => {
    if (!form.name.trim() || !form.systemPromptTemplate.trim()) {
      setStep(form.name.trim() ? "Behaviour" : "Identity");
      return;
    }
    if (isEdit && existing) {
      update.mutate({
        id: existing.id,
        data: {
          name: form.name.trim(),
          department: form.department as FormState["department"] as
            | "recruitment"
            | "hr"
            | "ld"
            | "finance"
            | "it"
            | "general",
          description: form.description,
          systemPromptTemplate: form.systemPromptTemplate.trim(),
          enabledTools: form.enabledTools,
          llmProvider: form.llmProvider,
          llmModel: form.llmModel,
          maxSteps: form.maxSteps,
          isActive: form.isActive,
        },
      });
    } else {
      create.mutate({
        data: {
          name: form.name.trim(),
          department: form.department as
            | "recruitment"
            | "hr"
            | "ld"
            | "finance"
            | "it"
            | "general",
          description: form.description,
          systemPromptTemplate: form.systemPromptTemplate.trim(),
          enabledTools: form.enabledTools,
          llmProvider: form.llmProvider,
          llmModel: form.llmModel,
          maxSteps: form.maxSteps,
          isActive: form.isActive,
        },
      });
    }
  };

  const stepIdx = STEPS.indexOf(step);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {isEdit ? `Edit ${existing?.name}` : "Create AI agent"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-1 px-1 py-2 border-b -mx-6 px-6">
          {STEPS.map((s, i) => {
            const done = i < stepIdx;
            const active = i === stepIdx;
            return (
              <button
                type="button"
                key={s}
                onClick={() => setStep(s)}
                className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-md transition-colors ${
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : done
                      ? "text-foreground hover:bg-accent/50"
                      : "text-muted-foreground hover:bg-accent/50"
                }`}
                data-testid={`step-${s.toLowerCase()}`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                    done
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {s}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-auto py-3 -mx-6 px-6 space-y-4">
          {step === "Identity" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="agent-name">Name</Label>
                <Input
                  id="agent-name"
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="e.g. HR Onboarding Buddy"
                  data-testid="agent-name-input"
                  disabled={existing?.isSystem}
                />
                {existing?.isSystem && (
                  <p className="text-[11px] text-muted-foreground">
                    System agents have a fixed name.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="agent-dept">Department</Label>
                <Select
                  value={form.department}
                  onValueChange={(v) => set("department", v)}
                  disabled={existing?.isSystem}
                >
                  <SelectTrigger id="agent-dept" data-testid="agent-dept-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPARTMENTS.map((d) => {
                      const Icon = d.icon;
                      return (
                        <SelectItem key={d.value} value={d.value}>
                          <span className="flex items-center gap-2">
                            <Icon className={`h-3.5 w-3.5 ${d.tone}`} />
                            {d.label}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="agent-desc">Short description</Label>
                <Input
                  id="agent-desc"
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="What this agent helps with — shown to your team."
                />
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <div className="text-sm font-medium">Active</div>
                  <div className="text-xs text-muted-foreground">
                    Disabled agents are hidden from the conversation picker.
                  </div>
                </div>
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(v) => set("isActive", v)}
                />
              </div>
            </>
          )}

          {step === "Behaviour" && (
            <div className="space-y-1.5">
              <Label htmlFor="agent-prompt">System instructions</Label>
              <p className="text-xs text-muted-foreground">
                Tell the agent who it is, what it should do, what it should refuse, and the
                tone to use.
              </p>
              <Textarea
                id="agent-prompt"
                value={form.systemPromptTemplate}
                onChange={(e) => set("systemPromptTemplate", e.target.value)}
                rows={14}
                className="font-mono text-xs"
                data-testid="agent-prompt-input"
              />
            </div>
          )}

          {step === "Tools" && (
            <ToolPicker
              tools={tools}
              selected={form.enabledTools}
              onChange={(v) => set("enabledTools", v)}
              integrations={integrationsQuery.data}
            />
          )}

          {step === "Model" && (
            <ModelStep
              form={form}
              set={set}
              providers={providers}
              loading={providersQuery.isLoading}
            />
          )}

          {step === "Test" && (
            <TestStep form={form} />
          )}
        </div>

        <DialogFooter className="border-t pt-3 flex-shrink-0">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {stepIdx > 0 && (
            <Button
              variant="ghost"
              onClick={() => setStep(STEPS[Math.max(0, stepIdx - 1)])}
            >
              Back
            </Button>
          )}
          {stepIdx < STEPS.length - 1 ? (
            <Button
              onClick={() => setStep(STEPS[stepIdx + 1])}
              disabled={!canAdvance}
              data-testid="next-step"
            >
              Next
            </Button>
          ) : (
            <Button onClick={handleSave} disabled={isPending} data-testid="save-agent">
              {isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              {isEdit ? "Save changes" : "Create agent"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ToolPicker({
  tools,
  selected,
  onChange,
  integrations,
}: {
  tools: AgentTool[];
  selected: string[];
  onChange: (v: string[]) => void;
  integrations: IntegrationsResponse | undefined;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools;
    return tools.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q),
    );
  }, [tools, query]);

  const grouped = useMemo(() => {
    const m = new Map<string, AgentTool[]>();
    for (const t of filtered) {
      if (!m.has(t.category)) m.set(t.category, []);
      m.get(t.category)!.push(t);
    }
    return m;
  }, [filtered]);

  const toggle = (key: string) => {
    if (selected.includes(key)) onChange(selected.filter((k) => k !== key));
    else onChange([...selected, key]);
  };

  if (tools.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No tools available yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Pick the tools this agent is allowed to use. Tools that need an integration (e.g.
        Microsoft 365) will only work once that integration is connected.
      </p>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tools…"
          className="pl-8"
          data-testid="tool-search"
        />
      </div>
      {grouped.size === 0 ? (
        <p className="text-sm text-muted-foreground italic">
          No tools match “{query}”.
        </p>
      ) : (
        [...grouped.entries()].map(([cat, list]) => (
        <div key={cat}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1.5">
            {cat}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {list.map((t) => {
              const on = selected.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => toggle(t.key)}
                  className={`text-left rounded-md border p-2.5 transition-colors ${
                    on
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-accent/30"
                  }`}
                  data-testid={`tool-${t.key}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-4 w-4 rounded border flex items-center justify-center flex-shrink-0 ${
                        on ? "bg-primary border-primary text-primary-foreground" : "border-border"
                      }`}
                    >
                      {on && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="text-sm font-medium truncate">{t.name}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2 pl-6">
                    {t.description}
                  </p>
                  {t.requiredIntegration && (
                    <p
                      className={`text-[10px] mt-1 pl-6 flex items-center gap-1 ${
                        isIntegrationConnected(integrations, t.requiredIntegration)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {isIntegrationConnected(integrations, t.requiredIntegration) ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {isIntegrationConnected(integrations, t.requiredIntegration)
                        ? `${t.requiredIntegration} connected`
                        : `Needs ${t.requiredIntegration} — connect it on Integrations`}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        ))
      )}
    </div>
  );
}

function ModelStep({
  form,
  set,
  providers,
  loading,
}: {
  form: FormState;
  set: <K extends keyof FormState>(k: K, v: FormState[K]) => void;
  providers: ProviderInfo[];
  loading: boolean;
}) {
  const openaiCfg = providers.find((p) => p.provider === "openai");
  const supportedProviders = providers.filter((p) =>
    ["openai", "anthropic", "gemini"].includes(p.provider),
  );
  const liveProvider = supportedProviders.find((p) => p.provider === form.llmProvider);
  const modelOptions = liveProvider?.models ?? (openaiCfg?.models ?? []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your AI providers…
      </div>
    );
  }

  if (providers.length === 0) {
    return (
      <div className="rounded-md border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 p-3 text-sm">
        <div className="font-medium">No AI provider configured yet.</div>
        <p className="text-xs text-muted-foreground mt-1">
          A platform superadmin needs to add an API key for your business before agents can
          run. You can still create the agent — it just won't be usable until a key is added.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="agent-provider">Provider</Label>
        <Select
          value={form.llmProvider}
          onValueChange={(v) => {
            set("llmProvider", v as LlmProvider);
            const next = providers.find((p) => p.provider === v);
            if (next?.defaultModel) set("llmModel", next.defaultModel);
          }}
        >
          <SelectTrigger id="agent-provider" data-testid="agent-provider-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {supportedProviders.map((p) => (
              <SelectItem key={p.provider} value={p.provider}>
                {p.provider} {p.isDefault && "(default)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-muted-foreground">
          Only providers your business has configured an API key for are listed.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="agent-model">Model</Label>
        <Select value={form.llmModel} onValueChange={(v) => set("llmModel", v)}>
          <SelectTrigger id="agent-model" data-testid="agent-model-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {modelOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
            {modelOptions.length === 0 && (
              <SelectItem value={form.llmModel}>{form.llmModel}</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Max tool steps per turn ({form.maxSteps})</Label>
        <input
          type="range"
          min={1}
          max={20}
          value={form.maxSteps}
          onChange={(e) => set("maxSteps", Number(e.target.value))}
          className="w-full"
        />
        <p className="text-[11px] text-muted-foreground">
          How many times the agent can call a tool before it must answer the user.
        </p>
      </div>
    </>
  );
}

type PreviewMsg = { role: "user" | "assistant"; content: string };

function TestStep({ form }: { form: FormState }) {
  const [messages, setMessages] = useState<PreviewMsg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight });
  }, [messages, pending]);

  const send = async () => {
    const text = input.trim();
    if (!text || pending) return;
    if (!form.systemPromptTemplate.trim()) {
      setError("Add system instructions in the Behaviour step first.");
      return;
    }
    setError(null);
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setInput("");
    setPending(true);
    try {
      const r = await fetch("/api/agents/preview", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemPromptTemplate: form.systemPromptTemplate,
          llmProvider: form.llmProvider,
          llmModel: form.llmModel,
          messages: next.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await r.json()) as { reply?: string; message?: string };
      if (!r.ok) {
        setError(data.message ?? `Preview failed (${r.status})`);
        setMessages(next);
      } else {
        setMessages([...next, { role: "assistant", content: data.reply ?? "" }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground flex items-start gap-2">
        <PlayCircle className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
        <div>
          <div className="font-medium text-foreground">Try your agent before saving</div>
          This is a quick chat preview using <strong>{form.llmProvider}</strong> ·{" "}
          <strong>{form.llmModel}</strong> and the system instructions above. Tools and
          conversation history are not used in the preview.
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="rounded-lg border bg-card p-3 h-[260px] overflow-auto space-y-2"
      >
        {messages.length === 0 && !pending && (
          <div className="text-center text-xs text-muted-foreground py-8">
            Send a message to test how this agent responds.
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`rounded-2xl px-3 py-1.5 text-sm max-w-[85%] whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/60"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {pending && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
          </div>
        )}
      </div>

      {error && (
        <div className="text-xs text-destructive">{error}</div>
      )}

      <div className="flex items-end gap-2">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Ask your agent something…"
          className="min-h-[40px] max-h-[120px] resize-none"
          data-testid="agent-test-input"
        />
        <Button
          type="button"
          onClick={send}
          disabled={pending || !input.trim()}
          data-testid="agent-test-send"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}

type ChatMsg = { role: "user" | "assistant"; content: string };

const AI_MAX_TURNS = 5;
const AI_MAX_INPUT = 2000;

function CreateAgentWithAiDialog({
  onClose,
  onAccept,
}: {
  onClose: () => void;
  onAccept: (draft: AgentDraft) => void;
}) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hi! Describe the agent you want to build — its purpose, audience, and any tools or tone you have in mind. I'll ask a couple of clarifying questions, then propose a complete draft you can open in the editor.",
    },
  ]);
  const [input, setInput] = useState("");
  const [proposal, setProposal] = useState<{
    draft: AgentDraft;
    summary: string;
    warnings: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turnCount, setTurnCount] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const turn = useAgentAiDraftTurn();

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, turn.isPending, proposal]);

  const turnsLeft = Math.max(0, AI_MAX_TURNS - turnCount);
  const canSend =
    !turn.isPending &&
    !proposal &&
    turnsLeft > 0 &&
    input.trim().length > 0 &&
    input.length <= AI_MAX_INPUT;

  const send = async () => {
    const text = input.trim();
    if (!text) return;
    setError(null);
    const nextMessages: ChatMsg[] = [
      ...messages,
      { role: "user", content: text },
    ];
    setMessages(nextMessages);
    setInput("");
    try {
      // Skip the local seeded greeting (index 0) so the backend's turn/question
      // counters only reflect actual exchanges with the model.
      const apiMessages: AgentAiDraftMessage[] = nextMessages
        .slice(1)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));
      const res = await turn.mutateAsync({
        data: { messages: apiMessages },
      });
      setTurnCount((n) => n + 1);
      if (res.kind === "question") {
        setMessages((cur) => [
          ...cur,
          {
            role: "assistant",
            content: res.question ?? "Could you tell me a bit more?",
          },
        ]);
      } else if (res.kind === "proposal" && res.draft) {
        setProposal({
          draft: res.draft,
          summary: res.summary ?? "Here's a draft based on what you described.",
          warnings: res.warnings ?? [],
        });
        setMessages((cur) => [
          ...cur,
          {
            role: "assistant",
            content: res.summary ?? "Here's a draft based on what you described.",
          },
        ]);
      }
    } catch (e: unknown) {
      const msg =
        e instanceof Error
          ? e.message
          : "Something went wrong. Please try again.";
      setError(msg);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl flex flex-col p-0 gap-0 max-h-[85vh]">
        <DialogHeader className="px-6 pt-5 pb-3 border-b">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            Create agent with AI
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Describe what you need. I'll ask up to 3 clarifying questions, then
            propose a complete draft.
          </p>
        </DialogHeader>

        <div
          ref={scrollerRef}
          className="flex-1 overflow-y-auto px-6 py-4 space-y-3 min-h-[280px]"
        >
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex gap-2.5 ${
                m.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {m.role === "assistant" && (
                <div className="mt-0.5 h-7 w-7 shrink-0 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center">
                  <MessageSquare className="h-3.5 w-3.5" />
                </div>
              )}
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {turn.isPending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Thinking…
            </div>
          )}

          {proposal && (
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-start gap-2">
                <div className="h-8 w-8 rounded-md bg-primary/10 text-primary inline-flex items-center justify-center">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm truncate">
                    {proposal.draft.name}
                  </div>
                  <div className="text-xs text-muted-foreground capitalize">
                    {proposal.draft.department} ·{" "}
                    {proposal.draft.enabledTools.length} tool
                    {proposal.draft.enabledTools.length === 1 ? "" : "s"} ·{" "}
                    {proposal.draft.llmProvider}/{proposal.draft.llmModel}
                  </div>
                </div>
              </div>
              {proposal.draft.description && (
                <p className="text-xs text-muted-foreground line-clamp-3">
                  {proposal.draft.description}
                </p>
              )}
              {proposal.warnings.length > 0 && (
                <ul className="text-[11px] text-amber-700 dark:text-amber-400 space-y-0.5">
                  {proposal.warnings.map((w, i) => (
                    <li key={i} className="flex gap-1.5">
                      <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex justify-end pt-1">
                <Button
                  size="sm"
                  onClick={() => onAccept(proposal.draft)}
                  data-testid="open-ai-draft-in-editor"
                >
                  Open in editor
                </Button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-3 border-t bg-muted/30 flex-col gap-2 sm:flex-col sm:space-x-0">
          {!proposal && (
            <>
              <div className="flex gap-2 w-full">
                <Textarea
                  value={input}
                  onChange={(e) =>
                    setInput(e.target.value.slice(0, AI_MAX_INPUT))
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      (e.metaKey || e.ctrlKey) &&
                      canSend
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder={
                    turnsLeft === 0
                      ? "Conversation limit reached. Close and try again."
                      : "Describe the agent you want… (⌘/Ctrl + Enter to send)"
                  }
                  rows={2}
                  disabled={turn.isPending || turnsLeft === 0}
                  className="resize-none"
                  data-testid="ai-draft-input"
                />
                <Button
                  size="sm"
                  onClick={() => void send()}
                  disabled={!canSend}
                  className="self-end"
                  data-testid="ai-draft-send"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center justify-between w-full text-[11px] text-muted-foreground">
                <span>
                  {turnsLeft} of {AI_MAX_TURNS} turns left
                </span>
                <span>
                  {input.length}/{AI_MAX_INPUT}
                </span>
              </div>
            </>
          )}
          {proposal && (
            <div className="flex justify-between w-full">
              <Button
                size="sm"
                variant="ghost"
                onClick={onClose}
                data-testid="ai-draft-cancel"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => onAccept(proposal.draft)}
              >
                Open in editor
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

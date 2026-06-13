import { useEffect, useMemo, useState, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Loader2,
  Bot,
  Lock,
  GitBranch,
  Link as LinkIcon,
  X,
  Search,
  Info,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useListAgents, type BusinessAgent } from "@workspace/api-client-react";

type Condition = {
  op: "always" | "equals" | "not_equals" | "contains";
  field?: string;
  value?: string;
} | null;

// Step uses a stable client id so edges can reference it before save.
type Step = {
  clientId: string;
  dbId?: number;
  agentId: number;
  approvalRequired: boolean;
  instruction: string;
  positionX: number;
  positionY: number;
};

type Edge = {
  fromClientId: string | null; // null = start edge
  toClientId: string;
  conditionJson: Condition;
  priority: number;
};

type WorkflowDetailRaw = {
  id: number;
  name: string;
  description: string;
  triggerType: string;
  triggerConfig: Record<string, unknown>;
  isActive: boolean;
  steps: Array<{
    id: number;
    agentId: number;
    approvalRequired: boolean;
    conditionJson: Condition;
    instruction: string;
    positionX: number;
    positionY: number;
  }>;
  edges?: Array<{
    id: number;
    fromStepId: number | null;
    toStepId: number;
    conditionJson: Condition;
    priority: number;
  }>;
};

function useWorkflowDetail(id: number | null) {
  return useQuery<{ workflow: WorkflowDetailRaw } | null>({
    queryKey: ["/api/workflows", id],
    queryFn: async () => {
      if (id == null) return null;
      const r = await fetch(`/api/workflows/${id}`, { credentials: "include" });
      if (!r.ok) throw new Error("Not found");
      return r.json();
    },
    enabled: id != null,
  });
}

const NODE_W = 200;
const NODE_H = 84;

let _cid = 0;
const newClientId = () => `c${Date.now().toString(36)}_${(++_cid).toString(36)}`;

export default function WorkflowBuilderPage() {
  const [, params] = useRoute<{ id: string }>("/agent-settings/workflows/:id");
  const [, navigate] = useLocation();
  const idRaw = params?.id;
  const isNew = idRaw === "new";
  const id = !isNew && idRaw ? Number(idRaw) : null;
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: agentsData } = useListAgents();
  const agents = useMemo(
    () => (agentsData?.agents ?? []).filter((a) => a.isActive),
    [agentsData?.agents],
  );

  const { data: detailData, isLoading } = useWorkflowDetail(id);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triggerType, setTriggerType] = useState<"manual" | "scheduled" | "event">("manual");
  const [triggerConfig, setTriggerConfig] = useState<Record<string, string>>({});
  const [isActive, setIsActive] = useState(true);
  const [steps, setSteps] = useState<Step[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(null);
  // "Connect" mode: click source then target step to create an edge
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [agentSearch, setAgentSearch] = useState("");
  // "Generate with AI" draft flow
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");

  useEffect(() => {
    if (isNew) {
      setName("");
      setDescription("");
      setTriggerType("manual");
      setTriggerConfig({});
      setIsActive(true);
      setSteps([]);
      setEdges([]);
      setSelectedStepId(null);
      setSelectedEdgeIdx(null);
      return;
    }
    const wf = detailData?.workflow;
    if (!wf) return;
    setName(wf.name);
    setDescription(wf.description ?? "");
    setTriggerType((wf.triggerType as typeof triggerType) ?? "manual");
    setTriggerConfig(
      Object.fromEntries(
        Object.entries(wf.triggerConfig ?? {}).map(([k, v]) => [k, String(v ?? "")]),
      ),
    );
    setIsActive(wf.isActive);
    // Map db steps to client steps; db id -> client id lookup for edges
    const dbToClient = new Map<number, string>();
    const newSteps: Step[] = wf.steps.map((s) => {
      const cid = newClientId();
      dbToClient.set(s.id, cid);
      return {
        clientId: cid,
        dbId: s.id,
        agentId: s.agentId,
        approvalRequired: s.approvalRequired,
        instruction: s.instruction,
        positionX: s.positionX,
        positionY: s.positionY,
      };
    });
    setSteps(newSteps);
    if (wf.edges && wf.edges.length > 0) {
      setEdges(
        wf.edges.map((e) => ({
          fromClientId: e.fromStepId == null ? null : dbToClient.get(e.fromStepId) ?? null,
          toClientId: dbToClient.get(e.toStepId) ?? "",
          conditionJson: e.conditionJson,
          priority: e.priority,
        })).filter((e) => e.toClientId),
      );
    } else {
      // Legacy workflow (no edges): synthesize a sequential chain so the
      // user can edit it as a graph.
      const seq: Edge[] = [];
      if (newSteps.length > 0) {
        seq.push({
          fromClientId: null,
          toClientId: newSteps[0].clientId,
          conditionJson: null,
          priority: 0,
        });
        for (let i = 1; i < newSteps.length; i++) {
          seq.push({
            fromClientId: newSteps[i - 1].clientId,
            toClientId: newSteps[i].clientId,
            conditionJson: (wf.steps[i].conditionJson as Condition) ?? null,
            priority: 0,
          });
        }
      }
      setEdges(seq);
    }
  }, [detailData, isNew]);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name,
        description,
        triggerType,
        triggerConfig,
        isActive,
        steps: steps.map((s) => ({
          clientId: s.clientId,
          agentId: s.agentId,
          approvalRequired: s.approvalRequired,
          instruction: s.instruction,
          positionX: Math.round(s.positionX),
          positionY: Math.round(s.positionY),
        })),
        edges: edges.map((e, i) => ({
          fromClientId: e.fromClientId,
          toClientId: e.toClientId,
          conditionJson: e.conditionJson,
          priority: typeof e.priority === "number" ? e.priority : i,
        })),
      };
      const url = isNew ? "/api/workflows" : `/api/workflows/${id}`;
      const r = await fetch(url, {
        method: isNew ? "POST" : "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.message || "Save failed");
      return json;
    },
    onSuccess: (json) => {
      qc.invalidateQueries({ queryKey: ["/api/workflows"] });
      toast({ title: "Workflow saved" });
      if (isNew && json?.workflow?.id) {
        navigate(`/agent-settings/workflows/${json.workflow.id}`);
      }
    },
    onError: (err: unknown) => {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    },
  });

  // Load a generated draft into the canvas as an unsaved, editable workflow.
  // Steps are laid out left-to-right by index; everything stays local until the
  // user reviews and clicks Save.
  const applyDraft = (draft: {
    name?: string;
    description?: string;
    triggerType?: string;
    triggerConfig?: Record<string, unknown>;
    steps?: Array<{
      clientId?: string;
      agentId: number;
      instruction?: string;
      approvalRequired?: boolean;
      conditionJson?: Condition;
    }>;
    edges?: Array<{
      fromClientId?: string | null;
      toClientId?: string;
      conditionJson?: Condition;
      priority?: number;
    }>;
  }) => {
    const rawSteps = draft.steps ?? [];
    // Map the draft's clientIds onto fresh local clientIds so they never clash
    // with ids already on the canvas.
    const idMap = new Map<string, string>();
    const newSteps: Step[] = rawSteps.map((s, i) => {
      const cid = newClientId();
      if (s.clientId) idMap.set(s.clientId, cid);
      return {
        clientId: cid,
        agentId: s.agentId,
        approvalRequired: s.approvalRequired === true,
        instruction: s.instruction ?? "",
        positionX: i * (NODE_W + 60),
        positionY: 80,
      };
    });
    const validIds = new Set(newSteps.map((s) => s.clientId));
    const newEdges: Edge[] = (draft.edges ?? [])
      .map((e, i) => ({
        fromClientId:
          e.fromClientId == null ? null : idMap.get(e.fromClientId) ?? null,
        toClientId: e.toClientId ? idMap.get(e.toClientId) ?? "" : "",
        conditionJson: e.conditionJson ?? null,
        priority: typeof e.priority === "number" ? e.priority : i,
      }))
      .filter((e) => e.toClientId && validIds.has(e.toClientId));

    setName(draft.name ?? "");
    setDescription(draft.description ?? "");
    setTriggerType(
      draft.triggerType === "scheduled" || draft.triggerType === "event"
        ? draft.triggerType
        : "manual",
    );
    setTriggerConfig(
      Object.fromEntries(
        Object.entries(draft.triggerConfig ?? {}).map(([k, v]) => [k, String(v ?? "")]),
      ),
    );
    setSteps(newSteps);
    setEdges(newEdges);
    setSelectedStepId(null);
    setSelectedEdgeIdx(null);
    setConnectFromId(null);
  };

  const generate = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/workflows/generate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.message || "Generation failed");
      return json as {
        workflow: Parameters<typeof applyDraft>[0];
        source: "ai" | "mock";
        message?: string;
      };
    },
    onSuccess: (json) => {
      applyDraft(json.workflow);
      setAiOpen(false);
      setAiPrompt("");
      toast({
        title: json.source === "ai" ? "Draft generated" : "Starter draft created",
        description:
          json.message ??
          "Review the steps and click Save when you're happy with it.",
      });
    },
    onError: (err: unknown) => {
      toast({
        title: "Couldn't generate workflow",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    },
  });

  const addStep = (agentId: number) => {
    const lastX = steps.length > 0 ? Math.max(...steps.map((s) => s.positionX)) : -40;
    const cid = newClientId();
    const newStep: Step = {
      clientId: cid,
      agentId,
      approvalRequired: false,
      instruction: "",
      positionX: lastX + NODE_W + 60,
      positionY: 80,
    };
    setSteps((prev) => [...prev, newStep]);
    // Auto-link from the previously last step (or as start if first)
    setEdges((prev) => {
      if (prev.length === 0 && steps.length === 0) {
        return [{ fromClientId: null, toClientId: cid, conditionJson: null, priority: 0 }];
      }
      const lastStep = steps[steps.length - 1];
      if (!lastStep) return prev;
      // Only auto-link if last step has no outgoing edge yet
      const hasOutgoing = prev.some((e) => e.fromClientId === lastStep.clientId);
      if (hasOutgoing) return prev;
      return [
        ...prev,
        {
          fromClientId: lastStep.clientId,
          toClientId: cid,
          conditionJson: null,
          priority: prev.length,
        },
      ];
    });
  };

  const removeStep = (clientId: string) => {
    setSteps((prev) => prev.filter((s) => s.clientId !== clientId));
    setEdges((prev) =>
      prev.filter((e) => e.fromClientId !== clientId && e.toClientId !== clientId),
    );
    if (selectedStepId === clientId) setSelectedStepId(null);
  };

  const updateStep = (clientId: string, patch: Partial<Step>) => {
    setSteps((prev) => prev.map((s) => (s.clientId === clientId ? { ...s, ...patch } : s)));
  };

  const updateEdge = (idx: number, patch: Partial<Edge>) => {
    setEdges((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
  };

  const removeEdge = (idx: number) => {
    setEdges((prev) => prev.filter((_, i) => i !== idx));
    if (selectedEdgeIdx === idx) setSelectedEdgeIdx(null);
  };

  const handleNodeClick = (clientId: string, e: ReactMouseEvent) => {
    e.stopPropagation();
    if (connectFromId) {
      // Complete a connection
      if (connectFromId === clientId) {
        setConnectFromId(null);
        return;
      }
      // Don't allow duplicate edges
      const exists = edges.some(
        (ed) => ed.fromClientId === connectFromId && ed.toClientId === clientId,
      );
      if (!exists) {
        setEdges((prev) => [
          ...prev,
          {
            fromClientId: connectFromId,
            toClientId: clientId,
            conditionJson: null,
            priority: prev.length,
          },
        ]);
      }
      setConnectFromId(null);
      return;
    }
    setSelectedStepId(clientId);
    setSelectedEdgeIdx(null);
  };

  const startConnect = (clientId: string, e: ReactMouseEvent) => {
    e.stopPropagation();
    setConnectFromId(clientId);
  };

  const markAsStart = (clientId: string) => {
    // Remove any other start edges, add a start edge to this step
    setEdges((prev) => [
      { fromClientId: null, toClientId: clientId, conditionJson: null, priority: 0 },
      ...prev.filter((e) => e.fromClientId !== null),
    ]);
  };

  // Drag handling
  const dragRef = useRef<{ clientId: string; offsetX: number; offsetY: number; moved: boolean } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const onNodeMouseDown = (clientId: string) => (e: ReactMouseEvent) => {
    if (connectFromId) return; // Let click handler manage connection
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const step = steps.find((s) => s.clientId === clientId);
    if (!step) return;
    dragRef.current = {
      clientId,
      offsetX: e.clientX - rect.left - step.positionX,
      offsetY: e.clientY - rect.top - step.positionY,
      moved: false,
    };
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!drag || !rect) return;
      drag.moved = true;
      const x = Math.max(0, Math.min(e.clientX - rect.left - drag.offsetX, rect.width - NODE_W));
      const y = Math.max(0, Math.min(e.clientY - rect.top - drag.offsetY, rect.height - NODE_H));
      setSteps((prev) =>
        prev.map((s) => (s.clientId === drag.clientId ? { ...s, positionX: x, positionY: y } : s)),
      );
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const agentById = useMemo(() => {
    const m = new Map<number, BusinessAgent>();
    agents.forEach((a) => m.set(a.id, a));
    return m;
  }, [agents]);

  const stepByClientId = useMemo(() => {
    const m = new Map<string, Step>();
    steps.forEach((s) => m.set(s.clientId, s));
    return m;
  }, [steps]);

  if (!isNew && isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const agentQuery = agentSearch.trim().toLowerCase();
  const filteredAgents = agentQuery
    ? agents.filter((a) => a.name.toLowerCase().includes(agentQuery))
    : agents;

  const selectedStep = selectedStepId ? stepByClientId.get(selectedStepId) ?? null : null;
  const selectedEdge = selectedEdgeIdx != null ? edges[selectedEdgeIdx] ?? null : null;

  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-7rem)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/agent-settings/workflows">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1" /> Back
            </Button>
          </Link>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workflow name"
            className="text-lg font-semibold w-[360px] max-w-full"
            data-testid="workflow-name"
          />
        </div>
        <div className="flex items-center gap-2">
          {connectFromId && (
            <Badge variant="outline" className="border-fuchsia-400 text-fuchsia-600">
              Click target step to connect…
              <Button
                variant="ghost"
                size="sm"
                className="ml-1 h-5 w-5 p-0"
                onClick={() => setConnectFromId(null)}
              >
                <X className="h-3 w-3" />
              </Button>
            </Badge>
          )}
          <div className="text-xs text-muted-foreground mr-2 inline-flex items-center gap-2">
            Active
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
          <Button
            variant="outline"
            onClick={() => setAiOpen(true)}
            disabled={generate.isPending}
            data-testid="open-generate-ai"
          >
            <Sparkles className="h-4 w-4 mr-1" />
            Generate with AI
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || !name.trim() || steps.length === 0}
            data-testid="save-workflow"
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      <Dialog open={aiOpen} onOpenChange={(o) => !generate.isPending && setAiOpen(o)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-fuchsia-500" />
              Generate workflow with AI
            </DialogTitle>
            <DialogDescription>
              Describe what you want to automate in plain language. We'll draft a
              workflow using your existing active agents. Nothing is saved until
              you review it and click Save.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ai-workflow-prompt">What should this workflow do?</Label>
            <Textarea
              id="ai-workflow-prompt"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. When a new candidate applies, screen their resume, then draft a personalized outreach email and notify the hiring manager on Teams."
              rows={5}
              disabled={generate.isPending}
              data-testid="ai-workflow-prompt"
            />
            <p className="text-xs text-muted-foreground">
              The draft can only chain agents you've already created. If a step
              you expect is missing, create that agent first.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setAiOpen(false)}
              disabled={generate.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => generate.mutate()}
              disabled={generate.isPending || !aiPrompt.trim()}
              data-testid="generate-ai-submit"
            >
              {generate.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <Sparkles className="h-4 w-4 mr-1" />
              )}
              Generate draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Top: Available agents palette */}
      <div className="rounded-xl border bg-card p-3">
        <div className="flex items-center gap-3 mb-2">
          <h3 className="text-xs uppercase font-medium text-muted-foreground shrink-0">Add agent</h3>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={agentSearch}
              onChange={(e) => setAgentSearch(e.target.value)}
              placeholder="Search agents…"
              className="pl-8 h-8 text-sm"
              data-testid="agent-search"
            />
          </div>
        </div>
        {agents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No agents available. Create one first.</p>
        ) : filteredAgents.length === 0 ? (
          <p className="text-xs text-muted-foreground">No agents match “{agentSearch.trim()}”.</p>
        ) : (
          <ScrollArea className="w-full max-w-[736px]">
            <TooltipProvider delayDuration={150}>
              <div className="flex gap-2 pb-2.5">
                {filteredAgents.map((a) => (
                  <div
                    key={a.id}
                    className="relative flex-none w-[240px] rounded-md border bg-background hover:bg-accent/40 transition-colors"
                  >
                    <button
                      onClick={() => addStep(a.id)}
                      className="w-full text-left px-2.5 py-2"
                      data-testid={`add-agent-${a.id}`}
                    >
                      <div className="flex items-center gap-2">
                        <Bot className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                        <div className="font-medium text-sm">{a.name}</div>
                        <Plus className="h-3.5 w-3.5 ml-auto text-muted-foreground flex-shrink-0" />
                      </div>
                      <div className="text-[11px] text-muted-foreground capitalize mt-0.5 pr-6">
                        {a.department}
                      </div>
                    </button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-1.5 right-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-accent"
                          aria-label={`What ${a.name} does`}
                          data-testid={`agent-info-${a.id}`}
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs whitespace-normal text-left">
                        {a.description.trim() || `${a.department} agent`}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                ))}
              </div>
            </TooltipProvider>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </div>

      <div className="grid grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Center: Canvas */}
        <main
          ref={canvasRef}
          className={`col-span-9 rounded-xl border bg-muted/10 relative overflow-auto select-none ${
            connectFromId ? "ring-2 ring-fuchsia-400" : ""
          }`}
          onClick={() => {
            setSelectedStepId(null);
            setSelectedEdgeIdx(null);
          }}
          style={{ minHeight: 400 }}
          data-testid="workflow-canvas"
        >
          {steps.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground pointer-events-none">
              Click an agent above to add it as a step.
            </div>
          )}

          <svg className="absolute inset-0 w-full h-full" style={{ pointerEvents: "none" }}>
            {edges.map((e, i) => {
              const fromStep = e.fromClientId ? stepByClientId.get(e.fromClientId) : null;
              const toStep = stepByClientId.get(e.toClientId);
              if (!toStep) return null;
              const isStart = e.fromClientId === null;
              const x1 = fromStep ? fromStep.positionX + NODE_W : toStep.positionX - 40;
              const y1 = fromStep ? fromStep.positionY + NODE_H / 2 : toStep.positionY + NODE_H / 2;
              const x2 = toStep.positionX;
              const y2 = toStep.positionY + NODE_H / 2;
              const mx = (x1 + x2) / 2;
              const cond = e.conditionJson;
              const hasCond = cond && cond.op && cond.op !== "always";
              const sel = selectedEdgeIdx === i;
              const stroke = sel ? "#7c3aed" : hasCond ? "#f59e0b" : isStart ? "#10b981" : "#94a3b8";
              return (
                <g key={i} style={{ pointerEvents: "auto", cursor: "pointer" }}
                   onClick={(ev) => {
                     ev.stopPropagation();
                     setSelectedEdgeIdx(i);
                     setSelectedStepId(null);
                   }}
                   data-testid={`edge-${i}`}>
                  <path
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={sel ? 3 : 2}
                    strokeDasharray={hasCond ? "6 4" : ""}
                  />
                  <polygon
                    points={`${x2 - 8},${y2 - 5} ${x2},${y2} ${x2 - 8},${y2 + 5}`}
                    fill={stroke}
                  />
                  {isStart && (
                    <text x={x1 - 4} y={y1 - 4} textAnchor="end" fontSize="10" fill="#047857" className="font-medium">
                      START
                    </text>
                  )}
                  {hasCond && (
                    <text x={mx} y={(y1 + y2) / 2 - 6} textAnchor="middle" fontSize="10" fill="#92400e" className="font-medium">
                      if {cond?.field || "output"} {cond?.op?.replace("_", " ")} "{cond?.value}"
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {steps.map((s) => {
            const agent = agentById.get(s.agentId);
            const active = selectedStepId === s.clientId;
            const isConnectSource = connectFromId === s.clientId;
            const outgoing = edges.filter((e) => e.fromClientId === s.clientId).length;
            return (
              <div
                key={s.clientId}
                className={`absolute rounded-lg border-2 bg-card shadow-sm cursor-move px-3 py-2 transition-all ${
                  active ? "border-primary shadow-md" : "border-border"
                } ${isConnectSource ? "ring-2 ring-fuchsia-400" : ""} ${
                  connectFromId && !isConnectSource ? "hover:ring-2 hover:ring-emerald-400 cursor-crosshair" : ""
                }`}
                style={{ left: s.positionX, top: s.positionY, width: NODE_W, height: NODE_H }}
                onMouseDown={onNodeMouseDown(s.clientId)}
                onClick={(e) => handleNodeClick(s.clientId, e)}
                data-testid={`step-node-${s.clientId}`}
              >
                <div className="flex items-center gap-1.5 mb-1 pr-12">
                  <Bot className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                  <div className="font-medium text-sm truncate">{agent?.name ?? `#${s.agentId}`}</div>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {outgoing > 0 ? `${outgoing} outgoing` : "no outgoing"}
                </div>
                <div className="absolute top-1 right-1 flex items-center gap-1">
                  {s.approvalRequired && (
                    <Lock className="h-3 w-3 text-amber-500" aria-label="Requires approval" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => startConnect(s.clientId, e)}
                    onMouseDown={(e) => e.stopPropagation()}
                    title="Draw a connection from this step"
                    className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-fuchsia-600"
                    data-testid={`connect-from-${s.clientId}`}
                  >
                    <LinkIcon className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </main>

        {/* Right: Inspector — either a step or an edge */}
        <aside className="col-span-3 rounded-xl border bg-card p-3 overflow-auto">
          {selectedEdge ? (
            <EdgeInspector
              edge={selectedEdge}
              steps={steps}
              agentById={agentById}
              onChange={(patch) => updateEdge(selectedEdgeIdx!, patch)}
              onDelete={() => removeEdge(selectedEdgeIdx!)}
            />
          ) : selectedStep ? (
            <StepInspector
              step={selectedStep}
              agentById={agentById}
              onChange={(patch) => updateStep(selectedStep.clientId, patch)}
              onDelete={() => removeStep(selectedStep.clientId)}
              onMarkAsStart={() => markAsStart(selectedStep.clientId)}
              isStart={edges.some((e) => e.fromClientId === null && e.toClientId === selectedStep.clientId)}
            />
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs uppercase font-medium text-muted-foreground mb-2">Trigger</h3>
                <Select value={triggerType} onValueChange={(v) => setTriggerType(v as typeof triggerType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Manual (run on demand)</SelectItem>
                    <SelectItem value="scheduled">Scheduled (cron)</SelectItem>
                    <SelectItem value="event">Event-based</SelectItem>
                  </SelectContent>
                </Select>
                {triggerType === "scheduled" && (
                  <div className="mt-2">
                    <Label className="text-xs">Cron expression</Label>
                    <Input
                      value={triggerConfig.cron ?? ""}
                      onChange={(e) => setTriggerConfig({ ...triggerConfig, cron: e.target.value })}
                      placeholder="0 9 * * MON"
                      className="text-sm"
                    />
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Schedules are stored but not yet executed automatically.
                    </p>
                  </div>
                )}
                {triggerType === "event" && (
                  <div className="mt-2">
                    <Label className="text-xs">Event name</Label>
                    <Input
                      value={triggerConfig.event ?? ""}
                      onChange={(e) => setTriggerConfig({ ...triggerConfig, event: e.target.value })}
                      placeholder="new_email_from_unknown_sender"
                      className="text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs uppercase font-medium text-muted-foreground mb-2">Description</h3>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What does this workflow do?"
                  rows={3}
                  className="text-sm"
                />
              </div>

              <div className="rounded-md border bg-muted/30 p-2 text-[11px] text-muted-foreground">
                <strong className="text-foreground">Tip:</strong> Click <LinkIcon className="inline h-3 w-3" /> on a step to start a connection, then click the next step to draw an arrow. Click any arrow to add a branching condition.
              </div>

              <p className="text-[11px] text-muted-foreground text-center pt-1">
                Select a step or arrow to configure it.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function StepInspector({
  step,
  agentById,
  onChange,
  onDelete,
  onMarkAsStart,
  isStart,
}: {
  step: Step;
  agentById: Map<number, BusinessAgent>;
  onChange: (patch: Partial<Step>) => void;
  onDelete: () => void;
  onMarkAsStart: () => void;
  isStart: boolean;
}) {
  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold truncate">
          {agentById.get(step.agentId)?.name ?? `#${step.agentId}`}
        </div>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="space-y-3">
        {!isStart && (
          <Button variant="outline" size="sm" className="w-full" onClick={onMarkAsStart}>
            Set as start step
          </Button>
        )}
        {isStart && (
          <Badge variant="outline" className="border-emerald-400 text-emerald-700">
            Start step
          </Badge>
        )}
        <div>
          <Label className="text-xs">Instruction</Label>
          <Textarea
            value={step.instruction}
            onChange={(e) => onChange({ instruction: e.target.value })}
            rows={4}
            placeholder="Tell this agent what to do at this step…"
            className="text-sm"
          />
        </div>
        <div className="flex items-center justify-between rounded-md border p-2">
          <div>
            <div className="text-sm font-medium">Require approval</div>
            <div className="text-[11px] text-muted-foreground">Pause before running this step.</div>
          </div>
          <Switch
            checked={step.approvalRequired}
            onCheckedChange={(v) => onChange({ approvalRequired: v })}
          />
        </div>
      </div>
    </>
  );
}

function EdgeInspector({
  edge,
  steps,
  agentById,
  onChange,
  onDelete,
}: {
  edge: Edge;
  steps: Step[];
  agentById: Map<number, BusinessAgent>;
  onChange: (patch: Partial<Edge>) => void;
  onDelete: () => void;
}) {
  const fromStep = edge.fromClientId ? steps.find((s) => s.clientId === edge.fromClientId) : null;
  const toStep = steps.find((s) => s.clientId === edge.toClientId);
  const fromName = fromStep
    ? agentById.get(fromStep.agentId)?.name ?? `#${fromStep.agentId}`
    : "(start)";
  const toName = toStep
    ? agentById.get(toStep.agentId)?.name ?? `#${toStep.agentId}`
    : "(?)";

  const cond = edge.conditionJson;
  const op = cond?.op ?? "always";

  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold flex items-center gap-1 min-w-0">
          <GitBranch className="h-3.5 w-3.5 text-primary flex-shrink-0" />
          <span className="truncate">{fromName} → {toName}</span>
        </div>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="space-y-3">
        <div className="rounded-md border p-2 space-y-2">
          <div>
            <div className="text-sm font-medium">Follow this connection if…</div>
            <div className="text-[11px] text-muted-foreground">
              Evaluated against the source step's output. Multiple connections from the same step are tried in order; the first match wins.
            </div>
          </div>
          <Select
            value={op}
            onValueChange={(v) => {
              if (v === "always") {
                onChange({ conditionJson: null });
              } else {
                onChange({
                  conditionJson: {
                    op: v as Exclude<NonNullable<Condition>["op"], "always">,
                    field: cond?.field ?? "",
                    value: cond?.value ?? "",
                  },
                });
              }
            }}
          >
            <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="always">Always</SelectItem>
              <SelectItem value="equals">Field equals…</SelectItem>
              <SelectItem value="not_equals">Field does NOT equal…</SelectItem>
              <SelectItem value="contains">Output contains…</SelectItem>
            </SelectContent>
          </Select>
          {op !== "always" && (
            <>
              {op !== "contains" && (
                <Input
                  value={cond?.field ?? ""}
                  onChange={(e) =>
                    onChange({
                      conditionJson: { ...(cond ?? { op: op as Exclude<NonNullable<Condition>["op"], "always"> }), field: e.target.value, op: op as Exclude<NonNullable<Condition>["op"], "always"> },
                    })
                  }
                  placeholder="field name (e.g. client_type)"
                  className="text-sm"
                />
              )}
              <Input
                value={cond?.value ?? ""}
                onChange={(e) =>
                  onChange({
                    conditionJson: { ...(cond ?? { op: op as Exclude<NonNullable<Condition>["op"], "always"> }), value: e.target.value, op: op as Exclude<NonNullable<Condition>["op"], "always"> },
                  })
                }
                placeholder="value (e.g. existing)"
                className="text-sm"
              />
            </>
          )}
        </div>
        <div>
          <Label className="text-xs">Priority</Label>
          <Input
            type="number"
            value={edge.priority}
            onChange={(e) => onChange({ priority: Number(e.target.value) || 0 })}
            className="text-sm"
          />
          <p className="text-[11px] text-muted-foreground mt-1">
            Lower priority is evaluated first.
          </p>
        </div>
      </div>
    </>
  );
}

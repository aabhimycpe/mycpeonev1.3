import { useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  PauseCircle,
  Clock,
  Check,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth-context";

type StepLog = {
  stepId: number;
  stepOrder: number;
  agentId: number;
  agentName: string;
  status: "pending" | "running" | "completed" | "waiting_approval" | "failed" | "skipped";
  output: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  approvalRequired?: boolean;
  approvedBy?: number;
  approvedAt?: string;
};

type Run = {
  id: number;
  workflowId: number;
  status: "running" | "waiting_approval" | "completed" | "failed";
  triggeredByUserId: number | null;
  triggerInput: string;
  threadId: number | null;
  currentStepIndex: number;
  stepsLog: StepLog[];
  startedAt: string;
  completedAt: string | null;
};

function statusBadge(status: string) {
  const map: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
    completed: { variant: "default", label: "Completed" },
    running: { variant: "outline", label: "Running" },
    waiting_approval: { variant: "secondary", label: "Awaiting approval" },
    failed: { variant: "destructive", label: "Failed" },
  };
  const m = map[status] ?? { variant: "secondary" as const, label: status };
  return <Badge variant={m.variant}>{m.label}</Badge>;
}

function StepStatusIcon({ status }: { status: StepLog["status"] }) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
    case "running":
      return <Loader2 className="h-4 w-4 animate-spin text-primary" />;
    case "waiting_approval":
      return <PauseCircle className="h-4 w-4 text-amber-500" />;
    case "failed":
      return <AlertCircle className="h-4 w-4 text-destructive" />;
    case "skipped":
      return <Clock className="h-4 w-4 text-muted-foreground/60" />;
    default:
      return <Clock className="h-4 w-4 text-muted-foreground" />;
  }
}

export default function WorkflowRunsPage() {
  const [, params] = useRoute<{ id: string }>("/agent-settings/workflows/:id/runs");
  const workflowId = Number(params?.id ?? 0);
  const { user } = useAuth();
  const isAdmin = user?.role === "business_admin";
  const qc = useQueryClient();
  const { toast } = useToast();
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const { data: wfData } = useQuery<{ workflow: { name: string } }>({
    queryKey: ["/api/workflows", workflowId],
    queryFn: async () => {
      const r = await fetch(`/api/workflows/${workflowId}`, { credentials: "include" });
      return r.json();
    },
    enabled: workflowId > 0,
  });

  const { data, isLoading } = useQuery<{ runs: Run[] }>({
    queryKey: ["/api/workflows", workflowId, "runs"],
    queryFn: async () => {
      const r = await fetch(`/api/workflows/${workflowId}/runs`, { credentials: "include" });
      if (!r.ok) throw new Error("Failed to load runs");
      return r.json();
    },
    refetchInterval: (q) => {
      const runs = (q.state.data as { runs: Run[] } | undefined)?.runs ?? [];
      // Poll if anything is in progress
      return runs.some((r) => r.status === "running" || r.status === "waiting_approval") ? 3000 : false;
    },
  });

  const approve = useMutation({
    mutationFn: async (runId: number) => {
      const r = await fetch(`/api/workflows/${workflowId}/runs/${runId}/approve`, {
        method: "POST",
        credentials: "include",
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.message || "Approve failed");
      return json;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/workflows", workflowId, "runs"] });
      toast({ title: "Workflow resumed" });
    },
    onError: (err) => {
      toast({
        title: "Approve failed",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    },
  });

  const runs = data?.runs ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/agent-settings/workflows">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Workflows
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-semibold">{wfData?.workflow?.name ?? "Workflow"} runs</h1>
          <p className="text-xs text-muted-foreground">Execution history and step-level outputs.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : runs.length === 0 ? (
        <div className="rounded-xl border bg-muted/20 p-10 text-center text-sm text-muted-foreground">
          This workflow hasn't run yet.
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => {
            const isOpen = expanded[run.id] !== false;
            return (
              <div key={run.id} className="rounded-xl border bg-card overflow-hidden">
                <button
                  onClick={() => setExpanded({ ...expanded, [run.id]: !isOpen })}
                  className="w-full text-left px-4 py-3 hover:bg-muted/30 flex items-center gap-3"
                  data-testid={`run-row-${run.id}`}
                >
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">
                      Run #{run.id}{" "}
                      <span className="text-muted-foreground font-normal text-xs">
                        · started {new Date(run.startedAt).toLocaleString()}
                      </span>
                    </div>
                    {run.triggerInput && (
                      <div className="text-xs text-muted-foreground truncate mt-0.5">
                        Input: {run.triggerInput}
                      </div>
                    )}
                  </div>
                  {statusBadge(run.status)}
                </button>

                {isOpen && (
                  <div className="px-4 py-3 border-t space-y-2">
                    {run.stepsLog.map((s, i) => {
                      const isWaiting = s.status === "waiting_approval";
                      return (
                        <div
                          key={i}
                          className={`rounded-md border p-3 ${
                            isWaiting ? "border-amber-300 bg-amber-50/40" : ""
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <StepStatusIcon status={s.status} />
                            <div className="font-medium text-sm">
                              Step {s.stepOrder + 1}: {s.agentName}
                            </div>
                            <Badge variant="outline" className="ml-auto capitalize text-[10px]">
                              {s.status.replace("_", " ")}
                            </Badge>
                          </div>
                          {s.output && (
                            <div className="mt-2 text-xs whitespace-pre-wrap rounded bg-muted/40 p-2 max-h-48 overflow-auto">
                              {s.output}
                            </div>
                          )}
                          {s.error && (
                            <div className="mt-2 text-xs text-destructive">{s.error}</div>
                          )}
                          {s.approvedAt && (
                            <div className="mt-2 text-[11px] text-muted-foreground">
                              <Check className="inline h-3 w-3 mr-1" />
                              Approved by user #{s.approvedBy} at {new Date(s.approvedAt).toLocaleString()}
                            </div>
                          )}
                          {isWaiting && isAdmin && (
                            <div className="mt-3">
                              <Button
                                size="sm"
                                onClick={() => approve.mutate(run.id)}
                                disabled={approve.isPending}
                                data-testid={`approve-${run.id}`}
                              >
                                {approve.isPending ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 mr-1" />
                                )}
                                Approve & continue
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

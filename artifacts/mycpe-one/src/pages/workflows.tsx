import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Workflow as WorkflowIcon,
  Play,
  Trash2,
  Pencil,
  Loader2,
  Clock,
  CheckCircle2,
  AlertCircle,
  PauseCircle,
  History,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth-context";

type WorkflowSummary = {
  id: number;
  name: string;
  description: string;
  triggerType: string;
  triggerConfig: Record<string, unknown>;
  isActive: boolean;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function useWorkflows() {
  return useQuery<{ workflows: WorkflowSummary[] }>({
    queryKey: ["/api/workflows"],
    queryFn: async () => {
      const r = await fetch("/api/workflows", { credentials: "include" });
      if (!r.ok) throw new Error("Failed to load workflows");
      return r.json();
    },
  });
}

function useDeleteWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`/api/workflows/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Delete failed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/workflows"] }),
  });
}

function useRunWorkflow() {
  const qc = useQueryClient();
  return useMutation({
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/workflows"] }),
  });
}

function useToggleActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      const r = await fetch(`/api/workflows/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!r.ok) throw new Error("Update failed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/workflows"] }),
  });
}

export default function WorkflowsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "business_admin";
  const { data, isLoading } = useWorkflows();
  const del = useDeleteWorkflow();
  const run = useRunWorkflow();
  const toggle = useToggleActive();
  const { toast } = useToast();
  const [runDialog, setRunDialog] = useState<WorkflowSummary | null>(null);
  const [runInput, setRunInput] = useState("");

  const workflows = data?.workflows ?? [];

  const handleRun = async (wf: WorkflowSummary, input: string) => {
    try {
      const out = await run.mutateAsync({ id: wf.id, triggerInput: input });
      const status = out?.run?.status ?? "running";
      toast({
        title: `Workflow ${status === "completed" ? "completed" : status === "waiting_approval" ? "paused for approval" : "started"}`,
        description: `View progress in the run history.`,
      });
      setRunDialog(null);
      setRunInput("");
    } catch (err) {
      toast({
        title: "Failed to run workflow",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <WorkflowIcon className="h-6 w-6 text-fuchsia-500" />
            Workflows
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Chain agents together to automate multi-step tasks.
          </p>
        </div>
        {isAdmin && (
          <Link href="/agent-settings/workflows/new">
            <Button data-testid="new-workflow">
              <Plus className="h-4 w-4 mr-1.5" /> New workflow
            </Button>
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : workflows.length === 0 ? (
        <div className="rounded-xl border bg-muted/20 p-10 text-center">
          <WorkflowIcon className="h-10 w-10 mx-auto text-muted-foreground/60" />
          <h2 className="mt-3 font-semibold">No workflows yet</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
            Build your first workflow by connecting agents on the visual canvas.
          </p>
          {isAdmin && (
            <Link href="/agent-settings/workflows/new">
              <Button className="mt-4">
                <Plus className="h-4 w-4 mr-1.5" /> New workflow
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Name</th>
                <th className="text-left px-4 py-2.5 font-medium">Trigger</th>
                <th className="text-left px-4 py-2.5 font-medium">Status</th>
                <th className="text-left px-4 py-2.5 font-medium">Last run</th>
                <th className="text-right px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {workflows.map((wf) => (
                <tr key={wf.id} className="border-t hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <Link href={`/agent-settings/workflows/${wf.id}`}>
                      <div className="font-medium cursor-pointer hover:underline" data-testid={`workflow-${wf.id}`}>
                        {wf.name}
                      </div>
                    </Link>
                    {wf.description && (
                      <div className="text-xs text-muted-foreground mt-0.5">{wf.description}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="capitalize">{wf.triggerType}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <Switch
                        checked={wf.isActive}
                        onCheckedChange={(v) => toggle.mutate({ id: wf.id, isActive: v })}
                        data-testid={`toggle-${wf.id}`}
                      />
                    ) : (
                      <Badge variant={wf.isActive ? "default" : "secondary"}>
                        {wf.isActive ? "Active" : "Disabled"}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {wf.lastRunAt ? new Date(wf.lastRunAt).toLocaleString() : "Never"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {wf.isActive && wf.triggerType === "manual" && (
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => {
                            setRunDialog(wf);
                            setRunInput("");
                          }}
                          data-testid={`run-${wf.id}`}
                        >
                          <Play className="h-3.5 w-3.5 mr-1" /> Run now
                        </Button>
                      )}
                      <Link href={`/agent-settings/workflows/${wf.id}/runs`}>
                        <Button size="sm" variant="outline">
                          <History className="h-3.5 w-3.5 mr-1" /> Runs
                        </Button>
                      </Link>
                      {isAdmin && (
                        <>
                          <Link href={`/agent-settings/workflows/${wf.id}`}>
                            <Button size="sm" variant="outline">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => {
                              if (confirm(`Delete workflow "${wf.name}"?`)) {
                                del.mutate(wf.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={runDialog != null} onOpenChange={(o) => !o && setRunDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Run "{runDialog?.name}"</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="trigger-input">Trigger input (optional)</Label>
            <Textarea
              id="trigger-input"
              rows={4}
              value={runInput}
              onChange={(e) => setRunInput(e.target.value)}
              placeholder="What should the first agent work on?"
              data-testid="trigger-input"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRunDialog(null)}>Cancel</Button>
            <Button
              onClick={() => runDialog && handleRun(runDialog, runInput)}
              disabled={run.isPending}
              data-testid="confirm-run"
            >
              {run.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Play className="h-4 w-4 mr-1" />}
              Start
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function StatusIcon({ status }: { status: string }) {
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
      return <Clock className="h-4 w-4 text-muted-foreground" />;
    default:
      return <Clock className="h-4 w-4 text-muted-foreground" />;
  }
}

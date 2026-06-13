import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListPlatformDbBackups,
  useCreatePlatformDbBackup,
  useDeletePlatformDbBackup,
  useRestorePlatformDbBackup,
  getListPlatformDbBackupsQueryKey,
  useGetPlatformR2Config,
  useUpsertPlatformR2Config,
  useDeletePlatformR2Config,
  useTestPlatformR2Config,
  getGetPlatformR2ConfigQueryKey,
  type PlatformDbBackup,
  type PlatformR2Config,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Database,
  Loader2,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Cloud,
  Eye,
  EyeOff,
} from "lucide-react";

function formatBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s}s`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string; Icon: React.ElementType }> = {
    pending: { label: "Queued", cls: "bg-slate-100 text-slate-700", Icon: Clock },
    running: { label: "In progress", cls: "bg-blue-100 text-blue-800", Icon: Loader2 },
    complete: { label: "Complete", cls: "bg-emerald-100 text-emerald-800", Icon: CheckCircle2 },
    failed: { label: "Failed", cls: "bg-red-100 text-red-800", Icon: XCircle },
  };
  const meta = map[status] ?? { label: status, cls: "bg-muted text-muted-foreground", Icon: Clock };
  const { Icon } = meta;
  return (
    <Badge className={`${meta.cls} border-0 font-normal gap-1.5`}>
      <Icon className={`h-3 w-3 ${status === "running" ? "animate-spin" : ""}`} />
      {meta.label}
    </Badge>
  );
}

export default function AdminDatabase() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const anyInProgress = (backups: PlatformDbBackup[]) =>
    backups.some((b) => b.status === "pending" || b.status === "running");

  const { data, isLoading } = useListPlatformDbBackups({
    query: {
      queryKey: getListPlatformDbBackupsQueryKey(),
      // Poll every 3s while any backup is in progress
      refetchInterval: (query) => {
        const d = query.state.data;
        return d && anyInProgress(d.backups) ? 3000 : false;
      },
    },
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: getListPlatformDbBackupsQueryKey() });

  const create = useCreatePlatformDbBackup({
    mutation: {
      onSuccess: () => {
        invalidate();
        toast({ title: "Backup started", description: "Streaming to R2 in the background." });
      },
      onError: (err) =>
        toast({
          title: "Failed to start backup",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const remove = useDeletePlatformDbBackup({
    mutation: {
      onSuccess: () => {
        invalidate();
        toast({ title: "Backup deleted" });
      },
      onError: (err) =>
        toast({
          title: "Failed to delete backup",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const restore = useRestorePlatformDbBackup({
    mutation: {
      onSuccess: (res) => {
        invalidate();
        toast({
          title: "Restore complete",
          description: `Database restored in ${formatDuration(res.durationMs)}.`,
        });
      },
      onError: (err) =>
        toast({
          title: "Restore failed",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const [restoreTarget, setRestoreTarget] = useState<PlatformDbBackup | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PlatformDbBackup | null>(null);

  useEffect(() => {
    if (!restoreTarget) setRestoreConfirm("");
  }, [restoreTarget]);

  const backups = data?.backups ?? [];
  const r2Configured = data?.r2Configured ?? false;
  const someInProgress = backups.some((b) => b.status === "pending" || b.status === "running");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Database className="h-6 w-6 text-primary" />
          Database & Storage
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure the platform-wide Cloudflare R2 bucket and stream PostgreSQL backups to it.
          The same bucket holds candidate resumes (under <span className="font-mono">resumes/</span>)
          and database backups (under <span className="font-mono">db-backups/</span>).
        </p>
      </div>

      <PlatformR2ConfigCard />

      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Backup History</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {backups.length === 0
                ? "No backups yet."
                : `${backups.length} backup${backups.length === 1 ? "" : "s"}`}
              {someInProgress && " · auto-refreshing every 3s"}
            </p>
          </div>
          <Button
            onClick={() => create.mutate({ data: {} })}
            disabled={!r2Configured || create.isPending || someInProgress}
            data-testid="create-backup-btn"
          >
            {create.isPending ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Starting…</>
            ) : (
              <><Plus className="h-4 w-4 mr-2" /> Create Backup</>
            )}
          </Button>
        </div>

        {isLoading ? (
          <div className="p-10 text-sm text-muted-foreground text-center">Loading…</div>
        ) : backups.length === 0 ? (
          <div className="p-10 text-sm text-muted-foreground text-center">
            <Database className="h-8 w-8 mx-auto mb-3 text-muted-foreground/40" />
            No backups yet. Click "Create Backup" above to make your first one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left font-medium px-5 py-2.5">Label</th>
                  <th className="text-left font-medium px-5 py-2.5">Status</th>
                  <th className="text-left font-medium px-5 py-2.5">Size</th>
                  <th className="text-left font-medium px-5 py-2.5">Duration</th>
                  <th className="text-left font-medium px-5 py-2.5">Created</th>
                  <th className="text-right font-medium px-5 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {backups.map((b) => (
                  <tr key={b.id} data-testid={`backup-row-${b.id}`} className="hover:bg-muted/20">
                    <td className="px-5 py-3">
                      <div className="font-medium">{b.label}</div>
                      {b.errorMessage && (
                        <div
                          className="text-xs text-red-600 mt-1 max-w-xl break-words"
                          data-testid={`backup-error-${b.id}`}
                        >
                          {b.errorMessage.split("\n")[0]}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={b.status} /></td>
                    <td className="px-5 py-3 font-mono text-xs">{formatBytes(b.sizeBytes)}</td>
                    <td className="px-5 py-3 font-mono text-xs">{formatDuration(b.durationMs)}</td>
                    <td className="px-5 py-3 text-xs text-muted-foreground">
                      {formatDate(b.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={b.status !== "complete"}
                        onClick={() => setRestoreTarget(b)}
                        data-testid={`restore-btn-${b.id}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        disabled={b.status === "running" || b.status === "pending"}
                        onClick={() => setDeleteTarget(b)}
                        data-testid={`delete-btn-${b.id}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent data-testid="delete-dialog">
          <DialogHeader>
            <DialogTitle>Delete this backup?</DialogTitle>
            <DialogDescription>
              The backup file will be permanently removed from R2 and the record will be deleted.
              This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget && (
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
              <div className="font-medium">{deleteTarget.label}</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {formatBytes(deleteTarget.sizeBytes)} · created {formatDate(deleteTarget.createdAt)}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                remove.mutate({ id: deleteTarget.id }, { onSettled: () => setDeleteTarget(null) });
              }}
              data-testid="confirm-delete-btn"
            >
              {remove.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Deleting…</>
              ) : (
                <>Delete backup</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={restoreTarget !== null} onOpenChange={(o) => !o && setRestoreTarget(null)}>
        <DialogContent data-testid="restore-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Destructive action: Restore database
            </DialogTitle>
            <DialogDescription>
              This will <strong>overwrite the entire current database</strong> with the contents
              of the selected backup. All data created since this backup will be lost. The app
              will be temporarily unresponsive during the restore.
            </DialogDescription>
          </DialogHeader>
          {restoreTarget && (
            <div className="space-y-4">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <div className="font-medium">{restoreTarget.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {formatBytes(restoreTarget.sizeBytes)} · created{" "}
                  {formatDate(restoreTarget.createdAt)}
                  {restoreTarget.pgVersion && (
                    <> · PostgreSQL {restoreTarget.pgVersion}</>
                  )}
                </div>
              </div>
              <div>
                <Label htmlFor="restore-confirm" className="text-xs">
                  Type <span className="font-mono font-semibold">CONFIRM</span> to proceed:
                </Label>
                <Input
                  id="restore-confirm"
                  value={restoreConfirm}
                  onChange={(e) => setRestoreConfirm(e.target.value)}
                  placeholder="CONFIRM"
                  className="mt-1 font-mono"
                  data-testid="restore-confirm-input"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRestoreTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={restoreConfirm !== "CONFIRM" || restore.isPending}
              onClick={() => {
                if (!restoreTarget) return;
                restore.mutate(
                  { id: restoreTarget.id, data: { confirmation: "CONFIRM" } },
                  { onSettled: () => setRestoreTarget(null) },
                );
              }}
              data-testid="confirm-restore-btn"
            >
              {restore.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Restoring…</>
              ) : (
                <>Restore database</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlatformR2ConfigCard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const queryClientForBackups = useQueryClient();

  const { data: config, isLoading } = useGetPlatformR2Config();

  const [editing, setEditing] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [accessKeyId, setAccessKeyId] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [bucketName, setBucketName] = useState("");
  const [region, setRegion] = useState("auto");
  const [testResult, setTestResult] = useState<{ ok: boolean; error: string | null } | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getGetPlatformR2ConfigQueryKey() });
    // Backup list payload includes r2Configured + bucketName — refresh it too.
    queryClientForBackups.invalidateQueries({ queryKey: getListPlatformDbBackupsQueryKey() });
  };

  function resetForm() {
    setAccountId("");
    setAccessKeyId("");
    setSecretAccessKey("");
    setBucketName("");
    setRegion("auto");
    setShowSecret(false);
  }

  const upsert = useUpsertPlatformR2Config({
    mutation: {
      onSuccess: () => {
        invalidate();
        setEditing(false);
        resetForm();
        toast({ title: "R2 configuration saved" });
      },
      onError: (err) =>
        toast({
          title: "Failed to save R2 config",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const remove = useDeletePlatformR2Config({
    mutation: {
      onSuccess: () => {
        invalidate();
        setEditing(false);
        resetForm();
        setTestResult(null);
        toast({ title: "R2 configuration removed" });
      },
      onError: (err) =>
        toast({
          title: "Failed to remove R2 config",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const test = useTestPlatformR2Config({
    mutation: {
      onSuccess: (res) => setTestResult({ ok: res.ok, error: res.error ?? null }),
      onError: (err) =>
        setTestResult({ ok: false, error: err instanceof Error ? err.message : String(err) }),
    },
  });

  function handleSave() {
    if (!accountId.trim() || !accessKeyId.trim() || !secretAccessKey.trim() || !bucketName.trim()) {
      toast({
        title: "All fields are required",
        description: "Fill in Account ID, Access Key ID, Secret Access Key, and Bucket Name.",
        variant: "destructive",
      });
      return;
    }
    upsert.mutate({
      data: {
        accountId: accountId.trim(),
        accessKeyId: accessKeyId.trim(),
        secretAccessKey: secretAccessKey.trim(),
        bucketName: bucketName.trim(),
        region: region.trim() || "auto",
      },
    });
  }

  if (isLoading) {
    return (
      <Card className="p-5 text-sm text-muted-foreground" data-testid="platform-r2-loading">
        Loading R2 configuration…
      </Card>
    );
  }

  const cfg = (config ?? null) as PlatformR2Config;
  const configured = cfg != null;

  return (
    <Card className="p-5" data-testid="platform-r2-card">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-md bg-orange-500/10 flex items-center justify-center">
            <Cloud className="h-5 w-5 text-orange-500" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold">Platform Cloudflare R2</h3>
              <Badge
                className={
                  configured
                    ? "bg-emerald-100 text-emerald-800 border-0 font-normal"
                    : "bg-amber-100 text-amber-800 border-0 font-normal"
                }
              >
                {configured ? "Configured" : "Not configured"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 max-w-xl">
              One bucket powers everything: candidate resumes are written under{" "}
              <span className="font-mono">resumes/&#123;businessId&#125;/…</span> and database
              backups under <span className="font-mono">db-backups/…</span>.
            </p>
          </div>
        </div>
        {configured && !editing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
            data-testid="platform-r2-replace-btn"
          >
            Replace credentials
          </Button>
        )}
      </div>

      {configured && !editing ? (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs text-muted-foreground mb-1">Account ID</div>
            <div className="font-mono bg-muted/50 px-3 py-2 rounded-md truncate">
              {cfg.accountId}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Bucket</div>
            <div className="font-mono bg-muted/50 px-3 py-2 rounded-md truncate">
              {cfg.bucketName}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Access Key ID</div>
            <div className="font-mono bg-muted/50 px-3 py-2 rounded-md">
              <span className="text-muted-foreground">••••••••</span>
              <span>{cfg.accessKeyIdHint.replace("****", "")}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Secret</div>
            <div className="font-mono bg-muted/50 px-3 py-2 rounded-md">
              <span className="text-muted-foreground">••••••••</span>
              <span>{cfg.secretHint.replace("****", "")}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Region</div>
            <div className="font-mono bg-muted/50 px-3 py-2 rounded-md">
              {cfg.region}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs">Account ID</Label>
            <Input
              className="mt-1"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="abc123xyz..."
              data-testid="platform-r2-account-id"
            />
          </div>
          <div>
            <Label className="text-xs">Bucket Name</Label>
            <Input
              className="mt-1"
              value={bucketName}
              onChange={(e) => setBucketName(e.target.value)}
              placeholder="my-platform-bucket"
              data-testid="platform-r2-bucket-name"
            />
          </div>
          <div>
            <Label className="text-xs">Access Key ID</Label>
            <Input
              className="mt-1 font-mono"
              value={accessKeyId}
              onChange={(e) => setAccessKeyId(e.target.value)}
              placeholder="R2 access key ID"
              data-testid="platform-r2-access-key-id"
            />
          </div>
          <div>
            <Label className="text-xs">Secret Access Key</Label>
            <div className="mt-1 relative">
              <Input
                type={showSecret ? "text" : "password"}
                className="font-mono pr-9"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder="R2 secret access key"
                data-testid="platform-r2-secret-key"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Toggle visibility"
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label className="text-xs">Region</Label>
            <Input
              className="mt-1 font-mono"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="auto"
              data-testid="platform-r2-region"
            />
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(editing || !configured) && (
          <>
            <Button
              onClick={handleSave}
              disabled={upsert.isPending}
              data-testid="platform-r2-save-btn"
            >
              {upsert.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving…</>
              ) : configured ? "Save new credentials" : "Save configuration"}
            </Button>
            {editing && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
            )}
          </>
        )}

        {configured && !editing && (
          <>
            <Button
              variant="outline"
              onClick={() => {
                setTestResult(null);
                test.mutate();
              }}
              disabled={test.isPending}
              data-testid="platform-r2-test-btn"
            >
              {test.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Testing…</>
              ) : "Test connection"}
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                if (
                  confirm(
                    "Remove platform Cloudflare R2 configuration?\nResume uploads, signed downloads, and database backups will all stop working until new credentials are saved. Existing files in R2 will remain.",
                  )
                ) {
                  remove.mutate();
                }
              }}
              disabled={remove.isPending}
              data-testid="platform-r2-delete-btn"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Remove
            </Button>
          </>
        )}

        {configured && !editing && (
          <span className="text-xs text-muted-foreground ml-auto">
            Updated{" "}
            {new Date(cfg.updatedAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
        )}
      </div>

      {testResult && (
        <div
          className={`mt-4 rounded-md p-3 text-sm flex items-start gap-2 ${
            testResult.ok
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
              : "bg-red-50 text-red-900 border border-red-200"
          }`}
          data-testid="platform-r2-test-result"
        >
          {testResult.ok ? (
            <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          )}
          <div>
            <div className="font-medium">
              {testResult.ok ? "R2 connection successful" : "R2 connection failed"}
            </div>
            {!testResult.ok && testResult.error && (
              <div className="text-xs mt-1 break-words">{testResult.error}</div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

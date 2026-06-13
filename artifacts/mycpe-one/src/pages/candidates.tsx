import { useEffect, useMemo, useRef, useState } from "react";
import {
  useListCandidates,
  useListJobs,
  useSearchCandidates,
  useDeleteCandidate,
  getCandidateResume,
  type Candidate as CandidateRow,
  type BulkImportFileResult as ApiBulkImportFileResult,
  type BulkImportProgressEvent,
  type BulkImportDoneEvent,
} from "@workspace/api-client-react";
import { ResumeViewerDialog } from "@/components/ResumeViewerDialog";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import {
  Plus,
  Search,
  Mail,
  Phone,
  ExternalLink,
  Sparkles,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  Loader2,
  Upload,
  CheckCircle2,
  AlertCircle,
  Copy,
  FileText,
  Eye,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Mode = "smart" | "keyword";

type FileResult = {
  fileName: string;
  status: "queued" | "extracting" | "parsing" | "created" | "duplicate" | "failed";
  candidateId?: number;
  candidateName?: string;
  usedVision?: boolean;
  error?: string;
};

type ImportPhase = "idle" | "uploading" | "done";

function BulkImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [phase, setPhase] = useState<ImportPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [fileRows, setFileRows] = useState<FileResult[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string>("none");

  const { data: allJobs } = useListJobs();
  const jobs = allJobs?.filter((j) => j.status === "published");
  const ACCEPT = ".pdf,.docx,.txt,.jpg,.jpeg,.png";
  const MAX_FILES = 100;

  function handleFiles(incoming: FileList | null) {
    if (!incoming) return;
    const arr = Array.from(incoming).slice(0, MAX_FILES);
    setFiles((prev) => {
      const names = new Set(prev.map((f) => f.name));
      const unique = arr.filter((f) => !names.has(f.name));
      return [...prev, ...unique].slice(0, MAX_FILES);
    });
  }

  function removeFile(name: string) {
    setFiles((prev) => prev.filter((f) => f.name !== name));
  }

  async function handleImport() {
    if (files.length === 0) return;
    setPhase("uploading");
    setProgress(5);
    const initialRows: FileResult[] = files.map((f) => ({ fileName: f.name, status: "queued" }));
    setFileRows(initialRows);

    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    if (selectedJobId && selectedJobId !== "none") fd.append("jobId", selectedJobId);

    let doneResults: FileResult[] = [];
    let createdCount = 0;

    try {
      const res = await fetch("/api/candidates/bulk-import", {
        method: "POST",
        body: fd,
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error((err as { message?: string }).message ?? "Upload failed");
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let processed = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const chunks = buf.split("\n\n");
        buf = chunks.pop()!;
        for (const chunk of chunks) {
          const eventMatch = chunk.match(/^event: (\w+)/m);
          const dataMatch = chunk.match(/^data: (.+)/m);
          if (!eventMatch || !dataMatch) continue;
          const evtType = eventMatch[1];
          let evtData: unknown;
          try { evtData = JSON.parse(dataMatch[1]); } catch { continue; }

          if (evtType === "progress") {
            const { fileName, stage } = evtData as BulkImportProgressEvent;
            setFileRows((prev) =>
              prev.map((r) => r.fileName === fileName ? { ...r, status: stage } : r),
            );
          } else if (evtType === "file") {
            const apiResult = evtData as ApiBulkImportFileResult;
            const fileResult: FileResult = {
              fileName: apiResult.fileName,
              status: apiResult.status,
              candidateId: apiResult.candidateId ?? undefined,
              candidateName: apiResult.candidateName ?? undefined,
              usedVision: apiResult.usedVision ?? undefined,
              error: apiResult.error ?? undefined,
            };
            processed++;
            if (fileResult.status === "created") createdCount++;
            doneResults = doneResults.concat(fileResult);
            setFileRows((prev) =>
              prev.map((r) => r.fileName === fileResult.fileName ? fileResult : r),
            );
            setProgress(5 + Math.round((processed / files.length) * 90));
          } else if (evtType === "done") {
            const { results } = evtData as BulkImportDoneEvent;
            doneResults = results.map((r) => ({
              fileName: r.fileName,
              status: r.status,
              candidateId: r.candidateId ?? undefined,
              candidateName: r.candidateName ?? undefined,
              usedVision: r.usedVision ?? undefined,
              error: r.error ?? undefined,
            }));
            createdCount = doneResults.filter((r) => r.status === "created").length;
          }
        }
      }

      setProgress(100);
      setPhase("done");
      if (createdCount > 0) {
        void qc.invalidateQueries({ queryKey: ["/api/candidates"] });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFileRows(files.map((f) => ({ fileName: f.name, status: "failed", error: msg })));
      setProgress(100);
      setPhase("done");
    }
  }

  function handleClose() {
    if (phase === "uploading") return;
    onOpenChange(false);
    setTimeout(() => {
      setFiles([]);
      setPhase("idle");
      setProgress(0);
      setFileRows([]);
      setSelectedJobId("none");
    }, 300);
  }

  const created = fileRows.filter((r) => r.status === "created").length;
  const duplicates = fileRows.filter((r) => r.status === "duplicate").length;
  const failed = fileRows.filter((r) => r.status === "failed").length;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import Resumes</DialogTitle>
          <DialogDescription>
            Upload up to {MAX_FILES} resume files (PDF, DOCX, TXT, JPG, PNG). Each file is
            parsed by AI and a candidate profile is created automatically.
          </DialogDescription>
        </DialogHeader>

        {phase === "idle" && (
          <>
            <div
              className={[
                "border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer",
                dragOver
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/30 hover:border-primary/50",
              ].join(" ")}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <Upload className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
              <p className="font-medium">Drop files here or click to browse</p>
              <p className="text-sm text-muted-foreground mt-1">
                PDF, DOCX, TXT, JPG, PNG &bull; max 20 MB per file &bull; up to {MAX_FILES} files
              </p>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </div>

            {files.length > 0 && (
              <ScrollArea className="max-h-48 rounded-md border">
                <ul className="p-2 space-y-1">
                  {files.map((f) => (
                    <li
                      key={f.name}
                      className="flex items-center gap-2 text-sm px-2 py-1 rounded hover:bg-muted"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="flex-1 truncate">{f.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {(f.size / 1024).toFixed(0)} KB
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(f.name);
                        }}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )}

            <div className="space-y-1">
              <Label htmlFor="import-job" className="text-sm">
                Link to job opening <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Select value={selectedJobId} onValueChange={setSelectedJobId}>
                <SelectTrigger id="import-job">
                  <SelectValue placeholder="No job — add to talent pool only" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No job — add to talent pool only</SelectItem>
                  {jobs?.map((j) => (
                    <SelectItem key={j.id} value={String(j.id)}>
                      {j.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button onClick={handleImport} disabled={files.length === 0}>
                <Upload className="mr-2 h-4 w-4" />
                Import{" "}
                {files.length > 0 ? `${files.length} file${files.length !== 1 ? "s" : ""}` : ""}
              </Button>
            </DialogFooter>
          </>
        )}

        {phase === "uploading" && (
          <>
            <div className="py-4 space-y-3 text-center">
              <Loader2 className="h-8 w-8 mx-auto animate-spin text-primary" />
              <p className="font-medium">Processing {files.length} resume{files.length !== 1 ? "s" : ""}…</p>
              <p className="text-sm text-muted-foreground">
                AI is extracting and parsing each file. This may take a minute.
              </p>
              <Progress value={progress} className="w-full" />
            </div>
            <ScrollArea className="max-h-52 rounded-md border">
              <ul className="p-2 space-y-1">
                {fileRows.map((r, i) => {
                  const isActive = r.status === "extracting" || r.status === "parsing";
                  const isDone = r.status === "created" || r.status === "duplicate" || r.status === "failed";
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-sm px-2 py-1.5 rounded bg-muted/40"
                    >
                      <span className="mt-0.5 shrink-0">
                        {isActive && <Loader2 className="h-4 w-4 text-primary animate-spin" />}
                        {r.status === "queued" && <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />}
                        {r.status === "created" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                        {r.status === "duplicate" && <Copy className="h-4 w-4 text-amber-500" />}
                        {r.status === "failed" && <AlertCircle className="h-4 w-4 text-destructive" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className={["truncate", isDone ? "" : "text-muted-foreground"].join(" ")}>
                          {r.fileName}
                        </p>
                        {r.status === "created" && r.candidateName && (
                          <p className="text-xs text-emerald-600 truncate">{r.candidateName}</p>
                        )}
                      </div>
                      <span className={[
                        "text-xs shrink-0 mt-0.5",
                        r.status === "queued" ? "text-muted-foreground" : "",
                        r.status === "extracting" ? "text-primary" : "",
                        r.status === "parsing" ? "text-primary" : "",
                        r.status === "created" ? "text-emerald-600" : "",
                        r.status === "duplicate" ? "text-amber-600" : "",
                        r.status === "failed" ? "text-destructive" : "",
                      ].join(" ")}>
                        {r.status === "queued" && "Queued"}
                        {r.status === "extracting" && "Extracting…"}
                        {r.status === "parsing" && "Parsing…"}
                        {r.status === "created" && "Created"}
                        {r.status === "duplicate" && "Duplicate"}
                        {r.status === "failed" && "Failed"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </ScrollArea>
          </>
        )}

        {phase === "done" && (
          <>
            <div className="rounded-lg border bg-muted/30 p-4 space-y-1">
              <p className="font-semibold text-sm">Import complete</p>
              <div className="flex flex-wrap gap-4 text-sm mt-1">
                <span className="flex items-center gap-1.5 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  {created} created
                </span>
                {duplicates > 0 && (
                  <span className="flex items-center gap-1.5 text-amber-600">
                    <Copy className="h-4 w-4" />
                    {duplicates} duplicate{duplicates !== 1 ? "s" : ""} skipped
                  </span>
                )}
                {failed > 0 && (
                  <span className="flex items-center gap-1.5 text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    {failed} failed
                  </span>
                )}
              </div>
            </div>

            <ScrollArea className="max-h-60 rounded-md border">
              <ul className="p-2 space-y-1">
                {fileRows.map((r, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm px-2 py-1.5 rounded hover:bg-muted"
                  >
                    {r.status === "created" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                    {r.status === "duplicate" && (
                      <Copy className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    {r.status === "failed" && (
                      <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium">{r.fileName}</p>
                      {r.status === "created" && r.candidateName && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <span className="truncate">{r.candidateName}</span>
                          {r.usedVision && (
                            <span className="inline-flex items-center gap-0.5 shrink-0 text-violet-600 font-medium">
                              <Eye className="h-3 w-3" />
                              Vision
                            </span>
                          )}
                        </p>
                      )}
                      {r.status === "duplicate" && (
                        <p className="text-xs text-amber-600 flex items-center gap-1.5">
                          <span className="truncate">{r.error}</span>
                          {r.usedVision && (
                            <span className="inline-flex items-center gap-0.5 shrink-0 text-violet-600 font-medium">
                              <Eye className="h-3 w-3" />
                              Vision
                            </span>
                          )}
                        </p>
                      )}
                      {r.status === "failed" && (
                        <p className="text-xs text-destructive flex items-center gap-1.5">
                          <span className="truncate">{r.error}</span>
                          {r.usedVision && (
                            <span className="inline-flex items-center gap-0.5 shrink-0 text-violet-600 font-medium">
                              <Eye className="h-3 w-3" />
                              Vision
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    {r.status === "created" && r.candidateId && (
                      <Link href={`/candidates/${r.candidateId}`} onClick={handleClose}>
                        <span className="text-xs text-primary hover:underline shrink-0">View</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </ScrollArea>

            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              {created > 0 && (
                <Link href="/candidates" onClick={handleClose}>
                  <Button variant="outline" className="w-full sm:w-auto">
                    View all candidates
                  </Button>
                </Link>
              )}
              <Button onClick={handleClose} className="w-full sm:w-auto">
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const SECTION_LABEL: Record<string, string> = {
  summary: "Summary",
  skills: "Skills",
  work_history: "Work history",
  education: "Education",
};

function scoreColor(score: number): string {
  if (score >= 0.55) return "bg-emerald-100 text-emerald-700 border-emerald-200";
  if (score >= 0.4) return "bg-amber-100 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function CandidatesList() {
  const [mode, setMode] = useState<Mode>("smart");
  const [draft, setDraft] = useState("");
  const [smartQuery, setSmartQuery] = useState("");
  const [yoeMin, setYoeMin] = useState("");
  const [yoeMax, setYoeMax] = useState("");
  const [location, setLocation] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [source, setSource] = useState<string>("any");
  const [showFilters, setShowFilters] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  const { data: candidates, isLoading } = useListCandidates();
  const qc = useQueryClient();
  const { toast } = useToast();
  const deleteCandidate = useDeleteCandidate();

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const smartSearch = useSearchCandidates();
  const smartResults = smartSearch.data?.results ?? null;
  const smartModel = smartSearch.data?.model;

  function runSmartSearch() {
    if (mode !== "smart") return;
    const q = draft.trim();
    setSmartQuery(q);
    if (!q) {
      smartSearch.reset();
      return;
    }
    smartSearch.mutate({
      data: {
        query: q,
        limit: 25,
        filters: {
          yoeMin: yoeMin ? Number(yoeMin) : null,
          yoeMax: yoeMax ? Number(yoeMax) : null,
          location: location.trim() || null,
          source: source === "any" ? null : source,
        },
      },
    });
  }

  function clearSearch() {
    setDraft("");
    setSmartQuery("");
    smartSearch.reset();
  }

  function clearFilters() {
    setYoeMin("");
    setYoeMax("");
    setLocation("");
    setSource("any");
  }

  const keywordFiltered = useMemo(() => {
    if (mode !== "keyword" || !candidates) return candidates ?? [];
    const q = draft.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) =>
      [c.name, c.email, c.currentTitle ?? "", c.currentCompany ?? "", c.location ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [candidates, draft, mode]);

  // The browse/keyword table is rendered whenever we're not actively showing
  // smart-search results. Selection only makes sense while it's visible.
  const showingKeywordTable = !(mode === "smart" && !!smartQuery);

  // Drop selected ids that are no longer visible (after filter changes, mode
  // switches, rows were deleted from the underlying list, or the page switched
  // to the smart results view).
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const visible = new Set(
      showingKeywordTable ? keywordFiltered.map((c) => c.id) : [],
    );
    let changed = false;
    const next = new Set<number>();
    selectedIds.forEach((id) => {
      if (visible.has(id)) next.add(id);
      else changed = true;
    });
    if (changed) setSelectedIds(next);
  }, [keywordFiltered, showingKeywordTable, selectedIds]);

  function toggleRow(id: number, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    if (!checked) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(keywordFiltered.map((c) => c.id)));
  }

  function handleRowDeleted(id: number) {
    setSelectedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  async function runBulkDelete() {
    if (bulkDeleting) return;
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => deleteCandidate.mutateAsync({ id })),
      );
      const succeeded: number[] = [];
      const failed: number[] = [];
      results.forEach((r, i) => {
        if (r.status === "fulfilled") succeeded.push(ids[i]);
        else failed.push(ids[i]);
      });
      await qc.invalidateQueries({ queryKey: ["/api/candidates"] });
      setSelectedIds(new Set(failed));
      setBulkConfirmOpen(false);
      if (failed.length === 0) {
        toast({
          title: `${succeeded.length} candidate${succeeded.length !== 1 ? "s" : ""} deleted`,
        });
      } else if (succeeded.length === 0) {
        toast({
          variant: "destructive",
          title: "Delete failed",
          description: `Could not delete ${failed.length} candidate${failed.length !== 1 ? "s" : ""}.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Some deletes failed",
          description: `${succeeded.length} deleted, ${failed.length} failed. Failed rows are still selected.`,
        });
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  const hasActiveFilters =
    !!yoeMin || !!yoeMax || !!location.trim() || source !== "any";

  const selectionCount = selectedIds.size;
  const visibleKeywordCount = keywordFiltered.length;
  const headerCheckedState: boolean | "indeterminate" =
    visibleKeywordCount > 0 && selectionCount === visibleKeywordCount
      ? true
      : selectionCount > 0
        ? "indeterminate"
        : false;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Candidates</h2>
          <p className="text-muted-foreground">
            Manage your talent pool and search semantically across resumes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="mr-2 h-4 w-4" /> Import Resumes
          </Button>
          <Link href="/candidates/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" /> Add Candidate
            </Button>
          </Link>
        </div>
      </div>

      <BulkImportDialog open={importOpen} onOpenChange={setImportOpen} />

      {/* Search panel */}
      <div className="bg-card rounded-lg border shadow-sm p-4 space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList>
              <TabsTrigger value="smart" className="gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Smart
              </TabsTrigger>
              <TabsTrigger value="keyword">Keyword</TabsTrigger>
            </TabsList>
          </Tabs>

          <form
            className="flex-1 min-w-[260px] flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (mode === "smart") runSmartSearch();
            }}
          >
            <div className="relative flex-1">
              {mode === "smart" ? (
                <Sparkles className="absolute left-2.5 top-2.5 h-4 w-4 text-primary" />
              ) : (
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              )}
              <Input
                placeholder={
                  mode === "smart"
                    ? 'e.g. "Senior Python engineer with AWS experience"'
                    : "Search by name, email, role, company…"
                }
                className="pl-9 pr-8"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                data-testid="input-candidate-search"
              />
              {draft && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {mode === "smart" && (
              <Button
                type="submit"
                disabled={smartSearch.isPending || !draft.trim()}
                data-testid="button-smart-search"
              >
                {smartSearch.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 h-4 w-4" />
                )}
                Search
              </Button>
            )}
          </form>

          {mode === "smart" && (
            <Button
              variant={hasActiveFilters ? "default" : "outline"}
              size="sm"
              onClick={() => setShowFilters((s) => !s)}
            >
              <Filter className="h-4 w-4 mr-1.5" />
              Filters
              {hasActiveFilters && (
                <Badge variant="secondary" className="ml-2 h-5 px-1.5">
                  on
                </Badge>
              )}
            </Button>
          )}
        </div>

        {mode === "smart" && showFilters && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Min years</Label>
              <Input
                type="number"
                min={0}
                value={yoeMin}
                onChange={(e) => setYoeMin(e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Max years</Label>
              <Input
                type="number"
                min={0}
                value={yoeMax}
                onChange={(e) => setYoeMax(e.target.value)}
                placeholder="20"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Location</Label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Bangalore"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Source</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger>
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any source</SelectItem>
                  <SelectItem value="portal">Candidate portal</SelectItem>
                  <SelectItem value="career_page">Career page</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                  <SelectItem value="linkedin">LinkedIn</SelectItem>
                  <SelectItem value="referral">Referral</SelectItem>
                  <SelectItem value="agency">Agency</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {hasActiveFilters && (
              <div className="col-span-2 md:col-span-4 flex justify-end">
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        )}

        {mode === "smart" && smartQuery && smartModel && (
          <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
            <span>
              Showing matches for{" "}
              <span className="font-medium text-foreground">"{smartQuery}"</span>
            </span>

            {smartResults && (
              <span>
                · {smartResults.length} match
                {smartResults.length === 1 ? "" : "es"}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bulk action bar — only relevant when the keyword/browse table is showing */}
      {showingKeywordTable && selectionCount > 0 && (
        <div className="flex items-center justify-between rounded-md border bg-muted/40 px-4 py-2.5">
          <span className="text-sm">
            <span className="font-semibold">{selectionCount}</span> candidate
            {selectionCount !== 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
              disabled={bulkDeleting}
            >
              Clear selection
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkConfirmOpen(true)}
              disabled={bulkDeleting}
              data-testid="button-bulk-delete"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete {selectionCount} selected
            </Button>
          </div>
        </div>
      )}

      {/* Results */}
      {mode === "smart" && smartQuery ? (
        <SmartResultsList
          isLoading={smartSearch.isPending}
          results={smartResults}
          expanded={expanded}
          setExpanded={setExpanded}
        />
      ) : (
        <KeywordResultsTable
          isLoading={isLoading}
          candidates={keywordFiltered}
          selectedIds={selectedIds}
          headerCheckedState={headerCheckedState}
          onToggleRow={toggleRow}
          onToggleAll={toggleAll}
          onRowDeleted={handleRowDeleted}
        />
      )}

      <AlertDialog
        open={bulkConfirmOpen}
        onOpenChange={(v) => !bulkDeleting && setBulkConfirmOpen(v)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectionCount} candidate{selectionCount !== 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the selected candidate
              {selectionCount !== 1 ? "s" : ""} and remove their resume files
              from cloud storage. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void runBulkDelete();
              }}
              disabled={bulkDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-bulk-delete-confirm"
            >
              {bulkDeleting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Delete {selectionCount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DeleteCandidateButton({
  candidate,
  onDeleted,
}: {
  candidate: CandidateRow;
  onDeleted: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const del = useDeleteCandidate();

  async function handleConfirm(e: React.MouseEvent) {
    e.preventDefault();
    try {
      await del.mutateAsync({ id: candidate.id });
      await qc.invalidateQueries({ queryKey: ["/api/candidates"] });
      toast({ title: "Candidate deleted" });
      onDeleted(candidate.id);
      setOpen(false);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to delete candidate",
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(v) => !del.isPending && setOpen(v)}>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
        aria-label={`Delete ${candidate.name}`}
        title="Delete candidate"
        onClick={() => setOpen(true)}
        data-testid={`button-delete-candidate-${candidate.id}`}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete candidate?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete{" "}
            <span className="font-semibold">{candidate.name}</span>'s profile and
            remove their resume file from cloud storage. This action cannot be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={del.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={del.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            data-testid={`button-delete-candidate-confirm-${candidate.id}`}
          >
            {del.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="mr-2 h-4 w-4" />
            )}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SmartResultsList({
  isLoading,
  results,
  expanded,
  setExpanded,
}: {
  isLoading: boolean;
  results:
    | NonNullable<
        ReturnType<typeof useSearchCandidates>["data"]
      >["results"]
    | null;
  expanded: number | null;
  setExpanded: (id: number | null) => void;
}) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array(4)
          .fill(0)
          .map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
      </div>
    );
  }
  if (!results || results.length === 0) {
    return (
      <div className="rounded-md border bg-card shadow-sm p-12 text-center text-muted-foreground">
        No candidates match this query. Try broadening your search or relaxing
        filters.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {results.map((r) => {
        const isOpen = expanded === r.candidate.id;
        return (
          <div
            key={r.candidate.id}
            className="rounded-md border bg-card shadow-sm overflow-hidden"
            data-testid={`result-candidate-${r.candidate.id}`}
          >
            <div className="p-4 flex items-start gap-4">
              <Avatar className="h-12 w-12 border">
                <AvatarImage src={r.candidate.avatarUrl ?? ""} />
                <AvatarFallback>
                  {r.candidate.name.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/candidates/${r.candidate.id}`}
                      className="font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {r.candidate.name}
                    </Link>
                    <div className="text-sm text-muted-foreground">
                      {r.candidate.currentTitle ?? "—"}
                      {r.candidate.currentCompany
                        ? ` at ${r.candidate.currentCompany}`
                        : ""}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3" /> {r.candidate.email}
                      </span>
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {r.candidate.phone}
                      </span>
                      {r.candidate.location && (
                        <span>· {r.candidate.location}</span>
                      )}
                      <span>· {r.yearsOfExperience} yrs exp</span>
                      <Badge variant="secondary" className="text-[10px] py-0">
                        {r.candidate.source.replace("_", " ")}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    <Badge
                      variant="outline"
                      className={`font-mono ${scoreColor(r.score)}`}
                      data-testid={`badge-score-${r.candidate.id}`}
                    >
                      {(r.score * 100).toFixed(0)}% match
                    </Badge>
                    <ViewResumeButton candidate={r.candidate} />
                    <Link href={`/candidates/${r.candidate.id}`}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-primary hover:text-primary"
                      >
                        Profile
                        <ExternalLink className="ml-1 h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                </div>

                {r.matchedSections.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : r.candidate.id)}
                    className="mt-3 text-xs text-primary hover:underline flex items-center gap-1"
                    data-testid={`button-why-${r.candidate.id}`}
                  >
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Why this matched
                  </button>
                )}

                {isOpen && (
                  <div className="mt-3 space-y-2 bg-muted/30 rounded p-3 border">
                    {r.matchedSections.map((s, idx) => (
                      <div key={idx} className="text-sm">
                        <div className="mb-1">
                          <span className="font-medium text-xs uppercase tracking-wide text-muted-foreground">
                            {SECTION_LABEL[s.section] ?? s.section}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          {s.snippet}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ViewResumeButton({ candidate }: { candidate: CandidateRow }) {
  const [open, setOpen] = useState(false);
  const [loadingMobile, setLoadingMobile] = useState(false);
  const hasUploadedFile = candidate.primaryResumeFile?.uploadStatus === "uploaded";

  if (!hasUploadedFile) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled
        className="h-8 text-xs text-muted-foreground"
        title="Resume not available"
      >
        <FileText className="mr-1.5 h-3.5 w-3.5" />
        No resume
      </Button>
    );
  }

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setLoadingMobile(true);
      try {
        const result = await getCandidateResume(candidate.id, { mode: "view" });
        window.open(result.url, "_blank", "noopener,noreferrer");
      } catch {
        // ignore
      } finally {
        setLoadingMobile(false);
      }
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 text-xs"
        onClick={handleClick}
        disabled={loadingMobile}
        aria-busy={loadingMobile}
        aria-label={`Resume for ${candidate.name}`}
        title="Resume"
        data-testid={`view-resume-${candidate.id}`}
      >
        {loadingMobile ? (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
        ) : (
          <FileText className="mr-1.5 h-3.5 w-3.5" />
        )}
        Resume
      </Button>
      {open && (
        <ResumeViewerDialog
          candidateId={candidate.id}
          candidateName={candidate.name}
          avatarUrl={candidate.avatarUrl}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}

const SOURCE_STYLES: Record<string, string> = {
  linkedin: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900",
  indeed: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-900",
  naukri: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900",
  referral: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  career_page: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  portal: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-900",
  import: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

function SourceBadge({ source }: { source: string }) {
  const cls = SOURCE_STYLES[source] ?? SOURCE_STYLES.import;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${cls}`}
    >
      {source.replace("_", " ")}
    </span>
  );
}

function KeywordResultsTable({
  isLoading,
  candidates,
  selectedIds,
  headerCheckedState,
  onToggleRow,
  onToggleAll,
  onRowDeleted,
}: {
  isLoading: boolean;
  candidates: CandidateRow[] | undefined;
  selectedIds: Set<number>;
  headerCheckedState: boolean | "indeterminate";
  onToggleRow: (id: number, checked: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  onRowDeleted: (id: number) => void;
}) {
  const hasRows = !!candidates && candidates.length > 0;
  return (
    <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="border-b bg-muted/40 hover:bg-muted/40">
            <TableHead className="h-11 w-10 px-4">
              <Checkbox
                checked={headerCheckedState}
                onCheckedChange={(v) => onToggleAll(v === true)}
                disabled={!hasRows}
                aria-label="Select all candidates on this page"
                data-testid="checkbox-select-all-candidates"
              />
            </TableHead>
            <TableHead className="h-11 px-6 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Candidate
            </TableHead>
            <TableHead className="h-11 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Current Role
            </TableHead>
            <TableHead className="h-11 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Location
            </TableHead>
            <TableHead className="h-11 px-6 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            Array(5)
              .fill(0)
              .map((_, i) => (
                <TableRow key={i} className="border-b last:border-b-0">
                  <TableCell className="w-10 px-4 py-4">
                    <Skeleton className="h-4 w-4" />
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <div className="flex gap-3">
                      <Skeleton className="h-11 w-11 rounded-full" />
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-40" />
                        <Skeleton className="h-3 w-28" />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-4">
                    <Skeleton className="h-4 w-[150px] mb-2" />
                    <Skeleton className="h-3 w-[110px]" />
                  </TableCell>
                  <TableCell className="px-4 py-4">
                    <Skeleton className="h-4 w-[100px]" />
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <div className="flex justify-end gap-2">
                      <Skeleton className="h-8 w-24" />
                    </div>
                  </TableCell>
                </TableRow>
              ))
          ) : !candidates || candidates.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={5}
                className="h-40 text-center"
              >
                <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <FileText className="h-8 w-8 opacity-40" />
                  <p className="text-sm font-medium">No candidates found</p>
                  <p className="text-xs">Try adjusting your search or filters.</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            candidates.map((candidate) => (
              <TableRow
                key={candidate.id}
                data-state={selectedIds.has(candidate.id) ? "selected" : undefined}
                className="border-b last:border-b-0 hover:bg-muted/30 transition-colors data-[state=selected]:bg-muted/50"
              >
                <TableCell className="w-10 px-4 py-4 align-top">
                  <Checkbox
                    checked={selectedIds.has(candidate.id)}
                    onCheckedChange={(v) => onToggleRow(candidate.id, v === true)}
                    aria-label={`Select ${candidate.name}`}
                    data-testid={`checkbox-select-candidate-${candidate.id}`}
                  />
                </TableCell>
                <TableCell className="px-6 py-4 align-top">
                  <div className="flex items-start gap-3 min-w-0">
                    <Avatar className="h-11 w-11 shrink-0 border bg-gradient-to-br from-primary/10 to-primary/5">
                      <AvatarImage src={candidate.avatarUrl || ""} />
                      <AvatarFallback className="bg-transparent text-primary font-semibold text-sm">
                        {candidate.name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/candidates/${candidate.id}`}
                        className="font-semibold text-sm text-foreground hover:text-primary hover:underline truncate block"
                        title={candidate.name}
                      >
                        {candidate.name}
                      </Link>
                      <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5 truncate" title={candidate.email}>
                          <Mail className="h-3 w-3 shrink-0" />
                          <span className="truncate">{candidate.email}</span>
                        </div>
                        {candidate.phone && (
                          <div className="flex items-center gap-1.5 truncate">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span className="truncate">{candidate.phone}</span>
                          </div>
                        )}
                      </div>
                      {candidate.source && (
                        <div className="mt-2">
                          <SourceBadge source={candidate.source} />
                        </div>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="px-4 py-4 align-top max-w-[260px]">
                  <div
                    className="font-medium text-sm text-foreground line-clamp-2 leading-snug"
                    title={candidate.currentTitle || ""}
                  >
                    {candidate.currentTitle || (
                      <span className="text-muted-foreground italic">Not specified</span>
                    )}
                  </div>
                  {candidate.currentCompany && (
                    <div
                      className="text-xs text-muted-foreground mt-1 truncate"
                      title={candidate.currentCompany}
                    >
                      {candidate.currentCompany}
                    </div>
                  )}
                </TableCell>
                <TableCell className="px-4 py-4 align-top text-sm text-muted-foreground">
                  {candidate.location ? (
                    <div className="flex items-start gap-1.5">
                      <span className="leading-snug">{candidate.location}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                </TableCell>
                <TableCell className="px-6 py-4 align-top text-right">
                  <div className="flex justify-end items-center gap-1">
                    <ViewResumeButton candidate={candidate} />
                    <DeleteCandidateButton
                      candidate={candidate}
                      onDeleted={onRowDeleted}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

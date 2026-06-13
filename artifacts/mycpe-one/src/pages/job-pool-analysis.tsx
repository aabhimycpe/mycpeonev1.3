import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Users,
  ScanSearch,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Star,
  UserPlus,
  CheckCheck,
  RefreshCw,
  FileText,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { getCandidateResume } from "@workspace/api-client-react";
import { ResumeViewerDialog } from "@/components/ResumeViewerDialog";
import { CandidateQuickViewSheet } from "@/components/CandidateQuickViewSheet";

const PAGE_LIMIT = 20;

type LlmScoreBreakdown = {
  skillsMatch: number;
  seniorityFit: number;
  domainExperience: number;
  overallFit: number;
};

type PoolMatchItem = {
  candidateId: number;
  matchScore: number;
  status: "matched" | "shortlisted";
  scannedAt: string;
  isInPipeline: boolean;
  resumeAvailable: boolean;
  name: string;
  currentTitle: string | null;
  currentCompany: string | null;
  location: string | null;
  yearsOfExperience: number;
  skills: string[];
  avatarUrl: string | null;
  llmScore: number | null;
  llmReasoning: string | null;
  llmBreakdown: LlmScoreBreakdown | null;
};

function ViewResumeButton({
  candidateId,
  candidateName,
  avatarUrl,
  resumeAvailable,
}: {
  candidateId: number;
  candidateName: string;
  avatarUrl: string | null;
  resumeAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loadingMobile, setLoadingMobile] = useState(false);

  if (!resumeAvailable) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled
        className="h-8 text-xs text-muted-foreground"
        title="Resume not available"
      >
        <FileText className="mr-1.5 h-3.5 w-3.5" />
        Resume
      </Button>
    );
  }

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setLoadingMobile(true);
      try {
        const result = await getCandidateResume(candidateId, { mode: "view" });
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
        title="View Resume"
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
          candidateId={candidateId}
          candidateName={candidateName}
          avatarUrl={avatarUrl}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}

type PoolMatchesResponse = {
  items: PoolMatchItem[];
  total: number;
  page: number;
  totalPages: number;
  lastScannedAt: string | null;
};

function scoreColor(score: number) {
  if (score >= 55) return "text-emerald-600 bg-emerald-50 border-emerald-200";
  if (score >= 40) return "text-amber-600 bg-amber-50 border-amber-200";
  return "text-muted-foreground bg-muted border-border";
}

async function apiFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, { credentials: "include", ...options });
  if (res.status === 409) {
    const data = await res.json();
    throw new Error(data.message ?? "Conflict");
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type Props = {
  jobId: number;
};

export default function PoolAnalysis({ jobId }: Props) {
  const [page, setPage] = useState(1);
  const [isScanning, setIsScanning] = useState(false);
  const [pendingShortlist, setPendingShortlist] = useState<Set<number>>(new Set());
  const [pendingPipeline, setPendingPipeline] = useState<Set<number>>(new Set());
  const [quickViewId, setQuickViewId] = useState<number | null>(null);
  const [quickViewScore, setQuickViewScore] = useState<number>(0);
  const [quickViewLlm, setQuickViewLlm] = useState<{
    llmScore: number | null;
    llmReasoning: string | null;
    llmBreakdown: LlmScoreBreakdown | null;
  } | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const queryKey = ["pool-matches", jobId, page];

  const { data, isLoading, isError } = useQuery<PoolMatchesResponse>({
    queryKey,
    queryFn: () =>
      apiFetch(`/api/jobs/${jobId}/pool-matches?page=${page}&limit=${PAGE_LIMIT}`),
    placeholderData: (prev) => prev,
  });

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["pool-matches", jobId] });
  }, [queryClient, jobId]);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const result = await apiFetch(`/api/jobs/${jobId}/scan-pool`, { method: "POST" });
      toast({
        title: `Pool scanned — ${result.total} candidates ranked`,
      });
      setPage(1);
      invalidate();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Scan failed",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleShortlist = async (candidateId: number) => {
    setPendingShortlist((s) => new Set(s).add(candidateId));
    try {
      await apiFetch(`/api/jobs/${jobId}/pool-matches/${candidateId}/shortlist`, {
        method: "POST",
      });
      invalidate();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to update shortlist",
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setPendingShortlist((s) => { const next = new Set(s); next.delete(candidateId); return next; });
    }
  };

  const handleAddToPipeline = async (candidateId: number) => {
    setPendingPipeline((s) => new Set(s).add(candidateId));
    try {
      await apiFetch(`/api/jobs/${jobId}/pool-matches/${candidateId}/add-to-pipeline`, {
        method: "POST",
      });
      toast({ title: "Candidate added to pipeline" });
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["/api/jobs", jobId, "candidates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/applications"] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      if (msg.includes("already")) {
        toast({ title: "Already in pipeline" });
        invalidate();
        queryClient.invalidateQueries({ queryKey: ["/api/applications"] });
      } else {
        toast({ variant: "destructive", title: "Failed to add to pipeline", description: msg });
      }
    } finally {
      setPendingPipeline((s) => { const next = new Set(s); next.delete(candidateId); return next; });
    }
  };

  const hasResults = (data?.total ?? 0) > 0;

  return (
    <div className="space-y-4">
      {/* Scan controls */}
      <div className="flex items-center justify-between gap-4 p-4 border rounded-lg bg-muted/30">
        <div>
          <p className="text-sm font-medium">
            {hasResults
              ? `${data!.total} candidates ranked by match`
              : "No scan results yet"}
          </p>
          {data?.lastScannedAt && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Last scanned{" "}
              {formatDistanceToNow(new Date(data.lastScannedAt), { addSuffix: true })}
            </p>
          )}
          {!data?.lastScannedAt && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Click "Scan Resource Pool" to rank all candidates against this job.
            </p>
          )}
        </div>
        <Button onClick={handleScan} disabled={isScanning} className="shrink-0">
          {isScanning ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : hasResults ? (
            <RefreshCw className="mr-2 h-4 w-4" />
          ) : (
            <ScanSearch className="mr-2 h-4 w-4" />
          )}
          {isScanning ? "Scanning…" : hasResults ? "Re-scan Pool" : "Scan Resource Pool"}
        </Button>
      </div>

      {/* Results */}
      {isError ? (
        <div className="py-10 text-center text-sm text-destructive border border-dashed rounded-lg">
          Failed to load results. Please try again.
        </div>
      ) : isLoading ? (
        <div className="space-y-3">
          {Array(5).fill(0).map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4 border rounded-lg">
              <Skeleton className="h-10 w-10 rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-8 w-14" />
            </div>
          ))}
        </div>
      ) : !hasResults ? (
        <div className="py-16 text-center border border-dashed rounded-lg">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">
            Run a scan to see candidates ranked by fit for this job.
          </p>
        </div>
      ) : (
        <div className="divide-y border rounded-lg overflow-hidden">
          {data!.items.map((item, idx) => {
            const rank = (page - 1) * PAGE_LIMIT + idx + 1;
            const isShortlisting = pendingShortlist.has(item.candidateId);
            const isAddingToPipeline = pendingPipeline.has(item.candidateId);

            return (
              <div
                key={item.candidateId}
                className="flex items-center gap-4 p-4 hover:bg-muted/20 transition-colors"
              >
                <span className="text-xs text-muted-foreground w-5 text-right shrink-0">
                  {rank}
                </span>

                <Avatar className="h-10 w-10 border shrink-0">
                  <AvatarImage src={item.avatarUrl || ""} />
                  <AvatarFallback>{item.name.substring(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      className="font-semibold hover:text-primary hover:underline text-sm text-left"
                      onClick={() => {
                        setQuickViewId(item.candidateId);
                        setQuickViewScore(item.matchScore);
                        setQuickViewLlm({
                          llmScore: item.llmScore,
                          llmReasoning: item.llmReasoning,
                          llmBreakdown: item.llmBreakdown,
                        });
                      }}
                    >
                      {item.name}
                    </button>
                    {item.status === "shortlisted" && (
                      <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50 text-xs h-5 px-1.5">
                        <Star className="h-3 w-3 mr-1 fill-amber-500 text-amber-500" />
                        Shortlisted
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {[item.currentTitle, item.currentCompany ? `at ${item.currentCompany}` : null]
                      .filter(Boolean)
                      .join(" ") || "—"}
                    {item.yearsOfExperience > 0 && (
                      <span className="ml-2 text-muted-foreground/70">
                        · {item.yearsOfExperience}y exp
                      </span>
                    )}
                  </p>
                  {item.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {item.skills.map((skill) => (
                        <span
                          key={skill}
                          className="text-xs bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant="outline"
                    className={`text-sm font-bold w-14 justify-center ${scoreColor(item.matchScore)}`}
                  >
                    {item.matchScore}%
                  </Badge>

                  <ViewResumeButton
                    candidateId={item.candidateId}
                    candidateName={item.name}
                    avatarUrl={item.avatarUrl}
                    resumeAvailable={item.resumeAvailable}
                  />

                  <Button
                    variant="ghost"
                    size="sm"
                    className={`h-8 w-8 p-0 ${item.status === "shortlisted" ? "text-amber-500" : "text-muted-foreground"}`}
                    onClick={() => handleShortlist(item.candidateId)}
                    disabled={isShortlisting}
                    title={item.status === "shortlisted" ? "Remove shortlist" : "Shortlist"}
                  >
                    {isShortlisting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Star className={`h-4 w-4 ${item.status === "shortlisted" ? "fill-amber-500" : ""}`} />
                    )}
                  </Button>

                  {item.isInPipeline ? (
                    <Button variant="outline" size="sm" disabled className="h-8 gap-1.5 text-xs">
                      <CheckCheck className="h-3.5 w-3.5 text-emerald-500" />
                      In Pipeline
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => handleAddToPipeline(item.candidateId)}
                      disabled={isAddingToPipeline}
                    >
                      {isAddingToPipeline ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      Add to Pipeline
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {hasResults && data!.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || isLoading}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {data!.page} of {data!.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(data!.totalPages, p + 1))}
            disabled={page === data!.totalPages || isLoading}
          >
            Next
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      )}

      <CandidateQuickViewSheet
        candidateId={quickViewId}
        matchScore={quickViewScore}
        llmScore={quickViewLlm?.llmScore}
        llmReasoning={quickViewLlm?.llmReasoning}
        llmBreakdown={quickViewLlm?.llmBreakdown}
        open={quickViewId !== null}
        onOpenChange={(o) => { if (!o) { setQuickViewId(null); setQuickViewLlm(null); } }}
      />
    </div>
  );
}

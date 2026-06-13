import { lazy, Suspense, useEffect, useState } from "react";
import { getCandidateResume } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, AlertCircle, RefreshCw } from "lucide-react";

const PdfViewer = lazy(() =>
  import("@/components/PdfViewer").then((m) => ({ default: m.PdfViewer })),
);

interface ResumeViewerDialogProps {
  candidateId: number;
  candidateName: string;
  avatarUrl?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

function buildStreamUrl(candidateId: number, mode: "view" | "download"): string {
  return `/api/candidates/${candidateId}/resume/file?mode=${mode}`;
}

export function ResumeViewerDialog({
  candidateId,
  candidateName,
  avatarUrl,
  open,
  onOpenChange,
}: ResumeViewerDialogProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [viewerKey, setViewerKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }
    setError(null);
    setViewerKey((k) => k + 1);

    let cancelled = false;
    getCandidateResume(candidateId, { mode: "view" })
      .then((result) => {
        if (cancelled) return;
        setFileName(result.fileName ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, candidateId]);

  function handleDownload() {
    setDownloading(true);
    const a = document.createElement("a");
    a.href = buildStreamUrl(candidateId, "download");
    if (fileName) a.download = fileName;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => setDownloading(false), 500);
  }

  function handleRetry() {
    setError(null);
    setViewerKey((k) => k + 1);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden"
        data-testid={`resume-viewer-${candidateId}`}
      >
        <DialogTitle className="sr-only">Resume for {candidateName}</DialogTitle>
        <DialogDescription className="sr-only">
          {fileName
            ? `Viewing ${fileName} in an embedded PDF viewer.`
            : "Loading resume preview."}
        </DialogDescription>

        <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3 pr-12">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="h-9 w-9 shrink-0">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={candidateName} /> : null}
              <AvatarFallback className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-xs font-medium">
                {getInitials(candidateName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate">{candidateName}</div>
              <div className="text-xs text-muted-foreground truncate">
                {fileName ?? "Resume"}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="default"
            onClick={handleDownload}
            disabled={downloading || !!error}
            data-testid={`resume-download-${candidateId}`}
          >
            <Download className="mr-1.5 h-4 w-4" />
            {downloading ? "Preparing…" : "Download"}
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden relative">
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertCircle className="h-10 w-10 text-destructive" />
              <div className="text-sm font-medium">Could not load resume</div>
              <div className="text-xs text-muted-foreground max-w-md">{error}</div>
              <Button size="sm" variant="outline" onClick={handleRetry}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Try again
              </Button>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex flex-col gap-3 p-4 h-full">
                  <Skeleton className="h-full w-full" />
                </div>
              }
            >
              <PdfViewer
                key={viewerKey}
                url={buildStreamUrl(candidateId, "view")}
                onLoadError={(msg) => setError(msg)}
              />
            </Suspense>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

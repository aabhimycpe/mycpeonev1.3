import { useCallback, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface PdfViewerProps {
  url: string;
  onLoadError?: (message: string) => void;
}

export function PdfViewer({ url, onLoadError }: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);

  const onContainerRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(node);
    setContainerWidth(Math.floor(node.getBoundingClientRect().width));
    return () => observer.disconnect();
  }, []);

  function handleLoadSuccess({ numPages }: { numPages: number }) {
    setNumPages(numPages);
    setLoading(false);
    setError(null);
  }

  function handleLoadError(err: Error) {
    const msg = err?.message ?? "Could not load resume";
    setLoading(false);
    setError(msg);
    onLoadError?.(msg);
  }

  return (
    <div
      ref={onContainerRef}
      className="w-full h-full overflow-y-auto overflow-x-hidden bg-muted/10"
    >
      {loading && !error && (
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-[842px] w-full" />
        </div>
      )}
      {error && (
        <div className="flex flex-col items-center justify-center gap-3 p-10 text-center min-h-full">
          <AlertCircle className="h-10 w-10 text-destructive" />
          <div className="text-sm font-medium">Could not render resume</div>
          <div className="text-xs text-muted-foreground max-w-md">{error}</div>
        </div>
      )}
      <Document
        file={url}
        onLoadSuccess={handleLoadSuccess}
        onLoadError={handleLoadError}
        loading={null}
        error={null}
        className="flex flex-col items-center gap-2 py-4"
      >
        {Array.from({ length: numPages }, (_, i) => (
          <Page
            key={i + 1}
            pageNumber={i + 1}
            width={containerWidth > 32 ? containerWidth - 32 : containerWidth}
            renderAnnotationLayer={false}
            renderTextLayer={false}
            className="shadow-md"
            loading={null}
          />
        ))}
      </Document>
    </div>
  );
}

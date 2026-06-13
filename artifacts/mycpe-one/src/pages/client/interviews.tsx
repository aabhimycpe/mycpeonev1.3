import { Link } from "wouter";
import {
  useListClientInterviewRequests,
  type ClientInterviewRequest,
} from "@workspace/api-client-react";
import { CalendarClock, ExternalLink, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";

function statusTone(s: ClientInterviewRequest["status"]): string {
  switch (s) {
    case "scheduled":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "completed":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "declined":
    case "cancelled":
      return "bg-rose-100 text-rose-800 border-rose-200";
    default:
      return "bg-amber-100 text-amber-800 border-amber-200";
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

export default function ClientInterviewsPage() {
  const { data, isLoading } = useListClientInterviewRequests();
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <CalendarClock className="h-6 w-6 text-indigo-600" />
          Interview Requests
        </h1>
        <p className="text-sm text-muted-foreground">
          Track the status of your interview requests.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <CalendarClock className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">No interview requests yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Open a candidate profile and request an interview to get started.
            </p>
            <Button asChild variant="outline" className="mt-2">
              <Link href="/marketplace">Browse talent</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4 py-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/marketplace/${r.listingId}`}
                      className="font-medium hover:underline"
                    >
                      {r.roleTitle || "Candidate"}
                    </Link>
                    {r.candidateName && (
                      <span className="text-sm text-muted-foreground">
                        · {r.candidateName}
                      </span>
                    )}
                    <Badge
                      variant="outline"
                      className={`capitalize ${statusTone(r.status)}`}
                    >
                      {r.status}
                    </Badge>
                  </div>
                  {r.note && (
                    <p className="text-sm text-muted-foreground">{r.note}</p>
                  )}
                  {r.scheduledAt && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">Scheduled: </span>
                      {formatDate(r.scheduledAt)}
                    </p>
                  )}
                  {r.proposedTimes.length > 0 && !r.scheduledAt && (
                    <p className="text-xs text-muted-foreground">
                      Proposed: {r.proposedTimes.join(" · ")}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Requested {formatDate(r.createdAt)}
                  </p>
                </div>
                {r.meetingLink && (
                  <Button asChild size="sm">
                    <a href={r.meetingLink} target="_blank" rel="noreferrer">
                      <Video className="mr-1.5 h-4 w-4" />
                      Join meeting
                      <ExternalLink className="ml-1.5 h-3 w-3" />
                    </a>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

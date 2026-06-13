import { Link } from "wouter";
import {
  useListPortalApplications,
  type PortalApplicationStage,
  type PortalApplicationAssessmentStatus,
} from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FileText,
  MapPin,
  ArrowRight,
  ClipboardList,
  CheckCircle2,
} from "lucide-react";

const STAGE_META: Record<
  PortalApplicationStage,
  { label: string; className: string }
> = {
  applied: {
    label: "Applied",
    className:
      "border-blue-200 text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
  },
  screening: {
    label: "Screening",
    className:
      "border-amber-200 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
  },
  interview: {
    label: "Interview",
    className:
      "border-violet-200 text-violet-700 bg-violet-50 dark:bg-violet-950/40 dark:text-violet-300",
  },
  selected: {
    label: "Selected",
    className:
      "border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  rejected: {
    label: "Not selected",
    className:
      "border-rose-200 text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300",
  },
};

const ASSESSMENT_META: Record<
  Exclude<PortalApplicationAssessmentStatus, "none">,
  { label: string; className: string }
> = {
  not_started: {
    label: "Assessment pending",
    className:
      "border-amber-200 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
  },
  in_progress: {
    label: "Assessment in progress",
    className:
      "border-blue-200 text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
  },
  completed: {
    label: "Assessment complete",
    className:
      "border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function PortalApplicationsPage() {
  const { data: apps, isLoading, isError } = useListPortalApplications();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My applications</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Track the status of every role you&apos;ve applied to.
        </p>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <Card className="p-6 text-sm text-destructive">
          Couldn&apos;t load your applications. Please try again later.
        </Card>
      )}

      {!isLoading && !isError && apps && apps.length === 0 && (
        <Card className="p-10 text-center">
          <FileText className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
          <p className="text-sm text-muted-foreground mb-4">
            You haven&apos;t applied to any roles yet.
          </p>
          <Link href="/jobs">
            <Button variant="outline">Browse open roles</Button>
          </Link>
        </Card>
      )}

      <div className="space-y-3">
        {apps?.map((app) => {
          const meta = STAGE_META[app.stage];
          const assessmentStatus = app.assessment.status;
          const assessmentMeta =
            assessmentStatus === "none" ? null : ASSESSMENT_META[assessmentStatus];
          const canTake =
            assessmentStatus === "not_started" || assessmentStatus === "in_progress";
          return (
            <Card key={app.id} className="p-5 flex items-center gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold truncate">{app.job.title}</h2>
                  <Badge variant="outline" className={meta.className}>
                    {meta.label}
                  </Badge>
                  {assessmentMeta && (
                    <Badge variant="outline" className={assessmentMeta.className}>
                      {assessmentStatus === "completed" ? (
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                      ) : (
                        <ClipboardList className="h-3 w-3 mr-1" />
                      )}
                      {assessmentMeta.label}
                      {assessmentStatus === "completed" && app.assessment.score != null
                        ? ` · ${app.assessment.score}%`
                        : ""}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {app.job.location}
                  </span>
                  <span>Applied {fmtDate(app.appliedAt)}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {canTake && (
                  <Link href={`/applications/${app.id}/assessment`}>
                    <Button size="sm">
                      <ClipboardList className="h-4 w-4 mr-1.5" />
                      {assessmentStatus === "in_progress"
                        ? "Continue"
                        : "Take assessment"}
                    </Button>
                  </Link>
                )}
                {assessmentStatus === "completed" && (
                  <Link href={`/applications/${app.id}/assessment`}>
                    <Button variant="outline" size="sm">
                      View results
                    </Button>
                  </Link>
                )}
                <Link href={`/jobs/${app.job.id}`}>
                  <Button variant="ghost" size="sm">
                    View
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

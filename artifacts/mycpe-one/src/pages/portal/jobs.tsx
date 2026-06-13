import { Link } from "wouter";
import { useListPortalJobs } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Briefcase, CheckCircle2, ArrowRight } from "lucide-react";

function fmtExp(min: number, max: number) {
  if (!min && !max) return "Any experience";
  if (min && max) return `${min}–${max} yrs`;
  if (min) return `${min}+ yrs`;
  return `Up to ${max} yrs`;
}

export default function PortalJobsPage() {
  const { data: jobs, isLoading, isError } = useListPortalJobs();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Open roles</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Browse positions and apply with your profile and resume.
        </p>
      </div>

      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <Card className="p-6 text-sm text-destructive">
          Couldn&apos;t load roles right now. Please try again later.
        </Card>
      )}

      {!isLoading && !isError && jobs && jobs.length === 0 && (
        <Card className="p-10 text-center">
          <Briefcase className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
          <p className="text-sm text-muted-foreground">
            There are no open roles right now. Check back soon.
          </p>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {jobs?.map((job) => (
          <Card
            key={job.id}
            className="p-5 flex flex-col gap-3 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold leading-snug">{job.title}</h2>
              {job.hasApplied && (
                <Badge
                  variant="outline"
                  className="shrink-0 border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Applied
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5" />
                {fmtExp(job.experienceMin, job.experienceMax)}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {job.industry && (
                <Badge variant="secondary" className="capitalize">
                  {job.industry}
                </Badge>
              )}
              {job.skills.slice(0, 4).map((s) => (
                <Badge key={s} variant="outline" className="font-normal">
                  {s}
                </Badge>
              ))}
              {job.skills.length > 4 && (
                <Badge variant="outline" className="font-normal">
                  +{job.skills.length - 4}
                </Badge>
              )}
            </div>

            <div className="mt-auto pt-2">
              <Link href={`/jobs/${job.id}`}>
                <Button variant="outline" size="sm" className="w-full">
                  View role
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

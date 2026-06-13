import { useState } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetPortalJob,
  useApplyToJob,
  getGetPortalJobQueryKey,
  getListPortalJobsQueryKey,
  getListPortalApplicationsQueryKey,
} from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  MapPin,
  Briefcase,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function fmtExp(min: number, max: number) {
  if (!min && !max) return "Any experience";
  if (min && max) return `${min}–${max} yrs`;
  if (min) return `${min}+ yrs`;
  return `Up to ${max} yrs`;
}

export default function PortalJobDetailPage() {
  const params = useParams();
  const jobId = Number(params.id);
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [coverLetter, setCoverLetter] = useState("");

  const { data: job, isLoading, isError } = useGetPortalJob(jobId, {
    query: {
      queryKey: getGetPortalJobQueryKey(jobId),
      enabled: Number.isInteger(jobId),
    },
  });

  const apply = useApplyToJob({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPortalJobQueryKey(jobId) });
        queryClient.invalidateQueries({ queryKey: getListPortalJobsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListPortalApplicationsQueryKey() });
        toast({
          title: "Application submitted",
          description: "We've received your application. Track it under My Applications.",
        });
        setLocation("/applications");
      },
      onError: (err: unknown) => {
        toast({
          variant: "destructive",
          title: "Couldn't submit",
          description:
            err instanceof Error
              ? err.message.replace(/^HTTP \d+ [^:]+: ?/, "")
              : "Please try again.",
        });
      },
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-3xl">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !job) {
    return (
      <Card className="p-8 max-w-3xl text-center">
        <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
        <p className="text-sm text-muted-foreground mb-4">
          This role isn&apos;t available.
        </p>
        <Link href="/jobs">
          <Button variant="outline">Back to roles</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/jobs">
        <Button variant="ghost" size="sm" className="-ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          All roles
        </Button>
      </Link>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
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

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-4 w-4" />
            {job.location}
          </span>
          <span className="inline-flex items-center gap-1">
            <Briefcase className="h-4 w-4" />
            {fmtExp(job.experienceMin, job.experienceMax)}
          </span>
          <span className="capitalize">{job.department}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {job.industry && (
            <Badge variant="secondary" className="capitalize">
              {job.industry}
            </Badge>
          )}
          {job.skills.map((s) => (
            <Badge key={s} variant="outline" className="font-normal">
              {s}
            </Badge>
          ))}
        </div>
      </div>

      <Card className="p-6">
        <h2 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">
          About this role
        </h2>
        <div className="whitespace-pre-wrap text-sm leading-relaxed">
          {job.description}
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        {job.hasApplied ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
            You&apos;ve already applied to this role.
          </div>
        ) : (
          <>
            <div>
              <h2 className="font-semibold">Apply for this role</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Make sure your resume is up to date on your{" "}
                <Link href="/profile" className="underline">
                  profile
                </Link>
                .
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cover">Cover note (optional)</Label>
              <Textarea
                id="cover"
                rows={4}
                placeholder="Tell us why you're a great fit…"
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
              />
            </div>
            <Button
              onClick={() =>
                apply.mutate({
                  id: jobId,
                  data: { coverLetter: coverLetter.trim() || null },
                })
              }
              disabled={apply.isPending}
            >
              {apply.isPending ? "Submitting…" : "Submit application"}
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}

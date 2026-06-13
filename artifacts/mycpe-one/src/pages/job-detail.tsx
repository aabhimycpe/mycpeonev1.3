import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { Link } from "wouter";
import PoolAnalysis from "./job-pool-analysis";
import { 
  useGetJob, 
  useGetJobDistributions, 
  useListJobCandidates, 
  usePublishJob, 
  useCloseJob,
  useReopenJob,
} from "@workspace/api-client-react";
import {
  PublishPickerDialog,
  type JobBoard,
} from "@/components/publish-picker-dialog";
import { 
  Briefcase, 
  MapPin, 
  Clock, 
  Banknote, 
  Share2, 
  CheckCircle2, 
  XCircle, 
  AlertCircle,
  Users,
  Building,
  Activity,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetJobQueryKey,
  getGetJobDistributionsQueryKey,
  getListJobsQueryKey,
  getGetDashboardSummaryQueryKey,
  getGetRecentActivityQueryKey,
} from "@workspace/api-client-react";

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const jobId = parseInt(id || "0", 10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: job, isLoading: isJobLoading } = useGetJob(jobId, {
    query: { enabled: !!jobId, queryKey: getGetJobQueryKey(jobId) }
  });
  
  const { data: distributions, isLoading: isDistLoading } = useGetJobDistributions(jobId, {
    query: { enabled: !!jobId, queryKey: getGetJobDistributionsQueryKey(jobId) }
  });
  
  const { data: candidates, isLoading: isCandLoading } = useListJobCandidates(jobId, {
    query: { enabled: !!jobId }
  });

  const publishJob = usePublishJob();
  const closeJob = useCloseJob();
  const reopenJob = useReopenJob();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<"publish" | "add-more">("publish");

  const invalidateJobAggregates = () => {
    queryClient.invalidateQueries({ queryKey: getGetJobQueryKey(jobId) });
    queryClient.invalidateQueries({ queryKey: getGetJobDistributionsQueryKey(jobId) });
    queryClient.invalidateQueries({ queryKey: getListJobsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
  };

  const openPublishPicker = () => {
    setPickerMode("publish");
    setPickerOpen(true);
  };

  const openAddMorePicker = () => {
    setPickerMode("add-more");
    setPickerOpen(true);
  };

  const handlePickerConfirm = (selected: JobBoard[]) => {
    const alreadyPosted = new Set((distributions ?? []).map((d) => d.platform));
    const newOnes = selected.filter((b) => !alreadyPosted.has(b));
    publishJob.mutate(
      { id: jobId, data: { platforms: selected } },
      {
        onSuccess: () => {
          setPickerOpen(false);
          if (pickerMode === "publish") {
            toast({
              title: `Job published to ${newOnes.length} board${newOnes.length === 1 ? "" : "s"}`,
            });
          } else {
            toast({
              title:
                newOnes.length > 0
                  ? `Posted to ${newOnes.length} more board${newOnes.length === 1 ? "" : "s"}`
                  : "No new boards to post to",
            });
          }
          invalidateJobAggregates();
        },
        onError: (err) => {
          toast({ variant: "destructive", title: "Error", description: err.message });
        },
      },
    );
  };

  const handleClose = () => {
    closeJob.mutate({ id: jobId }, {
      onSuccess: () => {
        toast({ title: "Job closed" });
        invalidateJobAggregates();
      },
      onError: (err) => {
        toast({ variant: "destructive", title: "Error", description: err.message });
      }
    });
  };

  const handleReopen = () => {
    reopenJob.mutate({ id: jobId }, {
      onSuccess: () => {
        toast({ title: "Job reopened as draft — review and publish when ready." });
        invalidateJobAggregates();
      },
      onError: (err) => {
        toast({ variant: "destructive", title: "Error", description: err.message });
      }
    });
  };

  const copyLink = () => {
    if (job?.shareableLink) {
      navigator.clipboard.writeText(job.shareableLink);
      toast({ title: "Link copied to clipboard" });
    }
  };

  if (isJobLoading) {
    return <div className="space-y-6">
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>;
  }

  if (!job) return <div>Job not found</div>;

  return (
    <div className="space-y-6">
      <Link
        href="/jobs"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        data-testid="back-to-jobs-link"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Jobs
      </Link>
      {/* Header */}
      <div className="bg-card border rounded-lg p-6 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold">{job.title}</h1>
              <Badge 
                variant="outline" 
                className={
                  job.status === 'published' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                  job.status === 'closed' ? 'bg-muted text-muted-foreground' :
                  'bg-amber-50 text-amber-700 border-amber-200'
                }
              >
                {job.status.toUpperCase()}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><Building className="h-4 w-4" /> {job.department}</span>
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {job.location}</span>
              <span className="flex items-center gap-1"><Clock className="h-4 w-4" /> {job.employmentType}</span>
              <span className="flex items-center gap-1"><Briefcase className="h-4 w-4" /> {job.experienceMin}-{job.experienceMax} years</span>
              {(job.salaryMin || job.salaryMax) && (
                <span className="flex items-center gap-1">
                  <Banknote className="h-4 w-4" /> 
                  ${job.salaryMin?.toLocaleString() || 0} - ${job.salaryMax?.toLocaleString() || "Max"}
                </span>
              )}
            </div>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {job.skills.map(skill => (
              <Badge key={skill} variant="secondary" className="font-normal">{skill}</Badge>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 min-w-[200px]">
          {job.status === 'draft' && (
            <Button
              onClick={openPublishPicker}
              disabled={publishJob.isPending}
              className="w-full"
              data-testid="open-publish-picker"
            >
              {publishJob.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
              Publish Job
            </Button>
          )}
          {job.status === 'published' && (
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={copyLink}>
                <Copy className="h-4 w-4 mr-2" /> Copy Link
              </Button>
              <Button variant="destructive" onClick={handleClose} disabled={closeJob.isPending}>
                {closeJob.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Close"}
              </Button>
            </div>
          )}
          {job.status === 'closed' && (
            <Button variant="outline" onClick={handleReopen} disabled={reopenJob.isPending} className="w-full">
              {reopenJob.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
              Reopen Job
            </Button>
          )}

          <Button variant="outline" className="w-full" onClick={() => setLocation(`/jobs/${jobId}/edit`)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit Job
          </Button>
          
          <div className="bg-muted rounded-md p-3 text-center border">
            <div className="text-2xl font-bold">{job.candidateCount}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Total Candidates</div>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className={`grid w-full max-w-3xl ${job.status !== 'draft' ? 'grid-cols-5' : 'grid-cols-4'}`}>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="candidates">Candidates ({job.candidateCount})</TabsTrigger>
          <TabsTrigger value="distribution">Distribution</TabsTrigger>
          {job.status !== 'draft' && (
            <TabsTrigger value="pool-analysis">Pool Analysis</TabsTrigger>
          )}
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>
        
        <TabsContent value="overview" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Job Description</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="prose prose-sm max-w-none dark:prose-invert">
                {job.description.split('\n').map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="candidates" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Ranked Candidates</CardTitle>
              <CardDescription>Candidates matched to this job's skills and requirements.</CardDescription>
            </CardHeader>
            <CardContent>
              {isCandLoading ? (
                <div className="space-y-4">
                  {[1,2,3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : candidates?.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground border border-dashed rounded-lg">
                  No candidates have applied yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {candidates?.map((ranked) => (
                    <div key={ranked.candidate.id} className="flex items-center justify-between p-4 border rounded-lg hover:border-primary/50 transition-colors">
                      <div className="flex items-center gap-4">
                        <Avatar className="h-10 w-10 border">
                          <AvatarImage src={ranked.candidate.avatarUrl || ""} />
                          <AvatarFallback>{ranked.candidate.name.substring(0, 2)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <Link href={`/candidates/${ranked.candidate.id}`} className="font-semibold hover:text-primary hover:underline">
                            {ranked.candidate.name}
                          </Link>
                          <div className="text-sm text-muted-foreground">
                            {ranked.candidate.currentTitle} {ranked.candidate.currentCompany ? `at ${ranked.candidate.currentCompany}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-center">
                          <div className="text-xs text-muted-foreground uppercase mb-1 font-medium">Stage</div>
                          <Badge variant="outline">{ranked.stage}</Badge>
                        </div>
                        <div className="text-center w-20">
                          <div className="text-xs text-muted-foreground uppercase mb-1 font-medium">Match</div>
                          <div className={`font-bold text-lg ${
                            ranked.score >= 80 ? 'text-emerald-600' : 
                            ranked.score >= 60 ? 'text-amber-600' : 'text-muted-foreground'
                          }`}>
                            {ranked.score}%
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="distribution" className="mt-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardTitle>Job Boards & Platforms</CardTitle>
                  <CardDescription>Status of this job across connected platforms.</CardDescription>
                </div>
                {job.status === 'published' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openAddMorePicker}
                    disabled={publishJob.isPending}
                    data-testid="open-add-more-picker"
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Post to more boards
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isDistLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : job.status === 'draft' ? (
                <div className="text-center py-10 text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                  <Share2 className="mx-auto h-8 w-8 mb-2 opacity-50" />
                  <p>Publish this job to distribute it to job boards.</p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {distributions?.map((dist) => (
                    <div key={dist.platform} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center font-bold">
                          {dist.platform.substring(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold capitalize">{dist.platform.replace('_', ' ')}</div>
                          <div className="text-xs text-muted-foreground">
                            {dist.status === 'posted' && dist.postedAt 
                              ? `Posted ${new Date(dist.postedAt).toLocaleDateString()}` 
                              : dist.status}
                          </div>
                        </div>
                      </div>
                      <div>
                        {dist.status === 'posted' ? (
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                            {dist.externalUrl && (
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.open(dist.externalUrl!, '_blank')}>
                                <ExternalLink className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        ) : dist.status === 'pending' ? (
                          <div className="flex items-center gap-2 text-amber-500">
                            <Loader2 className="h-5 w-5 animate-spin" />
                          </div>
                        ) : (
                          <XCircle className="h-5 w-5 text-destructive" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        {job.status !== 'draft' && (
          <TabsContent value="pool-analysis" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Pool Analysis</CardTitle>
                <CardDescription>
                  Scan your entire candidate database and rank them by fit for this job.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PoolAnalysis jobId={jobId} />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="activity" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Job Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-10 text-muted-foreground">
                Activity feed coming soon...
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <PublishPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        alreadyPostedPlatforms={(distributions ?? []).map((d) => d.platform)}
        isSubmitting={publishJob.isPending}
        mode={pickerMode}
        onConfirm={handlePickerConfirm}
      />
    </div>
  );
}

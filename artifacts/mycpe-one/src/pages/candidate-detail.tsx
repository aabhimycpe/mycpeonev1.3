import { useState } from "react";
import { useParams, Link } from "wouter";
import { 
  useGetCandidate, 
  useListCandidateNotes,
  useListCandidateCalls,
  useListCandidateAssessmentAttempts,
  getListCandidateAssessmentAttemptsQueryKey,
  getCandidateResume,
  type AssessmentAttemptReview,
} from "@workspace/api-client-react";
import { 
  Briefcase, 
  MapPin, 
  Mail, 
  Phone, 
  FileText, 
  GraduationCap, 
  Award,
  Video,
  ArrowRight,
  Download,
  Loader2,
  ClipboardList,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";

interface CandidateBase {
  primaryResumeFile?: {
    uploadStatus: "pending" | "uploaded" | "failed";
    originalName: string;
  } | null;
  resumeFileName?: string | null;
}

function DownloadResumeButton({
  candidateId,
  candidate,
}: {
  candidateId: number;
  candidate: CandidateBase;
}) {
  const [loading, setLoading] = useState(false);

  const hasUploadedFile = candidate.primaryResumeFile?.uploadStatus === "uploaded";
  const hasFileName = !!candidate.resumeFileName;

  if (!hasUploadedFile && !hasFileName) return null;

  async function handleDownload() {
    if (!hasUploadedFile) return;
    setLoading(true);
    try {
      const result = await getCandidateResume(candidateId);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch {
      // silently fail — signed URL unavailable
    } finally {
      setLoading(false);
    }
  }

  if (hasUploadedFile) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-primary"
        onClick={handleDownload}
        disabled={loading}
        data-testid="download-resume-btn"
      >
        {loading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Download className="mr-2 h-4 w-4" />
        )}
        Download Resume
      </Button>
    );
  }

  return (
    <span className="flex items-center text-xs text-muted-foreground gap-1">
      <FileText className="h-3.5 w-3.5" />
      {candidate.resumeFileName}
    </span>
  );
}

function AssessmentReviewCard({ attempt }: { attempt: AssessmentAttemptReview }) {
  const completed = attempt.status === "completed";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-start justify-between gap-3 text-lg">
          <span className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            {attempt.assessmentName}
          </span>
          {completed ? (
            <Badge
              variant="outline"
              className={
                attempt.qualified
                  ? "border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-amber-200 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
              }
            >
              {attempt.qualified ? (
                <CheckCircle2 className="h-3 w-3 mr-1" />
              ) : (
                <XCircle className="h-3 w-3 mr-1" />
              )}
              {attempt.qualified ? "Qualified" : "Below pass mark"}
            </Badge>
          ) : (
            <Badge variant="outline">In progress</Badge>
          )}
        </CardTitle>
        {attempt.jobTitle && (
          <CardDescription>For {attempt.jobTitle}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {attempt.aiSummary && (
          <div className="rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              AI summary
            </h4>
            {attempt.aiSummary}
          </div>
        )}

        {attempt.quizEnabled && attempt.quizScore != null && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Quiz · {attempt.quizScore}%{" "}
                <span className="font-normal normal-case">
                  (pass {attempt.passScore}%)
                </span>
              </h4>
            </div>
            <div className="space-y-3">
              {attempt.breakdown.map((q, i) => (
                <div key={i} className="rounded-lg border p-3 text-sm">
                  <div className="flex items-start gap-2">
                    {q.correct ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-2 min-w-0">
                      <p className="font-medium">{q.question}</p>
                      <div className="space-y-1">
                        {q.options.map((opt, oi) => {
                          const isCorrect = oi === q.correctIndex;
                          const isSelected = oi === q.selectedIndex;
                          return (
                            <div
                              key={oi}
                              className={`text-xs px-2 py-1 rounded ${
                                isCorrect
                                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : isSelected
                                    ? "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {opt}
                              {isCorrect && " ✓"}
                              {isSelected && !isCorrect && " (their answer)"}
                            </div>
                          );
                        })}
                        {q.selectedIndex == null && (
                          <div className="text-xs text-muted-foreground italic">
                            No answer
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {attempt.videoResponses.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
              <Video className="mr-2 h-4 w-4" /> Video answers
            </h4>
            <div className="space-y-4">
              {attempt.videoResponses.map((vr) => (
                <div key={vr.questionIndex} className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">{vr.question}</p>
                    {typeof vr.aiScore === "number" && (
                      <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                        AI {vr.aiScore}/5
                      </span>
                    )}
                  </div>
                  {vr.url ? (
                    <video
                      src={vr.url}
                      controls
                      className="w-full rounded-lg border bg-black aspect-video"
                    />
                  ) : (
                    <div className="text-xs text-muted-foreground italic">
                      {vr.uploaded
                        ? "Video unavailable."
                        : "No response recorded."}
                    </div>
                  )}
                  {vr.aiComment && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">AI review:</span>{" "}
                      {vr.aiComment}
                    </p>
                  )}
                  {vr.transcript && (
                    <details className="text-xs text-muted-foreground">
                      <summary className="cursor-pointer select-none font-medium text-foreground">
                        Transcript
                      </summary>
                      <p className="mt-1 whitespace-pre-wrap">{vr.transcript}</p>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function CandidateDetail() {
  const { id } = useParams<{ id: string }>();
  const candId = parseInt(id || "0", 10);

  const { data: detail, isLoading } = useGetCandidate(candId, {
    query: { enabled: !!candId }
  });

  const { data: notes } = useListCandidateNotes(candId, {
    query: { enabled: !!candId }
  });

  const { data: calls } = useListCandidateCalls(candId, {
    query: { enabled: !!candId }
  });

  const { data: attempts } = useListCandidateAssessmentAttempts(candId, {
    query: {
      queryKey: getListCandidateAssessmentAttemptsQueryKey(candId),
      enabled: !!candId,
    },
  });

  if (isLoading) {
    return <div className="space-y-6">
      <Skeleton className="h-48 w-full" />
      <div className="grid grid-cols-3 gap-6">
        <Skeleton className="col-span-2 h-96 w-full" />
        <Skeleton className="col-span-1 h-96 w-full" />
      </div>
    </div>;
  }

  if (!detail) return <div>Candidate not found</div>;

  const { candidate, parsedResume, applications } = detail;

  return (
    <div className="space-y-6">
      {/* Header Profile */}
      <div className="bg-card border rounded-lg p-6 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-16 bg-gradient-to-r from-primary/10 to-transparent"></div>
        <div className="relative z-10 flex flex-col md:flex-row gap-6 items-start">
          <Avatar className="h-24 w-24 border-4 border-card shadow-sm">
            <AvatarImage src={candidate.avatarUrl || ""} />
            <AvatarFallback className="text-3xl font-bold bg-primary/10 text-primary">
              {candidate.name.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          
          <div className="flex-1">
            <div className="flex justify-between items-start w-full">
              <div>
                <h1 className="text-3xl font-bold">{candidate.name}</h1>
                <p className="text-lg text-muted-foreground mt-1">
                  {candidate.currentTitle} {candidate.currentCompany ? `at ${candidate.currentCompany}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm">
                  <Mail className="mr-2 h-4 w-4" /> Message
                </Button>
                <Button size="sm">
                  <Video className="mr-2 h-4 w-4" /> Schedule Call
                </Button>
              </div>
            </div>
            
            <div className="flex flex-wrap gap-6 mt-4 text-sm">
              <span className="flex items-center text-muted-foreground"><Mail className="h-4 w-4 mr-2" /> {candidate.email}</span>
              <span className="flex items-center text-muted-foreground"><Phone className="h-4 w-4 mr-2" /> {candidate.phone}</span>
              <span className="flex items-center text-muted-foreground"><MapPin className="h-4 w-4 mr-2" /> {candidate.location || 'Unknown'}</span>
              <span className="flex items-center text-muted-foreground">
                <Badge variant="secondary" className="font-normal capitalize">{candidate.source.replace('_', ' ')}</Badge>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="resume" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="resume">Resume Parsing</TabsTrigger>
              <TabsTrigger value="assessments">
                Assessments ({attempts?.length || 0})
              </TabsTrigger>
              <TabsTrigger value="notes">Notes ({notes?.length || 0})</TabsTrigger>
              <TabsTrigger value="calls">Interviews ({calls?.length || 0})</TabsTrigger>
            </TabsList>
            
            <TabsContent value="resume" className="mt-4 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex justify-between items-center text-lg">
                    <span>Parsed Profile</span>
                    <DownloadResumeButton candidateId={candId} candidate={candidate} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-8">
                  {/* Skills */}
                  <div>
                    <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center">
                      <Award className="mr-2 h-4 w-4" /> Top Skills ({parsedResume.yearsOfExperience} Yrs Exp)
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {parsedResume.skills.map((skill, i) => (
                        <Badge key={i} variant="outline" className="bg-primary/5 border-primary/20 text-primary">{skill}</Badge>
                      ))}
                    </div>
                  </div>

                  {/* Work History */}
                  <div>
                    <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4 flex items-center">
                      <Briefcase className="mr-2 h-4 w-4" /> Experience
                    </h4>
                    <div className="space-y-6 border-l-2 border-muted ml-3 pl-6 relative">
                      {parsedResume.workHistory.map((work, i) => (
                        <div key={i} className="relative">
                          <div className="absolute w-3 h-3 bg-card border-2 border-primary rounded-full -left-[31px] top-1.5"></div>
                          <h5 className="font-semibold">{work.title}</h5>
                          <div className="text-sm text-muted-foreground mb-1">{work.company}</div>
                          <div className="text-xs font-mono text-muted-foreground bg-muted/50 inline-block px-2 py-0.5 rounded">
                            {work.startYear} - {work.endYear || 'Present'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Education */}
                  <div>
                    <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4 flex items-center">
                      <GraduationCap className="mr-2 h-4 w-4" /> Education
                    </h4>
                    <div className="space-y-4">
                      {parsedResume.education.map((edu, i) => (
                        <div key={i} className="bg-muted/30 p-3 rounded-lg border">
                          <h5 className="font-semibold text-sm">{edu.degree}</h5>
                          <div className="text-sm text-muted-foreground flex justify-between mt-1">
                            <span>{edu.institution}</span>
                            <span>{edu.year}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="assessments" className="mt-4 space-y-6">
              {!attempts || attempts.length === 0 ? (
                <Card>
                  <CardContent className="text-center py-10 text-muted-foreground">
                    No assessments have been taken yet.
                  </CardContent>
                </Card>
              ) : (
                attempts.map((attempt) => (
                  <AssessmentReviewCard key={attempt.id} attempt={attempt} />
                ))
              )}
            </TabsContent>

            <TabsContent value="notes" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle>Team Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-10 text-muted-foreground">
                    Notes feature coming soon...
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="calls" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle>Call Transcripts & AI Summaries</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-10 text-muted-foreground">
                    Call logging coming soon...
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Sidebar - Applications */}
        <div className="space-y-6">
          <h3 className="text-lg font-semibold px-1">Applications</h3>
          {applications.length === 0 ? (
            <div className="text-sm text-muted-foreground p-4 bg-muted/30 rounded-lg border border-dashed text-center">
              Not currently applied to any jobs.
            </div>
          ) : (
            applications.map((app) => (
              <Card key={app.application.id} className="border-primary/20 shadow-sm overflow-hidden">
                <div className="h-1 bg-primary w-full"></div>
                <CardContent className="p-4 space-y-4">
                  <div>
                    <Link href={`/jobs/${app.job.id}`} className="font-semibold hover:text-primary transition-colors flex items-center group">
                      {app.job.title}
                      <ArrowRight className="h-3 w-3 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </Link>
                    <div className="text-xs text-muted-foreground mt-0.5">{app.job.department}</div>
                  </div>
                  
                  <div className="flex items-center justify-between pt-2 border-t">
                    <div>
                      <div className="text-[10px] uppercase font-semibold text-muted-foreground mb-1">Stage</div>
                      <Badge className="capitalize">{app.application.stage}</Badge>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-semibold text-muted-foreground mb-1">Match Score</div>
                      <div className={`font-bold text-lg ${
                        app.application.score >= 80 ? 'text-emerald-600' : 
                        app.application.score >= 60 ? 'text-amber-600' : 'text-muted-foreground'
                      }`}>
                        {app.application.score}%
                      </div>
                    </div>
                  </div>
                  
                  <div className="text-[10px] text-muted-foreground text-center">
                    Applied {formatDistanceToNow(new Date(app.application.appliedAt), { addSuffix: true })}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

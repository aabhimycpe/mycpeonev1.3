import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { useGetCandidate } from "@workspace/api-client-react";
import {
  Briefcase,
  MapPin,
  Mail,
  Phone,
  Award,
  GraduationCap,
  ExternalLink,
  Sparkles,
} from "lucide-react";

type LlmScoreBreakdown = {
  skillsMatch: number;
  seniorityFit: number;
  domainExperience: number;
  overallFit: number;
};

type Props = {
  candidateId: number | null;
  matchScore?: number;
  llmScore?: number | null;
  llmReasoning?: string | null;
  llmBreakdown?: LlmScoreBreakdown | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function scoreColor(score: number) {
  if (score >= 70) return "text-emerald-600 bg-emerald-50 border-emerald-200";
  if (score >= 55) return "text-emerald-600 bg-emerald-50 border-emerald-200";
  if (score >= 40) return "text-amber-600 bg-amber-50 border-amber-200";
  return "text-muted-foreground bg-muted border-border";
}

function BreakdownBar({ label, value }: { label: string; value: number }) {
  const color =
    value >= 70
      ? "bg-emerald-500"
      : value >= 45
        ? "bg-amber-500"
        : "bg-rose-400";
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-muted-foreground w-32 shrink-0">{label}</span>
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${color}`}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="text-xs font-mono font-medium w-8 text-right">{value}</span>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col h-full">
      <div className="p-6 space-y-4 border-b">
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>
        <div className="flex gap-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
      <div className="flex-1 p-6 space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <div className="flex flex-wrap gap-2">
            {Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-6 w-20 rounded-full" />)}
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-24" />
          {Array(3).fill(0).map((_, i) => (
            <div key={i} className="space-y-1 ml-8">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CandidateQuickViewSheet({
  candidateId,
  matchScore,
  llmScore,
  llmReasoning,
  llmBreakdown,
  open,
  onOpenChange,
}: Props) {
  const { data: detail, isLoading } = useGetCandidate(candidateId ?? 0, {
    query: { enabled: !!candidateId },
  });

  const displayScore = llmScore ?? matchScore;
  const hasLlmData = llmScore != null && llmBreakdown != null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[520px] max-w-full p-0 flex flex-col">
        {isLoading || !detail ? (
          <LoadingSkeleton />
        ) : (
          <>
            <div className="flex-1 overflow-y-auto">
              {/* Profile Header */}
              <SheetHeader className="p-6 border-b bg-gradient-to-r from-primary/5 to-transparent">
                <div className="flex items-start gap-4">
                  <Avatar className="h-16 w-16 border-2 border-card shadow-sm shrink-0">
                    <AvatarImage src={detail.candidate.avatarUrl || ""} />
                    <AvatarFallback className="text-xl font-bold bg-primary/10 text-primary">
                      {detail.candidate.name.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <SheetTitle className="text-xl leading-tight">
                        {detail.candidate.name}
                      </SheetTitle>
                      {displayScore !== undefined && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasLlmData && (
                            <Sparkles className="h-3.5 w-3.5 text-primary/60" />
                          )}
                          <Badge
                            variant="outline"
                            className={`text-sm font-bold ${scoreColor(displayScore)}`}
                          >
                            {displayScore}% match
                          </Badge>
                        </div>
                      )}
                    </div>
                    <SheetDescription className="text-sm mt-0.5">
                      {[
                        detail.candidate.currentTitle,
                        detail.candidate.currentCompany ? `at ${detail.candidate.currentCompany}` : null,
                      ]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </SheetDescription>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-3 text-xs text-muted-foreground">
                  {detail.candidate.email && (
                    <span className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      {detail.candidate.email}
                    </span>
                  )}
                  {detail.candidate.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      {detail.candidate.phone}
                    </span>
                  )}
                  {detail.candidate.location && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {detail.candidate.location}
                    </span>
                  )}
                  <Badge variant="secondary" className="font-normal capitalize text-xs h-5">
                    {detail.candidate.source.replace("_", " ")}
                  </Badge>
                </div>
              </SheetHeader>

              {/* Body */}
              <div className="p-6 space-y-8">

                {/* AI Analysis */}
                {hasLlmData && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary/70" />
                      AI Match Analysis
                    </h3>
                    <div className="bg-muted/30 border rounded-lg p-4 space-y-4">
                      {llmReasoning && (
                        <p className="text-sm text-foreground/80 leading-relaxed">
                          {llmReasoning}
                        </p>
                      )}
                      <div className="space-y-2.5 pt-1">
                        <BreakdownBar label="Skills Match" value={llmBreakdown!.skillsMatch} />
                        <BreakdownBar label="Seniority Fit" value={llmBreakdown!.seniorityFit} />
                        <BreakdownBar label="Domain Experience" value={llmBreakdown!.domainExperience} />
                        <BreakdownBar label="Overall Fit" value={llmBreakdown!.overallFit} />
                      </div>
                    </div>
                  </section>
                )}

                {/* Skills */}
                {detail.parsedResume.skills.length > 0 && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                      <Award className="h-4 w-4" />
                      Skills
                      {(detail.parsedResume.yearsOfExperience ?? 0) > 0 && (
                        <span className="font-normal normal-case">
                          · {detail.parsedResume.yearsOfExperience} yrs exp
                        </span>
                      )}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {detail.parsedResume.skills.map((skill, i) => (
                        <Badge
                          key={i}
                          variant="outline"
                          className="bg-primary/5 border-primary/20 text-primary text-xs"
                        >
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </section>
                )}

                {/* Work History */}
                {detail.parsedResume.workHistory.length > 0 && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                      <Briefcase className="h-4 w-4" />
                      Experience
                    </h3>
                    <div className="border-l-2 border-muted ml-3 pl-6 relative space-y-5">
                      {detail.parsedResume.workHistory.map((work, i) => (
                        <div key={i} className="relative">
                          <div className="absolute w-2.5 h-2.5 bg-card border-2 border-primary rounded-full -left-[29px] top-1.5" />
                          <p className="font-semibold text-sm leading-tight">{work.title}</p>
                          <p className="text-sm text-muted-foreground mt-0.5">{work.company}</p>
                          <p className="text-xs font-mono text-muted-foreground bg-muted/50 inline-block px-2 py-0.5 rounded mt-1">
                            {work.startYear} – {work.endYear || "Present"}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Education */}
                {detail.parsedResume.education.length > 0 && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                      <GraduationCap className="h-4 w-4" />
                      Education
                    </h3>
                    <div className="space-y-3">
                      {detail.parsedResume.education.map((edu, i) => (
                        <div key={i} className="bg-muted/30 p-3 rounded-lg border">
                          <p className="font-semibold text-sm">{edu.degree}</p>
                          <div className="text-xs text-muted-foreground flex justify-between mt-1">
                            <span>{edu.institution}</span>
                            <span>{edu.year}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* Footer */}
            <SheetFooter className="p-4 border-t bg-muted/20 flex-row gap-2 justify-between shrink-0">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button asChild size="sm" className="gap-1.5" onClick={() => onOpenChange(false)}>
                <Link href={`/candidates/${candidateId}`}>
                  View Full Profile
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

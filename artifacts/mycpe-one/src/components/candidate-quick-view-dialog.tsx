import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Link } from "wouter";
import {
  useGetCandidate,
  useListCandidateNotes,
  useListCandidateCalls,
} from "@workspace/api-client-react";
import {
  Briefcase,
  MapPin,
  Mail,
  Phone,
  Award,
  GraduationCap,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";

type CtxShape = {
  open: (id: number) => void;
};

const CandidateQuickViewCtx = createContext<CtxShape | null>(null);

export function useCandidateQuickView(): CtxShape {
  const ctx = useContext(CandidateQuickViewCtx);
  if (!ctx) {
    return { open: () => {} };
  }
  return ctx;
}

export function CandidateQuickViewProvider({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<number | null>(null);

  const open = useCallback((id: number) => setOpenId(id), []);

  return (
    <CandidateQuickViewCtx.Provider value={{ open }}>
      {children}
      <CandidateQuickViewDialog
        candidateId={openId}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
      />
    </CandidateQuickViewCtx.Provider>
  );
}

function CandidateQuickViewDialog({
  candidateId,
  onOpenChange,
}: {
  candidateId: number | null;
  onOpenChange: (open: boolean) => void;
}) {
  const enabled = !!candidateId;
  const { data: detail, isLoading, isError } = useGetCandidate(candidateId ?? 0, {
    query: { enabled },
  });
  const { data: notes } = useListCandidateNotes(candidateId ?? 0, {
    query: { enabled },
  });
  const { data: calls } = useListCandidateCalls(candidateId ?? 0, {
    query: { enabled },
  });

  return (
    <Dialog open={enabled} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl max-h-[85vh] overflow-y-auto p-0 gap-0"
        data-testid="candidate-quick-view-dialog"
      >
        {isLoading && (
          <div className="p-6 space-y-4">
            <DialogHeader>
              <DialogTitle className="sr-only">Loading candidate</DialogTitle>
            </DialogHeader>
            <div className="flex items-start gap-4">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {isError && !isLoading && (
          <div className="p-6">
            <DialogHeader>
              <DialogTitle>Couldn't load candidate</DialogTitle>
            </DialogHeader>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>Something went wrong fetching this profile. Please try again.</span>
            </div>
          </div>
        )}

        {detail && !isLoading && !isError && (
          <>
            <div className="relative px-6 pt-6 pb-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
              <DialogHeader>
                <DialogTitle className="sr-only">{detail.candidate.name}</DialogTitle>
              </DialogHeader>
              <div className="flex items-start gap-4 pr-10">
                <Avatar className="h-16 w-16 border-2 border-card shadow-sm">
                  <AvatarImage src={detail.candidate.avatarUrl || ""} />
                  <AvatarFallback className="text-lg font-bold bg-primary/10 text-primary">
                    {detail.candidate.name.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <h2 className="text-xl font-semibold truncate">{detail.candidate.name}</h2>
                  <p className="text-sm text-muted-foreground mt-0.5 truncate">
                    {detail.candidate.currentTitle ?? "—"}
                    {detail.candidate.currentCompany ? ` at ${detail.candidate.currentCompany}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                    {detail.candidate.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3" /> {detail.candidate.email}
                      </span>
                    )}
                    {detail.candidate.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {detail.candidate.phone}
                      </span>
                    )}
                    {detail.candidate.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {detail.candidate.location}
                      </span>
                    )}
                    {(detail.parsedResume.yearsOfExperience ?? 0) > 0 && (
                      <span>{detail.parsedResume.yearsOfExperience} yrs exp</span>
                    )}
                  </div>
                  <div className="mt-3">
                    <Link
                      href={`/candidates/${detail.candidate.id}`}
                      onClick={() => onOpenChange(false)}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      data-testid="quick-view-open-full"
                    >
                      Open full profile
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-5 space-y-6">
              {detail.parsedResume.skills.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center">
                    <Award className="mr-2 h-3.5 w-3.5" /> Top skills
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.parsedResume.skills.slice(0, 24).map((skill, i) => (
                      <Badge
                        key={i}
                        variant="outline"
                        className="bg-primary/5 border-primary/20 text-primary"
                      >
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </section>
              )}

              {detail.parsedResume.workHistory.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center">
                    <Briefcase className="mr-2 h-3.5 w-3.5" /> Experience
                  </h3>
                  <div className="space-y-4 border-l-2 border-muted ml-2 pl-5 relative">
                    {detail.parsedResume.workHistory.slice(0, 6).map((work, i) => (
                      <div key={i} className="relative">
                        <div className="absolute w-2.5 h-2.5 bg-card border-2 border-primary rounded-full -left-[26px] top-1.5" />
                        <h4 className="font-semibold text-sm">{work.title}</h4>
                        <div className="text-xs text-muted-foreground">{work.company}</div>
                        <div className="text-[11px] font-mono text-muted-foreground bg-muted/50 inline-block px-1.5 py-0.5 rounded mt-0.5">
                          {work.startYear} – {work.endYear || "Present"}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {detail.parsedResume.education.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center">
                    <GraduationCap className="mr-2 h-3.5 w-3.5" /> Education
                  </h3>
                  <div className="space-y-2">
                    {detail.parsedResume.education.slice(0, 4).map((edu, i) => (
                      <div key={i} className="bg-muted/30 p-2.5 rounded-md border text-sm">
                        <div className="font-medium">{edu.degree}</div>
                        <div className="text-xs text-muted-foreground flex justify-between mt-0.5">
                          <span>{edu.institution}</span>
                          <span>{edu.year}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Applications
                </h3>
                {detail.applications.length === 0 ? (
                  <div className="text-xs text-muted-foreground p-3 bg-muted/30 rounded-md border border-dashed text-center">
                    Not currently applied to any jobs.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detail.applications.map((app) => (
                      <div
                        key={app.application.id}
                        className="rounded-md border p-2.5 bg-card"
                      >
                        <div className="font-medium text-sm truncate">{app.job.title}</div>
                        {app.job.department && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {app.job.department}
                          </div>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <Badge variant="secondary" className="capitalize text-[10px]">
                            {app.application.stage}
                          </Badge>
                          <span
                            className={`text-xs font-semibold ${
                              app.application.score >= 80
                                ? "text-emerald-600"
                                : app.application.score >= 60
                                ? "text-amber-600"
                                : "text-muted-foreground"
                            }`}
                          >
                            {app.application.score}%
                          </span>
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-1">
                          Applied {formatDistanceToNow(new Date(app.application.appliedAt), { addSuffix: true })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {(notes?.length || calls?.length) ? (
                <section className="text-xs text-muted-foreground flex gap-4">
                  <span>{notes?.length ?? 0} note{(notes?.length ?? 0) === 1 ? "" : "s"}</span>
                  <span>{calls?.length ?? 0} interview{(calls?.length ?? 0) === 1 ? "" : "s"}</span>
                </section>
              ) : null}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

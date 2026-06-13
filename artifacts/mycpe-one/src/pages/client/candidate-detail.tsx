import { useState } from "react";
import { Link, useParams, useLocation } from "wouter";
import {
  useGetClientMarketplaceListing,
  useListClientShortlist,
  useAddToClientShortlist,
  useRemoveFromClientShortlist,
  useCreateClientInterviewRequest,
  getListClientShortlistQueryKey,
  getListClientInterviewRequestsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Lock,
  Star,
  Mail,
  Phone,
  MapPin,
  Globe,
  Clock,
  Briefcase,
  CalendarClock,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export default function ClientCandidateDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: listing, isLoading, error } = useGetClientMarketplaceListing(id);
  const shortlistQuery = useListClientShortlist();
  const [interviewOpen, setInterviewOpen] = useState(false);

  const shortlistedIds = new Set(
    (shortlistQuery.data?.items ?? []).map((i) => i.listingId),
  );
  const shortlisted = shortlistedIds.has(id);

  const invalidateShortlist = () =>
    queryClient.invalidateQueries({
      queryKey: getListClientShortlistQueryKey(),
    });

  const add = useAddToClientShortlist({
    mutation: {
      onSuccess: () => {
        invalidateShortlist();
        toast({ title: "Added to shortlist" });
      },
      onError: () =>
        toast({ title: "Could not add to shortlist", variant: "destructive" }),
    },
  });
  const remove = useRemoveFromClientShortlist({
    mutation: {
      onSuccess: () => {
        invalidateShortlist();
        toast({ title: "Removed from shortlist" });
      },
      onError: () =>
        toast({ title: "Could not remove", variant: "destructive" }),
    },
  });

  const toggleShortlist = () => {
    if (shortlisted) remove.mutate({ listingId: id });
    else add.mutate({ data: { listingId: id } });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="font-medium">Listing not found</p>
          <Button asChild variant="outline">
            <Link href="/marketplace">Back to talent</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const full = listing.full;
  const subscribed = !listing.locked && !!full;

  return (
    <div className="space-y-6">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setLocation("/marketplace")}
        className="-ml-2"
      >
        <ArrowLeft className="mr-1.5 h-4 w-4" />
        Back to talent
      </Button>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-xl">
                    {listing.headline || listing.roleTitle || "Vetted professional"}
                  </CardTitle>
                  {full && (
                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                      {full.candidateName}
                    </p>
                  )}
                </div>
                {listing.locked && (
                  <Badge variant="outline" className="gap-1 text-amber-700">
                    <Lock className="h-3 w-3" />
                    Locked
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {listing.seniority && (
                  <Badge variant="secondary" className="capitalize">
                    {listing.seniority}
                  </Badge>
                )}
                {listing.yearsExperience > 0 && (
                  <Badge variant="secondary">
                    {listing.yearsExperience} yrs experience
                  </Badge>
                )}
                <Badge variant="outline" className="capitalize">
                  {listing.availability}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {full?.aiSummary && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {full.aiSummary}
                </p>
              )}

              {listing.skills.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-medium">Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {listing.skills.map((s) => (
                      <Badge key={s} variant="outline">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {full && full.workHistory.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-medium">Work history</p>
                  <div className="space-y-3">
                    {full.workHistory.map((w, i) => (
                      <div key={i} className="rounded-md border p-3 text-sm">
                        <p className="font-medium">
                          {w.title}
                          {w.company ? ` · ${w.company}` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {w.startYear}
                          {" – "}
                          {w.endYear ?? "Present"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {listing.locked && (
                <div className="rounded-md border border-amber-300/60 bg-amber-50/60 p-4 dark:bg-amber-500/10">
                  <p className="flex items-center gap-2 font-medium">
                    <Lock className="h-4 w-4 text-amber-600" />
                    Subscribe to unlock the full profile
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Full name, contact details, work history, and the ability to
                    request interviews are available to subscribed clients.
                  </p>
                  <Button asChild variant="outline" size="sm" className="mt-3">
                    <Link href="/account">View subscription</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profile facts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Fact icon={Briefcase} label="Industry" value={listing.industry} />
              <Fact
                icon={Globe}
                label="English"
                value={listing.englishProficiency}
              />
              <Fact icon={Clock} label="Time zone" value={listing.timeZone} />
              <Fact
                icon={Clock}
                label="Overlap"
                value={listing.workingHoursOverlap}
              />
              <Fact
                icon={Briefcase}
                label="Engagement"
                value={listing.engagementModel}
              />
              {listing.availableFrom && (
                <Fact
                  icon={CalendarClock}
                  label="Available from"
                  value={listing.availableFrom}
                />
              )}
            </CardContent>
          </Card>

          {full && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Fact icon={Mail} label="Email" value={full.candidateEmail} />
                <Fact icon={Phone} label="Phone" value={full.candidatePhone} />
                <Fact
                  icon={MapPin}
                  label="Location"
                  value={full.candidateLocation}
                />
              </CardContent>
            </Card>
          )}

          {subscribed && (
            <div className="space-y-2">
              <Button
                variant={shortlisted ? "default" : "outline"}
                className="w-full"
                onClick={toggleShortlist}
                disabled={add.isPending || remove.isPending}
              >
                <Star
                  className={`mr-2 h-4 w-4 ${shortlisted ? "fill-current" : ""}`}
                />
                {shortlisted ? "Shortlisted" : "Add to shortlist"}
              </Button>
              <Button className="w-full" onClick={() => setInterviewOpen(true)}>
                <CalendarClock className="mr-2 h-4 w-4" />
                Request interview
              </Button>
            </div>
          )}
        </div>
      </div>

      {interviewOpen && (
        <RequestInterviewDialog
          listingId={id}
          onClose={() => setInterviewOpen(false)}
        />
      )}
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <span className="text-xs text-muted-foreground">{label}: </span>
        <span className="break-words">{value}</span>
      </div>
    </div>
  );
}

function RequestInterviewDialog({
  listingId,
  onClose,
}: {
  listingId: number;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [proposedTimes, setProposedTimes] = useState("");

  const create = useCreateClientInterviewRequest({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: getListClientInterviewRequestsQueryKey(),
        });
        toast({
          title: "Interview requested",
          description: "Our team will reach out to schedule.",
        });
        onClose();
      },
      onError: (e) =>
        toast({
          title: "Could not request interview",
          description:
            e instanceof Error
              ? e.message.replace(/^HTTP \d+ [^:]+: ?/, "")
              : undefined,
          variant: "destructive",
        }),
    },
  });

  const submit = () => {
    const times = proposedTimes
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    create.mutate({
      data: {
        listingId,
        ...(note.trim() && { note: note.trim() }),
        ...(times.length > 0 && { proposedTimes: times }),
      },
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request an interview</DialogTitle>
          <DialogDescription>
            Tell us what you're looking for and propose a few times. Our team
            coordinates the rest.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Note (optional)</Label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Role context, must-have skills, team details…"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              Proposed times (optional, one per line)
            </Label>
            <Textarea
              value={proposedTimes}
              onChange={(e) => setProposedTimes(e.target.value)}
              rows={3}
              placeholder={"Tue Jun 9, 10:00 AM ET\nWed Jun 10, 2:00 PM ET"}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

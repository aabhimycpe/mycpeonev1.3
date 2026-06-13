import { useState } from "react";
import {
  useListClients,
  useGetClientCompany,
  useUpdateClientSubscription,
  useListStaffInterviewRequests,
  useUpdateStaffInterviewRequest,
  getListClientsQueryKey,
  getGetClientCompanyQueryKey,
  getListStaffInterviewRequestsQueryKey,
  type ClientCompanySummary,
  type StaffInterviewRequest,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Building2,
  Users,
  Star,
  CalendarClock,
  CheckCircle2,
  Lock,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function ClientsPage() {
  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Building2 className="h-6 w-6 text-primary" />
          Clients
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage client companies, grant subscriptions, and respond to interview
          requests.
        </p>
      </div>

      <Tabs defaultValue="companies">
        <TabsList>
          <TabsTrigger value="companies">Companies</TabsTrigger>
          <TabsTrigger value="interviews">Interview requests</TabsTrigger>
        </TabsList>
        <TabsContent value="companies" className="pt-4">
          <CompaniesTab />
        </TabsContent>
        <TabsContent value="interviews" className="pt-4">
          <InterviewsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CompaniesTab() {
  const { data, isLoading } = useListClients();
  const [selected, setSelected] = useState<ClientCompanySummary | null>(null);
  const companies = data?.companies ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
          <Building2 className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">No client companies yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Client companies appear here after they self-register through the
            client portal.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {companies.map((c) => (
          <Card key={c.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{c.name}</span>
                  {c.subscriptionActive ? (
                    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Subscribed
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-amber-700">
                      <Lock className="h-3.5 w-3.5" />
                      Free
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {c.userCount} user(s)
                  </span>
                  <span className="flex items-center gap-1">
                    <Star className="h-3 w-3" />
                    {c.shortlistCount} shortlisted
                  </span>
                  <span className="flex items-center gap-1">
                    <CalendarClock className="h-3 w-3" />
                    {c.interviewRequestCount} interview(s)
                  </span>
                  {c.subscriptionExpiresAt && (
                    <span>
                      Expires {formatDate(c.subscriptionExpiresAt)}
                    </span>
                  )}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelected(c)}>
                Manage
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {selected && (
        <ManageCompanyDialog
          company={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function ManageCompanyDialog({
  company,
  onClose,
}: {
  company: ClientCompanySummary;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const detail = useGetClientCompany(company.id);

  const [tier, setTier] = useState<"free" | "subscribed">(
    company.subscriptionTier,
  );
  const [expiresAt, setExpiresAt] = useState(
    company.subscriptionExpiresAt
      ? company.subscriptionExpiresAt.slice(0, 10)
      : "",
  );

  const update = useUpdateClientSubscription({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        queryClient.invalidateQueries({
          queryKey: getGetClientCompanyQueryKey(company.id),
        });
        toast({ title: "Subscription updated" });
        onClose();
      },
      onError: (e) =>
        toast({
          title: "Update failed",
          description:
            e instanceof Error
              ? e.message.replace(/^HTTP \d+ [^:]+: ?/, "")
              : undefined,
          variant: "destructive",
        }),
    },
  });

  const save = () => {
    update.mutate({
      id: company.id,
      data: {
        tier,
        expiresAt:
          tier === "subscribed" && expiresAt
            ? new Date(expiresAt).toISOString()
            : null,
      },
    });
  };

  const users = detail.data?.users ?? [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{company.name}</DialogTitle>
          <DialogDescription>
            Grant or revoke this client's subscription and review their team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Subscription tier</Label>
            <Select
              value={tier}
              onValueChange={(v) => setTier(v as "free" | "subscribed")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="free">Free (teaser only)</SelectItem>
                <SelectItem value="subscribed">
                  Subscribed (full access)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {tier === "subscribed" && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Expiry date (optional)
              </Label>
              <Input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave blank for a subscription with no expiry.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-sm font-medium">Team</Label>
            {detail.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : users.length === 0 ? (
              <p className="text-sm text-muted-foreground">No users.</p>
            ) : (
              <div className="space-y-1.5">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <span>{u.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {u.email}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function statusTone(s: StaffInterviewRequest["status"]): string {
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

function InterviewsTab() {
  const { data, isLoading } = useListStaffInterviewRequests();
  const [selected, setSelected] = useState<StaffInterviewRequest | null>(null);
  const requests = data?.requests ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
          <CalendarClock className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">No interview requests</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Requests from subscribed clients appear here for scheduling.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {requests.map((r) => (
          <Card key={r.id}>
            <CardContent className="flex flex-wrap items-start justify-between gap-4 py-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.candidateName}</span>
                  <span className="text-sm text-muted-foreground">
                    {r.roleTitle}
                  </span>
                  <Badge
                    variant="outline"
                    className={`capitalize ${statusTone(r.status)}`}
                  >
                    {r.status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {r.clientCompanyName}
                  {r.requestedByName ? ` · ${r.requestedByName}` : ""}
                </p>
                {r.note && <p className="text-sm">{r.note}</p>}
                {r.proposedTimes.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Proposed: {r.proposedTimes.join(" · ")}
                  </p>
                )}
                {r.scheduledAt && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">Scheduled: </span>
                    {formatDate(r.scheduledAt)}
                  </p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelected(r)}>
                Manage
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {selected && (
        <ManageInterviewDialog
          request={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function ManageInterviewDialog({
  request,
  onClose,
}: {
  request: StaffInterviewRequest;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<StaffInterviewRequest["status"]>(
    request.status,
  );
  const [scheduledAt, setScheduledAt] = useState(
    request.scheduledAt ? request.scheduledAt.slice(0, 16) : "",
  );
  const [meetingLink, setMeetingLink] = useState(request.meetingLink ?? "");
  const [staffNotes, setStaffNotes] = useState(request.staffNotes ?? "");

  const update = useUpdateStaffInterviewRequest({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: getListStaffInterviewRequestsQueryKey(),
        });
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        toast({ title: "Interview request updated" });
        onClose();
      },
      onError: (e) =>
        toast({
          title: "Update failed",
          description:
            e instanceof Error
              ? e.message.replace(/^HTTP \d+ [^:]+: ?/, "")
              : undefined,
          variant: "destructive",
        }),
    },
  });

  const save = () => {
    update.mutate({
      id: request.id,
      data: {
        status,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        meetingLink: meetingLink.trim() || null,
        staffNotes: staffNotes.trim(),
      },
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {request.candidateName} — {request.roleTitle}
          </DialogTitle>
          <DialogDescription>
            Requested by {request.clientCompanyName}. Schedule or decline this
            interview.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Status</Label>
            <Select
              value={status}
              onValueChange={(v) =>
                setStatus(v as StaffInterviewRequest["status"])
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="requested">Requested</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="declined">Declined</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Scheduled time</Label>
            <Input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Meeting link</Label>
            <Input
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://teams.microsoft.com/…"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Staff notes (internal)</Label>
            <Textarea
              value={staffNotes}
              onChange={(e) => setStaffNotes(e.target.value)}
              rows={3}
            />
          </div>

          {request.proposedTimes.length > 0 && (
            <div className="rounded-md border bg-muted/40 p-3 text-xs">
              <p className="mb-1 font-medium">Client's proposed times</p>
              <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                {request.proposedTimes.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

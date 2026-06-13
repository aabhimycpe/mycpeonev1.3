import { useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Mail,
  MessageSquare,
  Users,
  User,
  UserCircle,
  X,
  Loader2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";

type Contact = {
  id: number;
  email: string;
  displayName: string | null;
  companyDomain: string | null;
  lastInteractionAt: string | null;
  interactionCount: number;
  emailCount: number;
  teamsCount: number;
};

async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json();
}
async function apiSend<T>(
  url: string,
  method: "POST" | "DELETE",
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json();
}

function initialsFor(c: Contact): string {
  return (c.displayName || c.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function ProfileCard({
  c,
  scope,
  onRemove,
  canRemove,
}: {
  c: Contact;
  scope: "mine" | "firm";
  onRemove: (c: Contact) => void;
  canRemove: boolean;
}) {
  return (
    <Card
      className="group relative overflow-hidden border-border/60 p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
      data-testid={`profile-card-${c.id}`}
    >
      {canRemove && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRemove(c);
          }}
          className="absolute right-2.5 top-2.5 z-10 rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
          aria-label="Remove from board"
          data-testid={`button-remove-${c.id}`}
        >
          <X className="h-4 w-4" />
        </button>
      )}
      <Link
        href={`/ai-communication/profiling/${c.id}?scope=${scope}`}
        className="block"
      >
        <div className="flex flex-col items-center text-center">
          <Avatar className="mb-4 h-16 w-16 ring-1 ring-border">
            <AvatarFallback className="bg-primary/10 text-lg font-medium text-primary">
              {initialsFor(c)}
            </AvatarFallback>
          </Avatar>
          <div className="max-w-full truncate font-semibold tracking-tight">
            {c.displayName || c.email}
          </div>
          <div className="max-w-full truncate text-xs text-muted-foreground">
            {c.email}
          </div>
          <div className="mt-4 flex items-center gap-4 border-t border-border/60 pt-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span className="font-medium text-foreground">{c.emailCount}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="font-medium text-foreground">{c.teamsCount}</span>
            </span>
          </div>
        </div>
      </Link>
    </Card>
  );
}

export default function AiCommunicationProfilingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isAdmin = user?.role === "business_admin" || user?.role === "superadmin";
  const [scope, setScope] = useState<"mine" | "firm">("mine");
  const [addOpen, setAddOpen] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [pendingRemove, setPendingRemove] = useState<Contact | null>(null);
  const addBoxRef = useRef<HTMLDivElement>(null);

  const profiledQ = useQuery({
    queryKey: ["ai-comm-profiled", scope],
    queryFn: () =>
      apiGet<{ contacts: Contact[] }>(
        `/api/ai-communication/profiled-contacts?scope=${scope}`,
      ),
  });

  const allContactsQ = useQuery({
    queryKey: ["ai-comm-contacts", scope],
    queryFn: () =>
      apiGet<{ contacts: Contact[] }>(
        `/api/ai-communication/contacts?scope=${scope}`,
      ),
    enabled: addOpen,
  });

  const profiled = profiledQ.data?.contacts ?? [];
  const profiledIds = useMemo(
    () => new Set(profiled.map((c) => c.id)),
    [profiled],
  );

  const addCandidates = useMemo(() => {
    const list = allContactsQ.data?.contacts ?? [];
    const q = addSearch.trim().toLowerCase();
    return list
      .filter((c) => !profiledIds.has(c.id))
      .filter(
        (c) =>
          !q ||
          c.email.toLowerCase().includes(q) ||
          (c.displayName ?? "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [allContactsQ.data, addSearch, profiledIds]);

  const addMut = useMutation({
    mutationFn: (contactId: number) =>
      apiSend("/api/ai-communication/profiled-contacts", "POST", { contactId }),
    onSuccess: () => {
      setAddSearch("");
      setAddOpen(false);
      qc.invalidateQueries({ queryKey: ["ai-comm-profiled"] });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Could not add",
        description: err.message,
      }),
  });

  const removeMut = useMutation({
    mutationFn: (contactId: number) =>
      apiSend(
        `/api/ai-communication/profiled-contacts/${contactId}`,
        "DELETE",
      ),
    onSuccess: () => {
      setPendingRemove(null);
      qc.invalidateQueries({ queryKey: ["ai-comm-profiled"] });
    },
    onError: (err: Error) =>
      toast({
        variant: "destructive",
        title: "Could not remove",
        description: err.message,
      }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Profiling board
        </h1>
        <p className="text-sm text-muted-foreground">
          A curated board of the people you want AI dossiers for.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div
            role="tablist"
            aria-label="Profile view"
            className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1"
          >
            <button
              role="tab"
              aria-selected={scope === "mine"}
              onClick={() => setScope("mine")}
              data-testid="button-scope-mine"
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                scope === "mine"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <User className="h-3.5 w-3.5" /> Mine
            </button>
            {isAdmin && (
              <button
                role="tab"
                aria-selected={scope === "firm"}
                onClick={() => setScope("firm")}
                data-testid="button-scope-firm"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  scope === "firm"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Firm
              </button>
            )}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {scope === "mine"
              ? "People you've added to your own board."
              : "Everyone in your company's profiles, combined (admin view)."}
          </p>
        </div>
        {scope === "mine" && (
          <Button
            size="sm"
            className="h-9"
            onClick={() => setAddOpen((v) => !v)}
            data-testid="button-add-profile"
          >
            <Plus className="h-4 w-4 mr-1" /> Add profile
          </Button>
        )}
      </div>

      {addOpen && scope === "mine" && (
        <Card className="p-3" ref={addBoxRef}>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              placeholder="Search synced contacts to add…"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              className="pl-8"
              data-testid="input-add-search"
            />
          </div>
          <div className="mt-2 max-h-72 overflow-y-auto">
            {allContactsQ.isLoading ? (
              <p className="text-xs text-muted-foreground p-2 flex items-center gap-2">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading contacts…
              </p>
            ) : addCandidates.length === 0 ? (
              <p className="text-xs text-muted-foreground p-2">
                {(allContactsQ.data?.contacts ?? []).length === 0
                  ? "No synced contacts yet. Use the Conversation page to sync first."
                  : "No matching contacts to add."}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {addCandidates.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => addMut.mutate(c.id)}
                      disabled={addMut.isPending}
                      className="w-full text-left rounded-md p-2 hover:bg-accent/40 transition-colors flex items-center gap-2 disabled:opacity-50"
                      data-testid={`add-candidate-${c.id}`}
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-[10px]">
                          {initialsFor(c)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {c.displayName || c.email}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {c.email}
                        </div>
                      </div>
                      <Plus className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {profiledQ.isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-5 h-44 animate-pulse bg-muted/30" />
          ))}
        </div>
      ) : profiled.length === 0 ? (
        <Card className="p-12 text-center">
          <UserCircle className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
          <h2 className="text-base font-medium">No profiles yet</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
            {scope === "firm"
              ? "No one on your firm has added profiles yet."
              : "Add the people you care about and we'll build an AI dossier for each from your synced conversations."}
          </p>
          {scope === "mine" && (
            <Button
              className="mt-4"
              onClick={() => setAddOpen(true)}
              data-testid="button-add-profile-empty"
            >
              <Plus className="h-4 w-4 mr-1" /> Add your first profile
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {profiled.map((c) => (
            <ProfileCard
              key={c.id}
              c={c}
              scope={scope}
              canRemove={scope === "mine"}
              onRemove={setPendingRemove}
            />
          ))}
        </div>
      )}

      <AlertDialog
        open={pendingRemove != null}
        onOpenChange={(o) => !o && setPendingRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from board?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRemove?.displayName || pendingRemove?.email} will be
              removed from your Profiling board. Their synced conversations are
              not deleted — you can add them back anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                pendingRemove && removeMut.mutate(pendingRemove.id)
              }
              data-testid="button-confirm-remove"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  Plug,
  Loader2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Share2,
  Copy,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Info,
  Mail,
  MessageCircle,
  MessageSquare,
  Slack,
  Calendar,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth-context";

type IntegrationRow = {
  id: number;
  provider: string;
  scope: "user" | "shared";
  accountEmail: string | null;
  accountName: string | null;
  connectedAt: string;
  isActive: boolean;
  scopes: string;
};

type ProviderStatus = {
  configured: boolean;
  source: "platform" | "business" | null;
  message: string | null;
};

type IntegrationsResponse = {
  providers: {
    microsoft365: ProviderStatus;
    gmail: ProviderStatus;
  };
  userIntegrations: IntegrationRow[];
  sharedIntegrations: IntegrationRow[];
};

type OauthConfigStatus = {
  source: "platform" | "business" | null;
  configured: boolean;
  clientIdLast4: string | null;
  tenantId?: string | null;
  redirectUri: string;
  platformAvailable: boolean;
  updatedAt: string | null;
};

async function api<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("application/json") ? await res.json() : null;
  if (!res.ok) {
    const msg =
      (data && typeof data === "object" && "message" in data
        ? String((data as { message: unknown }).message)
        : null) ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

// ─────────────────────────────────────────────────────────────────────
// Provider catalog
// ─────────────────────────────────────────────────────────────────────
type ProviderAvailability = "live" | "coming_soon";

type ProviderDef = {
  key: string;
  name: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  iconTone: string;
  iconBg: string;
  availability: ProviderAvailability;
};

const PROVIDERS: ProviderDef[] = [
  {
    key: "microsoft365",
    name: "Microsoft 365",
    description:
      "Outlook email and Microsoft Teams messages for your AI agents.",
    icon: Mail,
    iconTone: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-500/10",
    availability: "live",
  },
  {
    key: "google_workspace",
    name: "Google Workspace",
    description: "Gmail access for your AI agents — read, search and send emails.",
    icon: Calendar,
    iconTone: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-500/10",
    availability: "live",
  },
  {
    key: "slack",
    name: "Slack",
    description: "Send and read messages from your Slack workspace.",
    icon: Slack,
    iconTone: "text-fuchsia-600 dark:text-fuchsia-400",
    iconBg: "bg-fuchsia-500/10",
    availability: "coming_soon",
  },
  {
    key: "whatsapp",
    name: "WhatsApp Business",
    description: "Send templated messages and updates to candidates and staff.",
    icon: MessageCircle,
    iconTone: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10",
    availability: "coming_soon",
  },
  {
    key: "sms",
    name: "SMS",
    description: "Send SMS reminders and one-off messages from your agents.",
    icon: MessageSquare,
    iconTone: "text-violet-600 dark:text-violet-400",
    iconBg: "bg-violet-500/10",
    availability: "coming_soon",
  },
];

type CardStatus = {
  label: string;
  variant: "connected" | "ready" | "not_configured" | "not_connected" | "soon";
  cta: string;
};

function deriveCardStatus(
  p: ProviderDef,
  data: IntegrationsResponse | null,
  isAdmin: boolean,
): CardStatus {
  if (p.availability === "coming_soon") {
    return { label: "Coming soon", variant: "soon", cta: "Preview" };
  }
  if (p.key === "microsoft365") {
    const ms = data?.providers.microsoft365;
    const userMs = data?.userIntegrations.find(
      (r) => r.provider === "microsoft365" && r.scope === "user",
    );
    if (!ms?.configured) {
      return {
        label: isAdmin ? "Not configured" : "Ask your admin",
        variant: "not_configured",
        cta: isAdmin ? "Configure" : "Details",
      };
    }
    if (userMs) {
      return { label: "Connected", variant: "connected", cta: "Manage" };
    }
    return { label: "Not connected", variant: "not_connected", cta: "Connect" };
  }
  if (p.key === "google_workspace") {
    const gm = data?.providers.gmail;
    const userGmail = data?.userIntegrations.find(
      (r) => r.provider === "gmail" && r.scope === "user",
    );
    if (!gm?.configured) {
      return {
        label: isAdmin ? "Not configured" : "Ask your admin",
        variant: "not_configured",
        cta: isAdmin ? "Configure" : "Details",
      };
    }
    if (userGmail) {
      return { label: "Connected", variant: "connected", cta: "Manage" };
    }
    return { label: "Not connected", variant: "not_connected", cta: "Connect" };
  }
  return { label: "Not connected", variant: "not_connected", cta: "Connect" };
}

function StatusPill({ status }: { status: CardStatus }) {
  const styles: Record<CardStatus["variant"], string> = {
    connected:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
    ready: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
    not_configured:
      "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
    not_connected:
      "bg-muted text-muted-foreground border-border",
    soon: "bg-muted/60 text-muted-foreground border-border",
  };
  const dotStyles: Record<CardStatus["variant"], string> = {
    connected: "bg-emerald-500",
    ready: "bg-blue-500",
    not_configured: "bg-amber-500",
    not_connected: "bg-muted-foreground/50",
    soon: "bg-muted-foreground/40",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${styles[status.variant]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${dotStyles[status.variant]}`}
      />
      {status.label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────
export default function AgentsIntegrationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "business_admin";
  const { toast } = useToast();
  const [data, setData] = useState<IntegrationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [openProvider, setOpenProvider] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    try {
      const d = await api<IntegrationsResponse>("/api/integrations");
      setData(d);
    } catch (err) {
      toast({
        title: "Couldn't load integrations",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    const params = new URLSearchParams(window.location.search);

    const ms365Result = params.get("ms365");
    if (ms365Result === "connected") {
      toast({
        title: "Microsoft 365 connected",
        description: `Scope: ${params.get("scope") ?? "user"}`,
      });
      setOpenProvider("microsoft365");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (ms365Result === "error") {
      toast({
        title: "Couldn't connect Microsoft 365",
        description: params.get("reason") ?? "Unknown error",
        variant: "destructive",
      });
      setOpenProvider("microsoft365");
      window.history.replaceState({}, "", window.location.pathname);
    }

    const gmailResult = params.get("gmail");
    if (gmailResult === "connected") {
      toast({
        title: "Gmail connected",
        description: `Scope: ${params.get("scope") ?? "user"}`,
      });
      setOpenProvider("google_workspace");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (gmailResult === "error") {
      toast({
        title: "Couldn't connect Gmail",
        description: params.get("reason") ?? "Unknown error",
        variant: "destructive",
      });
      setOpenProvider("google_workspace");
      window.history.replaceState({}, "", window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(
    () => PROVIDERS.find((p) => p.key === openProvider) ?? null,
    [openProvider],
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-8">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Plug className="h-5 w-5 text-primary" />
            Integrations
          </h1>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="About integrations"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs">
              Connect outside services your AI agents can use — like Microsoft
              365 for Outlook email and Teams messages, or Gmail. Click a card
              to set it up for your organization.
            </TooltipContent>
          </Tooltip>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="rounded-xl border bg-card p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-lg bg-muted animate-pulse" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-32 rounded bg-muted animate-pulse" />
                    <div className="h-2.5 w-48 rounded bg-muted/70 animate-pulse" />
                  </div>
                </div>
                <div className="h-7 w-full rounded bg-muted/50 animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            data-testid="integrations-grid"
          >
            {PROVIDERS.map((p) => (
              <ProviderCard
                key={p.key}
                provider={p}
                status={deriveCardStatus(p, data, !!isAdmin)}
                onOpen={() => setOpenProvider(p.key)}
              />
            ))}
          </div>
        )}

        <Sheet
          open={!!openProvider}
          onOpenChange={(open) => {
            if (!open) setOpenProvider(null);
          }}
        >
          <SheetContent
            side="right"
            className="w-full sm:max-w-xl overflow-y-auto"
            data-testid="provider-drawer"
          >
            {selected && (
              <>
                <SheetHeader className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${selected.iconBg}`}
                    >
                      <selected.icon className={`h-5 w-5 ${selected.iconTone}`} />
                    </span>
                    <SheetTitle className="text-left">{selected.name}</SheetTitle>
                  </div>
                  <SheetDescription className="text-left">
                    {selected.description}
                  </SheetDescription>
                </SheetHeader>
                <div className="mt-6">
                  {selected.key === "microsoft365" ? (
                    <Microsoft365Detail
                      data={data}
                      isAdmin={!!isAdmin}
                      busy={busy}
                      setBusy={setBusy}
                      reload={reload}
                    />
                  ) : selected.key === "google_workspace" ? (
                    <GoogleWorkspaceDetail
                      data={data}
                      isAdmin={!!isAdmin}
                      busy={busy}
                      setBusy={setBusy}
                      reload={reload}
                    />
                  ) : (
                    <ComingSoonDetail provider={selected} />
                  )}
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Provider card
// ─────────────────────────────────────────────────────────────────────
function ProviderCard({
  provider,
  status,
  onOpen,
}: {
  provider: ProviderDef;
  status: CardStatus;
  onOpen: () => void;
}) {
  const isSoon = provider.availability === "coming_soon";
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid={`integration-card-${provider.key}`}
      className={`group text-left rounded-xl border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        isSoon ? "opacity-80" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-lg flex-shrink-0 ${provider.iconBg}`}
        >
          <provider.icon className={`h-5 w-5 ${provider.iconTone}`} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-sm truncate">{provider.name}</div>
            <StatusPill status={status} />
          </div>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 min-h-[2rem]">
            {provider.description}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end text-xs text-primary opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="inline-flex items-center gap-1">
          {status.cta}
          <ArrowRight className="h-3 w-3" />
        </span>
      </div>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Coming soon body
// ─────────────────────────────────────────────────────────────────────
function ComingSoonDetail({ provider }: { provider: ProviderDef }) {
  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-muted/30 p-3 text-xs flex items-start gap-2">
        <Info className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
        <div>
          <div className="font-medium text-foreground">
            {provider.name} isn't available yet
          </div>
          <p className="text-muted-foreground mt-0.5">
            We're working on this connector. Once it's live, your agents will be
            able to use it without any code changes — you'll just configure it
            from this drawer.
          </p>
        </div>
      </div>
      <Button size="sm" disabled className="w-full sm:w-auto">
        Connect (coming soon)
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Microsoft 365 body
// ─────────────────────────────────────────────────────────────────────
function Microsoft365Detail({
  data,
  isAdmin,
  busy,
  setBusy,
  reload,
}: {
  data: IntegrationsResponse | null;
  isAdmin: boolean;
  busy: string | null;
  setBusy: (v: string | null) => void;
  reload: () => Promise<void>;
}) {
  const { toast } = useToast();
  const ms = data?.providers.microsoft365;
  const userMs = data?.userIntegrations.find(
    (r) => r.provider === "microsoft365" && r.scope === "user",
  );
  const sharedMs = data?.sharedIntegrations.find(
    (r) => r.provider === "microsoft365",
  );

  const connect = async (scope: "user" | "shared") => {
    setBusy(`connect-${scope}`);
    try {
      const r = await api<{ url: string }>(
        `/api/integrations/microsoft365/authorize?scope=${scope}`,
      );
      window.location.href = r.url;
    } catch (err) {
      toast({
        title: "Couldn't start Microsoft 365 sign-in",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
      setBusy(null);
    }
  };

  const disconnect = async (id: number) => {
    setBusy(`del-${id}`);
    try {
      await api(`/api/integrations/${id}`, { method: "DELETE" });
      toast({ title: "Disconnected" });
      await reload();
    } catch (err) {
      toast({
        title: "Couldn't disconnect",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const promote = async (id: number) => {
    setBusy(`promote-${id}`);
    try {
      await api(`/api/integrations/${id}/promote-shared`, { method: "POST" });
      toast({ title: "Promoted to shared service account" });
      await reload();
    } catch (err) {
      toast({
        title: "Couldn't promote",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {ms?.configured ? (
          userMs ? (
            <Badge variant="default" className="gap-1">
              <CheckCircle2 className="h-3 w-3" /> Connected
            </Badge>
          ) : (
            <Badge variant="outline">Not connected</Badge>
          )
        ) : (
          <Badge variant="destructive" className="gap-1">
            <AlertTriangle className="h-3 w-3" />{" "}
            {isAdmin ? "Not configured" : "Not configured — ask your admin"}
          </Badge>
        )}
        {ms?.source === "business" && (
          <Badge variant="outline" className="gap-1">
            <ShieldCheck className="h-3 w-3" /> Using your Azure app
          </Badge>
        )}
      </div>

      <div>
        {!ms?.configured ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {ms?.message ??
              (isAdmin
                ? "Open the section below to set up your organization's Azure app."
                : "Ask your business admin to set up Microsoft 365.")}
          </p>
        ) : userMs ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => disconnect(userMs.id)}
            disabled={busy === `del-${userMs.id}`}
          >
            {busy === `del-${userMs.id}` && (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            )}
            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
            Disconnect
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => connect("user")}
            disabled={busy === "connect-user"}
          >
            {busy === "connect-user" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            )}
            Connect my account
          </Button>
        )}
      </div>

      {userMs && (
        <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-muted-foreground">Account:</span>
            <span className="font-medium">
              {userMs.accountName ?? userMs.accountEmail ?? "(unknown)"}
            </span>
            {userMs.accountEmail && (
              <span className="text-muted-foreground">
                ({userMs.accountEmail})
              </span>
            )}
          </div>
          <div className="text-muted-foreground">
            Connected {new Date(userMs.connectedAt).toLocaleString()}
          </div>
          {isAdmin && !sharedMs && (
            <div className="pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => promote(userMs.id)}
                disabled={busy === `promote-${userMs.id}`}
              >
                <Share2 className="h-3.5 w-3.5 mr-1.5" />
                Use as business shared account
              </Button>
            </div>
          )}
        </div>
      )}

      {sharedMs && (
        <div className="rounded-md border border-violet-500/30 bg-violet-500/5 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 flex-shrink-0" />
              <span className="font-medium">Business shared account</span>
              <span className="text-muted-foreground truncate">
                {sharedMs.accountEmail ?? sharedMs.accountName}
              </span>
            </div>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-destructive hover:text-destructive"
                onClick={() => disconnect(sharedMs.id)}
                disabled={busy === `del-${sharedMs.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <p className="text-muted-foreground">
            Used by tools like <em>Broadcast Teams template</em> when no
            specific user is connected.
          </p>
        </div>
      )}

      {isAdmin && <MicrosoftOAuthConfigDisclosure onChange={reload} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Admin-only Azure app config
// ─────────────────────────────────────────────────────────────────────
function MicrosoftOAuthConfigDisclosure({
  onChange,
}: {
  onChange: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const orgName = user?.businessName?.trim() || "your organization";
  const [status, setStatus] = useState<OauthConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [tenantId, setTenantId] = useState("common");
  const [busy, setBusy] = useState<null | "save" | "test" | "remove">(null);
  const [showReconnectBanner, setShowReconnectBanner] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/microsoft365/oauth-config",
      );
      setStatus(s);
      setTenantId(s.tenantId ?? "common");
      setClientId("");
      setClientSecret("");
      setConfirmRemove(false);
      if (s.source === "business" || !s.configured) {
        setOpen(true);
      }
    } catch (err) {
      toast({
        title: "Couldn't load Microsoft 365 OAuth config",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const copyRedirect = async () => {
    if (!status?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(status.redirectUri);
      toast({ title: "Redirect URI copied" });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const test = async () => {
    setBusy("test");
    try {
      const body =
        clientId || clientSecret
          ? { clientId, clientSecret, tenantId }
          : {};
      const r = await api<{ ok: boolean; message: string }>(
        "/api/integrations/microsoft365/oauth-config/test",
        { method: "POST", body: JSON.stringify(body) },
      );
      toast({
        title: r.ok ? "Test passed" : "Test failed",
        description: r.message,
        variant: r.ok ? "default" : "destructive",
      });
    } catch (err) {
      toast({
        title: "Test failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      toast({
        title: "Client ID and Client Secret are required",
        variant: "destructive",
      });
      return;
    }
    setBusy("save");
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/microsoft365/oauth-config",
        {
          method: "PUT",
          body: JSON.stringify({
            clientId: clientId.trim(),
            clientSecret,
            tenantId: tenantId.trim() || "common",
          }),
        },
      );
      setStatus(s);
      setClientId("");
      setClientSecret("");
      setTenantId(s.tenantId ?? "common");
      setShowReconnectBanner(true);
      setConfirmRemove(false);
      toast({ title: `Azure app saved for ${orgName}` });
      void onChange();
    } catch (err) {
      toast({
        title: "Couldn't save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/microsoft365/oauth-config",
        { method: "DELETE" },
      );
      setStatus(s);
      setClientId("");
      setClientSecret("");
      setTenantId(s.tenantId ?? "common");
      setShowReconnectBanner(true);
      setConfirmRemove(false);
      toast({
        title: s.configured
          ? "Custom Azure app removed"
          : "Custom Azure app removed — Microsoft 365 sign-in is now disabled",
      });
      void onChange();
    } catch (err) {
      toast({
        title: "Couldn't remove custom Azure app",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="mt-4 pt-4 border-t flex items-center justify-center">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isBusiness = status?.source === "business";
  const isBuiltIn = status?.source === "platform";
  const last4 = status?.clientIdLast4 ?? null;

  const headerLine = isBusiness
    ? `${orgName} is using its own Azure app${last4 ? ` (…${last4})` : ""}.`
    : isBuiltIn
      ? `Microsoft 365 is ready for ${orgName} using the built-in setup.`
      : `Microsoft 365 isn't set up for ${orgName} yet.`;

  return (
    <div className="mt-4 pt-4 border-t">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
        <span>
          {isBusiness
            ? `${orgName}'s Azure app`
            : `Use your organization's own Azure app${isBuiltIn ? " (optional)" : ""}`}
        </span>
        {isBusiness && (
          <Badge variant="outline" className="ml-1 gap-1 text-[10px] py-0 h-4">
            <ShieldCheck className="h-2.5 w-2.5" />
            {last4 ? `…${last4}` : "Active"}
          </Badge>
        )}
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-xs flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-medium text-foreground">
                This Azure app is organization-wide
              </div>
              <p className="text-muted-foreground mt-0.5">
                Everyone in {orgName} signs in to Microsoft 365 through the app
                you save here. Saving or removing it affects all members.
              </p>
            </div>
          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-xs">
            <p>{headerLine}</p>
            {isBusiness && (
              <p className="text-muted-foreground mt-1">
                All Microsoft 365 sign-ins for {orgName} use this app. Update
                the fields below to replace it, or remove it to stop using a
                custom Azure app.
              </p>
            )}
            {!status?.configured && (
              <p className="text-amber-700 dark:text-amber-300 mt-1">
                Members won't be able to connect Microsoft 365 until you save an
                Azure app below.
              </p>
            )}
          </div>

          {showReconnectBanner && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-medium text-amber-700 dark:text-amber-300">
                  Members may need to reconnect Microsoft 365
                </div>
                <p className="text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                  Tokens issued by the previous Azure app may stop refreshing.
                  Anyone already connected should disconnect &amp; reconnect on
                  this page.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-2">
              <Label className="text-xs text-muted-foreground">
                Redirect URI (paste this into your Azure App Registration)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={status?.redirectUri ?? ""}
                  className="text-xs font-mono"
                />
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={copyRedirect}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-client-id">Client ID</Label>
                <Input
                  id="ms-client-id"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={
                    isBusiness && last4
                      ? `Saved (…${last4}) — enter to replace`
                      : "00000000-0000-0000-0000-000000000000"
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-tenant">Tenant ID</Label>
                <Input
                  id="ms-tenant"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder="common, organizations, or your tenant GUID"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="ms-client-secret">Client Secret</Label>
                <Input
                  id="ms-client-secret"
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={
                    isBusiness
                      ? "Saved — enter a new value to replace"
                      : "Azure client secret value"
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Stored encrypted. Never returned to the browser after save.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={save} disabled={busy === "save"}>
                {busy === "save" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                )}
                {isBusiness ? "Replace Azure app" : `Save Azure app for ${orgName}`}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={test}
                disabled={busy === "test"}
              >
                {busy === "test" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                )}
                Test connection
              </Button>
              {isBusiness && !confirmRemove && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    if (status?.platformAvailable) {
                      void remove();
                    } else {
                      setConfirmRemove(true);
                    }
                  }}
                  disabled={busy === "remove"}
                >
                  {busy === "remove" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  )}
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Remove custom app
                </Button>
              )}
            </div>

            {isBusiness && confirmRemove && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <div className="font-medium text-destructive">
                      Remove the custom Azure app for {orgName}?
                    </div>
                    <p className="text-muted-foreground mt-0.5">
                      Microsoft 365 sign-in will be disabled for all members
                      until you save a new Azure app. Existing connections will
                      stop refreshing.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-6">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={remove}
                    disabled={busy === "remove"}
                  >
                    {busy === "remove" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    Yes, remove and disable Microsoft 365
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmRemove(false)}
                    disabled={busy === "remove"}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Google Workspace (Gmail) body
// ─────────────────────────────────────────────────────────────────────
function GoogleWorkspaceDetail({
  data,
  isAdmin,
  busy,
  setBusy,
  reload,
}: {
  data: IntegrationsResponse | null;
  isAdmin: boolean;
  busy: string | null;
  setBusy: (v: string | null) => void;
  reload: () => Promise<void>;
}) {
  const { toast } = useToast();
  const gm = data?.providers.gmail;
  const userGmail = data?.userIntegrations.find(
    (r) => r.provider === "gmail" && r.scope === "user",
  );
  const sharedGmail = data?.sharedIntegrations.find(
    (r) => r.provider === "gmail",
  );

  const connect = async (scope: "user" | "shared") => {
    setBusy(`gmail-connect-${scope}`);
    try {
      const r = await api<{ url: string }>(
        `/api/integrations/gmail/authorize?scope=${scope}`,
      );
      window.location.href = r.url;
    } catch (err) {
      toast({
        title: "Couldn't start Gmail sign-in",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
      setBusy(null);
    }
  };

  const disconnect = async (id: number) => {
    setBusy(`del-${id}`);
    try {
      await api(`/api/integrations/${id}`, { method: "DELETE" });
      toast({ title: "Disconnected" });
      await reload();
    } catch (err) {
      toast({
        title: "Couldn't disconnect",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const promote = async (id: number) => {
    setBusy(`promote-${id}`);
    try {
      await api(`/api/integrations/${id}/promote-shared`, { method: "POST" });
      toast({ title: "Promoted to shared service account" });
      await reload();
    } catch (err) {
      toast({
        title: "Couldn't promote",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {gm?.configured ? (
          userGmail ? (
            <Badge variant="default" className="gap-1">
              <CheckCircle2 className="h-3 w-3" /> Connected
            </Badge>
          ) : (
            <Badge variant="outline">Not connected</Badge>
          )
        ) : (
          <Badge variant="destructive" className="gap-1">
            <AlertTriangle className="h-3 w-3" />{" "}
            {isAdmin ? "Not configured" : "Not configured — ask your admin"}
          </Badge>
        )}
        {gm?.source === "business" && (
          <Badge variant="outline" className="gap-1">
            <ShieldCheck className="h-3 w-3" /> Using your Google app
          </Badge>
        )}
      </div>

      <div>
        {!gm?.configured ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {gm?.message ??
              (isAdmin
                ? "Open the section below to set up your organization's Google Cloud App."
                : "Ask your business admin to set up Gmail.")}
          </p>
        ) : userGmail ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => disconnect(userGmail.id)}
            disabled={busy === `del-${userGmail.id}`}
          >
            {busy === `del-${userGmail.id}` && (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            )}
            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
            Disconnect
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => connect("user")}
            disabled={busy === "gmail-connect-user"}
          >
            {busy === "gmail-connect-user" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            )}
            Connect my Google account
          </Button>
        )}
      </div>

      {userGmail && (
        <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-muted-foreground">Account:</span>
            <span className="font-medium">
              {userGmail.accountName ?? userGmail.accountEmail ?? "(unknown)"}
            </span>
            {userGmail.accountEmail && (
              <span className="text-muted-foreground">
                ({userGmail.accountEmail})
              </span>
            )}
          </div>
          <div className="text-muted-foreground">
            Connected {new Date(userGmail.connectedAt).toLocaleString()}
          </div>
          {isAdmin && !sharedGmail && (
            <div className="pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => promote(userGmail.id)}
                disabled={busy === `promote-${userGmail.id}`}
              >
                <Share2 className="h-3.5 w-3.5 mr-1.5" />
                Use as business shared account
              </Button>
            </div>
          )}
        </div>
      )}

      {sharedGmail && (
        <div className="rounded-md border border-violet-500/30 bg-violet-500/5 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 flex-shrink-0" />
              <span className="font-medium">Business shared account</span>
              <span className="text-muted-foreground truncate">
                {sharedGmail.accountEmail ?? sharedGmail.accountName}
              </span>
            </div>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-destructive hover:text-destructive"
                onClick={() => disconnect(sharedGmail.id)}
                disabled={busy === `del-${sharedGmail.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <p className="text-muted-foreground">
            Used by Gmail agent tools when no specific user is connected.
          </p>
        </div>
      )}

      {isAdmin && <GoogleOAuthConfigDisclosure onChange={reload} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Admin-only Google Cloud App config
// ─────────────────────────────────────────────────────────────────────
function GoogleOAuthConfigDisclosure({
  onChange,
}: {
  onChange: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const orgName = user?.businessName?.trim() || "your organization";
  const [status, setStatus] = useState<OauthConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [busy, setBusy] = useState<null | "save" | "test" | "remove">(null);
  const [showReconnectBanner, setShowReconnectBanner] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/gmail/oauth-config",
      );
      setStatus(s);
      setClientId("");
      setClientSecret("");
      setConfirmRemove(false);
      if (s.source === "business" || !s.configured) {
        setOpen(true);
      }
    } catch (err) {
      toast({
        title: "Couldn't load Gmail OAuth config",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const copyRedirect = async () => {
    if (!status?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(status.redirectUri);
      toast({ title: "Redirect URI copied" });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const test = async () => {
    setBusy("test");
    try {
      const body =
        clientId || clientSecret ? { clientId, clientSecret } : {};
      const r = await api<{ ok: boolean; message: string }>(
        "/api/integrations/gmail/oauth-config/test",
        { method: "POST", body: JSON.stringify(body) },
      );
      toast({
        title: r.ok ? "Test passed" : "Test failed",
        description: r.message,
        variant: r.ok ? "default" : "destructive",
      });
    } catch (err) {
      toast({
        title: "Test failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      toast({
        title: "Client ID and Client Secret are required",
        variant: "destructive",
      });
      return;
    }
    setBusy("save");
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/gmail/oauth-config",
        {
          method: "PUT",
          body: JSON.stringify({
            clientId: clientId.trim(),
            clientSecret,
          }),
        },
      );
      setStatus(s);
      setClientId("");
      setClientSecret("");
      setShowReconnectBanner(true);
      setConfirmRemove(false);
      toast({ title: `Google app saved for ${orgName}` });
      void onChange();
    } catch (err) {
      toast({
        title: "Couldn't save",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    try {
      const s = await api<OauthConfigStatus>(
        "/api/integrations/gmail/oauth-config",
        { method: "DELETE" },
      );
      setStatus(s);
      setClientId("");
      setClientSecret("");
      setShowReconnectBanner(true);
      setConfirmRemove(false);
      toast({
        title: s.configured
          ? "Custom Google app removed"
          : "Custom Google app removed — Gmail sign-in is now disabled",
      });
      void onChange();
    } catch (err) {
      toast({
        title: "Couldn't remove custom Google app",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="mt-4 pt-4 border-t flex items-center justify-center">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isBusiness = status?.source === "business";
  const isBuiltIn = status?.source === "platform";
  const last4 = status?.clientIdLast4 ?? null;

  const headerLine = isBusiness
    ? `${orgName} is using its own Google app${last4 ? ` (…${last4})` : ""}.`
    : isBuiltIn
      ? `Gmail is ready for ${orgName} using the built-in setup.`
      : `Gmail isn't set up for ${orgName} yet.`;

  return (
    <div className="mt-4 pt-4 border-t">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
        <span>
          {isBusiness
            ? `${orgName}'s Google app`
            : `Use your organization's own Google app${isBuiltIn ? " (optional)" : ""}`}
        </span>
        {isBusiness && (
          <Badge variant="outline" className="ml-1 gap-1 text-[10px] py-0 h-4">
            <ShieldCheck className="h-2.5 w-2.5" />
            {last4 ? `…${last4}` : "Active"}
          </Badge>
        )}
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-xs flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-medium text-foreground">
                This Google app is organization-wide
              </div>
              <p className="text-muted-foreground mt-0.5">
                Everyone in {orgName} signs in to Gmail through the app you save
                here. Saving or removing it affects all members.
              </p>
            </div>
          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-xs">
            <p>{headerLine}</p>
            {isBusiness && (
              <p className="text-muted-foreground mt-1">
                All Gmail sign-ins for {orgName} use this app. Update the fields
                below to replace it, or remove it to stop using a custom Google
                app.
              </p>
            )}
            {!status?.configured && (
              <p className="text-amber-700 dark:text-amber-300 mt-1">
                Members won't be able to connect Gmail until you save a Google
                app below.
              </p>
            )}
          </div>

          {showReconnectBanner && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-medium text-amber-700 dark:text-amber-300">
                  Members may need to reconnect Gmail
                </div>
                <p className="text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                  Tokens issued by the previous Google app may stop refreshing.
                  Anyone already connected should disconnect &amp; reconnect on
                  this page.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-2">
              <Label className="text-xs text-muted-foreground">
                Authorized redirect URI (add this in Google Cloud Console → OAuth 2.0 credentials)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={status?.redirectUri ?? ""}
                  className="text-xs font-mono"
                />
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={copyRedirect}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="g-client-id">Client ID</Label>
                <Input
                  id="g-client-id"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={
                    isBusiness && last4
                      ? `Saved (…${last4}) — enter to replace`
                      : "123456789-xxxx.apps.googleusercontent.com"
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-client-secret">Client Secret</Label>
                <Input
                  id="g-client-secret"
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={
                    isBusiness
                      ? "Saved — enter a new value to replace"
                      : "Google OAuth client secret"
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Stored encrypted. Never returned to the browser after save.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={save} disabled={busy === "save"}>
                {busy === "save" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                )}
                {isBusiness ? "Replace Google app" : `Save Google app for ${orgName}`}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={test}
                disabled={busy === "test"}
              >
                {busy === "test" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                )}
                Test connection
              </Button>
              {isBusiness && !confirmRemove && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    if (status?.platformAvailable) {
                      void remove();
                    } else {
                      setConfirmRemove(true);
                    }
                  }}
                  disabled={busy === "remove"}
                >
                  {busy === "remove" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  )}
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Remove custom app
                </Button>
              )}
            </div>

            {isBusiness && confirmRemove && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <div className="font-medium text-destructive">
                      Remove the custom Google app for {orgName}?
                    </div>
                    <p className="text-muted-foreground mt-0.5">
                      Gmail sign-in will be disabled for all members until you
                      save a new Google app. Existing connections will stop
                      refreshing.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-6">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={remove}
                    disabled={busy === "remove"}
                  >
                    {busy === "remove" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    )}
                    Yes, remove and disable Gmail
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmRemove(false)}
                    disabled={busy === "remove"}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

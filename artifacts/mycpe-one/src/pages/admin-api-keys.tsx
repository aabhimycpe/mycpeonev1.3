import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBusinesses,
  useListBusinessAiCredentials,
  useUpsertBusinessAiCredential,
  useDeleteBusinessAiCredential,
  useUpdateBusinessAiCredential,
  useTestBusinessAiCredential,
  getListBusinessAiCredentialsQueryKey,
  type AiCredential,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch as ToggleSwitch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Building2,
  Sparkles,
  Eye,
  EyeOff,
  Trash2,
  Star,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";

type Provider = "openai" | "anthropic" | "gemini";

const PROVIDERS: Array<{
  key: Provider;
  name: string;
  blurb: string;
  models: string[];
  defaultModel: string;
  keyHint: string;
}> = [
  {
    key: "openai",
    name: "OpenAI",
    blurb: "GPT models for job descriptions, resume parsing, and call summaries.",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4.1-mini"],
    defaultModel: "gpt-4o-mini",
    keyHint: "sk-...",
  },
  {
    key: "anthropic",
    name: "Anthropic",
    blurb: "Claude models known for strong reasoning and long-context handling.",
    models: [
      "claude-3-5-sonnet-latest",
      "claude-3-5-haiku-latest",
      "claude-3-7-sonnet-latest",
    ],
    defaultModel: "claude-3-5-haiku-latest",
    keyHint: "sk-ant-...",
  },
  {
    key: "gemini",
    name: "Google Gemini",
    blurb: "Gemini models with fast multimodal capabilities.",
    models: ["gemini-2.0-flash", "gemini-1.5-pro", "gemini-1.5-flash"],
    defaultModel: "gemini-2.0-flash",
    keyHint: "AIza...",
  },
];

export default function AdminApiKeys() {
  const { data: businesses, isLoading: loadingBiz } = useListBusinesses();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    if (selectedId == null && businesses && businesses.length > 0) {
      setSelectedId(businesses[0].id);
    }
  }, [businesses, selectedId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">AI Providers</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure per-business API keys for AI providers. Active credentials drive job
          descriptions, resume parsing, and call summaries. Object storage is configured
          platform-wide on the{" "}
          <Link
            href="/admin/database"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Database tab
          </Link>
          .
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b text-sm font-medium flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            Businesses {businesses ? `(${businesses.length})` : ""}
          </div>
          <div className="divide-y max-h-[60vh] overflow-y-auto">
            {loadingBiz && (
              <div className="p-6 text-sm text-muted-foreground">Loading…</div>
            )}
            {businesses?.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground">
                No businesses yet.
              </div>
            )}
            {businesses?.map((b) => (
              <button
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                data-testid={`api-keys-business-row-${b.id}`}
                className={`w-full text-left px-4 py-3 hover:bg-accent/30 transition-colors ${
                  selectedId === b.id ? "bg-accent/40" : ""
                }`}
              >
                <div className="font-medium text-sm">{b.name}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{b.slug}</div>
              </button>
            ))}
          </div>
        </Card>

        <div>
          {selectedId == null ? (
            <Card className="p-10 text-sm text-muted-foreground text-center">
              Select a business to configure its AI provider keys.
            </Card>
          ) : (
            <BusinessProvidersPanel businessId={selectedId} />
          )}
        </div>
      </div>
    </div>
  );
}

function BusinessProvidersPanel({ businessId }: { businessId: number }) {
  const { data: credentials, isLoading } = useListBusinessAiCredentials(businessId);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
          AI API
        </h2>
        {isLoading && (
          <Card className="p-6 text-sm text-muted-foreground">Loading…</Card>
        )}
        {!isLoading &&
          PROVIDERS.map((p) => {
            const existing = credentials?.find((c) => c.provider === p.key);
            return (
              <ProviderCard
                key={p.key}
                businessId={businessId}
                meta={p}
                credential={existing ?? null}
              />
            );
          })}
      </div>
    </div>
  );
}


function ProviderCard({
  businessId,
  meta,
  credential,
}: {
  businessId: number;
  meta: (typeof PROVIDERS)[number];
  credential: AiCredential | null;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(credential?.model ?? meta.defaultModel);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    sample: string | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    setModel(credential?.model ?? meta.defaultModel);
  }, [credential, meta.defaultModel]);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: getListBusinessAiCredentialsQueryKey(businessId),
    });

  const upsert = useUpsertBusinessAiCredential({
    mutation: {
      onSuccess: () => {
        invalidate();
        setEditing(false);
        setApiKey("");
        toast({ title: `${meta.name} key saved` });
      },
      onError: (err) =>
        toast({
          title: `Failed to save ${meta.name} key`,
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        }),
    },
  });

  const update = useUpdateBusinessAiCredential({
    mutation: {
      onSuccess: () => {
        invalidate();
        toast({ title: `${meta.name} updated` });
      },
    },
  });

  const remove = useDeleteBusinessAiCredential({
    mutation: {
      onSuccess: () => {
        invalidate();
        setApiKey("");
        setEditing(false);
        toast({ title: `${meta.name} key removed` });
      },
    },
  });

  const test = useTestBusinessAiCredential({
    mutation: {
      onSuccess: (res) => {
        setTesting(false);
        setTestResult({
          ok: res.ok,
          sample: res.sample ?? null,
          error: res.error ?? null,
        });
      },
      onError: (err) => {
        setTesting(false);
        setTestResult({
          ok: false,
          sample: null,
          error: err instanceof Error ? err.message : String(err),
        });
      },
    },
  });

  const status = useMemo(() => {
    if (!credential)
      return { label: "Not configured", color: "bg-muted text-muted-foreground" };
    if (!credential.isActive)
      return { label: "Inactive", color: "bg-amber-100 text-amber-800" };
    if (credential.isDefault)
      return { label: "Active · Default", color: "bg-primary/15 text-primary" };
    return { label: "Active", color: "bg-emerald-100 text-emerald-800" };
  }, [credential]);

  const handleSave = () => {
    if (apiKey.trim().length < 8) {
      toast({
        title: "API key too short",
        description: "Paste the full key from your provider dashboard.",
        variant: "destructive",
      });
      return;
    }
    upsert.mutate({
      id: businessId,
      data: {
        provider: meta.key,
        apiKey: apiKey.trim(),
        model,
        isActive: credential?.isActive ?? true,
        isDefault: credential?.isDefault ?? false,
      },
    });
  };

  return (
    <Card
      className="p-5"
      data-testid={`provider-card-${meta.key}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold">{meta.name}</h3>
              <Badge className={`${status.color} border-0 font-normal`}>
                {status.label}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 max-w-md">{meta.blurb}</p>
          </div>
        </div>
        {credential && !editing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
            data-testid={`replace-key-${meta.key}`}
          >
            Replace key
          </Button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label className="text-xs">API Key</Label>
          {credential && !editing ? (
            <div className="mt-1 flex items-center gap-2 font-mono text-sm bg-muted/50 px-3 py-2 rounded-md">
              <span className="text-muted-foreground">••••••••</span>
              <span>{credential.keyLastFour}</span>
            </div>
          ) : (
            <div className="mt-1 flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={meta.keyHint}
                  data-testid={`api-key-input-${meta.key}`}
                  className="pr-9 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Toggle visibility"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          <Label className="text-xs">Model</Label>
          <Select value={model} onValueChange={setModel}>
            <SelectTrigger
              className="mt-1"
              data-testid={`model-select-${meta.key}`}
            >
              <SelectValue placeholder="Choose a model" />
            </SelectTrigger>
            <SelectContent>
              {meta.models.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {credential && !editing && (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex items-center gap-2 text-sm">
            <ToggleSwitch
              checked={credential.isActive}
              onCheckedChange={(checked) =>
                update.mutate({
                  id: businessId,
                  provider: meta.key,
                  data: { isActive: checked },
                })
              }
              data-testid={`active-toggle-${meta.key}`}
            />
            Active
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`default-${businessId}`}
              checked={credential.isDefault}
              onChange={() =>
                update.mutate({
                  id: businessId,
                  provider: meta.key,
                  data: { isDefault: true },
                })
              }
              data-testid={`default-radio-${meta.key}`}
              className="accent-primary"
            />
            <Star className="h-3.5 w-3.5" />
            Default for this business
          </label>
          {credential.model !== model && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                update.mutate({
                  id: businessId,
                  provider: meta.key,
                  data: { model },
                })
              }
            >
              Update model
            </Button>
          )}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(editing || !credential) && (
          <>
            <Button
              onClick={handleSave}
              disabled={upsert.isPending}
              data-testid={`save-key-${meta.key}`}
            >
              {upsert.isPending ? "Saving…" : credential ? "Save new key" : "Save key"}
            </Button>
            {editing && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setApiKey("");
                }}
              >
                Cancel
              </Button>
            )}
          </>
        )}

        {credential && !editing && (
          <>
            <Button
              variant="outline"
              onClick={() => {
                setTesting(true);
                setTestResult(null);
                test.mutate({ id: businessId, provider: meta.key });
              }}
              disabled={testing}
              data-testid={`test-key-${meta.key}`}
            >
              {testing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              Test connection
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                if (confirm(`Remove ${meta.name} key for this business?`)) {
                  remove.mutate({ id: businessId, provider: meta.key });
                }
              }}
              data-testid={`remove-key-${meta.key}`}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Remove
            </Button>
          </>
        )}

        {credential && (
          <span className="text-xs text-muted-foreground ml-auto">
            Updated{" "}
            {new Date(credential.updatedAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
        )}
      </div>

      {testResult && (
        <div
          className={`mt-4 rounded-md p-3 text-sm flex items-start gap-2 ${
            testResult.ok
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
              : "bg-red-50 text-red-900 border border-red-200"
          }`}
          data-testid={`test-result-${meta.key}`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="font-medium">
              {testResult.ok ? "Connection successful" : "Connection failed"}
            </div>
            <div className="text-xs mt-1 break-words">
              {testResult.ok ? testResult.sample : testResult.error}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

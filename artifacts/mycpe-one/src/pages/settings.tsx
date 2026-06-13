import { useState } from "react";
import {
  useGetCurrentUser,
  useGetScrapingConfig,
  useUpsertScrapingConfig,
  useDeleteScrapingConfig,
  useTestScrapingConfig,
  getGetScrapingConfigQueryKey,
} from "@workspace/api-client-react";
import { User, Shield, Key, CheckCircle, XCircle, Loader2, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

function ScrapingBeeCard() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useGetScrapingConfig();
  const upsert = useUpsertScrapingConfig();
  const remove = useDeleteScrapingConfig();
  const test = useTestScrapingConfig();

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; message?: string; error?: string } | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: getGetScrapingConfigQueryKey() });

  const handleSave = async () => {
    if (!apiKeyInput.trim()) return;
    setTestResult(null);
    await upsert.mutateAsync({ data: { apiKey: apiKeyInput.trim() } });
    setApiKeyInput("");
    invalidate();
  };

  const handleRemove = async () => {
    setTestResult(null);
    await remove.mutateAsync();
    invalidate();
  };

  const handleTest = async () => {
    setTestResult(null);
    const result = await test.mutateAsync();
    setTestResult(result as { ok: boolean; message?: string; error?: string });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  const configured = config?.configured ?? false;
  const keyLastFour = config?.keyLastFour;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Key className="h-5 w-5 text-muted-foreground" />
          <CardTitle className="text-base">ScrapingBee</CardTitle>
          {configured ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
              <CheckCircle className="h-3 w-3" /> Configured
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Not configured
            </span>
          )}
        </div>
        <CardDescription>
          ScrapingBee routes crawl requests through a proxy with rotating IPs and browser
          rendering, allowing the AI agent to access career sites that block data-center IPs.
          When configured, it is used automatically as a fallback when a site blocks the direct
          request.{" "}
          <a
            href="https://www.scrapingbee.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Get an API key →
          </a>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {configured && keyLastFour && (
          <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-sm">
            <span className="font-mono text-muted-foreground">
              Current key: ••••••••{keyLastFour}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={test.isPending}
              >
                {test.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                ) : null}
                Test Connection
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={handleRemove}
                disabled={remove.isPending}
              >
                {remove.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                )}
                Remove
              </Button>
            </div>
          </div>
        )}

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${
              testResult.ok
                ? "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300"
                : "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
            }`}
          >
            {testResult.ok ? (
              <CheckCircle className="h-4 w-4 mt-0.5 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
            )}
            <span>{testResult.ok ? testResult.message : testResult.error}</span>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="scrapingbee-key">
            {configured ? "Replace API Key" : "API Key"}
          </Label>
          <div className="flex gap-2">
            <Input
              id="scrapingbee-key"
              type="password"
              placeholder="Paste your ScrapingBee API key here"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              className="font-mono"
            />
            <Button
              onClick={handleSave}
              disabled={!apiKeyInput.trim() || upsert.isPending}
            >
              {upsert.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : null}
              Save
            </Button>
          </div>
          {upsert.isError && (
            <p className="text-xs text-destructive">
              Failed to save. Please try again.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

const TAB_TRIGGER_CLASS =
  "data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-4 py-2 bg-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none";

export default function Settings() {
  const { data: user, isLoading } = useGetCurrentUser();
  const isBusinessAdmin = user?.role === "business_admin";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">Manage your account and platform preferences.</p>
      </div>

      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none h-auto bg-transparent p-0">
          <TabsTrigger value="profile" className={TAB_TRIGGER_CLASS}>
            <User className="h-4 w-4 mr-2" /> Profile
          </TabsTrigger>
          <TabsTrigger value="team" className={TAB_TRIGGER_CLASS}>
            <Shield className="h-4 w-4 mr-2" /> Team & Roles
          </TabsTrigger>
          {isBusinessAdmin && (
            <TabsTrigger value="api" className={TAB_TRIGGER_CLASS}>
              <Key className="h-4 w-4 mr-2" /> API
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>This is a read-only view of your profile data.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-20 w-20 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-[200px]" />
                      <Skeleton className="h-3 w-[100px]" />
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2"><Skeleton className="h-4 w-[50px]"/><Skeleton className="h-10 w-full"/></div>
                    <div className="space-y-2"><Skeleton className="h-4 w-[50px]"/><Skeleton className="h-10 w-full"/></div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center gap-6 pb-6 border-b">
                    <Avatar className="h-20 w-20 border">
                      <AvatarImage src={user?.avatarUrl || ""} />
                      <AvatarFallback className="text-xl bg-primary/10 text-primary">
                        {user?.name?.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <h3 className="text-xl font-semibold">{user?.name}</h3>
                      <p className="text-muted-foreground capitalize">{user?.role}</p>
                    </div>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Full Name</Label>
                      <Input value={user?.name || ""} disabled readOnly />
                    </div>
                    <div className="space-y-2">
                      <Label>Email Address</Label>
                      <Input value={user?.email || ""} disabled readOnly />
                    </div>
                    <div className="space-y-2">
                      <Label>Role</Label>
                      <Input value={user?.role.toUpperCase() || ""} disabled readOnly className="font-mono bg-muted/50" />
                    </div>
                    <div className="space-y-2">
                      <Label>User ID</Label>
                      <Input value={`USR-${user?.id.toString().padStart(4, '0')}` || ""} disabled readOnly className="font-mono bg-muted/50" />
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Team Management</CardTitle>
              <CardDescription>Invite and manage team members and permissions.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg bg-muted/10">
                <Shield className="mx-auto h-10 w-10 mb-3 opacity-20" />
                <h3 className="font-semibold text-foreground mb-1">Role Management</h3>
                <p className="max-w-md mx-auto text-sm">Granular RBAC (Role-Based Access Control) is being configured. Only Administrators currently have full access.</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isBusinessAdmin && (
          <TabsContent value="api" className="mt-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold">API Integrations</h3>
              <p className="text-sm text-muted-foreground">
                Configure third-party API keys that enhance the platform's capabilities.
              </p>
            </div>
            <ScrapingBeeCard />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBusinesses,
  useGetBusiness,
  useCreateBusiness,
  useSetBusinessModules,
  getListBusinessesQueryKey,
  getGetBusinessQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Building2, Users, Shield, Mail } from "lucide-react";

const ALL_MODULES = [
  { key: "recruitment", name: "Recruitment" },
  { key: "hr", name: "HR & Admin" },
  { key: "ld", name: "Learning & Development" },
  { key: "finance", name: "Finance & Admin" },
  { key: "it", name: "IT" },
];

export default function AdminConsole() {
  const { data: businesses, isLoading } = useListBusinesses();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Businesses</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage tenant businesses, their module entitlements, and admins.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="create-business-button">
              <Plus className="h-4 w-4 mr-2" />
              New Business
            </Button>
          </DialogTrigger>
          <CreateBusinessDialog onClose={() => setCreateOpen(false)} />
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-6">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b text-sm font-medium">
            All businesses {businesses ? `(${businesses.length})` : ""}
          </div>
          <div className="divide-y max-h-[60vh] overflow-y-auto">
            {isLoading && (
              <div className="p-6 text-sm text-muted-foreground">Loading…</div>
            )}
            {businesses?.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground">
                No businesses yet — create one to get started.
              </div>
            )}
            {businesses?.map((b) => (
              <button
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                data-testid={`business-row-${b.id}`}
                className={`w-full text-left px-4 py-3 hover:bg-accent/30 transition-colors ${
                  selectedId === b.id ? "bg-accent/40" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-md bg-primary/10 text-primary flex items-center justify-center">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-medium">{b.name}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-3 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {b.userCount}
                        </span>
                        <span className="flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          {b.modules.length}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end max-w-[40%]">
                    {b.modules.map((m) => (
                      <span
                        key={m}
                        className="text-[10px] uppercase tracking-wide font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>

        <div>
          {selectedId == null ? (
            <Card className="p-10 text-center text-sm text-muted-foreground">
              Select a business to view details.
            </Card>
          ) : (
            <BusinessDetailPane id={selectedId} />
          )}
        </div>
      </div>
    </div>
  );
}

function BusinessDetailPane({ id }: { id: number }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useGetBusiness(id);
  const setModules = useSetBusinessModules();
  const [modules, setModulesState] = useState<string[] | null>(null);

  if (isLoading || !data) {
    return <Card className="p-10 text-sm text-muted-foreground">Loading…</Card>;
  }

  const current = modules ?? data.business.modules;

  function toggle(key: string) {
    setModulesState((prev) => {
      const cur = prev ?? data!.business.modules;
      return cur.includes(key) ? cur.filter((m) => m !== key) : [...cur, key];
    });
  }

  async function save() {
    await setModules.mutateAsync({ id, data: { modules: current } });
    setModulesState(null);
    await queryClient.invalidateQueries({ queryKey: getGetBusinessQueryKey(id) });
    await queryClient.invalidateQueries({ queryKey: getListBusinessesQueryKey() });
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold">{data.business.name}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Slug: <span className="font-mono">{data.business.slug}</span>
            </p>
          </div>
          <span
            className={`text-xs px-2 py-1 rounded ${
              data.business.isActive
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {data.business.isActive ? "Active" : "Inactive"}
          </span>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium">Module Entitlements</h3>
          {modules !== null && (
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setModulesState(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={save} disabled={setModules.isPending} data-testid="save-modules-button">
                {setModules.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          )}
        </div>
        <div className="space-y-2">
          {ALL_MODULES.map((m) => (
            <label
              key={m.key}
              className="flex items-center gap-3 p-2 rounded hover:bg-accent/30 cursor-pointer"
            >
              <Checkbox
                checked={current.includes(m.key)}
                onCheckedChange={() => toggle(m.key)}
                data-testid={`module-toggle-${m.key}`}
              />
              <div>
                <div className="text-sm font-medium">{m.name}</div>
                <div className="text-xs text-muted-foreground">
                  {m.key === "recruitment"
                    ? "End-to-end ATS"
                    : m.key === "hr"
                      ? "HR & Admin agents (onboarding, policy Q&A, compliance)"
                      : m.key === "ld"
                        ? "Learning & Development agents (recommendations, gap analysis, progress)"
                        : m.key === "finance"
                          ? "Finance & Admin agents (reporting, document repository)"
                          : "Coming soon"}
                </div>
              </div>
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="font-medium mb-3">Users ({data.users.length})</h3>
        <div className="divide-y">
          {data.users.map((u) => (
            <div key={u.id} className="py-2.5 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{u.name}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Mail className="h-3 w-3" />
                  {u.email}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase font-medium bg-muted px-1.5 py-0.5 rounded">
                  {u.role.replace("_", " ")}
                </span>
                {!u.isActive && (
                  <span className="text-[11px] text-amber-600">Disabled</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function CreateBusinessDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const create = useCreateBusiness();
  const [name, setName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [modules, setModules] = useState<string[]>(["recruitment"]);
  const [error, setError] = useState<string | null>(null);

  function toggleModule(key: string) {
    setModules((prev) => (prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({
        data: { name, modules, adminName, adminEmail, adminPassword },
      });
      await queryClient.invalidateQueries({ queryKey: getListBusinessesQueryKey() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create business");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Create new business</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="bname">Business name</Label>
          <Input
            id="bname"
            data-testid="business-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Acme Corp"
            required
          />
        </div>
        <div>
          <Label className="mb-2 block">Modules</Label>
          <div className="space-y-2">
            {ALL_MODULES.map((m) => (
              <label key={m.key} className="flex items-center gap-2">
                <Checkbox checked={modules.includes(m.key)} onCheckedChange={() => toggleModule(m.key)} />
                <span className="text-sm">{m.name}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="border-t pt-4 space-y-2">
          <div className="text-sm font-medium">Business Admin</div>
          <Input
            data-testid="admin-name-input"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="Full name"
            required
          />
          <Input
            data-testid="admin-email-input"
            type="email"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="admin@company.com"
            required
          />
          <Input
            data-testid="admin-password-input"
            type="password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Password"
            minLength={6}
            required
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending} data-testid="submit-business-button">
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBusinessUsers,
  useCreateBusinessUser,
  useUpdateBusinessUser,
  useListDepartments,
  getListBusinessUsersQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Mail, UserCog } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

type ModuleOption = { key: string; label: string };

// Canonical display names for the built-in module catalog. Custom departments
// carry their own name from the API, so they are not listed here.
const BUILTIN_LABELS: Record<string, string> = {
  recruitment: "Recruitment",
  hr: "HR & Admin",
  ld: "Learning & Development",
  finance: "Finance & Admin",
  it: "IT",
};

function builtinLabel(key: string) {
  return BUILTIN_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const { data: users, isLoading } = useListBusinessUsers();
  const { data: departments } = useListDepartments();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Assignable access = the business's built-in modules (everything in the
  // admin's allowedModules that isn't a custom department) plus every custom
  // department, labelled with its real name.
  const deptKeys = new Set((departments ?? []).map((d) => d.key));
  const moduleOptions: ModuleOption[] = [
    ...(me?.allowedModules ?? [])
      .filter((k) => !deptKeys.has(k))
      .map((k) => ({ key: k, label: builtinLabel(k) })),
    ...(departments ?? []).map((d) => ({ key: d.key, label: d.name })),
  ];
  const labelFor = (key: string) =>
    moduleOptions.find((o) => o.key === key)?.label ?? key;

  const editing = users?.find((u) => u.id === editingId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Users</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Invite teammates and control which modules they can access.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="create-user-button">
              <Plus className="h-4 w-4 mr-2" />
              New User
            </Button>
          </DialogTrigger>
          <CreateUserDialog
            onClose={() => setCreateOpen(false)}
            moduleOptions={moduleOptions}
          />
        </Dialog>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-12 px-4 py-2.5 border-b bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
          <div className="col-span-4">Name</div>
          <div className="col-span-3">Role</div>
          <div className="col-span-3">Modules</div>
          <div className="col-span-2 text-right">Status</div>
        </div>
        <div className="divide-y">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Loading…</div>}
          {users?.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">
              No users yet — invite your first teammate.
            </div>
          )}
          {users?.map((u) => (
            <button
              key={u.id}
              onClick={() => setEditingId(u.id)}
              data-testid={`user-row-${u.id}`}
              className="w-full grid grid-cols-12 px-4 py-3 text-left hover:bg-accent/30 transition-colors items-center"
            >
              <div className="col-span-4">
                <div className="text-sm font-medium">{u.name}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Mail className="h-3 w-3" />
                  {u.email}
                </div>
              </div>
              <div className="col-span-3">
                <span className="text-[11px] uppercase font-medium bg-muted px-2 py-0.5 rounded">
                  {u.role.replace("_", " ")}
                </span>
              </div>
              <div className="col-span-3 flex flex-wrap gap-1">
                {u.modules.length === 0 ? (
                  <span className="text-xs text-muted-foreground">No access</span>
                ) : (
                  u.modules.map((m) => (
                    <span
                      key={m}
                      className="text-[10px] uppercase tracking-wide font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded"
                    >
                      {labelFor(m)}
                    </span>
                  ))
                )}
              </div>
              <div className="col-span-2 text-right">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    u.isActive
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {u.isActive ? "Active" : "Disabled"}
                </span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditingId(null)}>
        {editing && (
          <EditUserDialog
            user={editing}
            moduleOptions={moduleOptions}
            onClose={() => setEditingId(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function CreateUserDialog({
  onClose,
  moduleOptions,
}: {
  onClose: () => void;
  moduleOptions: ModuleOption[];
}) {
  const queryClient = useQueryClient();
  const create = useCreateBusinessUser();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"member" | "business_admin">("member");
  const [modules, setModules] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  function toggleMod(key: string) {
    setModules((prev) => (prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({ data: { name, email, password, role, modules } });
      await queryClient.invalidateQueries({ queryKey: getListBusinessUsersQueryKey() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Invite new user</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Full name</Label>
          <Input data-testid="user-name-input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label>Email</Label>
          <Input
            data-testid="user-email-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label>Password</Label>
          <Input
            data-testid="user-password-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </div>
        <div className="space-y-2">
          <Label>Role</Label>
          <select
            data-testid="user-role-select"
            value={role}
            onChange={(e) => setRole(e.target.value as "member" | "business_admin")}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="member">Member</option>
            <option value="business_admin">Business Admin</option>
          </select>
        </div>
        <div>
          <Label className="mb-2 block">Module access</Label>
          {moduleOptions.length === 0 && (
            <div className="text-xs text-muted-foreground">
              Your business has no modules enabled. Ask the platform admin to enable modules first.
            </div>
          )}
          <div className="space-y-2">
            {moduleOptions.map((o) => (
              <label key={o.key} className="flex items-center gap-2">
                <Checkbox checked={modules.includes(o.key)} onCheckedChange={() => toggleMod(o.key)} />
                <span className="text-sm">{o.label}</span>
              </label>
            ))}
          </div>
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending} data-testid="submit-user-button">
            {create.isPending ? "Creating…" : "Create user"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function EditUserDialog({
  user,
  moduleOptions,
  onClose,
}: {
  user: { id: number; name: string; role: string; modules: string[]; isActive: boolean };
  moduleOptions: ModuleOption[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const update = useUpdateBusinessUser();
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<"member" | "business_admin">(
    user.role === "business_admin" ? "business_admin" : "member",
  );
  const [modules, setModules] = useState<string[]>(user.modules);
  const [isActive, setIsActive] = useState(user.isActive);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function toggleMod(key: string) {
    setModules((prev) => (prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await update.mutateAsync({
        id: user.id,
        data: {
          name,
          role,
          modules,
          isActive,
          ...(password ? { password } : {}),
        },
      });
      await queryClient.invalidateQueries({ queryKey: getListBusinessUsersQueryKey() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <UserCog className="h-5 w-5" />
          Edit user
        </DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Full name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label>Role</Label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "member" | "business_admin")}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="member">Member</option>
            <option value="business_admin">Business Admin</option>
          </select>
        </div>
        <div>
          <Label className="mb-2 block">Module access</Label>
          <div className="space-y-2">
            {moduleOptions.map((o) => (
              <label key={o.key} className="flex items-center gap-2">
                <Checkbox checked={modules.includes(o.key)} onCheckedChange={() => toggleMod(o.key)} />
                <span className="text-sm">{o.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <Label htmlFor="active-switch">Active</Label>
          <Switch id="active-switch" checked={isActive} onCheckedChange={setIsActive} />
        </div>
        <div className="space-y-2">
          <Label>Reset password (leave blank to keep current)</Label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password"
            minLength={6}
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={update.isPending} data-testid="save-user-button">
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

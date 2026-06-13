import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListDepartments,
  useCreateDepartment,
  useUpdateDepartment,
  useDeleteDepartment,
  useListBuiltinDepartments,
  useUpdateBuiltinDepartment,
  getListDepartmentsQueryKey,
  getListBuiltinDepartmentsQueryKey,
  getListModulesQueryKey,
  getGetCurrentUserQueryKey,
  getListBusinessUsersQueryKey,
  type Department,
  type BuiltinDepartment,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2 } from "lucide-react";
import {
  DEPT_ICONS,
  DEPT_ACCENTS,
  deptIcon,
  deptAccent,
  DEFAULT_DEPT_ICON,
  DEFAULT_DEPT_ACCENT,
} from "@/lib/department-style";
import type { DepartmentIcon, DepartmentAccent } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

function IconAccentPicker({
  icon,
  accent,
  onIconChange,
  onAccentChange,
}: {
  icon: DepartmentIcon;
  accent: DepartmentAccent;
  onIconChange: (v: DepartmentIcon) => void;
  onAccentChange: (v: DepartmentAccent) => void;
}) {
  const activeAccent = deptAccent(accent);
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Icon</Label>
        <div className="grid grid-cols-8 gap-1.5">
          {DEPT_ICONS.map(({ value, Icon }) => {
            const selected = value === icon;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onIconChange(value)}
                data-testid={`icon-option-${value}`}
                aria-label={value}
                aria-pressed={selected}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors",
                  selected
                    ? cn(activeAccent.bg, activeAccent.text, "border-current")
                    : "border-input text-muted-foreground hover:bg-accent",
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-2">
        <Label>Color</Label>
        <div className="flex flex-wrap gap-2">
          {DEPT_ACCENTS.map(({ value, style }) => {
            const selected = value === accent;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onAccentChange(value)}
                data-testid={`accent-option-${value}`}
                aria-label={value}
                aria-pressed={selected}
                className={cn(
                  "h-7 w-7 rounded-full ring-offset-background transition-shadow",
                  style.swatch,
                  selected && "ring-2 ring-offset-2 ring-foreground",
                )}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function DepartmentsPage() {
  const { data: departments, isLoading } = useListDepartments();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const [renamingBuiltin, setRenamingBuiltin] = useState<BuiltinDepartment | null>(
    null,
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Departments</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your default departments and create custom ones. Control which
            users can access each.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="create-department-button">
              <Plus className="h-4 w-4 mr-2" />
              New Department
            </Button>
          </DialogTrigger>
          <CreateDepartmentDialog onClose={() => setCreateOpen(false)} />
        </Dialog>
      </div>

      <BuiltinDepartmentsSection onRename={setRenamingBuiltin} />

      <div>
        <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Custom departments
        </h2>
      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-12 px-4 py-2.5 border-b bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
          <div className="col-span-7">Name</div>
          <div className="col-span-3">Key</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>
        <div className="divide-y">
          {isLoading && (
            <div className="p-6 text-sm text-muted-foreground">Loading…</div>
          )}
          {departments?.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">
              No custom departments yet — create your first one.
            </div>
          )}
          {departments?.map((d) => {
            const Icon = deptIcon(d.icon);
            const accent = deptAccent(d.accent);
            return (
            <div
              key={d.id}
              data-testid={`department-row-${d.id}`}
              className="grid grid-cols-12 px-4 py-3 items-center"
            >
              <div className="col-span-7 flex items-center gap-2.5">
                <span
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md flex-shrink-0",
                    accent.bg,
                  )}
                >
                  <Icon className={cn("h-4 w-4", accent.text)} />
                </span>
                <span className="text-sm font-medium">{d.name}</span>
              </div>
              <div className="col-span-3">
                <span className="text-[11px] font-mono bg-muted px-2 py-0.5 rounded text-muted-foreground">
                  {d.key}
                </span>
              </div>
              <div className="col-span-2 flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditing(d)}
                  data-testid={`edit-department-${d.id}`}
                  aria-label="Rename department"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleting(d)}
                  data-testid={`delete-department-${d.id}`}
                  aria-label="Delete department"
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            );
          })}
        </div>
      </Card>
      </div>

      <Dialog
        open={renamingBuiltin !== null}
        onOpenChange={(o) => !o && setRenamingBuiltin(null)}
      >
        {renamingBuiltin && (
          <RenameBuiltinDialog
            department={renamingBuiltin}
            onClose={() => setRenamingBuiltin(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        {editing && (
          <EditDepartmentDialog
            department={editing}
            onClose={() => setEditing(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        {deleting && (
          <DeleteDepartmentDialog
            department={deleting}
            onClose={() => setDeleting(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function CreateDepartmentDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const create = useCreateDepartment();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<DepartmentIcon>(DEFAULT_DEPT_ICON);
  const [accent, setAccent] = useState<DepartmentAccent>(DEFAULT_DEPT_ACCENT);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({ data: { name, icon, accent } });
      await queryClient.invalidateQueries({
        queryKey: getListDepartmentsQueryKey(),
      });
      onClose();
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create department");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>New department</DialogTitle>
        <DialogDescription>
          Give the department a name. You can grant users access to it from the
          Users page.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Department name</Label>
          <Input
            data-testid="department-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            autoFocus
          />
        </div>
        <IconAccentPicker
          icon={icon}
          accent={accent}
          onIconChange={setIcon}
          onAccentChange={setAccent}
        />
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={create.isPending}
            data-testid="submit-department-button"
          >
            {create.isPending ? "Creating…" : "Create department"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function EditDepartmentDialog({
  department,
  onClose,
}: {
  department: Department;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const update = useUpdateDepartment();
  const [name, setName] = useState(department.name);
  const [icon, setIcon] = useState<DepartmentIcon>(
    (department.icon as DepartmentIcon) ?? DEFAULT_DEPT_ICON,
  );
  const [accent, setAccent] = useState<DepartmentAccent>(
    (department.accent as DepartmentAccent) ?? DEFAULT_DEPT_ACCENT,
  );
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await update.mutateAsync({ id: department.id, data: { name, icon, accent } });
      await queryClient.invalidateQueries({
        queryKey: getListDepartmentsQueryKey(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename department");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Edit department</DialogTitle>
        <DialogDescription>
          Update the name, icon, or color. The department's access key stays the
          same, so existing user access is preserved.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Department name</Label>
          <Input
            data-testid="edit-department-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            autoFocus
          />
        </div>
        <IconAccentPicker
          icon={icon}
          accent={accent}
          onIconChange={setIcon}
          onAccentChange={setAccent}
        />
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={update.isPending}
            data-testid="save-department-button"
          >
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function DeleteDepartmentDialog({
  department,
  onClose,
}: {
  department: Department;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const del = useDeleteDepartment();
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setError(null);
    try {
      await del.mutateAsync({ id: department.id });
      // Deleting revokes the department from every user, so refresh the
      // department list, the user list, and the current user (their nav may
      // change if they had access to this department).
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListDepartmentsQueryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: getListBusinessUsersQueryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetCurrentUserQueryKey(),
        }),
      ]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete department");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Delete “{department.name}”?</DialogTitle>
        <DialogDescription>
          This will permanently delete the department and revoke access from all
          users who currently have it. This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      {error && <div className="text-sm text-destructive">{error}</div>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={confirm}
          disabled={del.isPending}
          data-testid="confirm-delete-department-button"
        >
          {del.isPending ? "Deleting…" : "Delete department"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

// Invalidate everything that depends on built-in department state: the built-in
// list, the current user (whose allowedModules/nav change when a module is
// toggled), and the module catalog used by module pages.
async function invalidateBuiltin(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: getListBuiltinDepartmentsQueryKey(),
    }),
    queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getListModulesQueryKey() }),
  ]);
}

function BuiltinDepartmentsSection({
  onRename,
}: {
  onRename: (d: BuiltinDepartment) => void;
}) {
  const { data: builtins, isLoading } = useListBuiltinDepartments();
  const queryClient = useQueryClient();
  const update = useUpdateBuiltinDepartment();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(d: BuiltinDepartment, isActive: boolean) {
    setError(null);
    setBusyKey(d.key);
    try {
      await update.mutateAsync({ key: d.key, data: { isActive } });
      await invalidateBuiltin(queryClient);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update department",
      );
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div>
      <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">
        Default departments
      </h2>
      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-12 px-4 py-2.5 border-b bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
          <div className="col-span-7">Name</div>
          <div className="col-span-3">Status</div>
          <div className="col-span-2 text-right">Active</div>
        </div>
        <div className="divide-y">
          {isLoading && (
            <div className="p-6 text-sm text-muted-foreground">Loading…</div>
          )}
          {builtins?.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">
              Your business has no default departments enabled.
            </div>
          )}
          {builtins?.map((d) => {
            const Icon = deptIcon(d.icon);
            const accent = deptAccent(d.accent);
            const renamed = d.name !== d.defaultName;
            const comingSoon = d.status === "coming_soon";
            return (
              <div
                key={d.key}
                data-testid={`builtin-department-row-${d.key}`}
                className={cn(
                  "grid grid-cols-12 px-4 py-3 items-center",
                  !d.isActive && "opacity-60",
                )}
              >
                <div className="col-span-7 flex items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-md flex-shrink-0",
                      accent.bg,
                    )}
                  >
                    <Icon className={cn("h-4 w-4", accent.text)} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">
                        {d.name}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground"
                        onClick={() => onRename(d)}
                        data-testid={`rename-builtin-${d.key}`}
                        aria-label={`Rename ${d.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {renamed && (
                      <span className="text-[11px] text-muted-foreground">
                        Default: {d.defaultName}
                      </span>
                    )}
                  </div>
                </div>
                <div className="col-span-3 flex items-center gap-2">
                  {comingSoon ? (
                    <Badge variant="secondary">Coming soon</Badge>
                  ) : d.isActive ? (
                    <Badge variant="secondary">Enabled</Badge>
                  ) : (
                    <Badge variant="outline">Off</Badge>
                  )}
                </div>
                <div className="col-span-2 flex items-center justify-end">
                  <Switch
                    checked={d.isActive}
                    disabled={busyKey === d.key}
                    onCheckedChange={(v) => toggle(d, v)}
                    data-testid={`toggle-builtin-${d.key}`}
                    aria-label={`Toggle ${d.name}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      {error && <p className="text-sm text-destructive mt-2">{error}</p>}
      <p className="text-xs text-muted-foreground mt-2">
        Turning a department off hides it from every user in your business until
        you turn it back on.
      </p>
    </div>
  );
}

function RenameBuiltinDialog({
  department,
  onClose,
}: {
  department: BuiltinDepartment;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const update = useUpdateBuiltinDepartment();
  const [name, setName] = useState(department.name);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await update.mutateAsync({ key: department.key, data: { name } });
      await invalidateBuiltin(queryClient);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to rename department",
      );
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Rename “{department.name}”</DialogTitle>
        <DialogDescription>
          Change how this default department appears in the sidebar and switcher.
          The default name is “{department.defaultName}”.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Department name</Label>
          <Input
            data-testid="rename-builtin-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            autoFocus
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          {name !== department.defaultName && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setName(department.defaultName)}
            >
              Reset to default
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={update.isPending}
            data-testid="save-builtin-name-button"
          >
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

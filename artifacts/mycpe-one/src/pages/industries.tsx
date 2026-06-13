import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListIndustries,
  useCreateIndustry,
  useUpdateIndustry,
  useDeleteIndustry,
  getListIndustriesQueryKey,
  customFetch,
  ApiError,
  type Industry,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Star, X, Sparkles, Loader2 } from "lucide-react";

function SkillTagsInput({
  industryName,
  skills,
  onChange,
}: {
  industryName: string;
  skills: string[];
  onChange: (skills: string[]) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  function addSkill(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) return;
    onChange([...skills, trimmed]);
  }

  function removeSkill(skill: string) {
    onChange(skills.filter((s) => s !== skill));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkill(inputValue);
      setInputValue("");
    } else if (e.key === "Backspace" && inputValue === "" && skills.length > 0) {
      removeSkill(skills[skills.length - 1]);
    }
  }

  function handleBlur() {
    if (inputValue.trim()) {
      addSkill(inputValue);
      setInputValue("");
    }
  }

  async function suggestSkills() {
    if (!industryName.trim()) {
      setSuggestError("Enter an industry name first.");
      return;
    }
    setSuggesting(true);
    setSuggestError(null);
    setSuggestions([]);
    try {
      const data = await customFetch<{ skills?: string[] }>("/api/industries/suggest-skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ industryName: industryName.trim(), existingSkills: skills }),
      });
      const fresh = (data.skills ?? []).filter(
        (s) => !skills.some((e) => e.toLowerCase() === s.toLowerCase()),
      );
      if (fresh.length === 0) {
        setSuggestError("No new suggestions found.");
      } else {
        setSuggestions(fresh);
      }
    } catch (err) {
      console.error("[suggest-skills] caught error:", err);
      const status = (err as { status?: number }).status;
      const data = (err as { data?: { message?: string; error?: string } }).data;
      if (typeof status === "number") {
        if (status === 401) {
          setSuggestError("Session expired — please refresh the page and log in again.");
        } else if (status === 403) {
          setSuggestError("AI suggestions are not available for your account.");
        } else {
          setSuggestError(data?.message ?? data?.error ?? "Could not get suggestions.");
        }
      } else if (err instanceof Error) {
        setSuggestError(err.message || "Network error — could not reach the server.");
      } else {
        setSuggestError("Network error — could not reach the server.");
      }
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap gap-1.5 min-h-[42px] p-2 rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring cursor-text"
        onClick={() => (document.getElementById("skill-tag-input") as HTMLInputElement | null)?.focus()}
      >
        {skills.map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary"
          >
            {skill}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); removeSkill(skill); }}
              className="hover:text-destructive transition-colors"
              aria-label={`Remove ${skill}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id="skill-tag-input"
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={skills.length === 0 ? "Type a skill, press Enter or comma…" : ""}
          className="flex-1 min-w-[140px] text-sm bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={suggestSkills}
          disabled={suggesting}
          className="inline-flex items-center gap-1.5 text-xs text-violet-600 hover:text-violet-700 font-medium disabled:opacity-50 transition-colors"
        >
          {suggesting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {suggesting ? "Suggesting…" : "Suggest with AI"}
        </button>
        {suggestError && (
          <span className="text-xs text-muted-foreground">{suggestError}</span>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Click to add:</p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  addSkill(s);
                  setSuggestions((prev) => prev.filter((x) => x !== s));
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border border-dashed border-violet-300 text-violet-700 hover:bg-violet-50 transition-colors"
              >
                <Plus className="h-3 w-3" />
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function IndustriesPage() {
  const { data: industries, isLoading } = useListIndustries();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Industry | null>(null);
  const [deleting, setDeleting] = useState<Industry | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Industries</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Define the industries your talent pool covers. Each industry carries a
            default skill set used to categorize roles and candidates.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="create-industry-button">
              <Plus className="h-4 w-4 mr-2" />
              New Industry
            </Button>
          </DialogTrigger>
          <CreateIndustryDialog onClose={() => setCreateOpen(false)} />
        </Dialog>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="grid grid-cols-12 px-4 py-2.5 border-b bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
          <div className="col-span-4">Name</div>
          <div className="col-span-5">Skills</div>
          <div className="col-span-1 text-center">Active</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>
        <div className="divide-y">
          {isLoading && (
            <div className="p-6 text-sm text-muted-foreground">Loading…</div>
          )}
          {!isLoading && industries?.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">
              No industries yet — create your first one.
            </div>
          )}
          {industries?.map((ind) => (
            <div
              key={ind.id}
              data-testid={`industry-row-${ind.id}`}
              className="grid grid-cols-12 px-4 py-3 items-center gap-2"
            >
              <div className="col-span-4 flex items-center gap-2">
                <span className="text-sm font-medium">{ind.name}</span>
                {ind.isDefault && (
                  <Badge
                    variant="outline"
                    className="border-amber-200 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
                  >
                    <Star className="h-3 w-3 mr-1" />
                    Default
                  </Badge>
                )}
              </div>
              <div className="col-span-5 flex flex-wrap gap-1">
                {ind.skills.slice(0, 5).map((s) => (
                  <Badge key={s} variant="secondary" className="font-normal">
                    {s}
                  </Badge>
                ))}
                {ind.skills.length > 5 && (
                  <Badge variant="outline" className="font-normal">
                    +{ind.skills.length - 5}
                  </Badge>
                )}
                {ind.skills.length === 0 && (
                  <span className="text-xs text-muted-foreground">No skills</span>
                )}
              </div>
              <div className="col-span-1 flex justify-center">
                {ind.isActive ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    On
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    Off
                  </Badge>
                )}
              </div>
              <div className="col-span-2 flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditing(ind)}
                  data-testid={`edit-industry-${ind.id}`}
                  aria-label="Edit industry"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleting(ind)}
                  data-testid={`delete-industry-${ind.id}`}
                  aria-label="Delete industry"
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        {editing && (
          <EditIndustryDialog
            industry={editing}
            onClose={() => setEditing(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        {deleting && (
          <DeleteIndustryDialog
            industry={deleting}
            onClose={() => setDeleting(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function CreateIndustryDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const create = useCreateIndustry();
  const [name, setName] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({ data: { name: name.trim(), skills } });
      await queryClient.invalidateQueries({ queryKey: getListIndustriesQueryKey() });
      onClose();
      setName("");
      setSkills([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create industry");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>New industry</DialogTitle>
        <DialogDescription>
          Add an industry and its default skills.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Industry name</Label>
          <Input
            data-testid="industry-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoFocus
            placeholder="e.g. Accounting"
          />
        </div>
        <div className="space-y-2">
          <Label>Default skills</Label>
          <SkillTagsInput industryName={name} skills={skills} onChange={setSkills} />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={create.isPending}
            data-testid="submit-industry-button"
          >
            {create.isPending ? "Creating…" : "Create industry"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function EditIndustryDialog({
  industry,
  onClose,
}: {
  industry: Industry;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const update = useUpdateIndustry();
  const [name, setName] = useState(industry.name);
  const [skills, setSkills] = useState<string[]>(industry.skills);
  const [isActive, setIsActive] = useState(industry.isActive);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await update.mutateAsync({ id: industry.id, data: { name: name.trim(), skills, isActive } });
      await queryClient.invalidateQueries({ queryKey: getListIndustriesQueryKey() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update industry");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Edit industry</DialogTitle>
        <DialogDescription>
          Update the name, default skills, or active status.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Industry name</Label>
          <Input
            data-testid="edit-industry-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoFocus
          />
        </div>
        <div className="space-y-2">
          <Label>Default skills</Label>
          <SkillTagsInput industryName={name} skills={skills} onChange={setSkills} />
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <Label className="text-sm">Active</Label>
            <p className="text-xs text-muted-foreground">
              Inactive industries are hidden from job and profile forms.
            </p>
          </div>
          <Switch
            checked={isActive}
            onCheckedChange={setIsActive}
            data-testid="edit-industry-active-switch"
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={update.isPending}
            data-testid="save-industry-button"
          >
            {update.isPending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function DeleteIndustryDialog({
  industry,
  onClose,
}: {
  industry: Industry;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const del = useDeleteIndustry();
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setError(null);
    try {
      await del.mutateAsync({ id: industry.id });
      await queryClient.invalidateQueries({ queryKey: getListIndustriesQueryKey() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete industry");
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Delete "{industry.name}"?</DialogTitle>
        <DialogDescription>
          This will permanently delete the industry. Jobs and candidates already
          tagged with it keep their existing label. This cannot be undone.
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
          data-testid="confirm-delete-industry-button"
        >
          {del.isPending ? "Deleting…" : "Delete industry"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

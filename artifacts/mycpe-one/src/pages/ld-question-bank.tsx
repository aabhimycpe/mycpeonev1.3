import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Plus,
  Pencil,
  Trash2,
  GraduationCap,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  BookOpen,
  X,
  Info,
  Settings,
} from "lucide-react";
import {
  useListAssessmentProfiles,
  useCreateAssessmentProfile,
  useUpdateAssessmentProfile,
  useDeleteAssessmentProfile,
  useListProfileItems,
  useSetProfileItems,
  useListQuestionBankItems,
  useCreateQuestionBankItem,
  useUpdateQuestionBankItem,
  useBulkSetQuestionStatus,
  useGenerateQuestionBankItems,
  useGetAssessmentSettings,
  useUpdateAssessmentSettings,
  getListAssessmentProfilesQueryKey,
  getListQuestionBankItemsQueryKey,
  getListProfileItemsQueryKey,
  getGetAssessmentSettingsQueryKey,
  customFetch,
  type AssessmentProfile,
  type QuestionBankItem,
  type GenerateQuestionsResult,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

type SourceMode = "auto" | "bank";
type Difficulty = "easy" | "medium" | "hard";

const SOURCE_LABEL: Record<SourceMode, string> = {
  auto: "Auto (AI-generated)",
  bank: "Bank (curated only)",
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

export default function LdQuestionBankPage() {
  const { toast } = useToast();
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [editingProfile, setEditingProfile] = useState<AssessmentProfile | null>(null);
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const profilesQ = useListAssessmentProfiles();
  // MCQs page shows only MCQ-category profiles. Simulation profiles live on the
  // separate Simulations page; a profile is exactly one category.
  const profiles = (profilesQ.data ?? []).filter(
    (p) => (p.assessmentCategory ?? "mcq") === "mcq",
  );
  const selectedProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-amber-500" />
            MCQs
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Author and AI-generate multiple-choice questions, group them into
            assessment profiles, and control how candidate screening quizzes are
            sourced.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setShowSettings(true)}
            title="Screening settings"
            aria-label="Screening settings"
          >
            <Settings className="h-4 w-4" />
          </Button>
          <Button onClick={() => setCreatingProfile(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            New profile
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
        <aside className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground px-1">
            Assessment profiles
          </h2>
          {profilesQ.isLoading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No profiles yet. Create one to start curating questions.
            </div>
          ) : (
            <ul className="space-y-2">
              {profiles.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedProfileId(p.id)}
                    className={`w-full text-left rounded-lg border p-3 transition hover:bg-muted/40 ${
                      p.id === selectedProfileId
                        ? "border-primary ring-1 ring-primary"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">
                        {p.name}
                      </span>
                      {!p.isActive && (
                        <Badge variant="secondary" className="text-[10px]">
                          inactive
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABEL[p.sourceMode as SourceMode]}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {p.curatedApprovedCount} approved · {p.questionCount} per
                        quiz
                      </span>
                    </div>
                    {p.lowPool && p.sourceMode === "bank" && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        Thin pool — quizzes will be AI-topped up.
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="min-w-0">
          {selectedProfile ? (
            <ProfileWorkspace
              profile={selectedProfile}
              onEdit={() => setEditingProfile(selectedProfile)}
              onDeleted={() => setSelectedProfileId(null)}
            />
          ) : (
            <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
              <BookOpen className="h-8 w-8 mx-auto mb-3 opacity-50" />
              Select a profile to manage its MCQs or run AI generation.
            </div>
          )}
        </section>
      </div>

      {(creatingProfile || editingProfile) && (
        <ProfileDialog
          existing={editingProfile}
          onClose={() => {
            setCreatingProfile(false);
            setEditingProfile(null);
          }}
          onSaved={(id) => {
            setCreatingProfile(false);
            setEditingProfile(null);
            if (id) setSelectedProfileId(id);
          }}
        />
      )}

      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Default screening policy
            </DialogTitle>
          </DialogHeader>
          <ScreeningPolicyBody profiles={profiles} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ScreeningPolicyBody({ profiles }: { profiles: AssessmentProfile[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settingsQ = useGetAssessmentSettings();
  const update = useUpdateAssessmentSettings();
  const settings = settingsQ.data;

  const save = async (
    policy: "auto_screen" | "no_screening" | "default_profile",
    defaultProfileId: number | null,
  ) => {
    try {
      await update.mutateAsync({
        data: { screeningPolicy: policy, defaultProfileId },
      });
      await queryClient.invalidateQueries({
        queryKey: getGetAssessmentSettingsQueryKey(),
      });
      toast({ title: "Screening policy saved" });
    } catch (err) {
      toast({ title: "Couldn't save policy", description: errMsg(err), variant: "destructive" });
    }
  };

  if (settingsQ.isLoading || !settings) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading screening policy…
      </div>
    );
  }

  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">
        Governs job postings that have no assessment attached. Individual jobs and
        profiles can still override the question source.
      </p>
      <div className="flex flex-col gap-3">
        <div className="space-y-1.5">
          <Label>Policy</Label>
          <Select
            value={settings.screeningPolicy}
            onValueChange={(v) =>
              save(
                v as "auto_screen" | "no_screening" | "default_profile",
                v === "default_profile" ? settings.defaultProfileId : null,
              )
            }
          >
            <SelectTrigger className="w-[260px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto_screen">
                Auto-screen (AI-generated quiz)
              </SelectItem>
              <SelectItem value="no_screening">No screening</SelectItem>
              <SelectItem value="default_profile">
                Use a default profile
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        {settings.screeningPolicy === "default_profile" && (
          <div className="space-y-1.5">
            <Label>Default profile</Label>
            <Select
              value={settings.defaultProfileId ? String(settings.defaultProfileId) : ""}
              onValueChange={(v) => save("default_profile", Number(v))}
            >
              <SelectTrigger className="w-[260px]">
                <SelectValue placeholder="Pick a profile" />
              </SelectTrigger>
              <SelectContent>
                {profiles
                  .filter((p) => p.isActive)
                  .map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {update.isPending && (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground mb-2" />
        )}
      </div>
    </div>
  );
}

function ProfileWorkspace({
  profile,
  onEdit,
  onDeleted,
}: {
  profile: AssessmentProfile;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const del = useDeleteAssessmentProfile();

  const remove = async () => {
    if (!window.confirm(`Delete profile "${profile.name}"? Questions are kept in the bank.`)) {
      return;
    }
    try {
      await del.mutateAsync({ id: profile.id });
      await queryClient.invalidateQueries({
        queryKey: getListAssessmentProfilesQueryKey(),
      });
      toast({ title: "Profile deleted" });
      onDeleted();
    } catch (err) {
      toast({ title: "Couldn't delete", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold truncate">{profile.name}</h2>
            {profile.description && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {profile.description}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{SOURCE_LABEL[profile.sourceMode as SourceMode]}</Badge>
              <Badge variant="secondary">{profile.questionCount} questions / quiz</Badge>
              <Badge variant="secondary">pass ≥ {profile.passScore}%</Badge>
              {profile.skills.map((s) => (
                <Badge key={s} variant="outline" className="text-[10px]">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Button variant="ghost" size="sm" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={remove}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="bank">
        <TabsList>
          <TabsTrigger value="bank">MCQs</TabsTrigger>
          <TabsTrigger value="generate">AI Generate</TabsTrigger>
        </TabsList>
        <TabsContent value="bank" className="mt-4">
          <BankTab profile={profile} />
        </TabsContent>
        <TabsContent value="generate" className="mt-4">
          <GenerateTab profile={profile} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-foreground",
  in_review: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  archived: "bg-rose-100 text-rose-800",
};

function BankTab({ profile }: { profile: AssessmentProfile }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [authoring, setAuthoring] = useState(false);
  const [editingItem, setEditingItem] = useState<QuestionBankItem | null>(null);

  const itemsQ = useListQuestionBankItems({ profileId: profile.id });
  const curatedQ = useListProfileItems(profile.id);
  const bulk = useBulkSetQuestionStatus();
  const setCuration = useSetProfileItems();

  const allItems = itemsQ.data ?? [];
  const curatedIds = useMemo(
    () => new Set((curatedQ.data ?? []).map((i) => i.id)),
    [curatedQ.data],
  );

  const items = allItems.filter((it) => {
    if (statusFilter !== "all" && it.status !== statusFilter) return false;
    if (search.trim() && !it.question.toLowerCase().includes(search.toLowerCase()))
      return false;
    return true;
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListQuestionBankItemsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListProfileItemsQueryKey(profile.id) }),
      queryClient.invalidateQueries({ queryKey: getListAssessmentProfilesQueryKey() }),
    ]);
  };

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkStatus = async (status: "approved" | "archived" | "in_review") => {
    if (selected.size === 0) return;
    try {
      await bulk.mutateAsync({ data: { ids: Array.from(selected), status } });
      await refresh();
      setSelected(new Set());
      toast({ title: `Marked ${status.replace("_", " ")}` });
    } catch (err) {
      toast({ title: "Bulk action failed", description: errMsg(err), variant: "destructive" });
    }
  };

  const toggleCuration = async (item: QuestionBankItem) => {
    const next = new Set(curatedIds);
    if (next.has(item.id)) next.delete(item.id);
    else next.add(item.id);
    try {
      await setCuration.mutateAsync({
        id: profile.id,
        data: { itemIds: Array.from(next) },
      });
      await refresh();
    } catch (err) {
      toast({ title: "Couldn't update curation", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="in_review">In review</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Search questions…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="ml-auto flex items-center gap-2">
          {selected.size > 0 && (
            <>
              <span className="text-xs text-muted-foreground">
                {selected.size} selected
              </span>
              <Button size="sm" variant="outline" onClick={() => bulkStatus("approved")}>
                Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => bulkStatus("archived")}>
                Archive
              </Button>
            </>
          )}
          <Button size="sm" onClick={() => setAuthoring(true)}>
            <Plus className="h-4 w-4 mr-1" /> Author
          </Button>
        </div>
      </div>

      {profile.sourceMode === "auto" && (
        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            This profile’s source is <strong>Auto (AI-generated)</strong> — live
            candidate quizzes are generated fresh each time and won’t draw from this
            bank. Approving questions here has no effect until you switch the source
            to <strong>Bank</strong> (via Edit).
          </span>
        </div>
      )}

      {profile.sourceMode === "bank" && profile.lowPool && (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4" />
            This profile has fewer than {profile.questionCount} approved & curated
            questions. Live quizzes will be topped up with AI questions until the
            pool is filled.
          </div>
        )}

      {itemsQ.isLoading ? (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
          No questions match. Author one or generate with AI.
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li
              key={it.id}
              className="rounded-lg border p-3 hover:bg-muted/30"
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selected.has(it.id)}
                  onCheckedChange={() => toggle(it.id)}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{it.question}</div>
                  <ol className="mt-1 space-y-0.5">
                    {it.options.map((opt, i) => (
                      <li
                        key={i}
                        className={`text-xs ${
                          i === it.correctIndex
                            ? "text-emerald-700 font-medium"
                            : "text-muted-foreground"
                        }`}
                      >
                        {String.fromCharCode(65 + i)}. {opt}
                        {i === it.correctIndex ? " ✓" : ""}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        STATUS_TONE[it.status] ?? "bg-muted"
                      }`}
                    >
                      {it.status.replace("_", " ")}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {it.difficulty}
                    </Badge>
                    {it.skill && (
                      <Badge variant="outline" className="text-[10px]">
                        {it.skill}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px]">
                      {it.source}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    onClick={() => setEditingItem(it)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={curatedIds.has(it.id)}
                      disabled={it.status !== "approved" && !curatedIds.has(it.id)}
                      onCheckedChange={() => toggleCuration(it)}
                    />
                    in profile
                  </label>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(authoring || editingItem) && (
        <ItemDialog
          profileId={profile.id}
          existing={editingItem}
          onClose={() => {
            setAuthoring(false);
            setEditingItem(null);
          }}
          onSaved={async () => {
            setAuthoring(false);
            setEditingItem(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function ItemDialog({
  profileId,
  existing,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();
  const [question, setQuestion] = useState(existing?.question ?? "");
  const [options, setOptions] = useState<string[]>(
    existing?.options ?? ["", "", "", ""],
  );
  const [correctIndex, setCorrectIndex] = useState(existing?.correctIndex ?? 0);
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (existing?.difficulty as Difficulty) ?? "medium",
  );
  const pending = create.isPending || update.isPending;

  const setOpt = (i: number, v: string) =>
    setOptions((prev) => prev.map((o, idx) => (idx === i ? v : o)));

  const save = async () => {
    const cleaned = options.map((o) => o.trim());
    if (!question.trim() || cleaned.filter((o) => o).length < 2) {
      toast({
        title: "A question and at least two options are required.",
        variant: "destructive",
      });
      return;
    }
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: existing!.id,
          data: { question, options: cleaned, correctIndex, skill, difficulty },
        });
      } else {
        await create.mutateAsync({
          data: { profileId, question, options: cleaned, correctIndex, skill, difficulty },
        });
      }
      toast({ title: isEdit ? "Question updated" : "Question added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit question" : "Author question"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Question</Label>
            <Textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>Options (select the correct one)</Label>
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct"
                  checked={correctIndex === i}
                  onChange={() => setCorrectIndex(i)}
                />
                <Input
                  value={opt}
                  onChange={(e) => setOpt(i, e.target.value)}
                  placeholder={`Option ${String.fromCharCode(65 + i)}`}
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GenerateTab({ profile }: { profile: AssessmentProfile }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const generate = useGenerateQuestionBankItems();
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty | "mixed">("mixed");
  const [additionalContext, setAdditionalContext] = useState("");
  const [result, setResult] = useState<GenerateQuestionsResult | null>(null);

  const run = async () => {
    try {
      const res = await generate.mutateAsync({
        data: {
          profileId: profile.id,
          skills: profile.skills,
          additionalContext: additionalContext.trim() || undefined,
          count,
          difficulty: difficulty === "mixed" ? undefined : difficulty,
        },
      });
      setResult(res);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListQuestionBankItemsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAssessmentProfilesQueryKey() }),
      ]);
      toast({
        title: `Generated ${res.created} question${res.created === 1 ? "" : "s"}`,
        description:
          res.duplicatesSkipped > 0
            ? `${res.duplicatesSkipped} duplicate(s) skipped.`
            : "Review and approve them in the MCQs tab.",
      });
    } catch (err) {
      toast({ title: "Generation failed", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">Generate questions with AI</h3>
      </div>
      <p className="text-xs text-muted-foreground max-w-2xl">
        New questions land in the review queue (status “in review”) so you can vet
        them before approving. Skills are taken from this profile
        {profile.skills.length > 0 ? `: ${profile.skills.join(", ")}` : ""}.
      </p>
      {profile.sourceMode === "auto" && (
        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            This profile’s source is <strong>Auto (AI-generated)</strong>, so live
            candidate quizzes are generated fresh each time and won’t use this bank.
            Questions you build here are saved for later — switch the source to{" "}
            <strong>Bank</strong> (via Edit) to actually use them in quizzes.
          </span>
        </div>
      )}
      <div className="flex flex-wrap gap-3 items-end">
        <div className="space-y-1.5">
          <Label>How many</Label>
          <Input
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className="w-24"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Difficulty</Label>
          <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty | "mixed")}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mixed">Mixed</SelectItem>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 w-full">
          <Label>Additional context (optional)</Label>
          <Textarea
            value={additionalContext}
            onChange={(e) => setAdditionalContext(e.target.value)}
            placeholder="e.g. Focus on practical application, use scenario-based questions, target senior-level understanding…"
            rows={3}
            className="resize-none"
          />
        </div>
        <Button onClick={run} disabled={generate.isPending} className="self-end">
          {generate.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
          Generate
        </Button>
      </div>
      {result && (
        <div className="rounded-md border bg-muted/30 p-3 text-xs">
          Requested {result.requested} · generated {result.generated} · created{" "}
          {result.created} · duplicates skipped {result.duplicatesSkipped}. Head to
          the MCQs tab (filter “In review”) to approve them.
        </div>
      )}
    </div>
  );
}

function ProfileDialog({
  existing,
  onClose,
  onSaved,
}: {
  existing: AssessmentProfile | null;
  onClose: () => void;
  onSaved: (id: number | null) => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const create = useCreateAssessmentProfile();
  const update = useUpdateAssessmentProfile();
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [skills, setSkills] = useState<string[]>(existing?.skills ?? []);
  const [skillInput, setSkillInput] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>(
    (existing?.sourceMode as SourceMode) ?? "auto",
  );

  const addSkills = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSkills((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((e) => e.toLowerCase() === p.toLowerCase())) next.push(p);
      }
      return next;
    });
  };

  const removeSkill = (skill: string) =>
    setSkills((prev) => prev.filter((s) => s !== skill));

  const suggestSkills = async () => {
    if (!name.trim()) {
      toast({
        title: "Enter a profile name first — suggestions are based on it.",
        variant: "destructive",
      });
      return;
    }
    setSuggesting(true);
    try {
      const data = await customFetch<{ skills?: string[] }>(
        "/api/ld/assessment-profiles/suggest-skills",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), existingSkills: skills }),
        },
      );
      const fresh: string[] = [];
      for (const raw of data.skills ?? []) {
        const s = raw.trim();
        if (!s) continue;
        const dup =
          skills.some((e) => e.toLowerCase() === s.toLowerCase()) ||
          fresh.some((e) => e.toLowerCase() === s.toLowerCase());
        if (!dup) fresh.push(s);
      }
      if (fresh.length === 0) {
        toast({ title: "No new skills to add." });
      } else {
        setSkills((prev) => [...prev, ...fresh]);
        toast({ title: `Added ${fresh.length} suggested skill${fresh.length > 1 ? "s" : ""}.` });
      }
    } catch (err) {
      toast({
        title: "Couldn't get suggestions",
        description: errMsg(err),
        variant: "destructive",
      });
    } finally {
      setSuggesting(false);
    }
  };
  const [questionCount, setQuestionCount] = useState(existing?.questionCount ?? 5);
  const [passScore, setPassScore] = useState(existing?.passScore ?? 60);
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const mix = existing?.difficultyMix ?? {};
  const [easy, setEasy] = useState(Number(mix.easy ?? 0));
  const [medium, setMedium] = useState(Number(mix.medium ?? 0));
  const [hard, setHard] = useState(Number(mix.hard ?? 0));
  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!name.trim()) {
      toast({ title: "A profile name is required.", variant: "destructive" });
      return;
    }
    const pending = skillInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedSkills = [...skills];
    for (const p of pending) {
      if (!parsedSkills.some((e) => e.toLowerCase() === p.toLowerCase())) {
        parsedSkills.push(p);
      }
    }
    if (parsedSkills.length === 0) {
      toast({
        title: "Add at least one skill or topic — it's used to generate questions.",
        variant: "destructive",
      });
      return;
    }
    const difficultyMix: Record<string, number> = {};
    if (easy > 0) difficultyMix.easy = easy;
    if (medium > 0) difficultyMix.medium = medium;
    if (hard > 0) difficultyMix.hard = hard;
    const data = {
      name: name.trim(),
      description: description.trim(),
      assessmentCategory: "mcq" as const,
      skills: parsedSkills,
      sourceMode,
      questionCount,
      passScore,
      difficultyMix,
      isActive,
    };
    try {
      let id: number | null = existing?.id ?? null;
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data });
      } else {
        const created = await create.mutateAsync({ data });
        id = created.id;
      }
      await queryClient.invalidateQueries({
        queryKey: getListAssessmentProfilesQueryKey(),
      });
      toast({ title: isEdit ? "Profile updated" : "Profile created" });
      onSaved(id);
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit profile" : "New profile"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Frontend Engineer Screening"
            />
          </div>
          <div className="space-y-1.5">
            <Label>
              Description{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="e.g. Core JavaScript, React, and problem-solving assessment for mid-level frontend candidates"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>
                Skills / topics <span className="text-destructive">*</span>
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={suggestSkills}
                disabled={suggesting}
              >
                {suggesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Suggest skills
              </Button>
            </div>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <Badge key={s} variant="secondary" className="gap-1 pr-1">
                    {s}
                    <button
                      type="button"
                      onClick={() => removeSkill(s)}
                      className="rounded-sm opacity-60 hover:opacity-100"
                      aria-label={`Remove ${s}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <Input
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addSkills(skillInput);
                  setSkillInput("");
                } else if (
                  e.key === "Backspace" &&
                  skillInput === "" &&
                  skills.length > 0
                ) {
                  removeSkill(skills[skills.length - 1]);
                }
              }}
              onBlur={() => {
                if (skillInput.trim()) {
                  addSkills(skillInput);
                  setSkillInput("");
                }
              }}
              placeholder="Type a skill and press Enter — e.g. JavaScript"
            />
            <p className="text-[11px] text-muted-foreground">
              Used to generate and tag questions — add at least one. Press Enter or
              comma to add; click × to remove.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Source mode</Label>
              <Select value={sourceMode} onValueChange={(v) => setSourceMode(v as SourceMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Questions / quiz</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={questionCount}
                onChange={(e) =>
                  setQuestionCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pass score %</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={passScore}
                onChange={(e) =>
                  setPassScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground -mt-1">
            Source mode: where quiz questions come from — Auto (AI generates fresh
            each time) or Bank (your approved questions, AI tops up only if short).
          </p>
          <div className="space-y-1.5">
            <Label>Difficulty mix (optional)</Label>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="text-[11px] text-muted-foreground">Easy</span>
                <Input
                  type="number"
                  min={0}
                  value={easy}
                  onChange={(e) => setEasy(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">Medium</span>
                <Input
                  type="number"
                  min={0}
                  value={medium}
                  onChange={(e) => setMedium(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">Hard</span>
                <Input
                  type="number"
                  min={0}
                  value={hard}
                  onChange={(e) => setHard(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Target Easy/Medium/Hard split for every quiz — applied whether
              questions are AI-generated (Auto) or drawn from your bank (Bank). The
              ratio is scaled automatically to your quiz length. Leave all at 0 for
              no preference.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={isActive}
              onCheckedChange={(c) => setIsActive(c === true)}
            />
            Active
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

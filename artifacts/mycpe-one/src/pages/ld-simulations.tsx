import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Plus,
  Pencil,
  Trash2,
  Boxes,
  Sparkles,
  AlertTriangle,
  BookOpen,
  X,
  Info,
  Eye,
  ChevronUp,
  ChevronDown,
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
  getListAssessmentProfilesQueryKey,
  getListQuestionBankItemsQueryKey,
  getListProfileItemsQueryKey,
  customFetch,
  type AssessmentProfile,
  type QuestionBankItem,
  type GenerateQuestionsResult,
  type MatchingOption,
  type TableConstructionColumn,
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
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";

type SourceMode = "auto" | "bank";
type Difficulty = "easy" | "medium" | "hard";
type PartialCredit = "proportional" | "all_or_nothing";
type SimType = "matching" | "table_construction" | "structured_form" | "ordering" | "annotation_select" | "stateful_lab";

// Helper to narrow the generated oneOf payload types.
type MatchingPayloadShape = { prompt?: string; left?: MatchingOption[]; right?: MatchingOption[]; partialCredit?: string };
type TcValidationRule = { type: "sum_equal"; colIds: string[]; expected: number } | { type: "min_rows"; n: number };
type TcPayloadShape = { prompt?: string; type?: string; columns?: TableConstructionColumn[]; contextRows?: { cells: Record<string, unknown> }[]; validationRules?: TcValidationRule[] };
function asMatchingPayload(p: unknown): MatchingPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as MatchingPayloadShape;
  if (Array.isArray(o.left) || Array.isArray(o.right)) return o;
  return undefined;
}
function asTcPayload(p: unknown): TcPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as TcPayloadShape;
  if (o.type === "table_construction" || Array.isArray(o.columns)) return o;
  return undefined;
}
type SfFieldShape = { id: string; label: string; inputType: string; prefillValue?: string; formula?: string; inputSlotId?: string; prefix?: string; suffix?: string; options?: string[] };
type SfPayloadShape = { type?: string; prompt?: string; fields?: SfFieldShape[] };
function asSfPayload(p: unknown): SfPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as SfPayloadShape;
  if (o.type === "structured_form" || Array.isArray(o.fields)) return o;
  return undefined;
}
type OrdItemShape = { id: string; label: string; hint?: string };
type OrdPayloadShape = { type?: string; prompt?: string; items?: OrdItemShape[] };
function asOrderingPayload(p: unknown): OrdPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as OrdPayloadShape;
  if (o.type === "ordering" || Array.isArray(o.items)) return o;
  return undefined;
}

type AnnSpanShape = { id: string; start: number; end: number; label?: string };
type AnnPayloadShape = {
  type?: string;
  prompt?: string;
  documentText?: string;
  spans?: AnnSpanShape[];
  maxSelections?: number;
  explanationRequired?: boolean;
};
function asAnnotationPayload(p: unknown): AnnPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as AnnPayloadShape;
  if (o.type === "annotation_select" || Array.isArray(o.spans)) return o;
  return undefined;
}

const SOURCE_LABEL: Record<SourceMode, string> = {
  auto: "Auto (AI-generated)",
  bank: "Bank (curated only)",
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

export default function LdSimulationsPage() {
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [editingProfile, setEditingProfile] = useState<AssessmentProfile | null>(null);
  const [creatingProfile, setCreatingProfile] = useState(false);

  const profilesQ = useListAssessmentProfiles();
  // Simulations page shows only simulation-category profiles. A profile is
  // exactly one category — MCQ profiles live on the separate MCQs page.
  const profiles = (profilesQ.data ?? []).filter(
    (p) => p.assessmentCategory === "simulation",
  );
  const selectedProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Boxes className="h-6 w-6 text-violet-500" />
            Simulations
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Author and AI-generate interactive simulation tasks (starting with
            matching exercises), group them into assessment profiles, and control
            how candidate screening simulations are sourced.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreatingProfile(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            New profile
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
        <aside className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground px-1">
            Simulation profiles
          </h2>
          {profilesQ.isLoading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No profiles yet. Create one to start building simulations.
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
                        simulation
                      </span>
                    </div>
                    {p.lowPool && p.sourceMode === "bank" && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        Thin pool — simulations will be AI-topped up.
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
              Select a profile to manage its simulations or run AI generation.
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
    if (!window.confirm(`Delete profile "${profile.name}"? Simulations are kept in the bank.`)) {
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
              <Badge variant="secondary">{profile.questionCount} tasks / simulation</Badge>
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
          <TabsTrigger value="bank">Simulations</TabsTrigger>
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
  const [previewingItem, setPreviewingItem] = useState<QuestionBankItem | null>(null);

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
    if (search.trim()) {
      const hay = `${it.question} ${it.payload?.prompt ?? ""}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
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
          placeholder="Search simulations…"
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
            candidate simulations are generated fresh each time and won’t draw from
            this bank. Approving tasks here has no effect until you switch the source
            to <strong>Bank</strong> (via Edit).
          </span>
        </div>
      )}

      {profile.sourceMode === "bank" && profile.lowPool && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4" />
          This profile has fewer than {profile.questionCount} approved & curated
          tasks. Live simulations will be topped up with AI tasks until the pool is
          filled.
        </div>
      )}

      {itemsQ.isLoading ? (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
          No simulations match. Author one or generate with AI.
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="rounded-lg border p-3 hover:bg-muted/30">
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selected.has(it.id)}
                  onCheckedChange={() => toggle(it.id)}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {(asMatchingPayload(it.payload) ?? asTcPayload(it.payload) ?? asSfPayload(it.payload) ?? asOrderingPayload(it.payload) ?? asAnnotationPayload(it.payload))?.prompt || it.question || "Simulation task"}
                  </div>
                  {it.itemType === "table_construction"
                    ? <TableConstructionSummary item={it} />
                    : it.itemType === "structured_form"
                      ? <StructuredFormSummary item={it} />
                      : it.itemType === "ordering"
                        ? <OrderingSummary item={it} />
                        : it.itemType === "annotation_select"
                          ? <AnnotationSummary item={it} />
                          : it.itemType === "stateful_lab"
                            ? <StatefulLabSummary item={it} />
                            : <MatchingSummary item={it} />
                  }
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {it.itemType ?? "matching"}
                    </Badge>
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
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      title="Preview as candidate"
                      onClick={() => setPreviewingItem(it)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => setEditingItem(it)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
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

      {previewingItem && (
        <SimulationPreviewDialog
          item={previewingItem}
          onClose={() => setPreviewingItem(null)}
        />
      )}
    </div>
  );
}

function MatchingSummary({ item }: { item: QuestionBankItem }) {
  const mp = asMatchingPayload(item.payload);
  const left = mp?.left ?? [];
  const right = mp?.right ?? [];
  const pairs = (item.answerKey as { pairs?: { leftId: string; rightId: string }[] } | undefined)?.pairs ?? [];
  const rightById = new Map(right.map((r) => [r.id, r.label]));
  const pairByLeft = new Map(pairs.map((p) => [p.leftId, p.rightId]));
  return (
    <ol className="mt-1 space-y-0.5">
      {left.map((l) => {
        const rid = pairByLeft.get(l.id);
        const rLabel = rid ? rightById.get(rid) : undefined;
        return (
          <li key={l.id} className="text-xs text-muted-foreground">
            {l.label}
            {rLabel ? (
              <span className="text-emerald-700 font-medium"> → {rLabel}</span>
            ) : (
              <span className="text-rose-600"> → (unmatched)</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function TableConstructionSummary({ item }: { item: QuestionBankItem }) {
  const tcp = asTcPayload(item.payload);
  const columns = tcp?.columns ?? [];
  const expectedRows = (item.answerKey as { expectedRows?: { cells: Record<string, unknown> }[] } | undefined)?.expectedRows ?? [];
  if (columns.length === 0 && expectedRows.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-0.5">No table data</p>;
  }
  return (
    <div className="mt-1 overflow-x-auto">
      <table className="text-xs border-collapse min-w-0">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.id} className="px-2 py-0.5 border border-border text-left font-medium text-muted-foreground bg-muted/40">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {expectedRows.map((row, ri) => (
            <tr key={ri}>
              {columns.map((c) => (
                <td key={c.id} className="px-2 py-0.5 border border-border text-muted-foreground">
                  {String(row.cells[c.id] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StructuredFormSummary({ item }: { item: QuestionBankItem }) {
  const sfp = asSfPayload(item.payload);
  const fields = sfp?.fields ?? [];
  type SlotSpec = { expected: string; points: number; comparator: string };
  const slots = (item.answerKey as { slots?: Record<string, SlotSpec> } | undefined)?.slots ?? {};
  if (fields.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-0.5">No fields defined</p>;
  }
  return (
    <div className="mt-1 space-y-0.5">
      {fields.map((f) => {
        const spec = f.inputSlotId ? slots[f.inputSlotId] : undefined;
        return (
          <div key={f.id} className="text-xs text-muted-foreground flex items-center gap-1 flex-wrap">
            <span className="font-medium">{f.label}</span>
            {f.formula && <span className="text-sky-600 italic">= {f.formula}</span>}
            {f.prefillValue !== undefined && !f.formula && !f.inputSlotId && (
              <span className="text-amber-700">(prefilled: {f.prefillValue})</span>
            )}
            {f.inputSlotId && (
              <span className="text-violet-600 font-medium">
                [input{spec ? ` → ${spec.expected}` : ""}]
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function OrderingSummary({ item }: { item: QuestionBankItem }) {
  const ordp = asOrderingPayload(item.payload);
  const items = ordp?.items ?? [];
  const correctOrder = (item.answerKey as { correctOrder?: string[] } | undefined)?.correctOrder ?? [];
  const byId = new Map(items.map((it) => [it.id, it.label]));
  if (items.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-0.5">No items defined</p>;
  }
  return (
    <ol className="mt-1 space-y-0.5">
      {(correctOrder.length > 0 ? correctOrder : items.map((it) => it.id)).map((id, idx) => (
        <li key={id} className="text-xs text-muted-foreground flex items-center gap-1">
          <span className="font-mono">{idx + 1}.</span>
          <span className="text-emerald-700 font-medium">{byId.get(id) ?? id}</span>
        </li>
      ))}
    </ol>
  );
}

type LabFieldSchemaShape = { id: string; label: string; fieldType: string; options?: string[]; editable: boolean; prefillValue?: string };
type StatefulLabPayloadShape = { type?: string; prompt?: string; labType?: string; schema?: LabFieldSchemaShape[]; initialState?: Record<string, unknown> };
type StatefulLabAssertionShape = { id: string; slotId: string; operator: string; expected: string; points: number };
type StatefulLabAnswerKeyShape = { assertions?: StatefulLabAssertionShape[]; partialCredit?: string };

function asStatefulLabPayload(p: unknown): StatefulLabPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as StatefulLabPayloadShape;
  if (o.type === "stateful_lab" || Array.isArray(o.schema)) return o;
  return undefined;
}

function StatefulLabSummary({ item }: { item: QuestionBankItem }) {
  const slp = asStatefulLabPayload(item.payload);
  const schema = slp?.schema ?? [];
  const assertions = (item.answerKey as StatefulLabAnswerKeyShape | undefined)?.assertions ?? [];
  const labType = slp?.labType ?? "config_panel";
  const labTypeLabel = labType === "code_fix" ? "Code fix" : labType === "cli_steps" ? "CLI steps" : "Config panel";
  if (schema.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-0.5">No fields defined</p>;
  }
  return (
    <div className="mt-1 space-y-0.5">
      <p className="text-xs text-muted-foreground">
        {labTypeLabel} · {schema.length} field{schema.length !== 1 ? "s" : ""} · {assertions.length} assertion{assertions.length !== 1 ? "s" : ""}
      </p>
    </div>
  );
}

function AnnotationSummary({ item }: { item: QuestionBankItem }) {
  const annp = asAnnotationPayload(item.payload);
  const spans = annp?.spans ?? [];
  const targetSpanIds: string[] = (item.answerKey as { targetSpanIds?: string[] } | undefined)?.targetSpanIds ?? [];
  if (spans.length === 0) {
    return <p className="text-xs text-muted-foreground italic mt-0.5">No spans defined</p>;
  }
  return (
    <div className="mt-1 space-y-0.5">
      <p className="text-xs text-muted-foreground">
        {spans.length} span{spans.length !== 1 ? "s" : ""} · {targetSpanIds.length} target{targetSpanIds.length !== 1 ? "s" : ""}
      </p>
      <ol className="space-y-0.5">
        {spans.map((s) => {
          const isTarget = targetSpanIds.includes(s.id);
          return (
            <li key={s.id} className="text-xs flex items-center gap-1">
              <span className={`px-1 rounded font-medium ${isTarget ? "bg-red-100 text-red-700" : "bg-muted text-muted-foreground"}`}>
                {isTarget ? "✗ error" : "✓ ok"}
              </span>
              <span className="text-muted-foreground">[{s.start}–{s.end}]</span>
              {s.label && <span className="text-foreground">{s.label}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function SimulationPreviewDialog({
  item,
  onClose,
}: {
  item: QuestionBankItem;
  onClose: () => void;
}) {
  const mp = asMatchingPayload(item.payload);
  const tcp = asTcPayload(item.payload);
  const sfp = asSfPayload(item.payload);
  const ordp = asOrderingPayload(item.payload);
  const annp = asAnnotationPayload(item.payload);
  const slp = asStatefulLabPayload(item.payload);
  const left = mp?.left ?? [];
  const right = mp?.right ?? [];
  const columns = tcp?.columns ?? [];
  const sfFields = sfp?.fields ?? [];
  const ordItems = ordp?.items ?? [];
  const annSpans = annp?.spans ?? [];
  const labSchema = slp?.schema ?? [];
  const [selections, setSelections] = useState<Record<string, string>>({});
  // table_construction: cells[colId] = value string
  const [cells, setCells] = useState<Record<string, string>>({});
  // structured_form: preview slots
  const [previewSlots, setPreviewSlots] = useState<Record<string, string>>({});
  // ordering: preview order starts shuffled (as a candidate would see it)
  const [ordOrder, setOrdOrder] = useState<string[]>(() => {
    const ids = ordItems.map((it) => it.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  });
  // annotation_select: candidate's selected span ids
  const [annSelected, setAnnSelected] = useState<Set<string>>(new Set());
  const toggleAnnSpan = (id: string) =>
    setAnnSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // stateful_lab: preview state — initialise from initialState first, fall back to prefillValue
  const [labPreviewState, setLabPreviewState] = useState<Record<string, unknown>>(() => {
    const initial = (slp as StatefulLabPayloadShape | undefined)?.initialState ?? {};
    const init: Record<string, unknown> = {};
    (slp?.schema ?? []).forEach((f) => {
      init[f.id] = f.id in initial ? initial[f.id] : (f.prefillValue ?? "");
    });
    return init;
  });

  const setMatch = (leftId: string, rightId: string) =>
    setSelections((prev) => ({ ...prev, [leftId]: rightId }));

  const isTC = item.itemType === "table_construction";
  const isSF = item.itemType === "structured_form";
  const isOrdering = item.itemType === "ordering";
  const isAnnotation = item.itemType === "annotation_select";
  const isStatefulLab = item.itemType === "stateful_lab";
  const prompt = mp?.prompt ?? tcp?.prompt ?? sfp?.prompt ?? ordp?.prompt ?? annp?.prompt ?? slp?.prompt ?? item.question ?? "";

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-muted-foreground" />
            Candidate preview
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>This is a preview — candidates will see this exact interface.</span>
        </div>

        <div className="space-y-5 pt-1">
          <div className="space-y-3">
            <div className="flex items-start gap-2">
              <span className="text-sm font-medium text-muted-foreground shrink-0">1.</span>
              <div className="space-y-1">
                <p className="text-sm font-medium">{prompt || "Simulation task"}</p>
                {item.skill && (
                  <Badge variant="outline" className="font-normal text-xs">
                    {item.skill}
                  </Badge>
                )}
              </div>
            </div>
            <div className="pl-6">
              {isOrdering ? (
                ordItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No items defined yet.</p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Drag or use arrows to reorder:</p>
                    <ol className="space-y-1">
                      {ordOrder.map((id, idx) => {
                        const it = ordItems.find((i) => i.id === id);
                        if (!it) return null;
                        return (
                          <li key={id} className="flex items-center gap-2 rounded-lg border px-3 py-2 bg-background">
                            <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">{idx + 1}.</span>
                            <span className="text-sm flex-1">{it.label}</span>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => setOrdOrder((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                })}
                                className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5"
                                aria-label="Move up"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === ordOrder.length - 1}
                                onClick={() => setOrdOrder((prev) => {
                                  const next = [...prev];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  return next;
                                })}
                                className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5"
                                aria-label="Move down"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                    <p className="text-[11px] text-muted-foreground italic">Preview only — changes aren't graded here.</p>
                  </div>
                )
              ) : isSF ? (
                sfFields.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No fields defined yet.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="rounded-lg border overflow-hidden">
                      <table className="w-full text-sm">
                        <tbody>
                          {sfFields.map((f) => {
                            const isInput = !!f.inputSlotId;
                            const isFormula = !!f.formula && !isInput;
                            const allVals: Record<string, string> = {};
                            sfFields.forEach((ff) => {
                              if (ff.prefillValue !== undefined) allVals[ff.id] = ff.prefillValue;
                              else if (ff.formula && !ff.inputSlotId) allVals[ff.id] = evalFormula(ff.formula, allVals);
                              else if (ff.inputSlotId) allVals[ff.id] = previewSlots[ff.inputSlotId] ?? "";
                            });
                            const displayVal = isFormula
                              ? evalFormula(f.formula!, allVals)
                              : (f.prefillValue ?? "");
                            return (
                              <tr key={f.id} className={isInput ? "" : "bg-muted/20"}>
                                <td className="px-3 py-2 text-xs font-medium text-muted-foreground border-b border-r border-border w-1/2">
                                  {f.label}
                                </td>
                                <td className="px-3 py-2 border-b border-border">
                                  {isInput ? (
                                    <div className="flex items-center gap-1">
                                      {f.prefix && <span className="text-xs text-muted-foreground">{f.prefix}</span>}
                                      {f.inputType === "checkbox" ? (
                                        <input
                                          type="checkbox"
                                          checked={previewSlots[f.inputSlotId!] === "true"}
                                          onChange={(e) => setPreviewSlots((p) => ({ ...p, [f.inputSlotId!]: e.target.checked ? "true" : "false" }))}
                                          className="h-4 w-4 rounded border-border"
                                        />
                                      ) : f.inputType === "select" && Array.isArray(f.options) && f.options.length > 0 ? (
                                        <select
                                          value={previewSlots[f.inputSlotId!] ?? ""}
                                          onChange={(e) => setPreviewSlots((p) => ({ ...p, [f.inputSlotId!]: e.target.value }))}
                                          className="w-full text-sm rounded border border-border bg-background px-2 py-1"
                                        >
                                          <option value="" disabled>Select…</option>
                                          {(f.options as string[]).map((o: string) => (
                                            <option key={o} value={o}>{o}</option>
                                          ))}
                                        </select>
                                      ) : (
                                        <input
                                          type={f.inputType === "number" ? "number" : f.inputType === "date" ? "date" : "text"}
                                          value={previewSlots[f.inputSlotId!] ?? ""}
                                          onChange={(e) => setPreviewSlots((p) => ({ ...p, [f.inputSlotId!]: e.target.value }))}
                                          className="w-full text-sm rounded border border-border bg-background px-2 py-1"
                                          placeholder="Enter your answer"
                                        />
                                      )}
                                      {f.suffix && <span className="text-xs text-muted-foreground">{f.suffix}</span>}
                                    </div>
                                  ) : (
                                    <span className={`text-sm ${isFormula ? "font-medium" : "text-muted-foreground italic"}`}>
                                      {f.prefix}{displayVal || "—"}{f.suffix}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[11px] text-muted-foreground italic">Preview only — changes aren't graded here.</p>
                  </div>
                )
              ) : isTC ? (
                columns.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No columns defined yet.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="overflow-x-auto">
                      <table className="text-sm border-collapse w-full min-w-0">
                        <thead>
                          <tr>
                            {columns.map((c) => (
                              <th key={c.id} className="px-2 py-1.5 border border-border text-left text-xs font-medium text-muted-foreground bg-muted/40">
                                {c.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            {columns.map((c) => (
                              <td key={c.id} className="px-1 py-1 border border-border">
                                <input
                                  type={c.inputType === "number" ? "number" : "text"}
                                  value={cells[c.id] ?? ""}
                                  onChange={(e) => setCells((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                  placeholder={c.label}
                                  className="w-full text-sm rounded border-0 bg-transparent focus:outline-none focus:ring-1 focus:ring-ring px-1 min-w-[80px]"
                                />
                              </td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[11px] text-muted-foreground italic">Preview only — changes aren't graded here.</p>
                  </div>
                )
              ) : isStatefulLab ? (
                labSchema.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No fields defined yet.</p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      {slp?.labType === "code_fix" ? "Code fix" : slp?.labType === "cli_steps" ? "CLI steps" : "Config panel"} — edit the fields and click Submit.
                    </p>
                    <div className="space-y-2">
                      {labSchema.map((f) => (
                        <div key={f.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="text-xs font-medium text-muted-foreground w-36 shrink-0">{f.label}</span>
                          {!f.editable ? (
                            <span className="text-sm px-3 py-1.5 rounded border bg-muted/30 text-muted-foreground min-w-[120px]">
                              {String(labPreviewState[f.id] ?? f.prefillValue ?? "—")}
                            </span>
                          ) : f.fieldType === "boolean" ? (
                            <input
                              type="checkbox"
                              checked={labPreviewState[f.id] === "true" || labPreviewState[f.id] === true}
                              onChange={(e) => setLabPreviewState((p) => ({ ...p, [f.id]: e.target.checked ? "true" : "false" }))}
                              className="h-4 w-4 rounded border-border"
                            />
                          ) : f.fieldType === "select" && Array.isArray(f.options) && f.options.length > 0 ? (
                            <select
                              value={String(labPreviewState[f.id] ?? "")}
                              onChange={(e) => setLabPreviewState((p) => ({ ...p, [f.id]: e.target.value }))}
                              className="text-sm rounded border border-border bg-background px-2 py-1.5"
                            >
                              <option value="" disabled>Select…</option>
                              {(f.options as string[]).map((o: string) => <option key={o} value={o}>{o}</option>)}
                            </select>
                          ) : (f.fieldType === "code" || f.fieldType === "cli") ? (
                            <textarea
                              value={String(labPreviewState[f.id] ?? "")}
                              onChange={(e) => setLabPreviewState((p) => ({ ...p, [f.id]: e.target.value }))}
                              rows={3}
                              className="flex-1 text-sm font-mono rounded border border-border bg-background px-2 py-1.5 resize-y"
                              placeholder={f.fieldType === "cli" ? "Enter command…" : "Edit code…"}
                            />
                          ) : (
                            <input
                              type={f.fieldType === "number" ? "number" : "text"}
                              value={String(labPreviewState[f.id] ?? "")}
                              onChange={(e) => setLabPreviewState((p) => ({ ...p, [f.id]: e.target.value }))}
                              className="text-sm rounded border border-border bg-background px-2 py-1.5 min-w-[160px]"
                              placeholder="Enter value"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground italic">Preview only — changes aren't graded here.</p>
                  </div>
                )
              ) : isAnnotation ? (
                annSpans.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No spans defined yet.</p>
                ) : (
                  (() => {
                    const annText = annp?.documentText ?? "";
                    const targetIds = new Set(
                      (item.answerKey as { targetSpanIds?: string[] } | undefined)?.targetSpanIds ?? []
                    );
                    const sortedAnn = [...annSpans].sort((a, b) => a.start - b.start);
                    const annParts: React.ReactNode[] = [];
                    let annCursor = 0;
                    sortedAnn.forEach((span) => {
                      if (span.start > annCursor) {
                        annParts.push(<span key={`t-${annCursor}`}>{annText.slice(annCursor, span.start)}</span>);
                      }
                      const isTarget = targetIds.has(span.id);
                      annParts.push(
                        <span
                          key={span.id}
                          className={`rounded px-0.5 ${
                            isTarget
                              ? "bg-red-200 text-red-900 font-semibold"
                              : "bg-slate-100 text-slate-600"
                          }`}
                          title={isTarget ? `Target error: ${span.label ?? span.id}` : `Distractor: ${span.label ?? span.id}`}
                        >
                          {annText.slice(span.start, span.end)}
                        </span>
                      );
                      annCursor = span.end;
                    });
                    if (annCursor < annText.length) {
                      annParts.push(<span key="t-end">{annText.slice(annCursor)}</span>);
                    }
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <span className="inline-block w-3 h-3 rounded bg-red-200 border border-red-300" />
                            Error (target)
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="inline-block w-3 h-3 rounded bg-slate-100 border border-slate-300" />
                            Distractor
                          </span>
                        </div>
                        <div className="rounded-lg border bg-background p-3 text-sm leading-loose font-mono whitespace-pre-wrap break-words">
                          {annParts}
                        </div>
                        {annp?.explanationRequired && (
                          <p className="text-xs text-amber-700">This task asks for a written explanation.</p>
                        )}
                        <p className="text-[11px] text-muted-foreground italic">Admin view — red = target errors, grey = distractors. Candidates see all spans without colour distinction.</p>
                      </div>
                    );
                  })()
                )
              ) : (
                <div className="space-y-2">
                  {left.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No items defined yet.</p>
                  ) : (
                    left.map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border px-3 py-2"
                      >
                        <span className="text-sm font-medium flex-1 min-w-0">{l.label}</span>
                        <select
                          value={selections[l.id] ?? ""}
                          onChange={(e) => setMatch(l.id, e.target.value)}
                          className="text-sm rounded-md border border-border bg-background px-2 py-1.5 sm:w-56"
                        >
                          <option value="" disabled>Select a match…</option>
                          {right.map((r) => (
                            <option key={r.id} value={r.id}>{r.label}</option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose}>
            Close preview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FieldHint({ children }: { children: React.ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors ml-1 align-middle focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 rounded-sm"
          aria-label="Show help"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        avoidCollisions
        collisionPadding={16}
        className="w-72 text-sm leading-relaxed z-[200]"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

type EditableLabField = { _id: string; id: string; label: string; fieldType: "text" | "number" | "boolean" | "select" | "code" | "cli"; options: string; editable: boolean; prefillValue: string };
type EditableAssertion = { _id: string; id: string; slotId: string; operator: "eq" | "contains" | "regex" | "not_eq"; expected: string; points: string };
type EditableLeft = { id: string; label: string; rightId: string };
type EditableColumn = { id: string; label: string; inputType: "text" | "number" | "select"; options?: string };
type EditableRow = Record<string, string>;
type VRuleConfig = { _id: string } & ({ type: "sum_equal"; colIds: string[]; expected: number } | { type: "min_rows"; n: number });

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
  // For new items, let the author pick the sim type; existing items keep theirs.
  const [simType, setSimType] = useState<SimType>(
    existing?.itemType === "table_construction"
      ? "table_construction"
      : existing?.itemType === "structured_form"
        ? "structured_form"
        : existing?.itemType === "ordering"
          ? "ordering"
          : existing?.itemType === "annotation_select"
            ? "annotation_select"
            : existing?.itemType === "stateful_lab"
              ? "stateful_lab"
              : "matching",
  );
  const effectiveType = existing
    ? (existing.itemType === "table_construction"
        ? "table_construction"
        : existing.itemType === "structured_form"
          ? "structured_form"
          : existing.itemType === "ordering"
            ? "ordering"
            : existing.itemType === "annotation_select"
              ? "annotation_select"
              : existing.itemType === "stateful_lab"
                ? "stateful_lab"
                : "matching")
    : simType;

  if (effectiveType === "table_construction") {
    return (
      <TableConstructionItemDialog
        profileId={profileId}
        existing={existing}
        simType={simType}
        onSimTypeChange={!existing ? setSimType : undefined}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }
  if (effectiveType === "structured_form") {
    return (
      <StructuredFormItemDialog
        profileId={profileId}
        existing={existing}
        simType={simType}
        onSimTypeChange={!existing ? setSimType : undefined}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }
  if (effectiveType === "ordering") {
    return (
      <OrderingItemDialog
        profileId={profileId}
        existing={existing}
        simType={simType}
        onSimTypeChange={!existing ? setSimType : undefined}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }
  if (effectiveType === "annotation_select") {
    return (
      <AnnotationItemDialog
        profileId={profileId}
        existing={existing}
        simType={simType}
        onSimTypeChange={!existing ? setSimType : undefined}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }
  if (effectiveType === "stateful_lab") {
    return (
      <StatefulLabItemDialog
        profileId={profileId}
        existing={existing}
        simType={simType}
        onSimTypeChange={!existing ? setSimType : undefined}
        onClose={onClose}
        onSaved={onSaved}
      />
    );
  }
  return (
    <MatchingItemDialog
      profileId={profileId}
      existing={existing}
      simType={simType}
      onSimTypeChange={!existing ? setSimType : undefined}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function evalFormula(formula: string, values: Record<string, string>): string {
  let expr = formula;
  for (const [id, val] of Object.entries(values)) {
    const num = parseFloat(val);
    expr = expr.replace(new RegExp(`\\{${id}\\}`, "g"), isNaN(num) ? "0" : String(num));
  }
  try {
    if (!/^[0-9+\-*/().\s]+$/.test(expr)) return "";
    // eslint-disable-next-line no-new-func
    const result = Function(`"use strict"; return (${expr})`)();
    if (typeof result === "number" && isFinite(result)) {
      return String(Math.round(result * 100) / 100);
    }
    return "";
  } catch {
    return "";
  }
}

function SimTypeSelector({
  value,
  onChange,
}: {
  value: SimType;
  onChange: (v: SimType) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>Simulation type</Label>
      <Select value={value} onValueChange={(v) => onChange(v as SimType)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="matching">Matching — select items to form pairs</SelectItem>
          <SelectItem value="table_construction">Table fill-in — fill rows of a table (e.g. journal entries)</SelectItem>
          <SelectItem value="structured_form">Structured form — fill in a calculation form (e.g. tax return)</SelectItem>
          <SelectItem value="ordering">Ordering — arrange steps in the correct sequence</SelectItem>
          <SelectItem value="annotation_select">Annotation — spot the error in a document</SelectItem>
          <SelectItem value="stateful_lab">Stateful lab — configure, fix code, or enter CLI commands</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function TableConstructionItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const tcp = isEdit ? asTcPayload(existing?.payload) : undefined;
  const existingKey = isEdit
    ? (existing?.answerKey as {
        expectedRows?: { cells: Record<string, unknown> }[];
        partialCredit?: string;
        orderMatters?: boolean;
        validationRules?: TcValidationRule[];
      } | undefined)
    : undefined;

  const [prompt, setPrompt] = useState(tcp?.prompt ?? "");
  const [columns, setColumns] = useState<EditableColumn[]>(() => {
    if (tcp?.columns && tcp.columns.length > 0) {
      return tcp.columns.map((c) => ({
        id: c.id,
        label: c.label,
        inputType: c.inputType as "text" | "number" | "select",
        options: Array.isArray((c as { options?: string[] }).options)
          ? (c as { options?: string[] }).options!.join(", ")
          : undefined,
      }));
    }
    return [
      { id: "account", label: "Account", inputType: "text" },
      { id: "debit", label: "Debit ($)", inputType: "number" },
      { id: "credit", label: "Credit ($)", inputType: "number" },
    ];
  });
  const [rows, setRows] = useState<EditableRow[]>(() => {
    if (existingKey?.expectedRows && existingKey.expectedRows.length > 0) {
      return existingKey.expectedRows.map((r) => {
        const row: EditableRow = {};
        for (const k of Object.keys(r.cells)) row[k] = String(r.cells[k] ?? "");
        return row;
      });
    }
    return [{}];
  });
  const [contextRows, setContextRows] = useState<EditableRow[]>(() => {
    const cr = tcp?.contextRows;
    if (cr && cr.length > 0) {
      return cr.map((r) => {
        const row: EditableRow = {};
        for (const k of Object.keys(r.cells)) row[k] = String(r.cells[k] ?? "");
        return row;
      });
    }
    return [];
  });
  const [validationRules, setValidationRules] = useState<VRuleConfig[]>(() => {
    const rules = existingKey?.validationRules ?? [];
    return rules.map((r, i) => ({ ...r, _id: String(i) }));
  });
  const [orderMatters, setOrderMatters] = useState(existingKey?.orderMatters ?? false);
  const [partialCredit, setPartialCredit] = useState<PartialCredit>(
    (existingKey?.partialCredit as PartialCredit) ?? "proportional",
  );
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (existing?.difficulty as Difficulty) ?? "medium",
  );
  const pending = create.isPending || update.isPending;

  const nextColId = () => {
    let n = columns.length + 1;
    while (columns.some((c) => c.id === `col${n}`)) n++;
    return `col${n}`;
  };

  const addColumn = () =>
    setColumns((prev) => [...prev, { id: nextColId(), label: "", inputType: "text" }]);
  const removeColumn = (id: string) =>
    setColumns((prev) => prev.filter((c) => c.id !== id));
  const setColLabel = (id: string, label: string) =>
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, label } : c)));
  const setColType = (id: string, inputType: "text" | "number" | "select") =>
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, inputType } : c)));
  const setColOptions = (id: string, options: string) =>
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, options } : c)));

  const addRow = () => setRows((prev) => [...prev, {}]);
  const removeRow = (ri: number) => setRows((prev) => prev.filter((_, i) => i !== ri));
  const setCellValue = (ri: number, colId: string, value: string) =>
    setRows((prev) => prev.map((r, i) => (i === ri ? { ...r, [colId]: value } : r)));

  const addContextRow = () => setContextRows((prev) => [...prev, {}]);
  const removeContextRow = (ri: number) => setContextRows((prev) => prev.filter((_, i) => i !== ri));
  const setContextCellValue = (ri: number, colId: string, value: string) =>
    setContextRows((prev) => prev.map((r, i) => (i === ri ? { ...r, [colId]: value } : r)));

  let _ruleCounter = validationRules.length;
  const nextRuleId = () => String(++_ruleCounter + Date.now());
  const addSumRule = () =>
    setValidationRules((prev) => [
      ...prev,
      { _id: nextRuleId(), type: "sum_equal", colIds: [], expected: 0 },
    ]);
  const addMinRowsRule = () =>
    setValidationRules((prev) => [
      ...prev,
      { _id: nextRuleId(), type: "min_rows", n: 1 },
    ]);
  const removeRule = (id: string) =>
    setValidationRules((prev) => prev.filter((r) => r._id !== id));
  const updateRule = (id: string, patch: Partial<VRuleConfig>) =>
    setValidationRules((prev) =>
      prev.map((r) => (r._id === id ? { ...r, ...patch } : r)),
    );

  const save = async () => {
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    const cleanCols = columns.filter((c) => c.label.trim() && c.id.trim());
    if (cleanCols.length < 1) {
      toast({ title: "Add at least one column.", variant: "destructive" });
      return;
    }
    const cleanRows = rows.filter((r) => cleanCols.some((c) => (r[c.id] ?? "").trim()));
    if (cleanRows.length < 1) {
      toast({ title: "Add at least one expected row.", variant: "destructive" });
      return;
    }
    const cleanContextRows = contextRows.filter((r) =>
      cleanCols.some((c) => (r[c.id] ?? "").trim()),
    );
    const cleanRules: TcValidationRule[] = validationRules
      .map((r): TcValidationRule | null => {
        if (r.type === "sum_equal") {
          if (r.colIds.length === 0) return null;
          return { type: "sum_equal", colIds: r.colIds, expected: r.expected };
        } else {
          return { type: "min_rows", n: r.n };
        }
      })
      .filter((r): r is TcValidationRule => r !== null);

    const payload = {
      version: 1,
      type: "table_construction" as const,
      prompt: prompt.trim(),
      columns: cleanCols.map((c) => ({
        id: c.id,
        label: c.label,
        inputType: c.inputType,
        ...(c.inputType === "select" && c.options
          ? {
              options: c.options
                .split(",")
                .map((o) => o.trim())
                .filter(Boolean),
            }
          : {}),
      })),
      contextRows: cleanContextRows.map((r) => ({
        cells: Object.fromEntries(cleanCols.map((c) => [c.id, (r[c.id] ?? "").trim()])),
      })),
      validationRules: cleanRules,
    };
    const answerKey = {
      expectedRows: cleanRows.map((r) => ({
        cells: Object.fromEntries(cleanCols.map((c) => [c.id, (r[c.id] ?? "").trim()])),
      })),
      orderMatters,
      partialCredit,
      validationRules: cleanRules,
    };
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: existing!.id,
          data: { itemType: "table_construction", payload, answerKey, skill, difficulty },
        });
      } else {
        await create.mutateAsync({
          data: { profileId, itemType: "table_construction", payload, answerKey, skill, difficulty },
        });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit table fill-in task" : "Author table fill-in task"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!isEdit && onSimTypeChange && (
            <SimTypeSelector value={simType} onChange={onSimTypeChange} />
          )}
          <div className="space-y-1.5">
            <Label>Prompt / instruction</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Record the journal entry for accrued salaries of $15,000 at month-end."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Columns</Label>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addColumn}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add column
              </Button>
            </div>
            {columns.map((col) => (
              <div key={col.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <Input
                    value={col.label}
                    onChange={(e) => setColLabel(col.id, e.target.value)}
                    placeholder="Column header"
                    className="flex-1"
                  />
                  <Select value={col.inputType} onValueChange={(v) => setColType(col.id, v as "text" | "number" | "select")}>
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">Text</SelectItem>
                      <SelectItem value="number">Number</SelectItem>
                      <SelectItem value="select">Dropdown</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeColumn(col.id)}
                    disabled={columns.length <= 1}
                    aria-label="Remove column"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {col.inputType === "select" && (
                  <Input
                    value={col.options ?? ""}
                    onChange={(e) => setColOptions(col.id, e.target.value)}
                    placeholder="Options (comma-separated): e.g. Debit, Credit"
                    className="text-xs"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Label>Expected answer rows</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Expected rows</p>
                  <p>The correct rows the grader compares against. Leave a cell blank if that column isn't required for a row.</p>
                  <p className="mt-2 text-muted-foreground italic">
                    Enable "Row order matters" below to require rows in exact sequence; otherwise the grader uses best-fit matching.
                  </p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addRow}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add row
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="text-sm border-collapse w-full">
                <thead>
                  <tr>
                    {columns.filter((c) => c.label.trim()).map((c) => (
                      <th key={c.id} className="px-2 py-1.5 border border-border text-left text-xs font-medium text-muted-foreground bg-muted/40 min-w-[100px]">
                        {c.label || c.id}
                      </th>
                    ))}
                    <th className="px-2 py-1 border border-border w-8" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, ri) => (
                    <tr key={ri}>
                      {columns.filter((c) => c.label.trim()).map((c) => (
                        <td key={c.id} className="px-1 py-1 border border-border">
                          {c.inputType === "select" && c.options ? (
                            <select
                              value={row[c.id] ?? ""}
                              onChange={(e) => setCellValue(ri, c.id, e.target.value)}
                              className="h-7 text-xs w-full border-0 bg-transparent focus:outline-none px-1"
                            >
                              <option value="">—</option>
                              {c.options.split(",").map((o) => o.trim()).filter(Boolean).map((o) => (
                                <option key={o} value={o}>{o}</option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              type={c.inputType === "number" ? "number" : "text"}
                              value={row[c.id] ?? ""}
                              onChange={(e) => setCellValue(ri, c.id, e.target.value)}
                              placeholder=""
                              className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 px-1"
                            />
                          )}
                        </td>
                      ))}
                      <td className="px-1 py-1 border border-border text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          onClick={() => removeRow(ri)}
                          disabled={rows.length <= 1}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Context rows — optional read-only example rows shown to the candidate */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Label>Context rows (optional)</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Context / example rows</p>
                  <p>Read-only rows shown to the candidate above the fill-in area — e.g. a partially filled journal entry or a header row already provided.</p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addContextRow}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add context row
              </Button>
            </div>
            {contextRows.length === 0 ? (
              <p className="text-xs text-muted-foreground">No context rows — candidates see a blank table.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="text-sm border-collapse w-full">
                  <thead>
                    <tr>
                      {columns.filter((c) => c.label.trim()).map((c) => (
                        <th key={c.id} className="px-2 py-1.5 border border-border text-left text-xs font-medium text-muted-foreground bg-muted/40 min-w-[100px]">
                          {c.label || c.id}
                        </th>
                      ))}
                      <th className="px-2 py-1 border border-border w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {contextRows.map((row, ri) => (
                      <tr key={ri}>
                        {columns.filter((c) => c.label.trim()).map((c) => (
                          <td key={c.id} className="px-1 py-1 border border-border">
                            <Input
                              type={c.inputType === "number" ? "number" : "text"}
                              value={row[c.id] ?? ""}
                              onChange={(e) => setContextCellValue(ri, c.id, e.target.value)}
                              placeholder=""
                              className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 px-1"
                            />
                          </td>
                        ))}
                        <td className="px-1 py-1 border border-border text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={() => removeContextRow(ri)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Validation rules */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Label>Validation rules (optional)</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Validation rules</p>
                  <p>Each passing rule earns 1 bonus point toward the question score.</p>
                  <ul className="mt-1 list-disc pl-4 space-y-1 text-xs">
                    <li><strong>Column sum equals</strong> — signed formula: col[0] − col[1] − col[2] − … = expected. For balanced journals set columns to "debit, credit" and expected to 0 (Σdebit − Σcredit = 0). Live indicators show candidates their running balance in real time.</li>
                    <li><strong>Minimum rows</strong> — candidate must enter at least N rows.</li>
                  </ul>
                </FieldHint>
              </div>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addSumRule}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Sum rule
                </Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addMinRowsRule}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Min rows
                </Button>
              </div>
            </div>
            {validationRules.length === 0 ? (
              <p className="text-xs text-muted-foreground">No validation rules.</p>
            ) : (
              <div className="space-y-2">
                {validationRules.map((rule) => (
                  <div key={rule._id} className="flex items-start gap-2 rounded-md border px-3 py-2">
                    {rule.type === "sum_equal" ? (
                      <>
                        <span className="text-xs text-muted-foreground mt-1.5 min-w-fit">Columns</span>
                        <Input
                          value={rule.colIds.join(", ")}
                          onChange={(e) =>
                            updateRule(rule._id, {
                              colIds: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                            })
                          }
                          placeholder={columns.filter((c) => c.label.trim()).map((c) => c.id).join(", ")}
                          className="h-7 text-xs flex-1"
                        />
                        <span className="text-xs text-muted-foreground mt-1.5 min-w-fit">sum =</span>
                        <Input
                          type="number"
                          value={rule.expected}
                          onChange={(e) => updateRule(rule._id, { expected: Number(e.target.value) })}
                          className="h-7 text-xs w-20"
                        />
                      </>
                    ) : (
                      <>
                        <span className="text-xs text-muted-foreground mt-1.5 min-w-fit">Min rows</span>
                        <Input
                          type="number"
                          min={1}
                          value={rule.n}
                          onChange={(e) => updateRule(rule._id, { n: Math.max(1, Number(e.target.value)) })}
                          className="h-7 text-xs w-20"
                        />
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeRule(rule._id)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Grading</Label>
              <Select value={partialCredit} onValueChange={(v) => setPartialCredit(v as PartialCredit)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Partial credit</SelectItem>
                  <SelectItem value="all_or_nothing">All or nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Row order</Label>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="orderMatters"
                  checked={orderMatters}
                  onChange={(e) => setOrderMatters(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <label htmlFor="orderMatters" className="text-sm cursor-pointer">
                  Row order matters (exact sequence required)
                </label>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Adjusting Entries" />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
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
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type SfFieldMode = "prefill" | "formula" | "input";
type EditableSfField = {
  _id: string;
  id: string;
  label: string;
  inputType: "number" | "text" | "select" | "date" | "checkbox";
  mode: SfFieldMode;
  prefillValue: string;
  formula: string;
  options: string;
  prefix: string;
  suffix: string;
  expectedValue: string;
  points: number;
  tolerance: number;
  comparator: "numeric" | "text";
};

function StructuredFormItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const existingSfp = isEdit ? asSfPayload(existing?.payload) : undefined;
  type SlotSpec = { expected: string; points: number; tolerance?: number; comparator?: string };
  const existingKey = isEdit
    ? (existing?.answerKey as { slots?: Record<string, SlotSpec> } | undefined)
    : undefined;

  const [prompt, setPrompt] = useState(existingSfp?.prompt ?? "");
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (existing?.difficulty as Difficulty) ?? "medium",
  );

  const [fields, setFields] = useState<EditableSfField[]>(() => {
    if (existingSfp?.fields && existingSfp.fields.length > 0) {
      return existingSfp.fields.map((f, i) => {
        const slot = f.inputSlotId ? existingKey?.slots?.[f.inputSlotId] : undefined;
        return {
          _id: String(i),
          id: f.id,
          label: f.label,
          inputType: (f.inputType as "number" | "text" | "select" | "date") ?? "text",
          mode: f.inputSlotId ? "input" : f.formula ? "formula" : "prefill",
          prefillValue: f.prefillValue ?? "",
          formula: f.formula ?? "",
          options: Array.isArray(f.options) ? f.options.join(", ") : "",
          prefix: f.prefix ?? "",
          suffix: f.suffix ?? "",
          expectedValue: slot?.expected ?? "",
          points: slot?.points ?? 1,
          tolerance: slot?.tolerance ?? 0,
          comparator: (slot?.comparator as "numeric" | "text") ?? "text",
        };
      });
    }
    return [
      { _id: "0", id: "field1", label: "", inputType: "text" as const, mode: "input" as const, prefillValue: "", formula: "", options: "", prefix: "", suffix: "", expectedValue: "", points: 1, tolerance: 0, comparator: "text" as const },
    ];
  });

  let _fc = fields.length;
  const nextFieldId = () => {
    let n = ++_fc;
    while (fields.some((f) => f.id === `field${n}`)) n++;
    return `field${n}`;
  };

  const addField = () =>
    setFields((prev) => [
      ...prev,
      { _id: String(Date.now()), id: nextFieldId(), label: "", inputType: "text" as const, mode: "input" as const, prefillValue: "", formula: "", options: "", prefix: "", suffix: "", expectedValue: "", points: 1, tolerance: 0, comparator: "text" as const },
    ]);
  const removeField = (_id: string) => setFields((prev) => prev.filter((f) => f._id !== _id));
  const updateField = (_id: string, patch: Partial<EditableSfField>) =>
    setFields((prev) => prev.map((f) => (f._id === _id ? { ...f, ...patch } : f)));
  const moveField = (_id: string, dir: -1 | 1) =>
    setFields((prev) => {
      const idx = prev.findIndex((f) => f._id === _id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    const cleanFields = fields.filter((f) => f.label.trim());
    if (cleanFields.length === 0) {
      toast({ title: "Add at least one field.", variant: "destructive" });
      return;
    }
    const payloadFields = cleanFields.map((f) => {
      const base = { id: f.id, label: f.label, inputType: f.inputType };
      if (f.mode === "prefill") {
        return { ...base, prefillValue: f.prefillValue };
      } else if (f.mode === "formula") {
        return { ...base, formula: f.formula };
      } else {
        return {
          ...base,
          inputSlotId: f.id,
          ...(f.prefix ? { prefix: f.prefix } : {}),
          ...(f.suffix ? { suffix: f.suffix } : {}),
          ...(f.inputType === "select" && f.options
            ? { options: f.options.split(",").map((o) => o.trim()).filter(Boolean) }
            : {}),
        };
      }
    });
    const slots: Record<string, object> = {};
    for (const f of cleanFields) {
      if (f.mode === "input") {
        slots[f.id] = {
          expected: f.expectedValue,
          points: f.points,
          tolerance: f.tolerance,
          comparator: f.inputType === "number" ? "numeric" : f.comparator,
        };
      }
    }
    const payload = { version: 1, type: "structured_form" as const, prompt: prompt.trim(), fields: payloadFields };
    const answerKey = { slots };
    try {
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data: { itemType: "structured_form", payload, answerKey, skill, difficulty } });
      } else {
        await create.mutateAsync({ data: { profileId, itemType: "structured_form", payload, answerKey, skill, difficulty } });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit structured form task" : "Author structured form task"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!isEdit && onSimTypeChange && (
            <SimTypeSelector value={simType} onChange={onSimTypeChange} />
          )}
          <div className="space-y-1.5">
            <Label>Prompt / instruction</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Complete the tax liability computation for the fiscal year below."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Label>Fields</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Field modes</p>
                  <ul className="list-disc pl-4 space-y-1 text-xs">
                    <li><strong>Prefill</strong> — read-only context shown to the candidate (e.g. a given income figure).</li>
                    <li><strong>Formula</strong> — auto-computed from other fields using <code>{"{"}<em>fieldId</em>{"}"}</code> syntax, e.g. <code>{"{gross} - {deductions}"}</code>.</li>
                    <li><strong>Input</strong> — editable slot the candidate fills in; set the expected answer and grading below.</li>
                  </ul>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addField}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add field
              </Button>
            </div>

            <div className="space-y-2">
              {fields.map((f) => (
                <div key={f._id} className="rounded-md border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      value={f.label}
                      onChange={(e) => updateField(f._id, { label: e.target.value, id: e.target.value ? f.id : f.id })}
                      placeholder="Field label (e.g. Gross Income)"
                      className="flex-1"
                    />
                    <Select value={f.mode} onValueChange={(v) => updateField(f._id, { mode: v as SfFieldMode })}>
                      <SelectTrigger className="w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="prefill">Prefill</SelectItem>
                        <SelectItem value="formula">Formula</SelectItem>
                        <SelectItem value="input">Input</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={f.inputType} onValueChange={(v) => updateField(f._id, { inputType: v as EditableSfField["inputType"] })}>
                      <SelectTrigger className="w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="number">Number</SelectItem>
                        <SelectItem value="text">Text</SelectItem>
                        <SelectItem value="select">Dropdown</SelectItem>
                        <SelectItem value="date">Date</SelectItem>
                        <SelectItem value="checkbox">Checkbox</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex flex-col gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-4 w-8 flex-shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={() => moveField(f._id, -1)}
                        disabled={fields.indexOf(f) === 0}
                        aria-label="Move up"
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-4 w-8 flex-shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={() => moveField(f._id, 1)}
                        disabled={fields.indexOf(f) === fields.length - 1}
                        aria-label="Move down"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeField(f._id)}
                      disabled={fields.length <= 1}
                      aria-label="Remove field"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] text-muted-foreground">Field ID</span>
                      <Input
                        value={f.id}
                        onChange={(e) => updateField(f._id, { id: e.target.value.replace(/\s+/g, "_") })}
                        placeholder="field_id"
                        className="text-xs h-7"
                      />
                    </div>
                    {f.mode === "prefill" && (
                      <div className="space-y-1">
                        <span className="text-[11px] text-muted-foreground">Prefill value</span>
                        <Input
                          value={f.prefillValue}
                          onChange={(e) => updateField(f._id, { prefillValue: e.target.value })}
                          placeholder="e.g. 150000"
                          className="text-xs h-7"
                        />
                      </div>
                    )}
                    {f.mode === "formula" && (
                      <div className="space-y-1">
                        <span className="text-[11px] text-muted-foreground">Formula (use &#123;fieldId&#125;)</span>
                        <Input
                          value={f.formula}
                          onChange={(e) => updateField(f._id, { formula: e.target.value })}
                          placeholder="e.g. {gross} - {deductions}"
                          className="text-xs h-7 font-mono"
                        />
                      </div>
                    )}
                    {f.mode === "input" && (
                      <>
                        <div className="space-y-1">
                          <span className="text-[11px] text-muted-foreground">Expected answer</span>
                          <Input
                            value={f.expectedValue}
                            onChange={(e) => updateField(f._id, { expectedValue: e.target.value })}
                            placeholder="e.g. 45000"
                            className="text-xs h-7"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] text-muted-foreground">Points</span>
                          <Input
                            type="number"
                            min={1}
                            value={f.points}
                            onChange={(e) => updateField(f._id, { points: Math.max(1, Number(e.target.value) || 1) })}
                            className="text-xs h-7"
                          />
                        </div>
                        {f.inputType === "number" && (
                          <div className="space-y-1">
                            <span className="text-[11px] text-muted-foreground">Tolerance (±)</span>
                            <Input
                              type="number"
                              min={0}
                              value={f.tolerance}
                              onChange={(e) => updateField(f._id, { tolerance: Math.max(0, Number(e.target.value) || 0) })}
                              className="text-xs h-7"
                            />
                          </div>
                        )}
                        <div className="col-span-full flex gap-2">
                          <div className="space-y-1 flex-1">
                            <span className="text-[11px] text-muted-foreground">Prefix (optional)</span>
                            <Input
                              value={f.prefix}
                              onChange={(e) => updateField(f._id, { prefix: e.target.value })}
                              placeholder="e.g. $"
                              className="text-xs h-7"
                            />
                          </div>
                          <div className="space-y-1 flex-1">
                            <span className="text-[11px] text-muted-foreground">Suffix (optional)</span>
                            <Input
                              value={f.suffix}
                              onChange={(e) => updateField(f._id, { suffix: e.target.value })}
                              placeholder="e.g. USD"
                              className="text-xs h-7"
                            />
                          </div>
                        </div>
                      </>
                    )}
                    {f.inputType === "select" && (
                      <div className="space-y-1 col-span-full">
                        <span className="text-[11px] text-muted-foreground">Options (comma-separated)</span>
                        <Input
                          value={f.options}
                          onChange={(e) => updateField(f._id, { options: e.target.value })}
                          placeholder="Option A, Option B, Option C"
                          className="text-xs h-7"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="e.g. Tax Computation"
              />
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

type EditableOrdItem = { _id: string; id: string; label: string; hint: string };
type OrdGradingMode = "exact_position" | "adjacent_pairs" | "all_or_nothing";

function OrderingItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const existingOrdp = isEdit ? asOrderingPayload(existing?.payload) : undefined;
  const existingKey = isEdit
    ? (existing?.answerKey as { correctOrder?: string[]; gradingMode?: OrdGradingMode } | undefined)
    : undefined;

  const [prompt, setPrompt] = useState(existingOrdp?.prompt ?? "");
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>((existing?.difficulty as Difficulty) ?? "medium");
  const [gradingMode, setGradingMode] = useState<OrdGradingMode>(existingKey?.gradingMode ?? "exact_position");

  const [items, setItems] = useState<EditableOrdItem[]>(() => {
    const correctOrder = existingKey?.correctOrder ?? [];
    const pool = existingOrdp?.items ?? [];
    const ordered = correctOrder.length > 0
      ? correctOrder.map((id) => pool.find((it) => it.id === id)).filter(Boolean) as OrdItemShape[]
      : pool;
    if (ordered.length > 0) {
      return ordered.map((it, i) => ({ _id: String(i), id: it.id, label: it.label, hint: it.hint ?? "" }));
    }
    return [
      { _id: "0", id: "step1", label: "", hint: "" },
      { _id: "1", id: "step2", label: "", hint: "" },
      { _id: "2", id: "step3", label: "", hint: "" },
    ];
  });

  let _ic = items.length;
  const nextItemId = () => {
    let n = ++_ic;
    while (items.some((it) => it.id === `step${n}`)) n++;
    return `step${n}`;
  };

  const addItem = () =>
    setItems((prev) => [...prev, { _id: String(Date.now()), id: nextItemId(), label: "", hint: "" }]);
  const removeItem = (_id: string) => setItems((prev) => prev.filter((it) => it._id !== _id));
  const updateItem = (_id: string, patch: Partial<EditableOrdItem>) =>
    setItems((prev) => prev.map((it) => (it._id === _id ? { ...it, ...patch } : it)));
  const moveItem = (_id: string, dir: -1 | 1) =>
    setItems((prev) => {
      const idx = prev.findIndex((it) => it._id === _id);
      if (idx < 0) return prev;
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    const cleanItems = items.filter((it) => it.label.trim());
    if (cleanItems.length < 2) {
      toast({ title: "Add at least two steps.", variant: "destructive" });
      return;
    }
    const ids = new Set(cleanItems.map((it) => it.id));
    if (ids.size !== cleanItems.length) {
      toast({ title: "Item IDs must be unique.", variant: "destructive" });
      return;
    }
    const payloadItems = cleanItems.map((it) => ({
      id: it.id,
      label: it.label,
      ...(it.hint.trim() ? { hint: it.hint.trim() } : {}),
    }));
    const payload = { version: 1, type: "ordering" as const, prompt: prompt.trim(), items: payloadItems };
    const answerKey = { correctOrder: cleanItems.map((it) => it.id), gradingMode };
    try {
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data: { itemType: "ordering", payload, answerKey, skill, difficulty } });
      } else {
        await create.mutateAsync({ data: { profileId, itemType: "ordering", payload, answerKey, skill, difficulty } });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit ordering task" : "Author ordering task"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!isEdit && onSimTypeChange && (
            <SimTypeSelector value={simType} onChange={onSimTypeChange} />
          )}
          <div className="space-y-1.5">
            <Label>Prompt / instruction</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Arrange the following steps in the correct order for the month-end close process."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Label>Steps (in correct order)</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Step ordering</p>
                  <p className="text-xs">Arrange the steps here in the <strong>correct</strong> sequence. Candidates will see them shuffled and must put them in order.</p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addItem}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add step
              </Button>
            </div>
            <div className="space-y-2">
              {items.map((it, idx) => (
                <div key={it._id} className="flex items-start gap-2 rounded-md border px-3 py-2">
                  <span className="text-xs font-mono text-muted-foreground w-5 mt-2 shrink-0">{idx + 1}.</span>
                  <div className="flex-1 space-y-1.5">
                    <Input
                      value={it.label}
                      onChange={(e) => updateItem(it._id, { label: e.target.value })}
                      placeholder={`Step label (e.g. Post journal entries)`}
                    />
                    <Input
                      value={it.hint}
                      onChange={(e) => updateItem(it._id, { hint: e.target.value })}
                      placeholder="Optional hint shown to candidate"
                      className="text-xs h-7"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-muted-foreground">ID:</span>
                      <Input
                        value={it.id}
                        onChange={(e) => updateItem(it._id, { id: e.target.value.replace(/\s+/g, "_") })}
                        placeholder="step_id"
                        className="text-xs h-6 w-32"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5 mt-1">
                    <Button type="button" variant="ghost" size="icon" className="h-6 w-7 text-muted-foreground" disabled={idx === 0} onClick={() => moveItem(it._id, -1)} aria-label="Move up">
                      <ChevronUp className="h-3 w-3" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-6 w-7 text-muted-foreground" disabled={idx === items.length - 1} onClick={() => moveItem(it._id, 1)} aria-label="Move down">
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8 mt-1 text-muted-foreground hover:text-destructive" onClick={() => removeItem(it._id)} disabled={items.length <= 2} aria-label="Remove step">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Grading mode</Label>
              <Select value={gradingMode} onValueChange={(v) => setGradingMode(v as OrdGradingMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="exact_position">Exact position</SelectItem>
                  <SelectItem value="adjacent_pairs">Adjacent pairs</SelectItem>
                  <SelectItem value="all_or_nothing">All or nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Skill</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Accounting" />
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
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type EditableAnnSpan = { _id: string; id: string; start: number; end: number; label: string };

function AnnotationItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const existingAnnp = isEdit ? asAnnotationPayload(existing?.payload) : undefined;
  const existingKey = isEdit
    ? (existing?.answerKey as { targetSpanIds?: string[]; falsePositivePenalty?: number; partialCredit?: PartialCredit; explanationRequired?: boolean } | undefined)
    : undefined;

  const [prompt, setPrompt] = useState(existingAnnp?.prompt ?? "");
  const [documentText, setDocumentText] = useState(existingAnnp?.documentText ?? "");
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>((existing?.difficulty as Difficulty) ?? "medium");
  const [falsePositivePenalty, setFalsePositivePenalty] = useState(existingKey?.falsePositivePenalty ?? 0);
  const [partialCredit, setPartialCredit] = useState<PartialCredit>(existingKey?.partialCredit ?? "proportional");
  const [explanationRequired, setExplanationRequired] = useState(existingAnnp?.explanationRequired ?? false);

  const docTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [spans, setSpans] = useState<EditableAnnSpan[]>(() => {
    const src = existingAnnp?.spans ?? [];
    return src.map((s, i) => ({ _id: String(i), id: s.id, start: s.start, end: s.end, label: s.label ?? "" }));
  });
  const [targetSpanIds, setTargetSpanIds] = useState<Set<string>>(
    new Set(existingKey?.targetSpanIds ?? [])
  );

  let _sc = spans.length;
  const nextSpanId = () => {
    let n = ++_sc;
    while (spans.some((s) => s.id === `span${n}`)) n++;
    return `span${n}`;
  };

  const captureSelection = () => {
    const ta = docTextareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start === end) {
      toast({ title: "Select some text in the document first, then click this button.", variant: "destructive" });
      return;
    }
    const id = nextSpanId();
    setSpans((prev) => [...prev, { _id: String(Date.now()), id, start, end, label: "" }]);
  };

  const addSpan = () =>
    setSpans((prev) => [...prev, { _id: String(Date.now()), id: nextSpanId(), start: 0, end: 0, label: "" }]);
  const removeSpan = (_id: string) => {
    setSpans((prev) => prev.filter((s) => s._id !== _id));
    setTargetSpanIds((prev) => {
      const removed = spans.find((s) => s._id === _id);
      if (!removed) return prev;
      const next = new Set(prev);
      next.delete(removed.id);
      return next;
    });
  };
  const updateSpan = (_id: string, patch: Partial<EditableAnnSpan>) =>
    setSpans((prev) => prev.map((s) => (s._id === _id ? { ...s, ...patch } : s)));
  const toggleTarget = (spanId: string) =>
    setTargetSpanIds((prev) => {
      const next = new Set(prev);
      if (next.has(spanId)) next.delete(spanId);
      else next.add(spanId);
      return next;
    });

  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    if (!documentText.trim()) {
      toast({ title: "Document text is required.", variant: "destructive" });
      return;
    }
    const cleanSpans = spans.filter((s) => s.end > s.start);
    if (cleanSpans.length === 0) {
      toast({ title: "Add at least one span (end > start).", variant: "destructive" });
      return;
    }
    const ids = new Set(cleanSpans.map((s) => s.id));
    if (ids.size !== cleanSpans.length) {
      toast({ title: "Span IDs must be unique.", variant: "destructive" });
      return;
    }
    const validTargets = [...targetSpanIds].filter((id) => ids.has(id));
    if (validTargets.length === 0) {
      toast({ title: "Mark at least one span as a target error.", variant: "destructive" });
      return;
    }
    const payloadSpans = cleanSpans.map((s) => ({
      id: s.id, start: s.start, end: s.end,
      ...(s.label.trim() ? { label: s.label.trim() } : {}),
    }));
    const payload = {
      version: 1,
      type: "annotation_select" as const,
      prompt: prompt.trim(),
      documentText: documentText.trim(),
      spans: payloadSpans,
      explanationRequired,
    };
    const answerKey = {
      targetSpanIds: validTargets,
      falsePositivePenalty,
      partialCredit,
      explanationRequired,
    };
    try {
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data: { itemType: "annotation_select", payload, answerKey, skill, difficulty } });
      } else {
        await create.mutateAsync({ data: { profileId, itemType: "annotation_select", payload, answerKey, skill, difficulty } });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit annotation task" : "Author annotation task"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!isEdit && onSimTypeChange && (
            <SimTypeSelector value={simType} onChange={onSimTypeChange} />
          )}
          <div className="space-y-1.5">
            <Label>Prompt / instruction</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Identify all errors in the following journal entry."
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Document text</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={captureSelection}
                disabled={!documentText.trim()}
                title="Select text in the textarea above, then click to add it as a span"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add selection as span
              </Button>
            </div>
            <Textarea
              ref={docTextareaRef}
              value={documentText}
              onChange={(e) => setDocumentText(e.target.value)}
              rows={6}
              className="font-mono text-sm"
              placeholder="Paste the document text candidates will read. Select any phrase and click 'Add selection as span' to mark it."
            />
            <p className="text-[11px] text-muted-foreground">
              Select text in the box above → click <strong>Add selection as span</strong> to capture it. Then check <strong>Is error</strong> for the spans candidates must identify.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Label>Spans</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Defining spans</p>
                  <p className="text-xs">Each span marks a region of the document by character offset (0-indexed). Check <strong>Is error</strong> for target spans candidates must identify; leave unchecked for distractors.</p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addSpan}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add manually
              </Button>
            </div>
            {spans.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No spans yet — select text above and click "Add selection as span".</p>
            )}
            <div className="space-y-2">
              {spans.map((s) => (
                <div key={s._id} className="flex items-start gap-2 rounded-md border px-3 py-2">
                  <div className="flex-1 grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">ID</Label>
                      <Input
                        value={s.id}
                        onChange={(e) => updateSpan(s._id, { id: e.target.value })}
                        className="h-8 text-xs font-mono"
                        placeholder="span1"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Label (optional)</Label>
                      <Input
                        value={s.label}
                        onChange={(e) => updateSpan(s._id, { label: e.target.value })}
                        className="h-8 text-xs"
                        placeholder="e.g. Wrong account"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Start (char)</Label>
                      <Input
                        type="number"
                        min={0}
                        value={s.start}
                        onChange={(e) => updateSpan(s._id, { start: Math.max(0, Number(e.target.value) || 0) })}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">End (char)</Label>
                      <Input
                        type="number"
                        min={0}
                        value={s.end}
                        onChange={(e) => updateSpan(s._id, { end: Math.max(0, Number(e.target.value) || 0) })}
                        className="h-8 text-xs"
                      />
                    </div>
                    {documentText && s.end > s.start && s.start >= 0 && s.end <= documentText.length && (
                      <div className="col-span-2">
                        <span className="text-xs text-muted-foreground">Preview: </span>
                        <span className="text-xs font-mono bg-amber-100 text-amber-900 px-1 rounded">
                          {documentText.slice(s.start, s.end)}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-center gap-2 pt-1">
                    <label className="flex flex-col items-center gap-0.5 text-[10px] text-muted-foreground cursor-pointer">
                      <Checkbox
                        checked={targetSpanIds.has(s.id)}
                        onCheckedChange={() => toggleTarget(s.id)}
                      />
                      Is error
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => removeSpan(s._id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Skill</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Audit" />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Partial credit</Label>
              <Select value={partialCredit} onValueChange={(v) => setPartialCredit(v as PartialCredit)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Proportional</SelectItem>
                  <SelectItem value="all_or_nothing">All-or-nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>False-positive penalty (0–1)</Label>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.1}
                value={falsePositivePenalty}
                onChange={(e) => setFalsePositivePenalty(Math.min(1, Math.max(0, Number(e.target.value) || 0)))}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={explanationRequired}
              onCheckedChange={(c) => setExplanationRequired(c === true)}
            />
            Require written explanation from candidate
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add task"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatefulLabItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const existingSlp = isEdit ? asStatefulLabPayload(existing?.payload) : undefined;
  const existingKey = isEdit ? (existing?.answerKey as StatefulLabAnswerKeyShape | undefined) : undefined;

  const [prompt, setPrompt] = useState(existingSlp?.prompt ?? "");
  const [stimulus, setStimulus] = useState(existingSlp?.prompt ? "" : "");
  const [labType, setLabType] = useState<"config_panel" | "code_fix" | "cli_steps">(
    (existingSlp?.labType as "config_panel" | "code_fix" | "cli_steps") ?? "config_panel"
  );
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>((existing?.difficulty as Difficulty) ?? "medium");
  const [partialCredit, setPartialCredit] = useState<PartialCredit>(
    (existingKey?.partialCredit as PartialCredit) ?? "proportional"
  );

  const nextFieldId = (fields: EditableLabField[]) => {
    let n = fields.length + 1;
    while (fields.some((f) => f.id === `field${n}`)) n++;
    return `field${n}`;
  };
  const nextAssertId = (assertions: EditableAssertion[]) => {
    let n = assertions.length + 1;
    while (assertions.some((a) => a.id === `a${n}`)) n++;
    return `a${n}`;
  };

  const [fields, setFields] = useState<EditableLabField[]>(() => {
    const src = existingSlp?.schema ?? [];
    return src.map((f, i) => ({
      _id: String(i),
      id: f.id,
      label: f.label,
      fieldType: f.fieldType as EditableLabField["fieldType"],
      options: (f.options ?? []).join(", "),
      editable: f.editable,
      prefillValue: f.prefillValue ?? "",
    }));
  });

  const [assertions, setAssertions] = useState<EditableAssertion[]>(() => {
    const src = existingKey?.assertions ?? [];
    return src.map((a, i) => ({
      _id: String(i),
      id: a.id,
      slotId: a.slotId,
      operator: a.operator as EditableAssertion["operator"],
      expected: a.expected,
      points: String(a.points),
    }));
  });

  const addField = () => {
    const id = nextFieldId(fields);
    setFields((prev) => [...prev, { _id: String(Date.now()), id, label: "", fieldType: "text", options: "", editable: true, prefillValue: "" }]);
  };
  const removeField = (_id: string) => setFields((prev) => prev.filter((f) => f._id !== _id));
  const updateField = (_id: string, patch: Partial<EditableLabField>) =>
    setFields((prev) => prev.map((f) => (f._id === _id ? { ...f, ...patch } : f)));

  const addAssertion = () => {
    const id = nextAssertId(assertions);
    setAssertions((prev) => [...prev, { _id: String(Date.now()), id, slotId: "", operator: "eq", expected: "", points: "1" }]);
  };
  const removeAssertion = (_id: string) => setAssertions((prev) => prev.filter((a) => a._id !== _id));
  const updateAssertion = (_id: string, patch: Partial<EditableAssertion>) =>
    setAssertions((prev) => prev.map((a) => (a._id === _id ? { ...a, ...patch } : a)));

  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    const cleanFields = fields
      .map((f) => ({ ...f, id: f.id.trim(), label: f.label.trim() }))
      .filter((f) => f.id && f.label);
    if (cleanFields.length === 0) {
      toast({ title: "Add at least one field.", variant: "destructive" });
      return;
    }
    const fieldIds = new Set(cleanFields.map((f) => f.id));
    if (fieldIds.size !== cleanFields.length) {
      toast({ title: "Field IDs must be unique.", variant: "destructive" });
      return;
    }
    const cleanAssertions = assertions
      .map((a) => ({ ...a, id: a.id.trim(), slotId: a.slotId.trim(), expected: a.expected, points: parseFloat(a.points) || 1 }))
      .filter((a) => a.id && a.slotId && fieldIds.has(a.slotId));
    if (cleanAssertions.length === 0) {
      toast({ title: "Add at least one assertion referencing a valid field ID.", variant: "destructive" });
      return;
    }
    const initialState: Record<string, unknown> = {};
    const schema = cleanFields.map((f) => {
      const opts = f.options.split(",").map((o) => o.trim()).filter(Boolean);
      initialState[f.id] = f.prefillValue;
      return {
        id: f.id,
        label: f.label,
        fieldType: f.fieldType,
        ...(opts.length > 0 ? { options: opts } : {}),
        editable: f.editable,
        ...(f.prefillValue ? { prefillValue: f.prefillValue } : {}),
      };
    });
    const payload = { version: 1 as const, type: "stateful_lab" as const, prompt: prompt.trim(), labType, initialState, schema };
    const answerKey = { assertions: cleanAssertions.map((a) => ({ id: a.id, slotId: a.slotId, operator: a.operator, expected: a.expected, points: a.points })), partialCredit };
    try {
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data: { itemType: "stateful_lab", payload, answerKey, skill, difficulty } });
      } else {
        await create.mutateAsync({ data: { profileId, itemType: "stateful_lab", payload, answerKey, skill, difficulty } });
      }
      toast({ title: isEdit ? "Lab task updated" : "Lab task added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  const fieldTypeLabel = (ft: string) =>
    ft === "code" ? "Code editor" : ft === "cli" ? "CLI input" : ft === "boolean" ? "Toggle (boolean)" : ft === "select" ? "Select dropdown" : ft === "number" ? "Number input" : "Text input";
  const operatorLabel = (op: string) =>
    op === "eq" ? "= equals" : op === "not_eq" ? "≠ not equals" : op === "contains" ? "⊃ contains" : "~ regex";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit stateful lab" : "Author stateful lab"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          {!isEdit && onSimTypeChange && <SimTypeSelector value={simType} onChange={onSimTypeChange} />}

          {/* Lab type */}
          <div className="space-y-1.5">
            <Label>Lab type</Label>
            <Select value={labType} onValueChange={(v) => setLabType(v as typeof labType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="config_panel">Config panel — candidates edit settings fields</SelectItem>
                <SelectItem value="code_fix">Code fix — candidates edit code to fix a bug</SelectItem>
                <SelectItem value="cli_steps">CLI steps — candidates type commands one per field</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center">
              <Label>Prompt</Label>
              <FieldHint><p className="font-medium mb-1">Prompt</p><p>The task instruction shown to the candidate. Describe the scenario and what they need to accomplish.</p></FieldHint>
            </div>
            <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Describe the task the candidate must complete." />
          </div>

          {/* Fields / schema */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Label>Fields</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Fields (schema)</p>
                  <p>Define the interactive fields the candidate sees. Set <strong>editable</strong> to false for read-only context fields.</p>
                  <p className="mt-1">Use <strong>Prefill value</strong> to set the starting value of each field (the "broken" state the candidate must fix).</p>
                  <p className="mt-1">For select fields, list options separated by commas.</p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addField}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add field
              </Button>
            </div>
            {fields.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No fields yet. Click "Add field" to start.</p>
            )}
            {fields.map((f) => (
              <div key={f._id} className="rounded-md border p-3 space-y-2 bg-muted/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-2 gap-2 flex-1 min-w-0">
                    <div className="space-y-1">
                      <Label className="text-xs">Field ID</Label>
                      <Input value={f.id} onChange={(e) => updateField(f._id, { id: e.target.value.replace(/\s/g, "_") })} placeholder="field_id" className="h-7 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Label</Label>
                      <Input value={f.label} onChange={(e) => updateField(f._id, { label: e.target.value })} placeholder="Field label" className="h-7 text-xs" />
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0" onClick={() => removeField(f._id)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Type</Label>
                    <Select value={f.fieldType} onValueChange={(v) => updateField(f._id, { fieldType: v as EditableLabField["fieldType"] })}>
                      <SelectTrigger className="h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">Text</SelectItem>
                        <SelectItem value="number">Number</SelectItem>
                        <SelectItem value="boolean">Boolean</SelectItem>
                        <SelectItem value="select">Select</SelectItem>
                        <SelectItem value="code">Code editor</SelectItem>
                        <SelectItem value="cli">CLI input</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prefill value</Label>
                    <Input value={f.prefillValue} onChange={(e) => updateField(f._id, { prefillValue: e.target.value })} placeholder="Starting value" className="h-7 text-xs" />
                  </div>
                  <div className="space-y-1 flex flex-col">
                    <Label className="text-xs">Editable</Label>
                    <div className="flex items-center gap-2 h-7">
                      <Checkbox id={`editable-${f._id}`} checked={f.editable} onCheckedChange={(v) => updateField(f._id, { editable: !!v })} />
                      <label htmlFor={`editable-${f._id}`} className="text-xs text-muted-foreground cursor-pointer">{f.editable ? "Candidate can edit" : "Read-only"}</label>
                    </div>
                  </div>
                </div>
                {f.fieldType === "select" && (
                  <div className="space-y-1">
                    <Label className="text-xs">Options (comma-separated)</Label>
                    <Input value={f.options} onChange={(e) => updateField(f._id, { options: e.target.value })} placeholder="allow, deny, block" className="h-7 text-xs" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Assertions / answer key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <Label>Assertions (grading rules)</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Assertions</p>
                  <p>Each assertion checks one field's submitted value. <strong>slotId</strong> must match a field ID above.</p>
                  <p className="mt-1"><strong>eq</strong> — exact match; <strong>not_eq</strong> — must differ; <strong>contains</strong> — substring match; <strong>regex</strong> — regex test.</p>
                </FieldHint>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={addAssertion}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Add assertion
              </Button>
            </div>
            {assertions.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No assertions yet. Click "Add assertion" to define grading rules.</p>
            )}
            {assertions.map((a) => (
              <div key={a._id} className="rounded-md border p-2 space-y-2 bg-muted/10">
                <div className="flex items-center gap-2">
                  <div className="grid grid-cols-2 gap-2 flex-1 min-w-0">
                    <div className="space-y-1">
                      <Label className="text-xs">Field ID (slotId)</Label>
                      <Select value={a.slotId} onValueChange={(v) => updateAssertion(a._id, { slotId: v })}>
                        <SelectTrigger className="h-7 text-xs">
                          <SelectValue placeholder="Pick field…" />
                        </SelectTrigger>
                        <SelectContent>
                          {fields.filter((f) => f.id.trim()).map((f) => (
                            <SelectItem key={f._id} value={f.id.trim()}>{f.id.trim()} — {f.label || "(unlabelled)"}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Operator</Label>
                      <Select value={a.operator} onValueChange={(v) => updateAssertion(a._id, { operator: v as EditableAssertion["operator"] })}>
                        <SelectTrigger className="h-7 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="eq">{operatorLabel("eq")}</SelectItem>
                          <SelectItem value="not_eq">{operatorLabel("not_eq")}</SelectItem>
                          <SelectItem value="contains">{operatorLabel("contains")}</SelectItem>
                          <SelectItem value="regex">{operatorLabel("regex")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => removeAssertion(a._id)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Expected value</Label>
                    <Input value={a.expected} onChange={(e) => updateAssertion(a._id, { expected: e.target.value })} placeholder='e.g. "allow"' className="h-7 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Points</Label>
                    <Input type="number" min={0.1} step={0.5} value={a.points} onChange={(e) => updateAssertion(a._id, { points: e.target.value })} className="h-7 text-xs" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center">
                <Label>Grading</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Grading method</p>
                  <p><strong>Partial credit</strong> — each passing assertion earns its points proportionally.</p>
                  <p className="mt-1"><strong>All or nothing</strong> — every assertion must pass to earn any points.</p>
                </FieldHint>
              </div>
              <Select value={partialCredit} onValueChange={(v) => setPartialCredit(v as PartialCredit)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Partial credit</SelectItem>
                  <SelectItem value="all_or_nothing">All or nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Linux Administration" />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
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
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MatchingItemDialog({
  profileId,
  existing,
  simType,
  onSimTypeChange,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  simType: SimType;
  onSimTypeChange?: (v: SimType) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const mp = isEdit ? asMatchingPayload(existing?.payload) : undefined;
  const initialRight: MatchingOption[] =
    mp?.right && mp.right.length > 0
      ? mp.right
      : [{ id: "r1", label: "" }, { id: "r2", label: "" }];
  const pairByLeft = new Map(
    ((isEdit ? (existing?.answerKey as { pairs?: { leftId: string; rightId: string }[] } | undefined)?.pairs : undefined) ?? []).map((p) => [p.leftId, p.rightId]),
  );
  const initialLeft: EditableLeft[] =
    mp?.left && mp.left.length > 0
      ? mp.left.map((l) => ({ id: l.id, label: l.label, rightId: pairByLeft.get(l.id) ?? "" }))
      : [{ id: "l1", label: "", rightId: "" }, { id: "l2", label: "", rightId: "" }];

  const [prompt, setPrompt] = useState(mp?.prompt ?? "");
  const [left, setLeft] = useState<EditableLeft[]>(initialLeft);
  const [right, setRight] = useState<MatchingOption[]>(initialRight);
  const [partialCredit, setPartialCredit] = useState<PartialCredit>(
    ((existing?.answerKey as { partialCredit?: string } | undefined)?.partialCredit as PartialCredit) ?? "proportional",
  );
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (existing?.difficulty as Difficulty) ?? "medium",
  );
  const pending = create.isPending || update.isPending;

  const nextId = (prefix: string, list: { id: string }[]) => {
    let n = list.length + 1;
    while (list.some((x) => x.id === `${prefix}${n}`)) n += 1;
    return `${prefix}${n}`;
  };

  const addLeft = () =>
    setLeft((prev) => [...prev, { id: nextId("l", prev), label: "", rightId: "" }]);
  const removeLeft = (id: string) =>
    setLeft((prev) => prev.filter((l) => l.id !== id));
  const setLeftLabel = (id: string, label: string) =>
    setLeft((prev) => prev.map((l) => (l.id === id ? { ...l, label } : l)));
  const setLeftMatch = (id: string, rightId: string) =>
    setLeft((prev) => prev.map((l) => (l.id === id ? { ...l, rightId } : l)));

  const addRight = () =>
    setRight((prev) => [...prev, { id: nextId("r", prev), label: "" }]);
  const removeRight = (id: string) => {
    setRight((prev) => prev.filter((r) => r.id !== id));
    setLeft((prev) =>
      prev.map((l) => (l.rightId === id ? { ...l, rightId: "" } : l)),
    );
  };
  const setRightLabel = (id: string, label: string) =>
    setRight((prev) => prev.map((r) => (r.id === id ? { ...r, label } : r)));

  const save = async () => {
    const cleanLeft = left
      .map((l) => ({ ...l, label: l.label.trim() }))
      .filter((l) => l.label);
    const cleanRight = right
      .map((r) => ({ ...r, label: r.label.trim() }))
      .filter((r) => r.label);
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    if (cleanLeft.length < 2 || cleanRight.length < 2) {
      toast({ title: "Add at least two items on each side.", variant: "destructive" });
      return;
    }
    const rightIds = new Set(cleanRight.map((r) => r.id));
    if (cleanLeft.some((l) => !l.rightId || !rightIds.has(l.rightId))) {
      toast({ title: "Every left item needs a valid match.", variant: "destructive" });
      return;
    }
    const payload = {
      prompt: prompt.trim(),
      left: cleanLeft.map((l) => ({ id: l.id, label: l.label })),
      right: cleanRight.map((r) => ({ id: r.id, label: r.label })),
    };
    const answerKey = {
      pairs: cleanLeft.map((l) => ({ leftId: l.id, rightId: l.rightId })),
      partialCredit,
    };
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: existing!.id,
          data: { itemType: "matching", payload, answerKey, skill, difficulty },
        });
      } else {
        await create.mutateAsync({
          data: { profileId, itemType: "matching", payload, answerKey, skill, difficulty },
        });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit matching task" : "Author matching task"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!isEdit && onSimTypeChange && (
            <SimTypeSelector value={simType} onChange={onSimTypeChange} />
          )}
          <div className="space-y-1.5">
            <div className="flex items-center">
              <Label>Prompt</Label>
              <FieldHint>
                <p className="font-medium mb-1">What is the Prompt?</p>
                <p>The instruction shown to the candidate at the top of the simulation. It tells them what they need to match.</p>
                <p className="mt-2 text-muted-foreground italic">Example: "Match each accounting term to its correct definition."</p>
              </FieldHint>
            </div>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Match each tool to the task it is best suited for."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <Label>Right-side options</Label>
                  <FieldHint>
                    <p className="font-medium mb-1">Right-side options</p>
                    <p>The answer bank — candidates drag or select from these to complete each match. Add one entry per possible answer.</p>
                    <p className="mt-2 text-muted-foreground italic">Example: "Assets", "Liabilities", "Equity", "Revenue"</p>
                  </FieldHint>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={addRight}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
              {right.map((r) => (
                <div key={r.id} className="flex items-center gap-2">
                  <Input
                    value={r.label}
                    onChange={(e) => setRightLabel(r.id, e.target.value)}
                    placeholder="Match option"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeRight(r.id)}
                    aria-label="Remove option"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                These are the choices candidates drag/select to match each prompt
                item.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <Label>Left items &amp; correct match</Label>
                  <FieldHint>
                    <p className="font-medium mb-1">Left items &amp; correct match</p>
                    <p>The terms or concepts the candidate must match. For each left item, select which right-side option is the correct answer.</p>
                    <p className="mt-2 text-muted-foreground italic">Example: Left item "Resources owned by a company" → correct match "Assets"</p>
                  </FieldHint>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={addLeft}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
              {left.map((l) => (
                <div key={l.id} className="space-y-1 rounded-md border p-2">
                  <div className="flex items-center gap-2">
                    <Input
                      value={l.label}
                      onChange={(e) => setLeftLabel(l.id, e.target.value)}
                      placeholder="Prompt item"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeLeft(l.id)}
                      aria-label="Remove item"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <Select
                    value={l.rightId}
                    onValueChange={(v) => setLeftMatch(l.id, v)}
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="Correct match…" />
                    </SelectTrigger>
                    <SelectContent>
                      {right
                        .filter((r) => r.label.trim())
                        .map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center">
                <Label>Grading</Label>
                <FieldHint>
                  <p className="font-medium mb-1">Grading method</p>
                  <p><span className="font-medium">Partial credit</span> — each correctly matched pair earns proportional points. E.g. 3 out of 4 correct = 75%.</p>
                  <p className="mt-1.5"><span className="font-medium">All or nothing</span> — every pair must be correct to earn any points. One wrong match = 0 points.</p>
                </FieldHint>
              </div>
              <Select
                value={partialCredit}
                onValueChange={(v) => setPartialCredit(v as PartialCredit)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Partial credit</SelectItem>
                  <SelectItem value="all_or_nothing">All or nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="e.g. Tax Compliance"
              />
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
  const [simType, setSimType] = useState<SimType>("matching");
  const [difficulty, setDifficulty] = useState<Difficulty | "mixed">("mixed");
  const [additionalContext, setAdditionalContext] = useState("");
  const [result, setResult] = useState<GenerateQuestionsResult | null>(null);

  const run = async () => {
    try {
      const res = await generate.mutateAsync({
        data: {
          profileId: profile.id,
          simulationType: simType,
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
        title: `Generated ${res.created} task${res.created === 1 ? "" : "s"}`,
        description:
          res.duplicatesSkipped > 0
            ? `${res.duplicatesSkipped} duplicate(s) skipped.`
            : "Review and approve them in the Simulations tab.",
      });
    } catch (err) {
      toast({ title: "Generation failed", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">Generate simulation tasks with AI</h3>
      </div>
      <p className="text-xs text-muted-foreground max-w-2xl">
        New tasks land in the review queue (status “in review”) so you can vet them
        before approving. Skills are taken from this profile
        {profile.skills.length > 0 ? `: ${profile.skills.join(", ")}` : ""}.
      </p>
      {profile.sourceMode === "auto" && (
        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            This profile’s source is <strong>Auto (AI-generated)</strong>, so live
            candidate simulations are generated fresh each time and won’t use this
            bank. Tasks you build here are saved for later — switch the source to{" "}
            <strong>Bank</strong> (via Edit) to actually use them in simulations.
          </span>
        </div>
      )}
      <div className="flex flex-wrap gap-3 items-end">
        <div className="space-y-1.5">
          <Label>Simulation type</Label>
          <Select value={simType} onValueChange={(v) => setSimType(v as SimType)}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="matching">Matching</SelectItem>
              <SelectItem value="table_construction">Table fill-in</SelectItem>
              <SelectItem value="structured_form">Structured form</SelectItem>
              <SelectItem value="ordering">Ordering</SelectItem>
              <SelectItem value="annotation_select">Annotation</SelectItem>
              <SelectItem value="stateful_lab">Stateful lab</SelectItem>
            </SelectContent>
          </Select>
        </div>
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
            placeholder="e.g. Focus on real-world tax compliance scenarios, use case-study style prompts, avoid purely theoretical questions…"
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
          the Simulations tab (filter “In review”) to approve them.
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
    const pendingSkills = skillInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedSkills = [...skills];
    for (const p of pendingSkills) {
      if (!parsedSkills.some((e) => e.toLowerCase() === p.toLowerCase())) {
        parsedSkills.push(p);
      }
    }
    if (parsedSkills.length === 0) {
      toast({
        title: "Add at least one skill or topic — it's used to generate tasks.",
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
      assessmentCategory: "simulation" as const,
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
              placeholder="e.g. Frontend Engineer Simulation"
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
              placeholder="e.g. Hands-on matching tasks for mid-level frontend candidates"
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
              Used to generate and tag tasks — add at least one. Press Enter or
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
              <Label>Tasks / simulation</Label>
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
            Source mode: where simulation tasks come from — Auto (AI generates fresh
            each time) or Bank (your approved tasks, AI tops up only if short).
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
              Target Easy/Medium/Hard split for every simulation — applied whether
              tasks are AI-generated (Auto) or drawn from your bank (Bank). The ratio
              is scaled automatically to your simulation length. Leave all at 0 for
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

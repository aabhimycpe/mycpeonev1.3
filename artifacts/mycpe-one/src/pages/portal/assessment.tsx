import { useEffect, useRef, useState } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetPortalAssessment,
  useStartPortalAssessment,
  useSubmitPortalQuiz,
  getGetPortalAssessmentQueryKey,
  getListPortalApplicationsQueryKey,
  type PortalAssessmentState,
} from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Video,
  Square,
  RotateCcw,
  ClipboardList,
  ChevronUp,
  ChevronDown,
} from "lucide-react";

function errMessage(err: unknown): string {
  return err instanceof Error
    ? err.message.replace(/^HTTP \d+ [^:]+: ?/, "")
    : "Please try again.";
}

export default function PortalAssessmentPage() {
  const params = useParams();
  const applicationId = Number(params.id);
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    data: state,
    isLoading,
    isError,
  } = useGetPortalAssessment(applicationId, {
    query: {
      queryKey: getGetPortalAssessmentQueryKey(applicationId),
      enabled: Number.isInteger(applicationId),
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({
      queryKey: getGetPortalAssessmentQueryKey(applicationId),
    });
    queryClient.invalidateQueries({
      queryKey: getListPortalApplicationsQueryKey(),
    });
  };

  const start = useStartPortalAssessment({
    mutation: {
      onSuccess: () => invalidate(),
      onError: (err) =>
        toast({ variant: "destructive", title: "Couldn't start", description: errMessage(err) }),
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-3xl">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !state || state.status === "none") {
    return (
      <Card className="p-8 max-w-3xl text-center">
        <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
        <p className="text-sm text-muted-foreground mb-4">
          There&apos;s no assessment for this application.
        </p>
        <Link href="/applications">
          <Button variant="outline">Back to applications</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/applications">
        <Button variant="ghost" size="sm" className="-ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          My applications
        </Button>
      </Link>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">{state.name}</h1>
        </div>
        {state.description && (
          <p className="text-sm text-muted-foreground">{state.description}</p>
        )}
      </div>

      {state.status === "not_started" && (
        <Card className="p-6 space-y-4">
          <h2 className="font-semibold">Before you begin</h2>
          <ul className="text-sm text-muted-foreground space-y-1.5 list-disc pl-5">
            {state.quizEnabled && (
              <li>A short skills assessment tailored to the role.</li>
            )}
            {state.videoEnabled && state.videoQuestions.length > 0 && (
              <li>
                {state.videoQuestions.length} recorded video{" "}
                {state.videoQuestions.length === 1 ? "question" : "questions"} — make sure
                your camera and microphone work.
              </li>
            )}
            <li>You can only submit once, so set aside a few uninterrupted minutes.</li>
          </ul>
          <Button
            onClick={() => start.mutate({ id: applicationId })}
            disabled={start.isPending}
          >
            {start.isPending ? "Preparing…" : "Start assessment"}
          </Button>
        </Card>
      )}

      {state.status === "in_progress" && (
        <ActiveAssessment
          applicationId={applicationId}
          state={state}
          onChanged={invalidate}
        />
      )}

      {state.status === "completed" && (
        <CompletedResults state={state} onDone={() => setLocation("/applications")} />
      )}
    </div>
  );
}

function ActiveAssessment({
  applicationId,
  state,
  onChanged,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const quizDone = !state.quizEnabled || state.quizScore != null;

  return (
    <div className="space-y-6">
      {state.quizEnabled && !quizDone && (
        <QuizForm applicationId={applicationId} state={state} onChanged={onChanged} />
      )}
      {state.quizEnabled && quizDone && (
        <Card className="p-5 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
          Quiz submitted. {state.videoEnabled ? "Now record your video answers below." : ""}
        </Card>
      )}

      {state.videoEnabled &&
        quizDone &&
        state.videoResponses.map((vr) => (
          <VideoRecorder
            key={vr.questionIndex}
            applicationId={applicationId}
            questionIndex={vr.questionIndex}
            question={vr.question}
            uploaded={vr.uploaded}
            onUploaded={onChanged}
            onError={(m) =>
              toast({ variant: "destructive", title: "Upload failed", description: m })
            }
          />
        ))}
    </div>
  );
}

function QuizForm({
  applicationId,
  state,
  onChanged,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  onChanged: () => void;
}) {
  const { toast } = useToast();
    const isSimulation = state.questions.some(
    (q) =>
      q.itemType === "matching" ||
      q.itemType === "table_construction" ||
      q.itemType === "structured_form" ||
      q.itemType === "ordering",
  );

  const submit = useSubmitPortalQuiz({
    mutation: {
      onSuccess: () => {
        onChanged();
        toast({
          title: isSimulation ? "Simulation submitted" : "Quiz submitted",
          description: "Your answers were recorded.",
        });
      },
      onError: (err) =>
        toast({
          variant: "destructive",
          title: "Couldn't submit",
          description: errMessage(err),
        }),
    },
  });

  if (isSimulation) {
    return (
      <SimulationForm
        applicationId={applicationId}
        state={state}
        submit={submit}
      />
    );
  }
  return <McqForm applicationId={applicationId} state={state} submit={submit} />;
}

type SubmitMutation = ReturnType<typeof useSubmitPortalQuiz>;

function McqForm({
  applicationId,
  state,
  submit,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  submit: SubmitMutation;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(
    () => state.questions.map(() => null),
  );
  const allAnswered = answers.every((a) => a != null);

  return (
    <Card className="p-6 space-y-6">
      <h2 className="font-semibold">Knowledge quiz</h2>
      {state.questions.map((q, qi) => (
        <div key={qi} className="space-y-3">
          <div className="flex items-start gap-2">
            <span className="text-sm font-medium text-muted-foreground shrink-0">
              {qi + 1}.
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium">{q.question}</p>
              {q.skill && (
                <Badge variant="outline" className="font-normal text-xs">
                  {q.skill}
                </Badge>
              )}
            </div>
          </div>
          <div className="space-y-2 pl-6">
            {q.options.map((opt, oi) => {
              const selected = answers[qi] === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[qi] = oi;
                      return next;
                    })
                  }
                  className={`w-full text-left text-sm rounded-lg border px-3 py-2 transition-colors ${
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Button
        onClick={() => submit.mutate({ id: applicationId, data: { answers } })}
        disabled={!allAnswered || submit.isPending}
      >
        {submit.isPending ? "Submitting…" : "Submit quiz"}
      </Button>
      {!allAnswered && (
        <p className="text-xs text-muted-foreground">Answer every question to submit.</p>
      )}
    </Card>
  );
}

// ── Narrowing helpers for generated oneOf payload types ──────────────────────
type MatchingPayloadShape = { prompt?: string; left?: { id: string; label: string }[]; right?: { id: string; label: string }[] };
type TcColShape = { id: string; label: string; inputType: string; options?: string[] };
type TcVRule = { type: string; colIds?: string[]; expected?: number; n?: number };
type TcPayloadShape = {
  prompt?: string;
  type?: string;
  columns?: TcColShape[];
  contextRows?: { cells: Record<string, unknown> }[];
  validationRules?: TcVRule[];
};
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
type AnnPayloadShape = { type?: string; prompt?: string; documentText?: string; spans?: AnnSpanShape[]; explanationRequired?: boolean };
function asAnnotationPayload(p: unknown): AnnPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as AnnPayloadShape;
  if (o.type === "annotation_select" || Array.isArray(o.spans)) return o;
  return undefined;
}
type LabFieldSchemaShape = { id: string; label: string; fieldType: string; options?: string[]; editable: boolean; prefillValue?: string };
type StatefulLabPayloadShape = { type?: string; prompt?: string; labType?: string; schema?: LabFieldSchemaShape[]; initialState?: Record<string, unknown> };
function asStatefulLabPayload(p: unknown): StatefulLabPayloadShape | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as StatefulLabPayloadShape;
  if (o.type === "stateful_lab" || Array.isArray(o.schema)) return o;
  return undefined;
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

function StructuredFormQuestion({
  qi,
  q,
  slots,
  setSlot,
}: {
  qi: number;
  q: PortalAssessmentState["questions"][number];
  slots: Record<string, string>;
  setSlot: (slotId: string, value: string) => void;
}) {
  const sfp = asSfPayload(q.payload);
  const fields = sfp?.fields ?? [];
  const prompt = sfp?.prompt ?? q.question;

  const allValues: Record<string, string> = {};
  for (const f of fields) {
    if (f.prefillValue !== undefined) {
      allValues[f.id] = f.prefillValue;
    } else if (f.formula) {
      allValues[f.id] = evalFormula(f.formula, allValues);
    } else if (f.inputSlotId) {
      allValues[f.id] = slots[f.inputSlotId] ?? "";
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{qi + 1}.</span>
        <div className="space-y-1">
          <p className="text-sm font-medium">{prompt}</p>
          {q.skill && <Badge variant="outline" className="font-normal text-xs">{q.skill}</Badge>}
        </div>
      </div>
      <div className="pl-6">
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              {fields.map((f) => {
                const isInput = !!f.inputSlotId;
                const isFormula = !!f.formula && !isInput;
                const prefillVal = f.prefillValue !== undefined ? f.prefillValue : undefined;
                const displayVal = isFormula
                  ? evalFormula(f.formula!, allValues)
                  : prefillVal ?? "";
                return (
                  <tr key={f.id} className={isInput ? "" : "bg-muted/20"}>
                    <td className="px-3 py-2 text-xs font-medium text-muted-foreground border-b border-r border-border w-1/2 last:border-b-0">
                      {f.label}
                    </td>
                    <td className="px-3 py-2 border-b border-border last:border-b-0">
                      {isInput ? (
                        <div className="flex items-center gap-1">
                          {f.prefix && <span className="text-xs text-muted-foreground shrink-0">{f.prefix}</span>}
                          {f.inputType === "checkbox" ? (
                            <input
                              type="checkbox"
                              checked={slots[f.inputSlotId!] === "true"}
                              onChange={(e) => setSlot(f.inputSlotId!, e.target.checked ? "true" : "false")}
                              className="h-4 w-4 rounded border-border"
                            />
                          ) : f.inputType === "select" && Array.isArray(f.options) && f.options.length > 0 ? (
                            <select
                              value={slots[f.inputSlotId!] ?? ""}
                              onChange={(e) => setSlot(f.inputSlotId!, e.target.value)}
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
                              value={slots[f.inputSlotId!] ?? ""}
                              onChange={(e) => setSlot(f.inputSlotId!, e.target.value)}
                              className="w-full text-sm rounded border border-border bg-background px-2 py-1 min-w-[100px]"
                              placeholder="Enter your answer"
                            />
                          )}
                          {f.suffix && <span className="text-xs text-muted-foreground shrink-0">{f.suffix}</span>}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          {f.prefix && <span className="text-xs text-muted-foreground">{f.prefix}</span>}
                          <span className={`text-sm ${isFormula ? "font-medium" : "text-muted-foreground italic"}`}>
                            {displayVal || "—"}
                          </span>
                          {f.suffix && <span className="text-xs text-muted-foreground">{f.suffix}</span>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TableConstructionQuestion({
  qi,
  q,
  rows,
  setCell,
  deleteRow,
}: {
  qi: number;
  q: PortalAssessmentState["questions"][number];
  rows: Record<string, string>[];
  setCell: (rowIdx: number, colId: string, value: string) => void;
  deleteRow: (rowIdx: number) => void;
}) {
  const tcp = asTcPayload(q.payload);
  const columns = tcp?.columns ?? [];
  const prompt = tcp?.prompt || q.question;
  const contextRows = tcp?.contextRows ?? [];
  const sumRules = (tcp?.validationRules ?? []).filter((r) => r.type === "sum_equal" && Array.isArray(r.colIds));

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{qi + 1}.</span>
        <div className="space-y-1">
          <p className="text-sm font-medium">{prompt}</p>
          {q.skill && <Badge variant="outline" className="font-normal text-xs">{q.skill}</Badge>}
        </div>
      </div>
      <div className="pl-6 space-y-2">
        <div className="overflow-x-auto">
          <table className="text-sm border-collapse w-full">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.id} className="px-2 py-1.5 border border-border text-left text-xs font-medium text-muted-foreground bg-muted/40 min-w-[100px]">
                    {c.label}
                  </th>
                ))}
                <th className="px-2 py-1 border border-border w-8" />
              </tr>
            </thead>
            <tbody>
              {/* Context rows — read-only, shown above candidate fill-in area */}
              {contextRows.map((cr, ri) => (
                <tr key={`ctx-${ri}`} className="bg-muted/20">
                  {columns.map((c) => (
                    <td key={c.id} className="px-2 py-1.5 border border-border text-muted-foreground italic text-xs">
                      {String(cr.cells[c.id] ?? "")}
                    </td>
                  ))}
                  <td className="px-2 py-1 border border-border" />
                </tr>
              ))}
              {/* Candidate-editable rows */}
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {columns.map((c) => (
                    <td key={c.id} className="px-1 py-1 border border-border">
                      {c.inputType === "select" && c.options?.length ? (
                        <select
                          value={row[c.id] ?? ""}
                          onChange={(e) => setCell(ri, c.id, e.target.value)}
                          className="w-full text-sm rounded border border-border bg-background px-2 py-1.5"
                        >
                          <option value="" disabled>Select…</option>
                          {c.options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={c.inputType === "number" ? "number" : "text"}
                          value={row[c.id] ?? ""}
                          onChange={(e) => setCell(ri, c.id, e.target.value)}
                          className="w-full text-sm rounded border border-border bg-background px-2 py-1.5 min-w-[80px]"
                          placeholder=""
                        />
                      )}
                    </td>
                  ))}
                  <td className="px-1 py-1 border border-border text-center">
                    <button
                      type="button"
                      onClick={() => deleteRow(ri)}
                      disabled={rows.length <= 1}
                      className="text-muted-foreground hover:text-destructive disabled:opacity-30 p-1"
                      aria-label="Delete row"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() => setCell(rows.length, "__add__", "")}
          className="text-xs text-primary hover:underline"
        >
          + Add row
        </button>
        {/* Live balance indicators for sum_equal validation rules.
            Formula: colIds[0] − colIds[1] − … = expected (signed sum).
            For journal entries: [debit, credit] with expected:0 → Σdebit − Σcredit = 0. */}
        {sumRules.length > 0 && (
          <div className="space-y-1 mt-1">
            {sumRules.map((rule, ri) => {
              const colIds = rule.colIds ?? [];
              const colSums = colIds.map((cid) =>
                rows.reduce((acc, r) => acc + (parseFloat(r[cid] ?? "0") || 0), 0),
              );
              const signedTotal = colSums.reduce((acc, v, i) => acc + (i === 0 ? v : -v), 0);
              const balanced = Math.abs(signedTotal - (rule.expected ?? 0)) < 0.001;
              const colLabels = colIds.map((id, i) => {
                const label = columns.find((c) => c.id === id)?.label ?? id;
                return i === 0 ? label : `− ${label}`;
              }).join(" ");
              return (
                <div key={ri} className={`text-xs flex items-center gap-1 ${balanced ? "text-green-600" : "text-amber-600"}`}>
                  <span>{balanced ? "✓" : "⚠"}</span>
                  <span>
                    {colLabels} = {signedTotal.toFixed(2)}
                    {rule.expected !== undefined && ` (expected ${rule.expected})`}
                    {balanced ? " — balanced" : " — unbalanced"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function OrderingQuestion({
  qi,
  q,
  order,
  moveItem,
}: {
  qi: number;
  q: PortalAssessmentState["questions"][number];
  order: string[];
  moveItem: (idx: number, dir: -1 | 1) => void;
}) {
  const ordp = asOrderingPayload(q.payload);
  const items = ordp?.items ?? [];
  const prompt = ordp?.prompt ?? q.question;
  const byId = new Map(items.map((it) => [it.id, it]));

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{qi + 1}.</span>
        <div className="space-y-1">
          <p className="text-sm font-medium">{prompt}</p>
          {q.skill && <Badge variant="outline" className="font-normal text-xs">{q.skill}</Badge>}
        </div>
      </div>
      <div className="pl-6 space-y-1.5">
        <p className="text-xs text-muted-foreground">Use the arrows to arrange these steps in the correct order:</p>
        <ol className="space-y-1">
          {order.map((id, idx) => {
            const it = byId.get(id);
            if (!it) return null;
            return (
              <li key={id} className="flex items-center gap-2 rounded-lg border px-3 py-2 bg-background">
                <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">{idx + 1}.</span>
                <div className="flex-1 min-w-0">
                  <span className="text-sm">{it.label}</span>
                  {it.hint && <p className="text-xs text-muted-foreground mt-0.5">{it.hint}</p>}
                </div>
                <div className="flex flex-col gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5 rounded"
                    aria-label="Move up"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === order.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5 rounded"
                    aria-label="Move down"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function AnnotationQuestion({
  qi,
  q,
  selectedSpanIds,
  explanations,
  toggleSpan,
  setExplanation,
}: {
  qi: number;
  q: PortalAssessmentState["questions"][number];
  selectedSpanIds: string[];
  explanations: Record<string, string>;
  toggleSpan: (spanId: string) => void;
  setExplanation: (spanId: string, text: string) => void;
}) {
  const annp = asAnnotationPayload(q.payload);
  const spans = annp?.spans ?? [];
  const text = annp?.documentText ?? "";
  const prompt = annp?.prompt ?? q.question;
  const explRequired = annp?.explanationRequired ?? false;
  const selected = new Set(selectedSpanIds);
  const sortedSpans = [...spans].sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  sortedSpans.forEach((span) => {
    if (span.start > cursor) {
      parts.push(<span key={`t-${cursor}`}>{text.slice(cursor, span.start)}</span>);
    }
    const isSelected = selected.has(span.id);
    parts.push(
      <button
        key={span.id}
        type="button"
        onClick={() => toggleSpan(span.id)}
        className={`rounded px-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          isSelected
            ? "bg-red-200 text-red-900 ring-2 ring-red-400"
            : "bg-amber-100 text-amber-900 hover:bg-amber-200"
        }`}
        title={span.label ?? span.id}
      >
        {text.slice(span.start, span.end)}
      </button>
    );
    cursor = span.end;
  });
  if (cursor < text.length) {
    parts.push(<span key="t-end">{text.slice(cursor)}</span>);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{qi + 1}.</span>
        <div className="space-y-1">
          <p className="text-sm font-medium">{prompt}</p>
          {q.skill && <Badge variant="outline" className="font-normal text-xs">{q.skill}</Badge>}
        </div>
      </div>
      <div className="pl-6 space-y-3">
        <p className="text-xs text-muted-foreground">Click on a highlighted phrase to mark it as an error. Click again to deselect.</p>
        <div className="rounded-lg border bg-background p-3 text-sm leading-loose font-mono whitespace-pre-wrap break-words">
          {parts}
        </div>
        {explRequired && selectedSpanIds.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Explain the error(s) you found:</p>
            {selectedSpanIds.map((sid) => {
              const span = spans.find((s) => s.id === sid);
              return (
                <div key={sid} className="space-y-1">
                  <label className="text-xs text-muted-foreground">
                    {(span?.label ?? text.slice(span?.start ?? 0, span?.end ?? 0)) || sid}
                  </label>
                  <textarea
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm resize-none min-h-[60px]"
                    placeholder="Explain why this is an error…"
                    value={explanations[sid] ?? ""}
                    onChange={(e) => setExplanation(sid, e.target.value)}
                    rows={2}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function StatefulLabQuestion({
  qi,
  q,
  labState,
  setLabField,
}: {
  qi: number;
  q: PortalAssessmentState["questions"][number];
  labState: Record<string, unknown>;
  setLabField: (fieldId: string, value: unknown) => void;
}) {
  const slp = asStatefulLabPayload(q.payload);
  const schema = slp?.schema ?? [];
  const prompt = slp?.prompt ?? q.question;
  const labType = slp?.labType ?? "config_panel";

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{qi + 1}.</span>
        <div className="space-y-1">
          <p className="text-sm font-medium">{prompt}</p>
          {q.skill && <Badge variant="outline" className="font-normal text-xs">{q.skill}</Badge>}
        </div>
      </div>
      <div className="pl-6 space-y-3">
        <p className="text-xs text-muted-foreground">
          {labType === "code_fix" ? "Edit the code below to fix the issue." : labType === "cli_steps" ? "Enter the CLI commands required to complete the task." : "Configure the settings below to complete the task."}
        </p>
        <div className="space-y-3">
          {schema.map((f) => (
            <div key={f.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground sm:w-40 shrink-0">{f.label}</span>
              {!f.editable ? (
                <span className="text-sm px-3 py-1.5 rounded border bg-muted/30 text-muted-foreground min-w-[120px]">
                  {String(labState[f.id] ?? f.prefillValue ?? "—")}
                </span>
              ) : f.fieldType === "boolean" ? (
                <input
                  type="checkbox"
                  checked={labState[f.id] === "true" || labState[f.id] === true}
                  onChange={(e) => setLabField(f.id, e.target.checked ? "true" : "false")}
                  className="h-4 w-4 rounded border-border"
                />
              ) : f.fieldType === "select" && Array.isArray(f.options) && f.options.length > 0 ? (
                <select
                  value={String(labState[f.id] ?? "")}
                  onChange={(e) => setLabField(f.id, e.target.value)}
                  className="text-sm rounded-md border border-border bg-background px-2 py-1.5"
                >
                  <option value="" disabled>Select…</option>
                  {(f.options as string[]).map((o: string) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (f.fieldType === "code" || f.fieldType === "cli") ? (
                <textarea
                  value={String(labState[f.id] ?? "")}
                  onChange={(e) => setLabField(f.id, e.target.value)}
                  rows={4}
                  className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-mono resize-y"
                  placeholder={f.fieldType === "cli" ? "Enter command…" : "Edit code…"}
                />
              ) : (
                <input
                  type={f.fieldType === "number" ? "number" : "text"}
                  value={String(labState[f.id] ?? "")}
                  onChange={(e) => setLabField(f.id, e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-sm min-w-[160px]"
                  placeholder="Enter value"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SimulationForm({
  applicationId,
  state,
  submit,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  submit: SubmitMutation;
}) {
  // Matching state: selections[qi][leftId] = rightId
  const [selections, setSelections] = useState<Record<number, Record<string, string>>>({});
  const setMatch = (qi: number, leftId: string, rightId: string) =>
    setSelections((prev) => ({ ...prev, [qi]: { ...(prev[qi] ?? {}), [leftId]: rightId } }));

  // Table construction state: tcRows[qi] = array of { colId: value }
  const [tcRows, setTcRows] = useState<Record<number, Record<string, string>[]>>(() => {
    const init: Record<number, Record<string, string>[]> = {};
    state.questions.forEach((q, qi) => {
      if (q.itemType === "table_construction") init[qi] = [{}];
    });
    return init;
  });
  // Structured form state: sfSlots[qi][slotId] = value
  const [sfSlots, setSfSlots] = useState<Record<number, Record<string, string>>>({});
  const setSfSlot = (qi: number, slotId: string, value: string) =>
    setSfSlots((prev) => ({ ...prev, [qi]: { ...(prev[qi] ?? {}), [slotId]: value } }));
  const setTcCell = (qi: number, ri: number, colId: string, value: string) => {
    if (colId === "__add__") {
      setTcRows((prev) => ({ ...prev, [qi]: [...(prev[qi] ?? []), {}] }));
    } else {
      setTcRows((prev) => {
        const rows = [...(prev[qi] ?? [{}])];
        if (ri >= rows.length) rows.push({});
        rows[ri] = { ...rows[ri], [colId]: value };
        return { ...prev, [qi]: rows };
      });
    }
  };
  const deleteTcRow = (qi: number, ri: number) => {
    setTcRows((prev) => {
      const rows = (prev[qi] ?? [{}]).filter((_, i) => i !== ri);
      return { ...prev, [qi]: rows.length > 0 ? rows : [{}] };
    });
  };
  // Ordering state: ordOrders[qi] = array of item ids in candidate's current order
  const [ordOrders, setOrdOrders] = useState<Record<number, string[]>>(() => {
    const init: Record<number, string[]> = {};
    state.questions.forEach((q, qi) => {
      if (q.itemType === "ordering") {
        const items = asOrderingPayload(q.payload)?.items ?? [];
        // Shuffle for the candidate
        const ids = items.map((it) => it.id);
        for (let i = ids.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ids[i], ids[j]] = [ids[j], ids[i]];
        }
        init[qi] = ids;
      }
    });
    return init;
  });
  const moveOrdItem = (qi: number, idx: number, dir: -1 | 1) => {
    setOrdOrders((prev) => {
      const arr = [...(prev[qi] ?? [])];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return prev;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...prev, [qi]: arr };
    });
  };
  // Annotation state: annSelections[qi] = array of selected span ids
  const [annSelections, setAnnSelections] = useState<Record<number, string[]>>({});
  // Annotation explanations: annExplanations[qi][spanId] = explanation text
  const [annExplanations, setAnnExplanations] = useState<Record<number, Record<string, string>>>({});
  const toggleAnnSpan = (qi: number, spanId: string) => {
    setAnnSelections((prev) => {
      const cur = prev[qi] ?? [];
      const next = cur.includes(spanId) ? cur.filter((id) => id !== spanId) : [...cur, spanId];
      return { ...prev, [qi]: next };
    });
  };
  const setAnnExplanation = (qi: number, spanId: string, text: string) => {
    setAnnExplanations((prev) => ({ ...prev, [qi]: { ...(prev[qi] ?? {}), [spanId]: text } }));
  };
  // Stateful lab state: labStates[qi][fieldId] = value
  const [labStates, setLabStates] = useState<Record<number, Record<string, unknown>>>(() => {
    const init: Record<number, Record<string, unknown>> = {};
    state.questions.forEach((q, qi) => {
      if (q.itemType === "stateful_lab") {
        const slp = asStatefulLabPayload(q.payload);
        const initialState = slp?.initialState ?? {};
        const fieldState: Record<string, unknown> = {};
        (slp?.schema ?? []).forEach((f) => {
          fieldState[f.id] = f.id in initialState ? initialState[f.id] : (f.prefillValue ?? "");
        });
        init[qi] = fieldState;
      }
    });
    return init;
  });
  const setLabField = (qi: number, fieldId: string, value: unknown) =>
    setLabStates((prev) => ({ ...prev, [qi]: { ...(prev[qi] ?? {}), [fieldId]: value } }));

  // Per-question answered check — each question type has its own rule.
  const allAnswered = state.questions.every((q, qi) => {
    if (q.itemType === "table_construction") {
      const tcp = asTcPayload(q.payload);
      const cols = tcp?.columns ?? [];
      const rows = tcRows[qi] ?? [];
      return rows.some((r) => cols.some((c) => (r[c.id] ?? "").trim() !== ""));
    }
    if (q.itemType === "structured_form") {
      const sfp = asSfPayload(q.payload);
      const inputFields = (sfp?.fields ?? []).filter((f) => !!f.inputSlotId);
      if (inputFields.length === 0) return true;
      const s = sfSlots[qi] ?? {};
      return inputFields.every((f) => (s[f.inputSlotId!] ?? "").trim() !== "");
    }
    if (q.itemType === "ordering") {
      // Always answered — candidate starts with all items already placed
      const items = asOrderingPayload(q.payload)?.items ?? [];
      return (ordOrders[qi] ?? []).length === items.length;
    }
    if (q.itemType === "annotation_select") {
      // Always considered answered (candidate may select zero spans intentionally)
      return true;
    }
    if (q.itemType === "stateful_lab") {
      // Always considered answered — candidate starts with prefilled state
      return true;
    }
    // matching (default for simulation questions)
    const left = asMatchingPayload(q.payload)?.left ?? [];
    if (left.length === 0) return true;
    const sel = selections[qi] ?? {};
    return left.every((l) => sel[l.id]);
  });

  const handleSubmit = () => {
    const responses = state.questions.map((q, qi) => {
      if (q.itemType === "table_construction") {
        const tcp = asTcPayload(q.payload);
        const cols = tcp?.columns ?? [];
        const rows = (tcRows[qi] ?? []).filter((r) =>
          cols.some((c) => (r[c.id] ?? "").trim() !== ""),
        );
        return {
          rows: rows.map((r) => ({
            cells: Object.fromEntries(cols.map((c) => [c.id, r[c.id] ?? ""])),
          })),
        };
      }
      if (q.itemType === "structured_form") {
        return { slots: sfSlots[qi] ?? {} };
      }
      if (q.itemType === "ordering") {
        return { order: ordOrders[qi] ?? [] };
      }
      if (q.itemType === "annotation_select") {
        const result: { selectedSpanIds: string[]; explanations?: Record<string, string> } = {
          selectedSpanIds: annSelections[qi] ?? [],
        };
        const expls = annExplanations[qi] ?? {};
        if (Object.keys(expls).length > 0) result.explanations = expls;
        return result;
      }
      if (q.itemType === "stateful_lab") {
        return { state: labStates[qi] ?? {} };
      }
      // matching
      const left = asMatchingPayload(q.payload)?.left ?? [];
      const sel = selections[qi] ?? {};
      return {
        pairs: left
          .filter((l) => sel[l.id])
          .map((l) => ({ leftId: l.id, rightId: sel[l.id] })),
      };
    });
    submit.mutate({ id: applicationId, data: { answers: [], responses } });
  };

  const allIncomplete = !allAnswered;
  const hasTC = state.questions.some((q) => q.itemType === "table_construction");
  const hasSF = state.questions.some((q) => q.itemType === "structured_form");
  const hasOrdering = state.questions.some((q) => q.itemType === "ordering");
  const hasAnnotation = state.questions.some((q) => q.itemType === "annotation_select");
  const hasStatefulLab = state.questions.some((q) => q.itemType === "stateful_lab");
  const hasMatching = state.questions.some(
    (q) => q.itemType !== "table_construction" && q.itemType !== "structured_form" && q.itemType !== "ordering" && q.itemType !== "annotation_select" && q.itemType !== "stateful_lab",
  );

  return (
    <Card className="p-6 space-y-8">
      <h2 className="font-semibold">Simulation tasks</h2>
      {state.questions.map((q, qi) => {
        if (q.itemType === "table_construction") {
          return (
            <TableConstructionQuestion
              key={qi}
              qi={qi}
              q={q}
              rows={tcRows[qi] ?? [{}]}
              setCell={(ri, colId, value) => setTcCell(qi, ri, colId, value)}
              deleteRow={(ri) => deleteTcRow(qi, ri)}
            />
          );
        }
        if (q.itemType === "structured_form") {
          return (
            <StructuredFormQuestion
              key={qi}
              qi={qi}
              q={q}
              slots={sfSlots[qi] ?? {}}
              setSlot={(slotId, value) => setSfSlot(qi, slotId, value)}
            />
          );
        }
        if (q.itemType === "ordering") {
          return (
            <OrderingQuestion
              key={qi}
              qi={qi}
              q={q}
              order={ordOrders[qi] ?? []}
              moveItem={(idx, dir) => moveOrdItem(qi, idx, dir)}
            />
          );
        }
        if (q.itemType === "annotation_select") {
          return (
            <AnnotationQuestion
              key={qi}
              qi={qi}
              q={q}
              selectedSpanIds={annSelections[qi] ?? []}
              explanations={annExplanations[qi] ?? {}}
              toggleSpan={(spanId) => toggleAnnSpan(qi, spanId)}
              setExplanation={(spanId, text) => setAnnExplanation(qi, spanId, text)}
            />
          );
        }
        if (q.itemType === "stateful_lab") {
          return (
            <StatefulLabQuestion
              key={qi}
              qi={qi}
              q={q}
              labState={labStates[qi] ?? {}}
              setLabField={(fieldId, value) => setLabField(qi, fieldId, value)}
            />
          );
        }
        // Matching question
        const left = asMatchingPayload(q.payload)?.left ?? [];
        const right = asMatchingPayload(q.payload)?.right ?? [];
        const sel = selections[qi] ?? {};
        return (
          <div key={qi} className="space-y-3">
            <div className="flex items-start gap-2">
              <span className="text-sm font-medium text-muted-foreground shrink-0">
                {qi + 1}.
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {asMatchingPayload(q.payload)?.prompt || q.question}
                </p>
                {q.skill && (
                  <Badge variant="outline" className="font-normal text-xs">
                    {q.skill}
                  </Badge>
                )}
              </div>
            </div>
            <div className="space-y-2 pl-6">
              {left.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border px-3 py-2"
                >
                  <span className="text-sm font-medium flex-1 min-w-0">{l.label}</span>
                  <select
                    value={sel[l.id] ?? ""}
                    onChange={(e) => setMatch(qi, l.id, e.target.value)}
                    className="text-sm rounded-md border border-border bg-background px-2 py-1.5 sm:w-56"
                  >
                    <option value="" disabled>Select a match…</option>
                    {right.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <Button onClick={handleSubmit} disabled={!allAnswered || submit.isPending}>
        {submit.isPending ? "Submitting…" : "Submit simulation"}
      </Button>
      {allIncomplete && (
        <p className="text-xs text-muted-foreground">
          {hasTC && !hasMatching && !hasSF && !hasOrdering && !hasAnnotation
            ? "Fill in at least one row per question to continue."
            : hasSF && !hasMatching && !hasTC && !hasOrdering && !hasAnnotation
              ? "Fill in all required fields to continue."
              : hasMatching && !hasTC && !hasSF && !hasOrdering && !hasAnnotation
                ? "Match every item to continue."
                : "Complete all questions to continue."}
        </p>
      )}
    </Card>
  );
}

function VideoRecorder({
  applicationId,
  questionIndex,
  question,
  uploaded,
  onUploaded,
  onError,
}: {
  applicationId: number;
  questionIndex: number;
  question: string;
  uploaded: boolean;
  onUploaded: () => void;
  onError: (msg: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        await videoRef.current.play().catch(() => {});
      }
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const recorded = new Blob(chunksRef.current, { type: "video/webm" });
        setBlob(recorded);
        const url = URL.createObjectURL(recorded);
        setPreviewUrl(url);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (videoRef.current) {
          videoRef.current.srcObject = null;
          videoRef.current.muted = false;
          videoRef.current.src = url;
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      onError("Couldn't access your camera or microphone. Check browser permissions.");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  function reset() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setBlob(null);
    if (videoRef.current) videoRef.current.src = "";
  }

  async function upload() {
    if (!blob) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", blob, `answer-${questionIndex}.webm`);
      body.append("questionIndex", String(questionIndex));
      const res = await fetch(
        `/api/portal/applications/${applicationId}/assessment/video`,
        { method: "POST", body, credentials: "include" },
      );
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "Upload failed");
      }
      onUploaded();
    } catch (err) {
      onError(errMessage(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Video className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <p className="text-sm font-medium">{question}</p>
        </div>
        {uploaded && (
          <Badge
            variant="outline"
            className="shrink-0 border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Recorded
          </Badge>
        )}
      </div>

      {!uploaded && (
        <>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              playsInline
              controls={Boolean(previewUrl)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {!recording && !previewUrl && (
              <Button onClick={startRecording} variant="secondary">
                <Video className="h-4 w-4 mr-1.5" />
                Record answer
              </Button>
            )}
            {recording && (
              <Button onClick={stopRecording} variant="destructive">
                <Square className="h-4 w-4 mr-1.5" />
                Stop recording
              </Button>
            )}
            {previewUrl && !recording && (
              <>
                <Button onClick={upload} disabled={uploading}>
                  {uploading ? "Uploading…" : "Submit recording"}
                </Button>
                <Button onClick={reset} variant="outline" disabled={uploading}>
                  <RotateCcw className="h-4 w-4 mr-1.5" />
                  Re-record
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function CompletedResults({
  state,
  onDone,
}: {
  state: PortalAssessmentState;
  onDone: () => void;
}) {
  return (
    <Card className="p-6 space-y-5">
      <div className="flex items-center gap-3">
        {state.qualified ? (
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        ) : (
          <CheckCircle2 className="h-8 w-8 text-primary" />
        )}
        <div>
          <h2 className="font-semibold">Assessment complete</h2>
          <p className="text-sm text-muted-foreground">
            Thanks for completing the assessment. Our team will review your results.
          </p>
        </div>
      </div>

      {state.quizEnabled && state.quizScore != null && (
        <div className="rounded-lg border p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Quiz score</span>
            <span className="text-2xl font-semibold">{state.quizScore}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full ${
                state.qualified ? "bg-emerald-500" : "bg-amber-500"
              }`}
              style={{ width: `${state.quizScore}%` }}
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {state.qualified ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                You met the pass mark of {state.passScore}%.
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5 text-amber-600" />
                Pass mark was {state.passScore}%.
              </>
            )}
          </div>
        </div>
      )}

      {state.videoEnabled && state.videoResponses.length > 0 && (
        <div className="text-sm text-muted-foreground">
          {state.videoResponses.filter((v) => v.uploaded).length} of{" "}
          {state.videoResponses.length} video answers recorded.
        </div>
      )}

      <Button onClick={onDone} variant="outline">
        Back to my applications
      </Button>
    </Card>
  );
}

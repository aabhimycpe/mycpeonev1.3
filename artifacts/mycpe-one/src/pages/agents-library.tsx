import { useMemo } from "react";
import { Link } from "wouter";
import {
  Briefcase,
  Building,
  GraduationCap,
  Calculator,
  ShieldAlert,
  Wand2,
  Plus,
  Sparkles,
  Info,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import {
  useListAgentTemplates,
  type AgentTemplate,
} from "@workspace/api-client-react";

const DEPARTMENTS = [
  { value: "recruitment", label: "Recruitment", icon: Briefcase, tone: "text-primary" },
  { value: "hr", label: "HR & Admin", icon: Building, tone: "text-violet-500" },
  { value: "ld", label: "Learning & Development", icon: GraduationCap, tone: "text-amber-500" },
  { value: "finance", label: "Finance", icon: Calculator, tone: "text-emerald-500" },
  { value: "it", label: "IT", icon: ShieldAlert, tone: "text-sky-500" },
  { value: "general", label: "General", icon: Wand2, tone: "text-muted-foreground" },
] as const;

function deptMeta(dep: string) {
  return DEPARTMENTS.find((d) => d.value === dep) ?? DEPARTMENTS[5];
}

export default function AgentsLibraryPage() {
  const { data, isLoading } = useListAgentTemplates();
  const templates = data?.templates ?? [];

  const grouped = useMemo(() => {
    const map = new Map<string, AgentTemplate[]>();
    for (const t of templates) {
      if (!map.has(t.department)) map.set(t.department, []);
      map.get(t.department)!.push(t);
    }
    return map;
  }, [templates]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-8">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">AI Agents Library</h1>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="About AI Agents Library"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs">
              Pre-built AI agent blueprints. Pick one to open the New Agent form
              with the name, instructions, tools and model already filled in —
              tweak anything before you save.
            </TooltipContent>
          </Tooltip>
        </div>

        {isLoading ? (
          <div className="space-y-8">
            {[0, 1].map((g) => (
              <section key={g} className="space-y-3">
                <div className="border-t pt-3">
                  <div className="h-3 w-28 rounded bg-muted animate-pulse" />
                </div>
                <ul className="divide-y rounded-xl border bg-card">
                  {[0, 1].map((r) => (
                    <li key={r} className="flex items-center gap-3 px-4 py-3.5">
                      <div className="h-7 w-7 rounded-md bg-muted animate-pulse" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-40 rounded bg-muted animate-pulse" />
                        <div className="h-2.5 w-64 rounded bg-muted/70 animate-pulse" />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : templates.length === 0 ? (
          <div className="rounded-2xl border bg-card/40 p-12 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
              <Sparkles className="h-5 w-5 text-muted-foreground" />
            </div>
            <h2 className="mt-4 text-base font-medium">No templates yet</h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
              The library is empty. Check back soon — new agent blueprints are
              added periodically.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {DEPARTMENTS.map((d) => {
              const list = grouped.get(d.value) ?? [];
              if (list.length === 0) return null;
              return (
                <section key={d.value} className="space-y-3">
                  <div className="flex items-baseline gap-2 border-t pt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {d.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground/60">
                      {list.length}
                    </span>
                  </div>
                  <ul className="divide-y rounded-xl border bg-card overflow-hidden">
                    {list.map((t) => (
                      <TemplateRow key={t.id} template={t} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

function TemplateRow({ template }: { template: AgentTemplate }) {
  const meta = deptMeta(template.department);
  const Icon = meta.icon;
  const toolCount = template.enabledTools.length;
  const toolSummary =
    toolCount === 0
      ? "No tools"
      : `${toolCount} tool${toolCount === 1 ? "" : "s"}`;

  return (
    <li
      className="group relative flex items-center gap-3 px-4 py-3.5 hover:bg-accent/40 transition-colors"
      data-testid={`library-template-${template.slug}`}
    >
      <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-md flex-shrink-0">
        <Icon className={`h-4 w-4 ${meta.tone}`} />
      </span>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm truncate">{template.name}</div>
        <div className="text-xs text-muted-foreground mt-0.5">
          {template.description || "No description"}
        </div>
      </div>
      <div className="hidden md:flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums whitespace-nowrap mr-2">
        <span>{toolSummary}</span>
        <span className="opacity-50">·</span>
        <span>{template.llmModel}</span>
      </div>
      <Link
        href={`/agent-settings/agents?template=${encodeURIComponent(template.slug)}`}
      >
        <Button
          size="sm"
          variant="outline"
          data-testid={`library-add-${template.slug}`}
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Add
        </Button>
      </Link>
    </li>
  );
}

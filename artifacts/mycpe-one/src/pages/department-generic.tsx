import { useListDepartments } from "@workspace/api-client-react";
import { LayoutGrid } from "lucide-react";

// Generic landing page for a custom (business-defined) department. Custom
// departments have no department-specific AI, dashboards or tooling — this is
// an intentionally minimal placeholder gated on the department key.
export function DepartmentGeneric({ deptKey }: { deptKey: string }) {
  const { data: departments } = useListDepartments();
  const dept = departments?.find((d) => d.key === deptKey);
  const name = dept?.name ?? "Department";

  return (
    <div className="space-y-6" data-testid={`dept-generic-${deptKey}`}>
      <div className="flex items-start gap-4">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
          <LayoutGrid className="h-6 w-6 text-primary" />
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{name}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            A custom department for your business.
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-8 text-center">
        <LayoutGrid className="h-8 w-8 text-muted-foreground mx-auto" />
        <h2 className="mt-3 text-sm font-semibold">Nothing here yet</h2>
        <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
          This is a general-purpose department. Use the AI Agentic World and AI
          Communication tools from the sidebar, or ask your administrator about
          what belongs here.
        </p>
      </div>
    </div>
  );
}

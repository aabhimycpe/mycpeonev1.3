import {
  LayoutGrid,
  Briefcase,
  Users,
  Building,
  GraduationCap,
  Calculator,
  Cpu,
  Megaphone,
  Rocket,
  HeartHandshake,
  Wrench,
  Shield,
  Globe,
  Sparkles,
  BarChart3,
  Folder,
  type LucideIcon,
} from "lucide-react";
import type { DepartmentIcon, DepartmentAccent } from "@workspace/api-client-react";

// Selectable icons for custom departments. The value is a stable token stored
// in the DB (matches the OpenAPI `DepartmentIcon` enum); the component is the
// lucide icon the frontend renders.
export const DEPT_ICONS: { value: DepartmentIcon; Icon: LucideIcon }[] = [
  { value: "layout-grid", Icon: LayoutGrid },
  { value: "briefcase", Icon: Briefcase },
  { value: "users", Icon: Users },
  { value: "building", Icon: Building },
  { value: "graduation-cap", Icon: GraduationCap },
  { value: "calculator", Icon: Calculator },
  { value: "cpu", Icon: Cpu },
  { value: "megaphone", Icon: Megaphone },
  { value: "rocket", Icon: Rocket },
  { value: "heart-handshake", Icon: HeartHandshake },
  { value: "wrench", Icon: Wrench },
  { value: "shield", Icon: Shield },
  { value: "globe", Icon: Globe },
  { value: "sparkles", Icon: Sparkles },
  { value: "bar-chart", Icon: BarChart3 },
  { value: "folder", Icon: Folder },
];

const ICON_MAP: Record<DepartmentIcon, LucideIcon> = Object.fromEntries(
  DEPT_ICONS.map((i) => [i.value, i.Icon]),
) as Record<DepartmentIcon, LucideIcon>;

// Accent tokens map to static Tailwind classes. Classes must be written out in
// full (never string-concatenated) so they survive Tailwind's purge step.
type AccentStyle = { text: string; bg: string; swatch: string };

export const DEPT_ACCENTS: { value: DepartmentAccent; style: AccentStyle }[] = [
  { value: "primary", style: { text: "text-primary", bg: "bg-primary/10", swatch: "bg-primary" } },
  { value: "violet", style: { text: "text-violet-500", bg: "bg-violet-500/10", swatch: "bg-violet-500" } },
  { value: "amber", style: { text: "text-amber-500", bg: "bg-amber-500/10", swatch: "bg-amber-500" } },
  { value: "emerald", style: { text: "text-emerald-500", bg: "bg-emerald-500/10", swatch: "bg-emerald-500" } },
  { value: "sky", style: { text: "text-sky-500", bg: "bg-sky-500/10", swatch: "bg-sky-500" } },
  { value: "rose", style: { text: "text-rose-500", bg: "bg-rose-500/10", swatch: "bg-rose-500" } },
  { value: "slate", style: { text: "text-slate-500", bg: "bg-slate-500/10", swatch: "bg-slate-500" } },
];

const ACCENT_MAP: Record<DepartmentAccent, AccentStyle> = Object.fromEntries(
  DEPT_ACCENTS.map((a) => [a.value, a.style]),
) as Record<DepartmentAccent, AccentStyle>;

export const DEFAULT_DEPT_ICON: DepartmentIcon = "layout-grid";
export const DEFAULT_DEPT_ACCENT: DepartmentAccent = "primary";

export function deptIcon(name: string | null | undefined): LucideIcon {
  return ICON_MAP[(name ?? DEFAULT_DEPT_ICON) as DepartmentIcon] ?? LayoutGrid;
}

export function deptAccent(name: string | null | undefined): AccentStyle {
  return ACCENT_MAP[(name ?? DEFAULT_DEPT_ACCENT) as DepartmentAccent] ?? ACCENT_MAP.primary;
}

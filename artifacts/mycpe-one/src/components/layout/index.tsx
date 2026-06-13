import React from "react";
import { Link, useLocation } from "wouter";
import {
  Briefcase,
  Users,
  LayoutDashboard,
  LayoutGrid,
  Settings,
  Menu,
  Bell,
  ChevronDown,
  ChevronRight,
  Building,
  Building2,
  ShieldAlert,
  KanbanSquare,
  LogOut,
  ShieldCheck,
  Key,
  Database,
  Workflow,
  GraduationCap,
  BookOpen,
  Boxes,
  Calculator,
  Sparkles,
  MessagesSquare,
  Store,
} from "lucide-react";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth, MODULE_STORAGE_KEY } from "@/lib/auth-context";
import { homeRouteForUser } from "@/lib/home-route";
import { useListDepartments, useListBuiltinDepartments } from "@workspace/api-client-react";
import { deptIcon, deptAccent } from "@/lib/department-style";

type ModuleKey =
  | "recruitment"
  | "hr"
  | "ld"
  | "finance"
  | "it";

const MODULE_META: Record<
  ModuleKey,
  { name: string; icon: React.ElementType; tone: string; rootHref: string; live: boolean }
> = {
  recruitment: { name: "Recruitment", icon: Briefcase, tone: "text-primary", rootHref: "/recruitment", live: true },
  hr: { name: "HR & Admin", icon: Building, tone: "text-violet-500", rootHref: "/hr", live: true },
  ld: { name: "Learning & Dev", icon: GraduationCap, tone: "text-amber-500", rootHref: "/ld", live: true },
  finance: { name: "Finance & Admin", icon: Calculator, tone: "text-emerald-500", rootHref: "/finance", live: true },
  it: { name: "IT", icon: ShieldAlert, tone: "text-sky-500", rootHref: "/modules/it", live: false },
};

const MODULE_NAV: Record<ModuleKey, Array<{ name: string; href: string; icon: React.ElementType; adminOnly?: boolean }>> = {
  recruitment: [
    { name: "Dashboard", href: "/recruitment", icon: LayoutDashboard },
    { name: "Jobs", href: "/jobs", icon: Briefcase },
    { name: "Candidates", href: "/candidates", icon: Users },
    { name: "Pipeline", href: "/pipeline", icon: KanbanSquare },
    { name: "Marketplace", href: "/marketplace", icon: Store },
    { name: "Clients", href: "/clients", icon: Building2, adminOnly: true },
    { name: "Industries", href: "/industries", icon: Building, adminOnly: true },
  ],
  hr: [
    { name: "Dashboard", href: "/hr", icon: LayoutDashboard },
    { name: "Workflows", href: "/hr/workflows", icon: Workflow },
  ],
  ld: [
    { name: "Dashboard", href: "/ld", icon: LayoutDashboard },
    { name: "MCQs", href: "/ld/question-bank", icon: BookOpen, adminOnly: true },
    { name: "Simulations", href: "/ld/simulations", icon: Boxes, adminOnly: true },
    { name: "Workflows", href: "/ld/workflows", icon: Workflow },
  ],
  finance: [
    { name: "Dashboard", href: "/finance", icon: LayoutDashboard },
    { name: "Workflows", href: "/finance/workflows", icon: Workflow },
  ],
  it: [],
};

const KNOWN_MODULES: ModuleKey[] = ["recruitment", "hr", "ld", "finance", "it"];

// A department shown in the switcher — either a built-in module or a custom
// (business-defined) department. Custom departments are generic: no sub-nav and
// no dashboard, just a landing page at /dept/<key>.
type DeptEntry = {
  key: string;
  name: string;
  icon: React.ElementType;
  tone: string;
  rootHref: string;
  live: boolean;
};

// Cross-department routes that should not change the active department.
const COMMON_PREFIXES = [
  "/home",
  "/ai-hub",
  "/agent-settings",
  "/ai-communication",
  "/copilot",
  "/departments",
];

// AI Agentic World is now a top-level destination appended to every module's
// sidebar nav (replaces the old separate "Agent Settings" shell sidebar).
const AI_AGENTIC_WORLD_NAV = {
  name: "AI Agentic World",
  href: "/ai-hub",
  icon: Sparkles,
} as const;

// AI Communication is appended to every module's sidebar (same pattern as
// AI Agentic World). It renders as a single flat link; its sub-sections
// (Triage, Conversation, Profiling) live as tabs inside the page shell.
const AI_COMMUNICATION_NAV = {
  name: "AI Communication",
  href: "/ai-communication",
  icon: MessagesSquare,
} as const;

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();

  const allowed = user?.allowedModules ?? [];
  const hasRecruitment = allowed.includes("recruitment");
  const isAdmin = user?.role === "business_admin";

  const entitled = new Set(allowed);
  const moduleKeys: ModuleKey[] = KNOWN_MODULES.filter((m) => entitled.has(m));

  // Custom (business-defined) departments the user is entitled to. The backend
  // unions custom department keys into allowedModules, so entitlement is checked
  // the same way as built-in modules.
  const { data: departmentsData } = useListDepartments();
  const customDeptEntries: DeptEntry[] = (departmentsData ?? [])
    .filter((d) => entitled.has(d.key))
    .map((d) => ({
      key: d.key,
      name: d.name,
      icon: deptIcon(d.icon),
      tone: deptAccent(d.accent).text,
      rootHref: `/dept/${d.key}`,
      live: true,
    }));
  const customDeptKeys = new Set(customDeptEntries.map((e) => e.key));

  // Built-in departments can be renamed by business admins. Override the
  // hardcoded MODULE_META label with the effective server name only when it
  // differs from the catalog default (preserves the shorter built-in labels).
  const { data: builtinDeptsData } = useListBuiltinDepartments();
  const builtinNameByKey = new Map(
    (builtinDeptsData ?? [])
      .filter((d) => d.name !== d.defaultName)
      .map((d) => [d.key, d.name]),
  );
  const builtinDeptEntries: DeptEntry[] = moduleKeys.map((k) => ({
    key: k,
    ...MODULE_META[k],
    name: builtinNameByKey.get(k) ?? MODULE_META[k].name,
  }));
  const deptEntries: DeptEntry[] = [...builtinDeptEntries, ...customDeptEntries];

  const inCopilot = location === "/copilot" || location.startsWith("/copilot/");
  const isHome = location === "/home";
  const homeRoute = homeRouteForUser(user);

  // Pick the active module from the URL when possible. For "/" (and any
  // unmatched path) fall back to the user's first real entitlement so
  // the switcher header stops claiming "Recruitment" for HR-only users.
  const KNOWN_FALLBACK: ModuleKey = (KNOWN_MODULES.find((m) => entitled.has(m)) ??
    "recruitment") as ModuleKey;

  // AI Agentic World, AI Communication and Copilot are cross-department common
  // features. Their routes select no department, so the switcher and
  // department-specific sidebar nav should stay on the user's last department
  // instead of resetting to Recruitment.
  const isCommonRoute = COMMON_PREFIXES.some(
    (p) => location === p || location.startsWith(p + "/"),
  );
  const customDeptKeyFromUrl = location.startsWith("/dept/")
    ? location.slice("/dept/".length).split("/")[0]
    : null;
  const departmentFromUrl: string | null = isCommonRoute
    ? null
    : customDeptKeyFromUrl
      ? customDeptKeyFromUrl
      : location.startsWith("/hr")
        ? "hr"
        : location.startsWith("/ld")
          ? "ld"
          : location.startsWith("/finance")
            ? "finance"
            : location.startsWith("/modules/it")
              ? "it"
              : hasRecruitment
                ? "recruitment"
                : KNOWN_FALLBACK;

  const [rememberedModule, setRememberedModule] = React.useState<string | null>(
    () => {
      if (typeof window === "undefined") return null;
      const raw = window.localStorage.getItem(MODULE_STORAGE_KEY);
      return raw && raw.length > 0 ? raw : null;
    },
  );

  React.useEffect(() => {
    if (departmentFromUrl) {
      setRememberedModule(departmentFromUrl);
      try {
        window.localStorage.setItem(MODULE_STORAGE_KEY, departmentFromUrl);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
    } else if (isHome && isAdmin) {
      // Home is the Business Admin's default context. Clear any remembered
      // department so cross-cutting features (AI Agentic World, AI Communication)
      // stay under Home until the admin deliberately picks a department again.
      setRememberedModule(null);
      try {
        window.localStorage.removeItem(MODULE_STORAGE_KEY);
      } catch {
        // ignore storage failures (e.g. private mode)
      }
    }
  }, [departmentFromUrl, isHome, isAdmin]);

  // Only trust the remembered department if the current user is still
  // entitled to it (guards against entitlement changes or a different user
  // signing in on the same browser).
  const safeRemembered =
    rememberedModule && entitled.has(rememberedModule) ? rememberedModule : null;

  // Home is always neutral — never show department-specific nav there,
  // regardless of which module was last visited. On the other common routes
  // (AI pages, copilot) we use only the explicitly remembered module — never
  // the entitlement fallback — so visiting AI Agentic World / AI Communication
  // before entering any module shows no department-specific nav, but keeps the
  // module's nav once one has been visited. On real department routes we still
  // fall back to KNOWN_FALLBACK so unknown paths don't break.
  const contextModule: string | null = isHome
    ? null
    : isCommonRoute
      ? safeRemembered
      : (departmentFromUrl ?? safeRemembered ?? KNOWN_FALLBACK);

  const showNeutralSwitcher = isHome || (isCommonRoute && !contextModule);

  const fallbackEntry: DeptEntry = deptEntries.find(
    (e) => e.key === KNOWN_FALLBACK,
  ) ??
    deptEntries[0] ?? { key: KNOWN_FALLBACK, ...MODULE_META[KNOWN_FALLBACK] };
  const activeMeta: DeptEntry =
    (contextModule
      ? deptEntries.find((e) => e.key === contextModule)
      : undefined) ?? fallbackEntry;
  const ActiveIcon = activeMeta.icon;

  type FlatNavItem = {
    type?: "item";
    name: string;
    href: string;
    icon: React.ElementType;
    adminOnly?: boolean;
  };
  const moduleNavItems: FlatNavItem[] =
    !contextModule ||
    customDeptKeys.has(contextModule) ||
    (contextModule === "recruitment" && !hasRecruitment)
      ? []
      : [...(MODULE_NAV[contextModule as ModuleKey] ?? [])];
  // AI Agentic World + AI Communication are appended to every module's
  // sidebar so they're always one click away regardless of active module.
  moduleNavItems.push({ ...AI_AGENTIC_WORLD_NAV });
  const navigation: FlatNavItem[] = moduleNavItems.filter(
    (n) => !n.adminOnly || isAdmin,
  );

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "??";

  const HIRING_HREFS = ["/jobs", "/candidates", "/pipeline"];
  const isHiringActive = HIRING_HREFS.some(
    (h) => location === h || location.startsWith(h + "/"),
  );

  // Always start collapsed on a fresh page load (refresh), even when the user
  // is on a Hiring sub-page. The submenu only opens when the user clicks it.
  // State is not persisted, so a refresh always resets to collapsed; during a
  // session (client-side navigation) the user's expand/collapse choice sticks.
  const [hiringOpen, setHiringOpen] = React.useState<boolean>(false);

  function toggleHiring() {
    setHiringOpen((prev) => !prev);
  }

  const effectiveHiringOpen = hiringOpen;

  const isRecruitmentModule = contextModule === "recruitment";

  const AI_NAV_HREFS = new Set<string>([
    AI_AGENTIC_WORLD_NAV.href,
    AI_COMMUNICATION_NAV.href,
    "/agent-settings",
  ]);
  const isAiWorldActive =
    location === "/ai-hub" ||
    location.startsWith("/ai-hub/") ||
    location.startsWith("/agent-settings") ||
    location.startsWith("/ai-communication");
  const hiringHrefSet = new Set(HIRING_HREFS);
  const moduleOnlyNav = navigation.filter((n) => !AI_NAV_HREFS.has(n.href));
  const aiNav = navigation.filter((n) => AI_NAV_HREFS.has(n.href));

  // Active nav = the single most-specific match. A module-root link (e.g. "/ld")
  // is a prefix of every sub-page ("/ld/question-bank"), so plain prefix matching
  // lights up the root "Dashboard" on every sub-page. Longest-match-wins fixes that.
  const bestMatchHref = (items: Array<{ href: string }>): string | null => {
    let best: string | null = null;
    for (const it of items) {
      const matches =
        location === it.href ||
        (it.href !== "/" && location.startsWith(it.href + "/"));
      if (matches && (best === null || it.href.length > best.length)) {
        best = it.href;
      }
    }
    return best;
  };
  const recruitmentNav = moduleOnlyNav.filter((n) => !hiringHrefSet.has(n.href));
  const activeRecruitmentHref = bestMatchHref(recruitmentNav);
  const activeModuleHref = bestMatchHref(moduleOnlyNav);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="w-64 flex-shrink-0 border-r bg-sidebar flex flex-col justify-between hidden md:flex">
        <div>
          <div className="p-4 border-b">
            <div className="mb-4">
              <Link href={homeRoute}>
                <img
                  src={`${import.meta.env.BASE_URL}mycpe-logo.png`}
                  alt="MyCPE One"
                  className="h-7 w-auto cursor-pointer"
                />
              </Link>
              <span className="block mt-1 text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                HRMS 24×7
              </span>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between shadow-sm bg-card hover:bg-accent/10" data-testid="module-switcher">
                  <div className="flex items-center gap-2">
                    {showNeutralSwitcher ? (
                      <>
                        <Home className="h-4 w-4 text-muted-foreground" />
                        <span>Home</span>
                      </>
                    ) : (
                      <>
                        <ActiveIcon className={`h-4 w-4 ${activeMeta.tone}`} />
                        <span>{activeMeta.name}</span>
                      </>
                    )}
                  </div>
                  <ChevronDown className="h-4 w-4 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="start">
                <DropdownMenuLabel>Your Modules</DropdownMenuLabel>
                {isAdmin && (
                  <DropdownMenuItem asChild>
                    <Link href="/home">
                      <div className="flex items-center gap-2 w-full cursor-pointer" data-testid="module-pick-home">
                        <Home className="h-4 w-4 text-muted-foreground" />
                        <span className="flex-1">Home</span>
                        {showNeutralSwitcher && (
                          <span className="text-[10px] text-primary font-medium">Active</span>
                        )}
                      </div>
                    </Link>
                  </DropdownMenuItem>
                )}
                {deptEntries.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <DropdownMenuItem key={entry.key} asChild>
                      <Link href={entry.rootHref}>
                        <div className="flex items-center gap-2 w-full cursor-pointer" data-testid={`module-pick-${entry.key}`}>
                          <Icon className={`h-4 w-4 ${entry.tone}`} />
                          <span className="flex-1">{entry.name}</span>
                          {!entry.live && (
                            <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                              Soon
                            </span>
                          )}
                          {entry.key === contextModule && (
                            <span className="text-[10px] text-primary font-medium">Active</span>
                          )}
                        </div>
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {user?.businessName && (
              <div className="mt-3 text-[11px] text-muted-foreground">
                <div className="font-medium text-foreground/80">{user.businessName}</div>
              </div>
            )}
          </div>

          <nav className="p-2 space-y-0.5">
            {isRecruitmentModule ? (
              <>
                {recruitmentNav
                  .map((flat) => {
                    const isActive = flat.href === activeRecruitmentHref;
                    const ItemIcon = flat.icon;
                    return (
                      <Link key={flat.name} href={flat.href}>
                        <div
                          className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer transition-colors ${
                            isActive
                              ? "bg-primary/10 text-primary"
                              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                          }`}
                        >
                          <ItemIcon className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                          {flat.name}
                        </div>
                      </Link>
                    );
                  })}

                <div className="pt-0.5">
                  <button
                    onClick={toggleHiring}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer transition-colors ${
                      isHiringActive
                        ? "bg-primary/10 text-primary"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    }`}
                  >
                    <KanbanSquare
                      className={`h-4 w-4 flex-shrink-0 ${
                        isHiringActive ? "text-primary" : "text-muted-foreground"
                      }`}
                    />
                    <span className="flex-1 text-left">Hiring</span>
                    <ChevronRight
                      className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${
                        effectiveHiringOpen ? "rotate-90" : ""
                      }`}
                    />
                  </button>

                  <div
                    className={`overflow-hidden transition-all duration-200 ${
                      effectiveHiringOpen ? "max-h-40 opacity-100" : "max-h-0 opacity-0"
                    }`}
                  >
                    <div className="mt-0.5 space-y-0.5 pl-3">
                      {moduleOnlyNav
                        .filter((n) => hiringHrefSet.has(n.href))
                        .map((child) => {
                          const isActive =
                            location === child.href ||
                            location.startsWith(child.href + "/");
                          const ChildIcon = child.icon;
                          return (
                            <Link key={child.name} href={child.href}>
                              <div
                                className={`flex items-center gap-3 px-3 py-1.5 text-sm font-medium rounded-md cursor-pointer transition-colors ${
                                  isActive
                                    ? "bg-primary/10 text-primary"
                                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                }`}
                              >
                                <ChildIcon
                                  className={`h-4 w-4 flex-shrink-0 ${
                                    isActive ? "text-primary" : "text-muted-foreground"
                                  }`}
                                />
                                {child.name}
                              </div>
                            </Link>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              moduleOnlyNav.map((flat) => {
                const isActive = flat.href === activeModuleHref;
                const ItemIcon = flat.icon;
                return (
                  <Link key={flat.name} href={flat.href}>
                    <div
                      className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer transition-colors ${
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      }`}
                    >
                      <ItemIcon className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                      {flat.name}
                    </div>
                  </Link>
                );
              })
            )}

            {(isHome || (isCommonRoute && !contextModule)) && (
              <Link href="/home">
                <div className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer transition-colors ${isHome ? "bg-primary/10 text-primary" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`}>
                  <LayoutDashboard className={`h-4 w-4 ${isHome ? "text-primary" : "text-muted-foreground"}`} />
                  Dashboard
                </div>
              </Link>
            )}

            {aiNav.length > 0 && (
              <>
                <div className="my-1.5 mx-1 border-t border-border/60" />
                {aiNav.map((flat) => {
                  const isActive = flat.href === "/ai-hub" ? isAiWorldActive : (
                    location === flat.href ||
                    (flat.href !== "/" && location.startsWith(flat.href + "/"))
                  );
                  const ItemIcon = flat.icon;
                  return (
                    <Link key={flat.name} href={flat.href}>
                      <div
                        className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer transition-colors ${
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        }`}
                      >
                        <ItemIcon className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                        {flat.name}
                      </div>
                    </Link>
                  );
                })}
              </>
            )}
          </nav>
        </div>

        <div className="p-3 border-t">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                data-testid="profile-menu-trigger"
                className="w-full flex items-center gap-3 rounded-md px-2 py-2 hover:bg-sidebar-accent transition-colors text-left"
              >
                <Avatar className="h-9 w-9 border border-border">
                  <AvatarImage src={user?.avatarUrl || ""} />
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col flex-1 min-w-0">
                  <span className="text-sm font-medium leading-none truncate">{user?.name}</span>
                  <span className="text-xs text-muted-foreground mt-1 capitalize">
                    {user?.role?.replace("_", " ")}
                  </span>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{user?.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">{user?.email}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <div className="flex items-center gap-2 w-full cursor-pointer">
                    <Settings className="h-4 w-4" />
                    <span>Settings</span>
                  </div>
                </Link>
              </DropdownMenuItem>
              {user?.role === "business_admin" && (
                <>
                  <DropdownMenuItem asChild>
                    <Link href="/users">
                      <div className="flex items-center gap-2 w-full cursor-pointer">
                        <Users className="h-4 w-4" />
                        <span>Manage Users</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/departments">
                      <div className="flex items-center gap-2 w-full cursor-pointer">
                        <LayoutGrid className="h-4 w-4" />
                        <span>Manage Departments</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-testid="logout-button"
                onClick={() => logout()}
                className="text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 border-b bg-card flex items-center justify-between px-4 flex-shrink-0 z-10">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="md:hidden">
              <Menu className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/copilot">
              <Button
                variant={inCopilot ? "default" : "outline"}
                size="sm"
                className="rounded-full gap-1.5"
                data-testid="topbar-copilot"
              >
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">Copilot</span>
              </Button>
            </Link>
            <Button variant="ghost" size="icon" className="relative text-muted-foreground">
              <Bell className="h-5 w-5" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent border-2 border-card"></span>
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-auto bg-background p-6">
          <div className="mx-auto max-w-6xl">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((p) => p[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "SU";

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="w-64 flex-shrink-0 border-r bg-sidebar flex flex-col justify-between hidden md:flex">
        <div>
          <div className="p-4 border-b">
            <img
              src={`${import.meta.env.BASE_URL}mycpe-logo.png`}
              alt="MyCPE One"
              className="h-7 w-auto"
            />
            <span className="block mt-1 text-[10px] font-medium uppercase tracking-wider text-accent">
              Superadmin Console
            </span>
          </div>
          <nav className="p-2 space-y-1">
            <Link href="/admin">
              <div
                data-testid="admin-nav-businesses"
                className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer ${
                  location === "/admin" || location === "/admin/"
                    ? "bg-primary/10 text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Businesses
              </div>
            </Link>
            <Link href="/admin/database">
              <div
                data-testid="admin-nav-database"
                className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer ${
                  location.startsWith("/admin/database")
                    ? "bg-primary/10 text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                <Database className="h-4 w-4" />
                Database
              </div>
            </Link>
            <Link href="/admin/api-keys">
              <div
                data-testid="admin-nav-api-keys"
                className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md cursor-pointer ${
                  location === "/admin/api-keys"
                    ? "bg-primary/10 text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                <Key className="h-4 w-4" />
                API
              </div>
            </Link>
          </nav>
        </div>
        <div className="p-3 border-t">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                data-testid="profile-menu-trigger"
                className="w-full flex items-center gap-3 rounded-md px-2 py-2 hover:bg-sidebar-accent transition-colors text-left"
              >
                <Avatar className="h-9 w-9 border border-border">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col flex-1 min-w-0">
                  <span className="text-sm font-medium leading-none truncate">{user?.name}</span>
                  <span className="text-xs text-muted-foreground mt-1">Superadmin</span>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-testid="logout-button"
                onClick={() => logout()}
                className="text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 border-b bg-card flex items-center px-4 flex-shrink-0">
          <div className="text-sm font-medium">Platform Administration</div>
        </header>
        <div className="flex-1 overflow-auto bg-background p-6">
          <div className="mx-auto max-w-6xl">{children}</div>
        </div>
      </main>
    </div>
  );
}

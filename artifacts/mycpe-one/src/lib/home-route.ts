type UserLike = {
  role?: string | null;
  allowedModules?: string[] | null;
};

// Per-module landing routes. Recruitment lives at /recruitment (not "/", which
// is now a neutral redirect dispatcher) so members land directly on it without
// bouncing through the root route.
export const MODULE_HOME: Record<string, string> = {
  recruitment: "/recruitment",
  hr: "/hr",
  ld: "/ld",
  finance: "/finance",
  it: "/modules/it",
};

export const MODULE_ORDER = ["recruitment", "hr", "ld", "finance", "it"] as const;

export function homeRouteForUser(user: UserLike | null | undefined): string {
  if (!user) return "/login";
  if (user.role === "superadmin") return "/admin";
  // External candidate accounts live in their own portal, fully separate from
  // the internal staff app.
  if (user.role === "candidate") return "/portal";
  // External client companies live in their own client portal, fully separate
  // from both the internal staff app and the candidate portal.
  if (user.role === "client") return "/client";
  // Business admins oversee the whole company — land them on the cross-module
  // Home overview rather than inside the first enabled module.
  if (user.role === "business_admin") return "/home";
  const allowedList = user.allowedModules ?? [];
  const allowed = new Set(allowedList);
  for (const m of MODULE_ORDER) {
    if (allowed.has(m) && MODULE_HOME[m]) return MODULE_HOME[m];
  }
  // No built-in module — fall back to the first custom department (any key
  // that isn't a known built-in module), which lives at /dept/<key>.
  const custom = allowedList.find((k) => !(k in MODULE_HOME));
  if (custom) return `/dept/${custom}`;
  return "/copilot";
}

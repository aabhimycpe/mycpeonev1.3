import { Router, type IRouter } from "express";
import { ListModulesResponse } from "@workspace/api-zod";

const router: IRouter = Router();

export const MODULE_CATALOG = [
  {
    key: "recruitment",
    name: "Recruitment",
    description: "End-to-end ATS for sourcing, screening, and hiring talent.",
    status: "active" as const,
    icon: "briefcase",
    accent: "primary",
  },
  {
    key: "hr",
    name: "HR & Admin",
    description: "Onboarding, policy Q&A, and compliance — powered by AI agents.",
    status: "active" as const,
    icon: "users",
    accent: "violet",
  },
  {
    key: "ld",
    name: "Learning & Development",
    description: "Course recommendations, skills-gap analysis, and learner progress tracking.",
    status: "active" as const,
    icon: "graduation-cap",
    accent: "amber",
  },
  {
    key: "finance",
    name: "Finance & Admin",
    description: "Report generation and document repository agents for finance and admin teams.",
    status: "active" as const,
    icon: "calculator",
    accent: "emerald",
  },
  {
    key: "it",
    name: "IT",
    description: "Asset tracking, access control, ticketing, and software licenses.",
    status: "coming_soon" as const,
    icon: "cpu",
    accent: "sky",
  },
];

// Reserved keys for the built-in module catalog. Custom department keys must
// never collide with these so entitlement logic stays unambiguous.
export const BUILTIN_MODULE_KEYS: ReadonlySet<string> = new Set(
  MODULE_CATALOG.map((m) => m.key),
);

router.get("/modules", (req, res) => {
  // If there is a logged-in user, filter to what their business owns
  if (req.user && req.user.role !== "superadmin") {
    const allowed = new Set(req.user.allowedModules);
    res.json(ListModulesResponse.parse(MODULE_CATALOG.filter((m) => allowed.has(m.key))));
    return;
  }
  res.json(ListModulesResponse.parse(MODULE_CATALOG));
});

export default router;

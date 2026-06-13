import type { Request, Response, NextFunction } from "express";
import { db, sessionsTable, usersTable, businessesTable, userModulesTable, businessModulesTable, businessDepartmentsTable, candidatesTable, clientCompaniesTable, hasActiveSubscription, type ClientSubscriptionTier } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import crypto from "node:crypto";

export const SESSION_COOKIE = "mycpe_sid";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Subscription summary attached to a "client" AuthUser so route guards and the
// /client/me endpoint can gate teaser-vs-full without re-querying.
export type ClientSubscription = {
  tier: ClientSubscriptionTier;
  active: boolean;
  expiresAt: string | null;
};

// Roles. Internal staff: superadmin / business_admin / member. External
// (self-signup) portal accounts: candidate (offshore applicants) and client
// (US companies browsing the talent marketplace).
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: "superadmin" | "business_admin" | "member" | "candidate" | "client";
  avatarUrl: string | null;
  businessId: number | null;
  businessName: string | null;
  allowedModules: string[];
  // Populated only for role === "candidate": the linked candidate profile id.
  candidateId: number | null;
  // Populated only for role === "client": the linked client company id + a
  // snapshot of its subscription state.
  clientCompanyId: number | null;
  clientCompanyName: string | null;
  subscription: ClientSubscription | null;
};

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export async function createSession(userId: number): Promise<string> {
  const id = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessionsTable).values({ id, userId, expiresAt });
  return id;
}

export async function deleteSession(id: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.id, id));
}

async function loadUserById(userId: number): Promise<AuthUser | null> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user || !user.isActive) return null;

  let businessName: string | null = null;
  let allowedModules: string[] = [];
  let candidateId: number | null = null;
  let clientCompanyId: number | null = null;
  let clientCompanyName: string | null = null;
  let subscription: ClientSubscription | null = null;

  if (user.role === "superadmin") {
    allowedModules = [];
  } else if (user.role === "client") {
    // External client accounts get no internal modules. Resolve the business
    // name plus the linked client company + its subscription snapshot.
    if (user.businessId != null) {
      const [biz] = await db
        .select()
        .from(businessesTable)
        .where(eq(businessesTable.id, user.businessId))
        .limit(1);
      businessName = biz?.name ?? null;
    }
    if (user.clientCompanyId != null) {
      const [company] = await db
        .select()
        .from(clientCompaniesTable)
        .where(eq(clientCompaniesTable.id, user.clientCompanyId))
        .limit(1);
      if (company) {
        clientCompanyId = company.id;
        clientCompanyName = company.name;
        subscription = {
          tier: company.subscriptionTier,
          active: hasActiveSubscription(company),
          expiresAt: company.subscriptionExpiresAt
            ? company.subscriptionExpiresAt.toISOString()
            : null,
        };
      }
    }
  } else if (user.role === "candidate") {
    // External candidate accounts get no internal modules. Resolve the
    // business name and the linked candidate profile id for portal use.
    if (user.businessId != null) {
      const [biz] = await db
        .select()
        .from(businessesTable)
        .where(eq(businessesTable.id, user.businessId))
        .limit(1);
      businessName = biz?.name ?? null;
    }
    const [profile] = await db
      .select({ id: candidatesTable.id })
      .from(candidatesTable)
      .where(eq(candidatesTable.userId, user.id))
      .limit(1);
    candidateId = profile?.id ?? null;
  } else if (user.businessId != null) {
    const [biz] = await db
      .select()
      .from(businessesTable)
      .where(eq(businessesTable.id, user.businessId))
      .limit(1);
    businessName = biz?.name ?? null;

    // intersection of business entitlements and per-user grants. Business
    // entitlements include both superadmin-granted built-in modules and the
    // business's own custom departments (which are implicitly entitled).
    const [bizMods, customDepts, userMods] = await Promise.all([
      db.select().from(businessModulesTable).where(eq(businessModulesTable.businessId, user.businessId)),
      db.select().from(businessDepartmentsTable).where(eq(businessDepartmentsTable.businessId, user.businessId)),
      db.select().from(userModulesTable).where(eq(userModulesTable.userId, user.id)),
    ]);
    const bizSet = new Set([
      // A built-in module counts as entitled only while it is active. Business
      // admins can deactivate a default department, which removes it from every
      // user's nav/access until reactivated. Custom departments are unaffected.
      ...bizMods.filter((m) => m.isActive).map((m) => m.moduleKey),
      ...customDepts.map((d) => d.key),
    ]);
    allowedModules = userMods.map((m) => m.moduleKey).filter((k) => bizSet.has(k));
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as AuthUser["role"],
    avatarUrl: user.avatarUrl,
    businessId: user.businessId,
    businessName,
    allowedModules,
    candidateId,
    clientCompanyId,
    clientCompanyName,
    subscription,
  };
}

export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const sid = (req as Request & { cookies?: Record<string, string> }).cookies?.[SESSION_COOKIE];
    if (!sid) return next();
    const [session] = await db
      .select()
      .from(sessionsTable)
      .where(and(eq(sessionsTable.id, sid), gt(sessionsTable.expiresAt, new Date())))
      .limit(1);
    if (!session) return next();
    const user = await loadUserById(session.userId);
    if (user) req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  next();
}

export function requireSuperadmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (req.user.role !== "superadmin") {
    res.status(403).json({ error: "Superadmin access required" });
    return;
  }
  next();
}

export function requireBusinessAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (req.user.role !== "business_admin") {
    res.status(403).json({ error: "Business admin access required" });
    return;
  }
  if (!req.user.businessId) {
    res.status(403).json({ error: "No business assigned" });
    return;
  }
  next();
}

export function requireCandidate(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (req.user.role !== "candidate") {
    res.status(403).json({ error: "Candidate access required" });
    return;
  }
  if (!req.user.businessId) {
    res.status(403).json({ error: "No business assigned" });
    return;
  }
  next();
}

export function requireClient(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (req.user.role !== "client") {
    res.status(403).json({ error: "Client access required" });
    return;
  }
  if (!req.user.businessId || !req.user.clientCompanyId) {
    res.status(403).json({ error: "No client company assigned" });
    return;
  }
  next();
}

// Gate full-detail / shortlist / interview-request actions behind an active
// subscription. Assumes requireClient ran first (so req.user is a client).
export function requireActiveSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.user || req.user.role !== "client") {
    res.status(403).json({ error: "Client access required" });
    return;
  }
  if (!req.user.subscription?.active) {
    res.status(402).json({
      error: "subscription_required",
      message:
        "An active subscription is required to access this. Contact MyCPE to upgrade.",
    });
    return;
  }
  next();
}

export function requireModule(moduleKey: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    if (req.user.role === "superadmin") {
      // superadmin shouldn't hit business module endpoints, but block them cleanly
      res.status(403).json({ error: "Use the Superadmin Console" });
      return;
    }
    if (!req.user.allowedModules.includes(moduleKey)) {
      res.status(403).json({ error: `Access to "${moduleKey}" module required` });
      return;
    }
    if (!req.user.businessId) {
      res.status(403).json({ error: "No business assigned" });
      return;
    }
    next();
  };
}

export { loadUserById };

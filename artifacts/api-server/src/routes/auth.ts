import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable, candidatesTable, clientCompaniesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { LoginBody, LoginResponse, RegisterCandidateBody, RegisterClientBody } from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { createSession, deleteSession, loadUserById, SESSION_COOKIE, SESSION_TTL_MS } from "../lib/auth";
import { getPublicBusiness } from "../lib/publicBusiness";

const router: IRouter = Router();

router.post(
  "/auth/login",
  asyncHandler(async (req, res) => {
    const body = LoginBody.parse(req.body);
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, body.email.toLowerCase().trim()))
      .limit(1);

    if (!user || !user.isActive) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const sid = await createSession(user.id);
    res.cookie(SESSION_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_TTL_MS,
      path: "/",
    });

    const authUser = await loadUserById(user.id);
    if (!authUser) {
      res.status(500).json({ error: "Failed to load user" });
      return;
    }
    res.json(LoginResponse.parse(authUser));
  }),
);

router.post(
  "/auth/candidate/register",
  asyncHandler(async (req, res) => {
    const body = RegisterCandidateBody.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const name = body.name.trim();

    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const business = await getPublicBusiness();
    if (!business) {
      req.log.error("candidate register: no active business available");
      res.status(500).json({ error: "Registration is not available right now" });
      return;
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const phone = body.phone?.trim() || "N/A";

    const [user] = await db
      .insert(usersTable)
      .values({
        businessId: business.id,
        name,
        email,
        passwordHash,
        role: "candidate",
        isActive: true,
      })
      .returning();

    // Link a candidate profile so the portal and the recruitment pipeline share
    // one record. Reuse an existing staff-created record with the same email if
    // present (claim it for this login) instead of creating a duplicate.
    const [existingProfile] = await db
      .select({ id: candidatesTable.id })
      .from(candidatesTable)
      .where(
        and(
          eq(candidatesTable.businessId, business.id),
          eq(candidatesTable.email, email),
        ),
      )
      .limit(1);

    if (existingProfile) {
      await db
        .update(candidatesTable)
        .set({ userId: user.id })
        .where(eq(candidatesTable.id, existingProfile.id));
    } else {
      await db.insert(candidatesTable).values({
        businessId: business.id,
        userId: user.id,
        name,
        email,
        phone,
        source: "portal",
      });
    }

    const sid = await createSession(user.id);
    res.cookie(SESSION_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_TTL_MS,
      path: "/",
    });

    const authUser = await loadUserById(user.id);
    if (!authUser) {
      res.status(500).json({ error: "Failed to load user" });
      return;
    }
    res.status(201).json(LoginResponse.parse(authUser));
  }),
);

router.post(
  "/auth/client/register",
  asyncHandler(async (req, res) => {
    const body = RegisterClientBody.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const name = body.name.trim();
    const companyName = body.companyName.trim();

    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const business = await getPublicBusiness();
    if (!business) {
      req.log.error("client register: no active business available");
      res.status(500).json({ error: "Registration is not available right now" });
      return;
    }

    // Create the client company (starts on the free tier — staff grant a
    // subscription later), then the linked login user.
    const [company] = await db
      .insert(clientCompaniesTable)
      .values({
        businessId: business.id,
        name: companyName,
      })
      .returning();

    const passwordHash = await bcrypt.hash(body.password, 10);
    const [user] = await db
      .insert(usersTable)
      .values({
        businessId: business.id,
        clientCompanyId: company.id,
        name,
        email,
        passwordHash,
        role: "client",
        isActive: true,
      })
      .returning();

    const sid = await createSession(user.id);
    res.cookie(SESSION_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_TTL_MS,
      path: "/",
    });

    const authUser = await loadUserById(user.id);
    if (!authUser) {
      res.status(500).json({ error: "Failed to load user" });
      return;
    }
    res.status(201).json(authUser);
  }),
);

router.post(
  "/auth/logout",
  asyncHandler(async (req, res) => {
    const sid = (req as typeof req & { cookies?: Record<string, string> }).cookies?.[SESSION_COOKIE];
    if (sid) {
      await deleteSession(sid);
    }
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.status(204).end();
  }),
);

export default router;

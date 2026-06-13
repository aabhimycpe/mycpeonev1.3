import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import {
  db,
  usersTable,
  userModulesTable,
  businessModulesTable,
  businessDepartmentsTable,
} from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import {
  ListBusinessUsersResponse,
  ListBusinessUsersResponseItem,
  CreateBusinessUserBody,
  UpdateBusinessUserBody,
  UpdateBusinessUserResponse,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { requireBusinessAdmin } from "../lib/auth";

const router: IRouter = Router();

// The set of module/department keys a business can grant to its users:
// superadmin-granted built-in modules plus the business's own custom
// departments (which are implicitly entitled).
async function businessAllowedKeys(businessId: number): Promise<Set<string>> {
  const [bizMods, customDepts] = await Promise.all([
    db
      .select()
      .from(businessModulesTable)
      .where(eq(businessModulesTable.businessId, businessId)),
    db
      .select()
      .from(businessDepartmentsTable)
      .where(eq(businessDepartmentsTable.businessId, businessId)),
  ]);
  return new Set([
    ...bizMods.map((m) => m.moduleKey),
    ...customDepts.map((d) => d.key),
  ]);
}

router.use("/users", requireBusinessAdmin);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const users = await db.select().from(usersTable).where(eq(usersTable.businessId, businessId)).orderBy(usersTable.createdAt);
    const userIds = users.map((u) => u.id);
    const userMods = userIds.length > 0
      ? await db.select().from(userModulesTable).where(inArray(userModulesTable.userId, userIds))
      : [];
    const userModMap = new Map<number, string[]>();
    for (const m of userMods) {
      const list = userModMap.get(m.userId) ?? [];
      list.push(m.moduleKey);
      userModMap.set(m.userId, list);
    }
    const data = ListBusinessUsersResponse.parse(
      users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        avatarUrl: u.avatarUrl,
        modules: userModMap.get(u.id) ?? [],
        createdAt: u.createdAt.toISOString(),
      })),
    );
    res.json(data);
  }),
);

router.post(
  "/users",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = CreateBusinessUserBody.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (existing) {
      res.status(409).json({ error: "A user with this email already exists" });
      return;
    }
    // restrict modules to what the business owns: built-in entitlements plus
    // the business's own custom departments.
    const allowed = await businessAllowedKeys(businessId);
    const modules = body.modules.filter((m) => allowed.has(m));

    const passwordHash = await bcrypt.hash(body.password, 10);
    const [user] = await db
      .insert(usersTable)
      .values({
        businessId,
        name: body.name,
        email,
        passwordHash,
        role: body.role,
        isActive: true,
      })
      .returning();

    if (modules.length > 0) {
      await db.insert(userModulesTable).values(modules.map((m) => ({ userId: user.id, moduleKey: m })));
    }

    const data = ListBusinessUsersResponseItem.parse({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      avatarUrl: user.avatarUrl,
      modules,
      createdAt: user.createdAt.toISOString(),
    });
    res.status(201).json(data);
  }),
);

router.patch(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const body = UpdateBusinessUserBody.parse(req.body);
    const [target] = await db.select().from(usersTable).where(and(eq(usersTable.id, id), eq(usersTable.businessId, businessId))).limit(1);
    if (!target) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const updates: Partial<typeof usersTable.$inferInsert> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.role !== undefined) updates.role = body.role;
    if (body.isActive !== undefined) updates.isActive = body.isActive;
    if (body.password !== undefined) updates.passwordHash = await bcrypt.hash(body.password, 10);

    if (Object.keys(updates).length > 0) {
      await db.update(usersTable).set(updates).where(eq(usersTable.id, id));
    }

    if (body.modules !== undefined) {
      const allowed = await businessAllowedKeys(businessId);
      const modules = body.modules.filter((m) => allowed.has(m));
      await db.delete(userModulesTable).where(eq(userModulesTable.userId, id));
      if (modules.length > 0) {
        await db.insert(userModulesTable).values(modules.map((m) => ({ userId: id, moduleKey: m })));
      }
    }

    const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    const userMods = await db.select().from(userModulesTable).where(eq(userModulesTable.userId, id));

    const data = UpdateBusinessUserResponse.parse({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      avatarUrl: updated.avatarUrl,
      modules: userMods.map((m) => m.moduleKey),
      createdAt: updated.createdAt.toISOString(),
    });
    res.json(data);
  }),
);

export default router;

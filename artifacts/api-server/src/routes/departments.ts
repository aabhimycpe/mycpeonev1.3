import { Router, type IRouter } from "express";
import {
  db,
  usersTable,
  userModulesTable,
  businessDepartmentsTable,
  businessModulesTable,
} from "@workspace/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  ListDepartmentsResponse,
  ListDepartmentsResponseItem,
  CreateDepartmentBody,
  UpdateDepartmentBody,
  ListBuiltinDepartmentsResponse,
  UpdateBuiltinDepartmentBody,
  UpdateBuiltinDepartmentResponse,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth, requireBusinessAdmin } from "../lib/auth";
import { BUILTIN_MODULE_KEYS, MODULE_CATALOG } from "./modules";

const router: IRouter = Router();

function slugifyKey(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

// Build a department key from the name that does not collide with built-in
// module keys or any existing custom department key in the same business.
function uniqueKey(name: string, existingKeys: Set<string>): string {
  const base = slugifyKey(name) || "department";
  let candidate = base;
  let n = 2;
  while (BUILTIN_MODULE_KEYS.has(candidate) || existingKeys.has(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

// List the current business's custom departments — available to any
// authenticated business user (used by the department switcher and the
// user-access assignment UI).
router.get(
  "/departments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId;
    if (!businessId) {
      res.json(ListDepartmentsResponse.parse([]));
      return;
    }
    const rows = await db
      .select()
      .from(businessDepartmentsTable)
      .where(eq(businessDepartmentsTable.businessId, businessId))
      .orderBy(asc(businessDepartmentsTable.name));
    res.json(
      ListDepartmentsResponse.parse(
        rows.map((r) => ({
          id: r.id,
          key: r.key,
          name: r.name,
          icon: r.icon,
          accent: r.accent,
          createdAt: r.createdAt.toISOString(),
        })),
      ),
    );
  }),
);

router.post(
  "/departments",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = CreateDepartmentBody.parse(req.body);
    const name = body.name.trim();
    if (!name) {
      res.status(400).json({ error: "Name is required" });
      return;
    }

    const existing = await db
      .select()
      .from(businessDepartmentsTable)
      .where(eq(businessDepartmentsTable.businessId, businessId));
    if (existing.some((d) => d.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: "A department with this name already exists" });
      return;
    }
    const key = uniqueKey(name, new Set(existing.map((d) => d.key)));

    const [row] = await db
      .insert(businessDepartmentsTable)
      .values({
        businessId,
        key,
        name,
        icon: body.icon ?? "layout-grid",
        accent: body.accent ?? "primary",
      })
      .returning();

    req.log.info({ businessId, departmentKey: key }, "custom department created");
    res.status(201).json(
      ListDepartmentsResponseItem.parse({
        id: row.id,
        key: row.key,
        name: row.name,
        icon: row.icon,
        accent: row.accent,
        createdAt: row.createdAt.toISOString(),
      }),
    );
  }),
);

router.patch(
  "/departments/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const body = UpdateDepartmentBody.parse(req.body);
    const name = body.name.trim();
    if (!name) {
      res.status(400).json({ error: "Name is required" });
      return;
    }

    const [target] = await db
      .select()
      .from(businessDepartmentsTable)
      .where(
        and(
          eq(businessDepartmentsTable.id, id),
          eq(businessDepartmentsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!target) {
      res.status(404).json({ error: "Department not found" });
      return;
    }

    const siblings = await db
      .select()
      .from(businessDepartmentsTable)
      .where(eq(businessDepartmentsTable.businessId, businessId));
    if (
      siblings.some(
        (d) => d.id !== id && d.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      res.status(409).json({ error: "A department with this name already exists" });
      return;
    }

    // Renaming keeps the existing key stable so per-user access grants remain
    // valid (the key is the entitlement identity, not the display name). Icon
    // and accent are presentation-only and update when supplied.
    const icon = body.icon ?? target.icon;
    const accent = body.accent ?? target.accent;
    await db
      .update(businessDepartmentsTable)
      .set({ name, icon, accent })
      .where(eq(businessDepartmentsTable.id, id));

    res.json(
      ListDepartmentsResponseItem.parse({
        id: target.id,
        key: target.key,
        name,
        icon,
        accent,
        createdAt: target.createdAt.toISOString(),
      }),
    );
  }),
);

router.delete(
  "/departments/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const [target] = await db
      .select()
      .from(businessDepartmentsTable)
      .where(
        and(
          eq(businessDepartmentsTable.id, id),
          eq(businessDepartmentsTable.businessId, businessId),
        ),
      )
      .limit(1);
    if (!target) {
      res.status(404).json({ error: "Department not found" });
      return;
    }

    // Revoke this department from every user in the business before removing it.
    const businessUsers = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.businessId, businessId));
    const userIds = businessUsers.map((u) => u.id);
    if (userIds.length > 0) {
      await db
        .delete(userModulesTable)
        .where(
          and(
            inArray(userModulesTable.userId, userIds),
            eq(userModulesTable.moduleKey, target.key),
          ),
        );
    }

    await db
      .delete(businessDepartmentsTable)
      .where(eq(businessDepartmentsTable.id, id));

    req.log.info(
      { businessId, departmentKey: target.key },
      "custom department deleted",
    );
    res.json({ ok: true });
  }),
);

// ---------- Built-in (default) departments ----------

// List the built-in departments the current business owns (has an entitlement
// row for). Available to any authenticated business user because the department
// switcher/sidebar needs the effective (possibly renamed) names. Inactive
// departments are still returned so admins can see and reactivate them.
router.get(
  "/departments/builtins",
  requireAuth,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId;
    if (!businessId) {
      res.json(ListBuiltinDepartmentsResponse.parse([]));
      return;
    }
    const rows = await db
      .select()
      .from(businessModulesTable)
      .where(eq(businessModulesTable.businessId, businessId));
    const byKey = new Map(rows.map((r) => [r.moduleKey, r]));
    // Preserve catalog order; only include modules the business actually owns.
    const owned = MODULE_CATALOG.filter((m) => byKey.has(m.key));
    res.json(
      ListBuiltinDepartmentsResponse.parse(
        owned.map((m) => {
          const row = byKey.get(m.key)!;
          return {
            key: m.key,
            name: row.displayName ?? m.name,
            defaultName: m.name,
            description: m.description,
            icon: m.icon,
            accent: m.accent,
            status: m.status,
            isActive: row.isActive,
          };
        }),
      ),
    );
  }),
);

// Rename and/or activate/deactivate a built-in department the business owns.
// Deactivating removes it from every user's nav/access (enforced in auth.ts via
// the isActive filter) until reactivated. The entitlement row always exists for
// an owned module, so this updates in place (404 if the business doesn't own it).
router.patch(
  "/departments/builtins/:key",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const key = String(req.params.key);
    const catalog = MODULE_CATALOG.find((m) => m.key === key);
    if (!catalog) {
      res.status(404).json({ error: "Department not found" });
      return;
    }
    const body = UpdateBuiltinDepartmentBody.parse(req.body);

    const [row] = await db
      .select()
      .from(businessModulesTable)
      .where(
        and(
          eq(businessModulesTable.businessId, businessId),
          eq(businessModulesTable.moduleKey, key),
        ),
      )
      .limit(1);
    if (!row) {
      res.status(404).json({ error: "Department not found" });
      return;
    }

    const updates: { displayName?: string; isActive?: boolean } = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) {
        res.status(400).json({ error: "Name is required" });
        return;
      }
      // Keep the switcher unambiguous: the new label must not collide with
      // another built-in's effective name or any custom department name.
      const [otherMods, customDepts] = await Promise.all([
        db
          .select()
          .from(businessModulesTable)
          .where(eq(businessModulesTable.businessId, businessId)),
        db
          .select()
          .from(businessDepartmentsTable)
          .where(eq(businessDepartmentsTable.businessId, businessId)),
      ]);
      const lower = name.toLowerCase();
      const conflict =
        otherMods.some((m) => {
          if (m.moduleKey === key) return false;
          const cat = MODULE_CATALOG.find((c) => c.key === m.moduleKey);
          const effective = (m.displayName ?? cat?.name ?? m.moduleKey).toLowerCase();
          return effective === lower;
        }) || customDepts.some((d) => d.name.toLowerCase() === lower);
      if (conflict) {
        res.status(409).json({ error: "A department with this name already exists" });
        return;
      }
      updates.displayName = name;
    }
    if (body.isActive !== undefined) {
      updates.isActive = body.isActive;
    }

    if (Object.keys(updates).length > 0) {
      await db
        .update(businessModulesTable)
        .set(updates)
        .where(
          and(
            eq(businessModulesTable.businessId, businessId),
            eq(businessModulesTable.moduleKey, key),
          ),
        );
    }

    const effectiveName = updates.displayName ?? row.displayName ?? catalog.name;
    const effectiveActive = updates.isActive ?? row.isActive;
    req.log.info(
      { businessId, moduleKey: key, updates },
      "built-in department updated",
    );
    res.json(
      UpdateBuiltinDepartmentResponse.parse({
        key: catalog.key,
        name: effectiveName,
        defaultName: catalog.name,
        description: catalog.description,
        icon: catalog.icon,
        accent: catalog.accent,
        status: catalog.status,
        isActive: effectiveActive,
      }),
    );
  }),
);

export default router;

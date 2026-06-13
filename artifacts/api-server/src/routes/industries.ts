import { Router, type IRouter } from "express";
import { db, industriesTable, type Industry as IndustryRow } from "@workspace/db";
import { eq, and, asc } from "drizzle-orm";
import { CreateIndustryBody, UpdateIndustryBody } from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { aiSuggestIndustrySkills } from "../lib/aiClient";

const router: IRouter = Router();

// Slugify an industry name into a stable key. Mirrors the candidate/job
// `industry` text values so taxonomy entries line up with stored records.
function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function serialize(row: IndustryRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    skills: row.skills,
    isActive: row.isActive,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get(
  "/industries",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const rows = await db
      .select()
      .from(industriesTable)
      .where(eq(industriesTable.businessId, businessId))
      .orderBy(asc(industriesTable.name));
    res.json(rows.map(serialize));
  }),
);

router.post(
  "/industries",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = CreateIndustryBody.parse(req.body);
    const name = body.name.trim();
    const slug = slugify(name);
    if (!slug) {
      res.status(400).json({ error: "Industry name is required" });
      return;
    }

    const [existing] = await db
      .select({ id: industriesTable.id })
      .from(industriesTable)
      .where(
        and(eq(industriesTable.businessId, businessId), eq(industriesTable.slug, slug)),
      )
      .limit(1);
    if (existing) {
      res.status(409).json({ error: "An industry with this name already exists" });
      return;
    }

    const [row] = await db
      .insert(industriesTable)
      .values({
        businessId,
        name,
        slug,
        skills: body.skills ?? [],
      })
      .returning();

    res.status(201).json(serialize(row));
  }),
);

router.post(
  "/industries/suggest-skills",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const { industryName, existingSkills } = (req.body ?? {}) as {
      industryName?: string;
      existingSkills?: unknown;
    };
    if (!industryName?.trim()) {
      res.status(400).json({ error: "industryName is required" });
      return;
    }
    const safe = Array.isArray(existingSkills)
      ? (existingSkills as unknown[]).filter((s): s is string => typeof s === "string")
      : [];
    const skills = await aiSuggestIndustrySkills(businessId, {
      industryName: industryName.trim(),
      existingSkills: safe,
    });
    res.json({ skills: skills ?? [] });
  }),
);

router.patch(
  "/industries/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid industry id" });
      return;
    }
    const body = UpdateIndustryBody.parse(req.body);

    const [existing] = await db
      .select()
      .from(industriesTable)
      .where(
        and(eq(industriesTable.id, id), eq(industriesTable.businessId, businessId)),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "Industry not found" });
      return;
    }

    const update: Partial<typeof industriesTable.$inferInsert> = {};
    if (body.name !== undefined) {
      update.name = body.name.trim();
      update.slug = slugify(body.name);
    }
    if (body.skills !== undefined) update.skills = body.skills;
    if (body.isActive !== undefined) update.isActive = body.isActive;

    const [row] = await db
      .update(industriesTable)
      .set(update)
      .where(eq(industriesTable.id, id))
      .returning();

    res.json(serialize(row));
  }),
);

router.delete(
  "/industries/:id",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid industry id" });
      return;
    }
    await db
      .delete(industriesTable)
      .where(
        and(eq(industriesTable.id, id), eq(industriesTable.businessId, businessId)),
      );
    res.status(204).end();
  }),
);

export default router;

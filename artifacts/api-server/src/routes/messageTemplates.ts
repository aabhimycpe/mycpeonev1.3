import { Router, type IRouter } from "express";
import { db, messageTemplatesTable } from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth, requireBusinessAdmin } from "../lib/auth";

const router: IRouter = Router();

const VALID_CHANNELS = new Set(["email", "teams"]);

function extractVariables(text: string): string[] {
  const set = new Set<string>();
  const re = /\{\{\s*([\w.-]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) set.add(m[1]);
  return Array.from(set);
}

router.get(
  "/message-templates",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) return res.json({ templates: [] });
    const rows = await db
      .select()
      .from(messageTemplatesTable)
      .where(eq(messageTemplatesTable.businessId, user.businessId))
      .orderBy(asc(messageTemplatesTable.channel), asc(messageTemplatesTable.name));
    res.json({
      templates: rows.map((r) => ({
        id: r.id,
        name: r.name,
        channel: r.channel,
        subjectTemplate: r.subjectTemplate,
        bodyTemplate: r.bodyTemplate,
        variables: r.variables,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  }),
);

router.post(
  "/message-templates",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const { name, channel, subjectTemplate, bodyTemplate } = req.body ?? {};
    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "name is required." });
    }
    if (!VALID_CHANNELS.has(channel)) {
      return res
        .status(400)
        .json({ message: "channel must be 'email' or 'teams'." });
    }
    if (typeof bodyTemplate !== "string" || !bodyTemplate.trim()) {
      return res.status(400).json({ message: "bodyTemplate is required." });
    }
    const subject = typeof subjectTemplate === "string" ? subjectTemplate : "";
    const variables = extractVariables(`${subject}\n${bodyTemplate}`);
    try {
      const [created] = await db
        .insert(messageTemplatesTable)
        .values({
          businessId: user.businessId!,
          name: name.trim(),
          channel,
          subjectTemplate: subject,
          bodyTemplate,
          variables,
        })
        .returning();
      res.status(201).json({ template: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("duplicate") || msg.includes("unique")) {
        return res.status(409).json({ message: "A template with that name already exists." });
      }
      throw err;
    }
  }),
);

router.patch(
  "/message-templates/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(messageTemplatesTable)
      .where(
        and(
          eq(messageTemplatesTable.id, id),
          eq(messageTemplatesTable.businessId, user.businessId!),
        ),
      )
      .limit(1);
    if (!existing) return res.status(404).json({ message: "Not found." });
    const { name, channel, subjectTemplate, bodyTemplate } = req.body ?? {};
    const updates: Partial<typeof messageTemplatesTable.$inferInsert> = {};
    if (typeof name === "string" && name.trim()) updates.name = name.trim();
    if (typeof channel === "string") {
      if (!VALID_CHANNELS.has(channel)) {
        return res
          .status(400)
          .json({ message: "channel must be 'email' or 'teams'." });
      }
      updates.channel = channel;
    }
    if (typeof subjectTemplate === "string") updates.subjectTemplate = subjectTemplate;
    if (typeof bodyTemplate === "string") updates.bodyTemplate = bodyTemplate;
    if (updates.subjectTemplate !== undefined || updates.bodyTemplate !== undefined) {
      updates.variables = extractVariables(
        `${updates.subjectTemplate ?? existing.subjectTemplate}\n${updates.bodyTemplate ?? existing.bodyTemplate}`,
      );
    }
    const [updated] = await db
      .update(messageTemplatesTable)
      .set(updates)
      .where(eq(messageTemplatesTable.id, id))
      .returning();
    res.json({ template: updated });
  }),
);

router.delete(
  "/message-templates/:id",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const result = await db
      .delete(messageTemplatesTable)
      .where(
        and(
          eq(messageTemplatesTable.id, id),
          eq(messageTemplatesTable.businessId, user.businessId!),
        ),
      )
      .returning();
    if (result.length === 0) return res.status(404).json({ message: "Not found." });
    res.json({ ok: true });
  }),
);

export default router;

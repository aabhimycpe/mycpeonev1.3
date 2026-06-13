import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import {
  db,
  businessesTable,
  businessModulesTable,
  businessAiCredentialsTable,
  platformR2ConfigsTable,
  candidatesTable,
  candidateEmbeddingsTable,
  usersTable,
  userModulesTable,
  platformDbBackupsTable,
} from "@workspace/db";
import { and, eq, sql, inArray, desc } from "drizzle-orm";
import {
  ListBusinessesResponse,
  CreateBusinessBody,
  GetBusinessResponse,
  SetBusinessModulesBody,
  SetBusinessModulesResponse,
  ListBusinessAiCredentialsResponse,
  UpsertBusinessAiCredentialBody,
  UpsertBusinessAiCredentialResponse,
  UpdateBusinessAiCredentialBody,
  UpdateBusinessAiCredentialResponse,
  DeleteBusinessAiCredentialResponse,
  TestBusinessAiCredentialResponse,
  BackfillCandidateEmbeddingsResponse,
  GetPlatformR2ConfigResponse,
  UpsertPlatformR2ConfigBody,
  UpsertPlatformR2ConfigResponse,
  DeletePlatformR2ConfigResponse,
  TestPlatformR2ConfigResponse,
  ListPlatformDbBackupsResponse,
  CreatePlatformDbBackupBody,
  GetPlatformDbBackupResponse,
  DeletePlatformDbBackupResponse,
  RestorePlatformDbBackupBody,
  RestorePlatformDbBackupResponse,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { requireSuperadmin } from "../lib/auth";
import { encryptSecret, lastFour } from "../lib/crypto";
import {
  PROVIDER_DEFAULT_MODELS,
  testProviderCredential,
  type AiProvider,
} from "../lib/aiClient";
import { embedAndStoreCandidate, embedText } from "../lib/embeddings";
import {
  bumpFailed,
  bumpProcessed,
  finish,
  isRunning,
  markStarting,
  snapshot,
  start,
} from "../lib/backfillProgress";
import { logger } from "../lib/logger";
import {
  ensureDepartmentAgentsForBusiness,
  ensureCommunicationAgentForBusiness,
} from "../lib/agentTemplates";
import { getR2Config, testR2Connection } from "../lib/r2Storage";
import {
  runBackup,
  runRestore,
  deleteBackupObject,
} from "../lib/dbBackup";

const BACKFILL_BATCH_SIZE = 5;
const BACKFILL_MAX_ATTEMPTS = 3;
const BACKFILL_BASE_DELAY_MS = 250;
const BACKFILL_INTER_BATCH_DELAY_MS = 100;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function embedWithRetry(
  candidate: Parameters<typeof embedAndStoreCandidate>[0],
): Promise<{ stored: number; model: string }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= BACKFILL_MAX_ATTEMPTS; attempt++) {
    try {
      return await embedAndStoreCandidate(candidate);
    } catch (err) {
      lastErr = err;
      if (attempt < BACKFILL_MAX_ATTEMPTS) {
        // Exponential backoff: 250ms, 500ms, 1s — friendly to per-tenant rate limits.
        await sleep(BACKFILL_BASE_DELAY_MS * 2 ** (attempt - 1));
      }
    }
  }
  throw lastErr;
}

// Per-business: probe active model, then re-embed candidates whose rows
// either don't exist or were produced under a different model.
async function runBackfillJob() {
  try {
    const businessRows = await db
      .execute<{ business_id: number }>(
        sql`SELECT DISTINCT business_id FROM ${candidatesTable}`,
      )
      .then((r) => r.rows ?? []);

    const perBiz: Array<{ businessId: number; activeModel: string }> = [];
    let totalAcc = 0;
    for (const { business_id } of businessRows) {
      let activeModel: string;
      try {
        activeModel = (await embedText(business_id, "model probe")).model;
      } catch (err) {
        logger.warn(
          { err: String(err), businessId: business_id },
          "Backfill: model probe failed, skipping business",
        );
        continue;
      }
      const countRows = await db
        .execute<{ n: number }>(sql`
          SELECT COUNT(*)::int AS n
          FROM ${candidatesTable} c
          WHERE c.business_id = ${business_id}
            AND NOT EXISTS (
              SELECT 1 FROM ${candidateEmbeddingsTable} ce
              WHERE ce.candidate_id    = c.id
                AND ce.business_id     = c.business_id
                AND ce.embedding_model = ${activeModel}
            )
        `)
        .then((r) => r.rows ?? [{ n: 0 }]);
      totalAcc += countRows[0]?.n ?? 0;
      perBiz.push({ businessId: business_id, activeModel });
    }

    await start(totalAcc, perBiz.length === 1 ? perBiz[0].activeModel : "mixed");

    // Per-run terminal-failure set: a candidate that fails embedWithRetry
    // is excluded from subsequent batches in the same run, so one
    // permanently-broken candidate doesn't keep showing up in the missing
    // pool and inflate failed counts.
    const failedIds = new Set<number>();
    for (const { businessId, activeModel } of perBiz) {
      let safetyHops = totalAcc + BACKFILL_BATCH_SIZE;
      while (safetyHops-- > 0) {
        const excludeFailed = failedIds.size
          ? sql` AND ${candidatesTable.id} NOT IN (${sql.join(
              [...failedIds].map((id) => sql`${id}`),
              sql`, `,
            )})`
          : sql``;
        const batch = await db
          .select()
          .from(candidatesTable)
          .where(
            sql`${candidatesTable.businessId} = ${businessId}
              AND NOT EXISTS (
                SELECT 1 FROM ${candidateEmbeddingsTable} ce
                WHERE ce.candidate_id    = ${candidatesTable.id}
                  AND ce.business_id     = ${candidatesTable.businessId}
                  AND ce.embedding_model = ${activeModel}
              )${excludeFailed}`,
          )
          .limit(BACKFILL_BATCH_SIZE);
        if (batch.length === 0) break;

        for (const candidate of batch) {
          try {
            const r = await embedWithRetry(candidate);
            await bumpProcessed(r.model);
          } catch (err) {
            failedIds.add(candidate.id);
            await bumpFailed(String(err));
          }
        }
        await sleep(BACKFILL_INTER_BATCH_DELAY_MS);
      }
    }
  } finally {
    await finish();
  }
}

const VALID_PROVIDERS: AiProvider[] = ["openai", "anthropic", "gemini"];

const router: IRouter = Router();

router.use("/admin", requireSuperadmin);

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

async function buildBusinessSummary(businessIds: number[]) {
  if (businessIds.length === 0) return new Map<number, { adminName: string | null; userCount: number; modules: string[] }>();
  const [admins, counts, mods] = await Promise.all([
    db
      .select({ businessId: usersTable.businessId, name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.role, "business_admin")),
    db
      .select({ businessId: usersTable.businessId, count: sql<number>`count(*)::int` })
      .from(usersTable)
      .groupBy(usersTable.businessId),
    db.select().from(businessModulesTable).where(inArray(businessModulesTable.businessId, businessIds)),
  ]);

  const summary = new Map<number, { adminName: string | null; userCount: number; modules: string[] }>();
  for (const id of businessIds) summary.set(id, { adminName: null, userCount: 0, modules: [] });
  for (const a of admins) {
    if (a.businessId == null) continue;
    const cur = summary.get(a.businessId);
    if (cur && !cur.adminName) cur.adminName = a.name;
  }
  for (const c of counts) {
    if (c.businessId == null) continue;
    const cur = summary.get(c.businessId);
    if (cur) cur.userCount = c.count;
  }
  for (const m of mods) {
    const cur = summary.get(m.businessId);
    if (cur) cur.modules.push(m.moduleKey);
  }
  return summary;
}

router.get(
  "/admin/businesses",
  asyncHandler(async (_req, res) => {
    const businesses = await db.select().from(businessesTable).orderBy(businessesTable.createdAt);
    const summary = await buildBusinessSummary(businesses.map((b) => b.id));
    const data = ListBusinessesResponse.parse(
      businesses.map((b) => {
        const s = summary.get(b.id) ?? { adminName: null, userCount: 0, modules: [] };
        return {
          id: b.id,
          name: b.name,
          slug: b.slug,
          isActive: b.isActive,
          adminName: s.adminName,
          userCount: s.userCount,
          modules: s.modules,
          createdAt: b.createdAt.toISOString(),
        };
      }),
    );
    res.json(data);
  }),
);

router.post(
  "/admin/businesses",
  asyncHandler(async (req, res) => {
    const body = CreateBusinessBody.parse(req.body);
    const email = body.adminEmail.toLowerCase().trim();
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (existing) {
      res.status(409).json({ error: "A user with this email already exists" });
      return;
    }

    let slug = slugify(body.name) || `business-${Date.now()}`;
    const existingSlug = await db.select().from(businessesTable).where(eq(businessesTable.slug, slug)).limit(1);
    if (existingSlug.length > 0) slug = `${slug}-${Date.now().toString(36)}`;

    const [business] = await db.insert(businessesTable).values({ name: body.name, slug }).returning();

    if (body.modules.length > 0) {
      await db
        .insert(businessModulesTable)
        .values(body.modules.map((m) => ({ businessId: business.id, moduleKey: m })));
    }

    const passwordHash = await bcrypt.hash(body.adminPassword, 10);
    const [admin] = await db
      .insert(usersTable)
      .values({
        businessId: business.id,
        name: body.adminName,
        email,
        passwordHash,
        role: "business_admin",
        isActive: true,
      })
      .returning();

    if (body.modules.length > 0) {
      await db
        .insert(userModulesTable)
        .values(body.modules.map((m) => ({ userId: admin.id, moduleKey: m })));
    }

    // Seed department template agents for any enabled department modules.
    await ensureDepartmentAgentsForBusiness(business.id);
    // Always seed the cross-department Communication Agent so the new
    // business has Outlook + Teams capability out of the box.
    await ensureCommunicationAgentForBusiness(business.id);

    const data = GetBusinessResponse.parse({
      business: {
        id: business.id,
        name: business.name,
        slug: business.slug,
        isActive: business.isActive,
        adminName: admin.name,
        userCount: 1,
        modules: body.modules,
        createdAt: business.createdAt.toISOString(),
      },
      users: [
        {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          isActive: admin.isActive,
          avatarUrl: admin.avatarUrl,
          modules: body.modules,
          createdAt: admin.createdAt.toISOString(),
        },
      ],
    });
    res.status(201).json(data);
  }),
);

router.get(
  "/admin/businesses/:id",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const [business] = await db.select().from(businessesTable).where(eq(businessesTable.id, id)).limit(1);
    if (!business) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    const [users, mods, userMods] = await Promise.all([
      db.select().from(usersTable).where(eq(usersTable.businessId, id)).orderBy(usersTable.createdAt),
      db.select().from(businessModulesTable).where(eq(businessModulesTable.businessId, id)),
      db
        .select()
        .from(userModulesTable)
        .where(
          inArray(
            userModulesTable.userId,
            (await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.businessId, id))).map((u) => u.id),
          ),
        ),
    ]);
    const userModMap = new Map<number, string[]>();
    for (const um of userMods) {
      const list = userModMap.get(um.userId) ?? [];
      list.push(um.moduleKey);
      userModMap.set(um.userId, list);
    }
    const adminName = users.find((u) => u.role === "business_admin")?.name ?? null;
    const data = GetBusinessResponse.parse({
      business: {
        id: business.id,
        name: business.name,
        slug: business.slug,
        isActive: business.isActive,
        adminName,
        userCount: users.length,
        modules: mods.map((m) => m.moduleKey),
        createdAt: business.createdAt.toISOString(),
      },
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        avatarUrl: u.avatarUrl,
        modules: userModMap.get(u.id) ?? [],
        createdAt: u.createdAt.toISOString(),
      })),
    });
    res.json(data);
  }),
);

router.put(
  "/admin/businesses/:id/modules",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const body = SetBusinessModulesBody.parse(req.body);
    const [business] = await db.select().from(businessesTable).where(eq(businessesTable.id, id)).limit(1);
    if (!business) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    // Compute newly enabled modules so we only seed templates for those
    // (preserving any admin deletions of previously-seeded templates).
    const previousMods = await db
      .select({ moduleKey: businessModulesTable.moduleKey })
      .from(businessModulesTable)
      .where(eq(businessModulesTable.businessId, id));
    const previousSet = new Set(previousMods.map((m) => m.moduleKey));
    const newlyEnabled = body.modules.filter((m) => !previousSet.has(m));
    await db.delete(businessModulesTable).where(eq(businessModulesTable.businessId, id));
    if (body.modules.length > 0) {
      await db
        .insert(businessModulesTable)
        .values(body.modules.map((m) => ({ businessId: id, moduleKey: m })));
    }
    // Trim user grants to the new entitlement set
    const existingUsers = await db.select().from(usersTable).where(eq(usersTable.businessId, id));
    if (existingUsers.length > 0) {
      const userIds = existingUsers.map((u) => u.id);
      const allUserMods = await db.select().from(userModulesTable).where(inArray(userModulesTable.userId, userIds));
      const stale = allUserMods.filter((m) => !body.modules.includes(m.moduleKey));
      if (stale.length > 0) {
        await db.delete(userModulesTable).where(inArray(userModulesTable.id, stale.map((s) => s.id)));
      }
    }
    // Seed templates ONLY for newly enabled department modules so that
    // previously-deleted templates (in modules that were already enabled)
    // stay deleted across module changes.
    if (newlyEnabled.length > 0) {
      await ensureDepartmentAgentsForBusiness(id, newlyEnabled);
    }

    // Return the updated business detail directly
    const [bizRow] = await db.select().from(businessesTable).where(eq(businessesTable.id, id)).limit(1);
    const [users, mods] = await Promise.all([
      db.select().from(usersTable).where(eq(usersTable.businessId, id)).orderBy(usersTable.createdAt),
      db.select().from(businessModulesTable).where(eq(businessModulesTable.businessId, id)),
    ]);
    const allUserMods2 = users.length
      ? await db.select().from(userModulesTable).where(inArray(userModulesTable.userId, users.map((u) => u.id)))
      : [];
    const userModMap = new Map<number, string[]>();
    for (const m of allUserMods2) {
      const list = userModMap.get(m.userId) ?? [];
      list.push(m.moduleKey);
      userModMap.set(m.userId, list);
    }
    const adminName = users.find((u) => u.role === "business_admin")?.name ?? null;
    const data = SetBusinessModulesResponse.parse({
      business: {
        id: bizRow.id,
        name: bizRow.name,
        slug: bizRow.slug,
        isActive: bizRow.isActive,
        adminName,
        userCount: users.length,
        modules: mods.map((m) => m.moduleKey),
        createdAt: bizRow.createdAt.toISOString(),
      },
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        avatarUrl: u.avatarUrl,
        modules: userModMap.get(u.id) ?? [],
        createdAt: u.createdAt.toISOString(),
      })),
    });
    res.json(data);
  }),
);

// ---------- AI provider credentials ----------

async function ensureBusiness(id: number) {
  const [biz] = await db.select().from(businessesTable).where(eq(businessesTable.id, id)).limit(1);
  return biz ?? null;
}

async function listCredentialsForBusiness(businessId: number) {
  const rows = await db
    .select()
    .from(businessAiCredentialsTable)
    .where(eq(businessAiCredentialsTable.businessId, businessId))
    .orderBy(businessAiCredentialsTable.provider);
  return rows.map((r) => ({
    provider: r.provider,
    keyLastFour: r.keyLastFour,
    model: r.model,
    isActive: r.isActive,
    isDefault: r.isDefault,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

router.get(
  "/admin/businesses/:id/ai-credentials",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const biz = await ensureBusiness(id);
    if (!biz) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    const data = ListBusinessAiCredentialsResponse.parse(await listCredentialsForBusiness(id));
    res.json(data);
  }),
);

router.put(
  "/admin/businesses/:id/ai-credentials",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const biz = await ensureBusiness(id);
    if (!biz) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    const body = UpsertBusinessAiCredentialBody.parse(req.body);
    if (!VALID_PROVIDERS.includes(body.provider as AiProvider)) {
      res.status(400).json({ error: "Invalid provider" });
      return;
    }
    const apiKey = body.apiKey.trim();
    if (apiKey.length < 8) {
      res.status(400).json({ error: "API key looks too short" });
      return;
    }
    const model = body.model.trim() || PROVIDER_DEFAULT_MODELS[body.provider as AiProvider];
    const encrypted = encryptSecret(apiKey);
    const last4 = lastFour(apiKey);
    const isActive = body.isActive ?? true;
    const isDefault = body.isDefault ?? false;
    const now = new Date();

    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(businessAiCredentialsTable)
        .where(
          and(
            eq(businessAiCredentialsTable.businessId, id),
            eq(businessAiCredentialsTable.provider, body.provider),
          ),
        )
        .limit(1);

      // If this row is going to be the default, clear any OTHER row that
      // currently holds the default flag for this business *first*, so we
      // never have two defaults at once (the partial unique index would
      // otherwise reject the write).
      if (isDefault) {
        const conditions = [
          eq(businessAiCredentialsTable.businessId, id),
          eq(businessAiCredentialsTable.isDefault, true),
        ];
        if (existing) {
          conditions.push(sql`${businessAiCredentialsTable.id} <> ${existing.id}`);
        }
        await tx
          .update(businessAiCredentialsTable)
          .set({ isDefault: false })
          .where(and(...conditions));
      }

      if (existing) {
        const [row] = await tx
          .update(businessAiCredentialsTable)
          .set({
            encryptedApiKey: encrypted,
            keyLastFour: last4,
            model,
            isActive,
            isDefault,
            updatedAt: now,
          })
          .where(eq(businessAiCredentialsTable.id, existing.id))
          .returning();
        return row;
      }
      const [row] = await tx
        .insert(businessAiCredentialsTable)
        .values({
          businessId: id,
          provider: body.provider,
          encryptedApiKey: encrypted,
          keyLastFour: last4,
          model,
          isActive,
          isDefault,
          updatedAt: now,
        })
        .returning();
      return row;
    });

    const data = UpsertBusinessAiCredentialResponse.parse({
      provider: saved.provider,
      keyLastFour: saved.keyLastFour,
      model: saved.model,
      isActive: saved.isActive,
      isDefault: saved.isDefault,
      updatedAt: saved.updatedAt.toISOString(),
    });
    res.json(data);
  }),
);

router.delete(
  "/admin/businesses/:id/ai-credentials/:provider",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const provider = req.params.provider;
    if (Number.isNaN(id) || !VALID_PROVIDERS.includes(provider as AiProvider)) {
      res.status(400).json({ error: "Invalid id or provider" });
      return;
    }
    const biz = await ensureBusiness(id);
    if (!biz) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    await db
      .delete(businessAiCredentialsTable)
      .where(
        and(
          eq(businessAiCredentialsTable.businessId, id),
          eq(businessAiCredentialsTable.provider, provider),
        ),
      );
    const data = DeleteBusinessAiCredentialResponse.parse(await listCredentialsForBusiness(id));
    res.json(data);
  }),
);

router.patch(
  "/admin/businesses/:id/ai-credentials/:provider",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const provider = req.params.provider;
    if (Number.isNaN(id) || !VALID_PROVIDERS.includes(provider as AiProvider)) {
      res.status(400).json({ error: "Invalid id or provider" });
      return;
    }
    const biz = await ensureBusiness(id);
    if (!biz) {
      res.status(404).json({ error: "Business not found" });
      return;
    }
    const body = UpdateBusinessAiCredentialBody.parse(req.body);
    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(businessAiCredentialsTable)
        .where(
          and(
            eq(businessAiCredentialsTable.businessId, id),
            eq(businessAiCredentialsTable.provider, provider),
          ),
        )
        .limit(1);
      if (!existing) return null;

      // If we're being asked to make this row the default, clear any other
      // existing default for the business first so the partial unique index
      // is never violated mid-update.
      if (body.isDefault === true) {
        await tx
          .update(businessAiCredentialsTable)
          .set({ isDefault: false })
          .where(
            and(
              eq(businessAiCredentialsTable.businessId, id),
              eq(businessAiCredentialsTable.isDefault, true),
              sql`${businessAiCredentialsTable.id} <> ${existing.id}`,
            ),
          );
      }

      const updates: Partial<typeof businessAiCredentialsTable.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
      if (typeof body.isDefault === "boolean") updates.isDefault = body.isDefault;
      if (typeof body.model === "string" && body.model.trim().length > 0) {
        updates.model = body.model.trim();
      }
      const [row] = await tx
        .update(businessAiCredentialsTable)
        .set(updates)
        .where(eq(businessAiCredentialsTable.id, existing.id))
        .returning();
      return row;
    });
    if (!saved) {
      res.status(404).json({ error: "Credential not found" });
      return;
    }

    const data = UpdateBusinessAiCredentialResponse.parse(await listCredentialsForBusiness(id));
    res.json(data);
  }),
);

router.post(
  "/admin/businesses/:id/ai-credentials/:provider/test",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const provider = req.params.provider;
    if (Number.isNaN(id) || !VALID_PROVIDERS.includes(provider as AiProvider)) {
      res.status(400).json({ error: "Invalid id or provider" });
      return;
    }
    const [cred] = await db
      .select()
      .from(businessAiCredentialsTable)
      .where(
        and(
          eq(businessAiCredentialsTable.businessId, id),
          eq(businessAiCredentialsTable.provider, provider),
        ),
      )
      .limit(1);
    if (!cred) {
      res.status(404).json({ error: "Credential not found" });
      return;
    }
    const result = await testProviderCredential(cred);
    const payload = TestBusinessAiCredentialResponse.parse({
      ok: result.ok,
      provider: cred.provider,
      model: cred.model,
      sample: result.ok ? result.sample : null,
      error: result.ok ? null : result.error,
    });
    res.json(payload);
  }),
);

// ---------- Platform-wide Cloudflare R2 config ----------

function serializePlatformR2Config(row: typeof platformR2ConfigsTable.$inferSelect) {
  return {
    id: row.id,
    accountId: row.accountId,
    accessKeyIdHint: `****${row.accessKeyIdLastFour}`,
    secretHint: `****${row.secretLastFour}`,
    bucketName: row.bucketName,
    region: row.region,
    keyRotatedAt: row.keyRotatedAt ? row.keyRotatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

router.get(
  "/admin/platform/r2-config",
  asyncHandler(async (_req, res) => {
    const [row] = await db
      .select()
      .from(platformR2ConfigsTable)
      .where(eq(platformR2ConfigsTable.singleton, true))
      .limit(1);
    res.json(row ? GetPlatformR2ConfigResponse.parse(serializePlatformR2Config(row)) : null);
  }),
);

router.put(
  "/admin/platform/r2-config",
  asyncHandler(async (req, res) => {
    const body = UpsertPlatformR2ConfigBody.parse(req.body);
    const now = new Date();
    // Singleton: replace whatever is there. Delete + insert keeps the unique
    // index on `singleton` happy and avoids needing a known PK to upsert on.
    await db.transaction(async (tx) => {
      await tx.delete(platformR2ConfigsTable);
      await tx.insert(platformR2ConfigsTable).values({
        singleton: true,
        accountId: body.accountId.trim(),
        encryptedAccessKeyId: encryptSecret(body.accessKeyId.trim()),
        accessKeyIdLastFour: lastFour(body.accessKeyId.trim()),
        encryptedSecretAccessKey: encryptSecret(body.secretAccessKey.trim()),
        secretLastFour: lastFour(body.secretAccessKey.trim()),
        bucketName: body.bucketName.trim(),
        region: (body.region ?? "auto").trim(),
        keyRotatedAt: now,
        updatedAt: now,
      });
    });
    const [row] = await db
      .select()
      .from(platformR2ConfigsTable)
      .where(eq(platformR2ConfigsTable.singleton, true))
      .limit(1);
    res.json(UpsertPlatformR2ConfigResponse.parse(serializePlatformR2Config(row!)));
  }),
);

router.delete(
  "/admin/platform/r2-config",
  asyncHandler(async (_req, res) => {
    await db.delete(platformR2ConfigsTable);
    res.json(DeletePlatformR2ConfigResponse.parse({ ok: true }));
  }),
);

router.post(
  "/admin/platform/r2-config/test",
  asyncHandler(async (_req, res) => {
    const config = await getR2Config();
    if (!config) {
      res.status(404).json({ error: "Platform R2 config is not configured" });
      return;
    }
    const result = await testR2Connection(config);
    res.json(TestPlatformR2ConfigResponse.parse({ ok: result.ok, error: result.error ?? null }));
  }),
);

// ---------- Platform PostgreSQL backups ----------

function serializeBackup(row: typeof platformDbBackupsTable.$inferSelect) {
  return {
    id: row.id,
    label: row.label,
    status: row.status,
    r2ObjectKey: row.r2ObjectKey,
    sizeBytes: row.sizeBytes,
    pgVersion: row.pgVersion,
    durationMs: row.durationMs,
    errorMessage: row.errorMessage,
    triggeredByUserId: row.triggeredByUserId,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

router.get(
  "/admin/database/backups",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select()
      .from(platformDbBackupsTable)
      .orderBy(desc(platformDbBackupsTable.createdAt))
      .limit(200);
    const r2 = await getR2Config();
    res.json(
      ListPlatformDbBackupsResponse.parse({
        backups: rows.map(serializeBackup),
        r2Configured: r2 !== null,
        bucketName: r2?.bucketName ?? null,
      }),
    );
  }),
);

router.post(
  "/admin/database/backups",
  asyncHandler(async (req, res) => {
    const body = CreatePlatformDbBackupBody.parse(req.body ?? {});
    const r2 = await getR2Config();
    if (!r2) {
      res.status(400).json({
        error: "Cloudflare R2 storage is not configured. Open the Database tab and save platform R2 credentials before creating backups.",
      });
      return;
    }
    const now = new Date();
    const defaultLabel = `Backup ${now.toISOString().replace("T", " ").slice(0, 19)} UTC`;

    // Single-flight enforcement: take a transaction-scoped advisory lock so two
    // concurrent POSTs cannot both create a "pending" row. The advisory lock key
    // is an arbitrary constant unique to this operation.
    const PLATFORM_DB_BACKUP_LOCK_KEY = 0x6d63_7062_6b75_70n; // "mcpbkup" hex
    let conflict = false;
    let createdRow: typeof platformDbBackupsTable.$inferSelect | null = null;
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${PLATFORM_DB_BACKUP_LOCK_KEY})`);
      const inFlight = await tx
        .select({ id: platformDbBackupsTable.id })
        .from(platformDbBackupsTable)
        .where(
          inArray(platformDbBackupsTable.status, ["pending", "running"]),
        )
        .limit(1);
      if (inFlight.length > 0) {
        conflict = true;
        return;
      }
      const [row] = await tx
        .insert(platformDbBackupsTable)
        .values({
          label: body.label?.trim() || defaultLabel,
          status: "pending",
          triggeredByUserId: req.user?.id ?? null,
        })
        .returning();
      createdRow = row;
    });

    if (conflict || !createdRow) {
      res.status(409).json({
        error: "Another backup is already in progress. Please wait for it to finish before starting a new one.",
      });
      return;
    }

    // Kick off the streaming backup detached from this HTTP response.
    const newRow = createdRow as typeof platformDbBackupsTable.$inferSelect;
    void runBackup(newRow.id).catch((err) => {
      logger.error({ err: String(err), backupId: newRow.id }, "db-backup: top-level failure");
    });
    res.status(202).json(GetPlatformDbBackupResponse.parse(serializeBackup(newRow)));
  }),
);

router.get(
  "/admin/database/backups/:id",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const [row] = await db
      .select()
      .from(platformDbBackupsTable)
      .where(eq(platformDbBackupsTable.id, id))
      .limit(1);
    if (!row) { res.status(404).json({ error: "Backup not found" }); return; }
    res.json(GetPlatformDbBackupResponse.parse(serializeBackup(row)));
  }),
);

router.delete(
  "/admin/database/backups/:id",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const [row] = await db
      .select()
      .from(platformDbBackupsTable)
      .where(eq(platformDbBackupsTable.id, id))
      .limit(1);
    if (!row) { res.status(404).json({ error: "Backup not found" }); return; }
    if (row.status === "running" || row.status === "pending") {
      res.status(409).json({ error: "Cannot delete a backup that is in progress" });
      return;
    }
    if (row.r2ObjectKey) {
      try {
        await deleteBackupObject(row.r2ObjectKey);
      } catch (err) {
        logger.warn(
          { err: String(err), backupId: id, objectKey: row.r2ObjectKey },
          "db-backup: failed to delete R2 object (continuing to remove DB record)",
        );
      }
    }
    await db.delete(platformDbBackupsTable).where(eq(platformDbBackupsTable.id, id));
    res.json(DeletePlatformDbBackupResponse.parse({ ok: true }));
  }),
);

router.post(
  "/admin/database/backups/:id/restore",
  asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const body = RestorePlatformDbBackupBody.parse(req.body ?? {});
    if (body.confirmation !== "CONFIRM") {
      res.status(400).json({ error: 'Confirmation string must equal "CONFIRM"' });
      return;
    }
    const startedAt = Date.now();
    try {
      await runRestore(id);
      res.json(
        RestorePlatformDbBackupResponse.parse({
          ok: true,
          durationMs: Date.now() - startedAt,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err: message, backupId: id }, "db-restore: failed");
      res.status(500).json({ error: message });
    }
  }),
);

router.get(
  "/admin/embeddings/backfill",
  asyncHandler(async (_req, res) => {
    res.json(BackfillCandidateEmbeddingsResponse.parse(snapshot()));
  }),
);

router.post(
  "/admin/embeddings/backfill",
  asyncHandler(async (_req, res) => {
    if (isRunning()) {
      res.json(BackfillCandidateEmbeddingsResponse.parse(snapshot()));
      return;
    }
    // Set running=true before yielding so GET polls don't see stale state.
    markStarting();
    void runBackfillJob().catch((err) => {
      logger.error({ err: String(err) }, "Backfill: top-level failure");
    });
    await new Promise((r) => setImmediate(r));
    res.json(BackfillCandidateEmbeddingsResponse.parse(snapshot()));
  }),
);

export default router;

import { Router, type IRouter } from "express";
import {
  db,
  userIntegrationsTable,
  businessMicrosoftOauthConfigsTable,
  businessGoogleOauthConfigsTable,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import crypto from "node:crypto";
import { asyncHandler } from "../lib/asyncHandler";
import { requireAuth, requireBusinessAdmin } from "../lib/auth";
import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  fetchMicrosoftProfile,
  getMicrosoftEnvForBusiness,
  getPlatformMicrosoftEnv,
  getDefaultRedirectUri,
  upsertUserMicrosoftIntegration,
  MS_LOGIN_BASE,
} from "../lib/microsoftGraph";
import {
  buildGoogleAuthorizeUrl,
  exchangeGoogleCodeForToken,
  fetchGoogleProfile,
  getGoogleEnvForBusiness,
  getPlatformGoogleEnv,
  getGmailDefaultRedirectUri,
  upsertUserGmailIntegration,
} from "../lib/googleWorkspace";
import { encryptSecret, decryptSecret, lastFour } from "../lib/crypto";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// In-memory state cache: maps random state token → {userId, businessId, scope}
// Expires after 10 minutes. OAuth flows complete in seconds, so memory is fine.
type StateEntry = {
  userId: number;
  businessId: number;
  scope: "user" | "shared";
  credentialFingerprint: string;
  expiresAt: number;
};

function fingerprintEnv(env: {
  clientId: string;
  tenant: string;
  source: "platform" | "business";
}): string {
  return crypto
    .createHash("sha256")
    .update(`${env.source}|${env.tenant}|${env.clientId}`)
    .digest("hex")
    .slice(0, 16);
}
const STATE_CACHE = new Map<string, StateEntry>();

function newState(entry: Omit<StateEntry, "expiresAt">): string {
  const token = crypto.randomBytes(24).toString("base64url");
  STATE_CACHE.set(token, { ...entry, expiresAt: Date.now() + 10 * 60 * 1000 });
  return token;
}

function consumeState(token: string): StateEntry | null {
  const entry = STATE_CACHE.get(token);
  if (!entry) return null;
  STATE_CACHE.delete(token);
  if (entry.expiresAt < Date.now()) return null;
  return entry;
}

function configuredMessage(
  hasBusinessOverride: boolean,
  hasPlatform: boolean,
): string | null {
  if (hasBusinessOverride || hasPlatform) return null;
  return "Microsoft 365 is not configured. Ask your business admin to set up an Azure App on the Integrations page.";
}

// ─────────────────────────────────────────────────────────────────────
// GET /api/integrations — list current user's integrations + provider status
// ─────────────────────────────────────────────────────────────────────
router.get(
  "/integrations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const rows = user.businessId
      ? await db
          .select()
          .from(userIntegrationsTable)
          .where(
            and(
              eq(userIntegrationsTable.userId, user.id),
              eq(userIntegrationsTable.businessId, user.businessId),
            ),
          )
      : [];
    const sharedRows = user.businessId
      ? await db
          .select()
          .from(userIntegrationsTable)
          .where(
            and(
              eq(userIntegrationsTable.businessId, user.businessId),
              eq(userIntegrationsTable.scope, "shared"),
            ),
          )
      : [];
    const env = await getMicrosoftEnvForBusiness(user.businessId, req);
    const platform = getPlatformMicrosoftEnv(req);
    const gEnv = await getGoogleEnvForBusiness(user.businessId, req);
    const gPlatform = getPlatformGoogleEnv(req);
    res.json({
      providers: {
        microsoft365: {
          configured: env !== null,
          source: env?.source ?? null,
          message: configuredMessage(
            env?.source === "business",
            platform !== null,
          ),
        },
        gmail: {
          configured: gEnv !== null,
          source: gEnv?.source ?? null,
          message:
            gEnv !== null
              ? null
              : "Gmail is not configured. Ask your business admin to set up a Google Cloud App on the Integrations page.",
        },
      },
      userIntegrations: rows.map((r) => ({
        id: r.id,
        provider: r.provider,
        scope: r.scope,
        accountEmail: r.accountEmail,
        accountName: r.accountName,
        connectedAt: r.connectedAt.toISOString(),
        isActive: r.isActive,
        scopes: r.scopes,
      })),
      sharedIntegrations: sharedRows.map((r) => ({
        id: r.id,
        provider: r.provider,
        scope: r.scope,
        accountEmail: r.accountEmail,
        accountName: r.accountName,
        connectedAt: r.connectedAt.toISOString(),
      })),
    });
  }),
);

// ─────────────────────────────────────────────────────────────────────
// GET /api/integrations/microsoft365/authorize?scope=user|shared
// ─────────────────────────────────────────────────────────────────────
router.get(
  "/integrations/microsoft365/authorize",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) {
      return res.status(400).json({ message: "User has no business." });
    }
    const env = await getMicrosoftEnvForBusiness(user.businessId, req);
    if (!env) {
      return res.status(503).json({
        message:
          "Microsoft 365 OAuth is not configured. Ask your business admin to add an Azure App on the Integrations page.",
      });
    }
    const scopeParam = req.query.scope === "shared" ? "shared" : "user";
    if (scopeParam === "shared" && user.role !== "business_admin") {
      return res
        .status(403)
        .json({ message: "Only business admins can connect a shared account." });
    }
    const state = newState({
      userId: user.id,
      businessId: user.businessId,
      scope: scopeParam,
      credentialFingerprint: fingerprintEnv(env),
    });
    res.json({ url: buildAuthorizeUrl(env, state) });
  }),
);

// ─────────────────────────────────────────────────────────────────────
// GET /api/integrations/microsoft365/callback?code&state
// ─────────────────────────────────────────────────────────────────────
router.get(
  "/integrations/microsoft365/callback",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const code = String(req.query.code ?? "");
    const stateToken = String(req.query.state ?? "");
    const errorParam = String(req.query.error ?? "");
    const redirectBase = "/agents/integrations";

    if (errorParam) {
      return res.redirect(
        `${redirectBase}?ms365=error&reason=${encodeURIComponent(errorParam)}`,
      );
    }
    const state = consumeState(stateToken);
    if (!code || !state) {
      return res.redirect(`${redirectBase}?ms365=error&reason=invalid_state`);
    }
    if (state.userId !== user.id || state.businessId !== user.businessId) {
      return res.redirect(
        `${redirectBase}?ms365=error&reason=session_mismatch`,
      );
    }
    const env = await getMicrosoftEnvForBusiness(state.businessId, req);
    if (!env) {
      return res.redirect(
        `${redirectBase}?ms365=error&reason=not_configured`,
      );
    }
    if (fingerprintEnv(env) !== state.credentialFingerprint) {
      // Admin changed the OAuth app between authorize and callback; the code
      // we received is bound to the old app and would be rejected as
      // invalid_client. Fail loudly instead of producing a confusing error.
      return res.redirect(
        `${redirectBase}?ms365=error&reason=oauth_app_changed`,
      );
    }
    try {
      const tokens = await exchangeCodeForToken(env, code);
      const profile = await fetchMicrosoftProfile(tokens.access_token);
      await upsertUserMicrosoftIntegration({
        userId: state.userId,
        businessId: state.businessId,
        scope: state.scope,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? null,
        expiresInSeconds: tokens.expires_in,
        scopeString: tokens.scope ?? "",
        accountEmail: profile.mail ?? profile.userPrincipalName ?? null,
        accountName: profile.displayName ?? null,
      });
      return res.redirect(`${redirectBase}?ms365=connected&scope=${state.scope}`);
    } catch (err) {
      logger.error({ err }, "Microsoft 365 OAuth callback failed");
      return res.redirect(
        `${redirectBase}?ms365=error&reason=${encodeURIComponent(
          err instanceof Error ? err.message.slice(0, 60) : "unknown",
        )}`,
      );
    }
  }),
);

// ─────────────────────────────────────────────────────────────────────
// DELETE /api/integrations/:id
// ─────────────────────────────────────────────────────────────────────
router.delete(
  "/integrations/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ message: "Invalid id." });
    }
    const [row] = await db
      .select()
      .from(userIntegrationsTable)
      .where(eq(userIntegrationsTable.id, id))
      .limit(1);
    if (!row) return res.status(404).json({ message: "Not found." });
    const isAdminInBiz =
      user.role === "business_admin" && user.businessId === row.businessId;
    if (row.scope === "shared") {
      if (!isAdminInBiz) {
        return res.status(403).json({ message: "Forbidden." });
      }
    } else {
      const isOwner =
        row.userId === user.id && row.businessId === user.businessId;
      if (!isOwner && !isAdminInBiz) {
        return res.status(403).json({ message: "Forbidden." });
      }
    }
    await db
      .delete(userIntegrationsTable)
      .where(eq(userIntegrationsTable.id, id));
    res.json({ ok: true });
  }),
);

// ─────────────────────────────────────────────────────────────────────
// POST /api/integrations/:id/promote-shared
// ─────────────────────────────────────────────────────────────────────
router.post(
  "/integrations/:id/promote-shared",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const id = Number(req.params.id);
    const [row] = await db
      .select()
      .from(userIntegrationsTable)
      .where(eq(userIntegrationsTable.id, id))
      .limit(1);
    if (!row || row.businessId !== user.businessId) {
      return res.status(404).json({ message: "Not found." });
    }
    const existingShared = await db
      .select()
      .from(userIntegrationsTable)
      .where(
        and(
          eq(userIntegrationsTable.businessId, user.businessId!),
          eq(userIntegrationsTable.provider, row.provider),
          eq(userIntegrationsTable.scope, "shared"),
        ),
      );
    for (const sh of existingShared) {
      if (sh.id === id) continue;
      const [conflict] = await db
        .select()
        .from(userIntegrationsTable)
        .where(
          and(
            eq(userIntegrationsTable.userId, sh.userId),
            eq(userIntegrationsTable.provider, sh.provider),
            eq(userIntegrationsTable.scope, "user"),
          ),
        )
        .limit(1);
      if (conflict) {
        await db
          .delete(userIntegrationsTable)
          .where(eq(userIntegrationsTable.id, sh.id));
      } else {
        await db
          .update(userIntegrationsTable)
          .set({ scope: "user" })
          .where(eq(userIntegrationsTable.id, sh.id));
      }
    }
    const [updated] = await db
      .update(userIntegrationsTable)
      .set({ scope: "shared" })
      .where(eq(userIntegrationsTable.id, id))
      .returning();
    res.json({ ok: true, integration: updated });
  }),
);

// ─────────────────────────────────────────────────────────────────────
// Per-business Microsoft 365 OAuth App override (admin-only)
// ─────────────────────────────────────────────────────────────────────

function summarizeOauthConfig(
  override: typeof businessMicrosoftOauthConfigsTable.$inferSelect | null,
  platform: ReturnType<typeof getPlatformMicrosoftEnv>,
  redirectUri: string,
) {
  if (override) {
    return {
      source: "business" as const,
      configured: true,
      clientIdLast4: override.clientIdLastFour,
      tenantId: override.tenantId,
      redirectUri,
      platformAvailable: platform !== null,
      updatedAt: override.updatedAt.toISOString(),
    };
  }
  return {
    source: platform ? ("platform" as const) : null,
    configured: platform !== null,
    clientIdLast4: platform ? lastFour(platform.clientId) : null,
    tenantId: platform?.tenant ?? null,
    redirectUri,
    platformAvailable: platform !== null,
    updatedAt: null,
  };
}

router.get(
  "/integrations/microsoft365/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [override] = await db
      .select()
      .from(businessMicrosoftOauthConfigsTable)
      .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId))
      .limit(1);
    res.json(
      summarizeOauthConfig(
        override ?? null,
        getPlatformMicrosoftEnv(req),
        getDefaultRedirectUri(req),
      ),
    );
  }),
);

router.put(
  "/integrations/microsoft365/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = (req.body ?? {}) as {
      clientId?: unknown;
      clientSecret?: unknown;
      tenantId?: unknown;
    };
    const clientId =
      typeof body.clientId === "string" ? body.clientId.trim() : "";
    const clientSecret =
      typeof body.clientSecret === "string" ? body.clientSecret : "";
    const tenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : "common";
    if (!clientId || !clientSecret) {
      return res
        .status(400)
        .json({ message: "clientId and clientSecret are required." });
    }
    const encrypted = encryptSecret(clientSecret);
    const last4 = lastFour(clientId);
    const now = new Date();
    const [existing] = await db
      .select()
      .from(businessMicrosoftOauthConfigsTable)
      .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId))
      .limit(1);
    let saved;
    if (existing) {
      [saved] = await db
        .update(businessMicrosoftOauthConfigsTable)
        .set({
          clientId,
          encryptedClientSecret: encrypted,
          clientIdLastFour: last4,
          tenantId,
          updatedAt: now,
        })
        .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId))
        .returning();
    } else {
      [saved] = await db
        .insert(businessMicrosoftOauthConfigsTable)
        .values({
          businessId,
          clientId,
          encryptedClientSecret: encrypted,
          clientIdLastFour: last4,
          tenantId,
        })
        .returning();
    }
    res.json(
      summarizeOauthConfig(
        saved,
        getPlatformMicrosoftEnv(req),
        getDefaultRedirectUri(req),
      ),
    );
  }),
);

router.delete(
  "/integrations/microsoft365/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    await db
      .delete(businessMicrosoftOauthConfigsTable)
      .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId));
    res.json(
      summarizeOauthConfig(
        null,
        getPlatformMicrosoftEnv(req),
        getDefaultRedirectUri(req),
      ),
    );
  }),
);

router.post(
  "/integrations/microsoft365/oauth-config/test",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as {
      clientId?: unknown;
      clientSecret?: unknown;
      tenantId?: unknown;
    };
    const businessId = req.user!.businessId!;
    let clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
    let clientSecret =
      typeof body.clientSecret === "string" ? body.clientSecret : "";
    let tenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : "common";
    // Reject partial input — testing half-form-half-saved creds is misleading.
    const partial =
      (clientId && !clientSecret) || (!clientId && clientSecret);
    if (partial) {
      return res.status(400).json({
        ok: false,
        message:
          "Provide both clientId and clientSecret to test new credentials, or leave both blank to test the saved override.",
      });
    }
    // If no body supplied, test the currently saved override.
    if (!clientId && !clientSecret) {
      const [override] = await db
        .select()
        .from(businessMicrosoftOauthConfigsTable)
        .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId))
        .limit(1);
      if (!override) {
        return res.status(400).json({
          ok: false,
          message:
            "Provide clientId, clientSecret and tenantId, or save an override first.",
        });
      }
      clientId = override.clientId;
      clientSecret = decryptSecret(override.encryptedClientSecret);
      tenantId = override.tenantId || "common";
    }
    try {
      const tokenUrl = `${MS_LOGIN_BASE}/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
      const tokenBody = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
        scope: "https://graph.microsoft.com/.default",
      });
      const r = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenBody,
      });
      const text = await r.text();
      if (!r.ok) {
        let msg = text.slice(0, 240);
        try {
          const parsed = JSON.parse(text) as {
            error?: string;
            error_description?: string;
          };
          msg =
            parsed.error_description ?? parsed.error ?? msg;
        } catch {
          // leave raw text
        }
        return res.json({
          ok: false,
          message: `Microsoft rejected the credentials: ${msg.slice(0, 240)}`,
        });
      }
      return res.json({
        ok: true,
        message:
          "Microsoft accepted the credentials. Tenant and client are reachable.",
      });
    } catch (err) {
      return res.json({
        ok: false,
        message: `Couldn't reach Microsoft: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }),
);

// ─────────────────────────────────────────────────────────────────────
// Gmail OAuth state cache (separate from MS365)
// ─────────────────────────────────────────────────────────────────────
type GmailStateEntry = {
  userId: number;
  businessId: number;
  scope: "user" | "shared";
  credentialFingerprint: string;
  expiresAt: number;
};

function fingerprintGoogleEnv(env: { clientId: string; source: "platform" | "business" }): string {
  return crypto
    .createHash("sha256")
    .update(`${env.source}|${env.clientId}`)
    .digest("hex")
    .slice(0, 16);
}

const GMAIL_STATE_CACHE = new Map<string, GmailStateEntry>();

function newGmailState(entry: Omit<GmailStateEntry, "expiresAt">): string {
  const token = crypto.randomBytes(24).toString("base64url");
  GMAIL_STATE_CACHE.set(token, { ...entry, expiresAt: Date.now() + 10 * 60 * 1000 });
  return token;
}

function consumeGmailState(token: string): GmailStateEntry | null {
  const entry = GMAIL_STATE_CACHE.get(token);
  if (!entry) return null;
  GMAIL_STATE_CACHE.delete(token);
  if (entry.expiresAt < Date.now()) return null;
  return entry;
}

// ─────────────────────────────────────────────────────────────────────
// GET /api/integrations/gmail/authorize?scope=user|shared
// ─────────────────────────────────────────────────────────────────────
router.get(
  "/integrations/gmail/authorize",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (!user.businessId) {
      return res.status(400).json({ message: "User has no business." });
    }
    const env = await getGoogleEnvForBusiness(user.businessId, req);
    if (!env) {
      return res.status(503).json({
        message:
          "Gmail OAuth is not configured. Ask your business admin to add a Google Cloud App on the Integrations page.",
      });
    }
    const scopeParam = req.query.scope === "shared" ? "shared" : "user";
    if (scopeParam === "shared" && user.role !== "business_admin") {
      return res
        .status(403)
        .json({ message: "Only business admins can connect a shared account." });
    }
    const state = newGmailState({
      userId: user.id,
      businessId: user.businessId,
      scope: scopeParam,
      credentialFingerprint: fingerprintGoogleEnv(env),
    });
    res.json({ url: buildGoogleAuthorizeUrl(env, state) });
  }),
);

// ─────────────────────────────────────────────────────────────────────
// GET /api/integrations/gmail/callback?code&state
// ─────────────────────────────────────────────────────────────────────
router.get(
  "/integrations/gmail/callback",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const code = String(req.query.code ?? "");
    const stateToken = String(req.query.state ?? "");
    const errorParam = String(req.query.error ?? "");
    const redirectBase = "/agents/integrations";

    if (errorParam) {
      return res.redirect(
        `${redirectBase}?gmail=error&reason=${encodeURIComponent(errorParam)}`,
      );
    }
    const state = consumeGmailState(stateToken);
    if (!code || !state) {
      return res.redirect(`${redirectBase}?gmail=error&reason=invalid_state`);
    }
    if (state.userId !== user.id || state.businessId !== user.businessId) {
      return res.redirect(`${redirectBase}?gmail=error&reason=session_mismatch`);
    }
    const env = await getGoogleEnvForBusiness(state.businessId, req);
    if (!env) {
      return res.redirect(`${redirectBase}?gmail=error&reason=not_configured`);
    }
    if (fingerprintGoogleEnv(env) !== state.credentialFingerprint) {
      return res.redirect(`${redirectBase}?gmail=error&reason=oauth_app_changed`);
    }
    try {
      const tokens = await exchangeGoogleCodeForToken(env, code);
      const profile = await fetchGoogleProfile(tokens.access_token);
      await upsertUserGmailIntegration({
        userId: state.userId,
        businessId: state.businessId,
        scope: state.scope,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? null,
        expiresInSeconds: tokens.expires_in,
        scopeString: tokens.scope ?? "",
        accountEmail: profile.email ?? null,
        accountName: profile.name ?? null,
      });
      return res.redirect(`${redirectBase}?gmail=connected&scope=${state.scope}`);
    } catch (err) {
      logger.error({ err }, "Gmail OAuth callback failed");
      return res.redirect(
        `${redirectBase}?gmail=error&reason=${encodeURIComponent(
          err instanceof Error ? err.message.slice(0, 60) : "unknown",
        )}`,
      );
    }
  }),
);

// ─────────────────────────────────────────────────────────────────────
// Per-business Google OAuth App override (admin-only)
// ─────────────────────────────────────────────────────────────────────

function summarizeGoogleOauthConfig(
  override: typeof businessGoogleOauthConfigsTable.$inferSelect | null,
  platform: ReturnType<typeof getPlatformGoogleEnv>,
  redirectUri: string,
) {
  if (override) {
    return {
      source: "business" as const,
      configured: true,
      clientIdLast4: override.clientIdLastFour,
      redirectUri,
      platformAvailable: platform !== null,
      updatedAt: override.updatedAt.toISOString(),
    };
  }
  return {
    source: platform ? ("platform" as const) : null,
    configured: platform !== null,
    clientIdLast4: platform ? lastFour(platform.clientId) : null,
    redirectUri,
    platformAvailable: platform !== null,
    updatedAt: null,
  };
}

router.get(
  "/integrations/gmail/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [override] = await db
      .select()
      .from(businessGoogleOauthConfigsTable)
      .where(eq(businessGoogleOauthConfigsTable.businessId, businessId))
      .limit(1);
    res.json(
      summarizeGoogleOauthConfig(
        override ?? null,
        getPlatformGoogleEnv(req),
        getGmailDefaultRedirectUri(req),
      ),
    );
  }),
);

router.put(
  "/integrations/gmail/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const body = (req.body ?? {}) as {
      clientId?: unknown;
      clientSecret?: unknown;
    };
    const clientId =
      typeof body.clientId === "string" ? body.clientId.trim() : "";
    const clientSecret =
      typeof body.clientSecret === "string" ? body.clientSecret : "";
    if (!clientId || !clientSecret) {
      return res
        .status(400)
        .json({ message: "clientId and clientSecret are required." });
    }
    const encrypted = encryptSecret(clientSecret);
    const last4 = lastFour(clientId);
    const now = new Date();
    const [existing] = await db
      .select()
      .from(businessGoogleOauthConfigsTable)
      .where(eq(businessGoogleOauthConfigsTable.businessId, businessId))
      .limit(1);
    let saved;
    if (existing) {
      [saved] = await db
        .update(businessGoogleOauthConfigsTable)
        .set({
          clientId,
          encryptedClientSecret: encrypted,
          clientIdLastFour: last4,
          updatedAt: now,
        })
        .where(eq(businessGoogleOauthConfigsTable.businessId, businessId))
        .returning();
    } else {
      [saved] = await db
        .insert(businessGoogleOauthConfigsTable)
        .values({
          businessId,
          clientId,
          encryptedClientSecret: encrypted,
          clientIdLastFour: last4,
        })
        .returning();
    }
    res.json(
      summarizeGoogleOauthConfig(
        saved,
        getPlatformGoogleEnv(req),
        getGmailDefaultRedirectUri(req),
      ),
    );
  }),
);

router.delete(
  "/integrations/gmail/oauth-config",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    await db
      .delete(businessGoogleOauthConfigsTable)
      .where(eq(businessGoogleOauthConfigsTable.businessId, businessId));
    res.json(
      summarizeGoogleOauthConfig(
        null,
        getPlatformGoogleEnv(req),
        getGmailDefaultRedirectUri(req),
      ),
    );
  }),
);

router.post(
  "/integrations/gmail/oauth-config/test",
  requireBusinessAdmin,
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as {
      clientId?: unknown;
      clientSecret?: unknown;
    };
    const businessId = req.user!.businessId!;
    let clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
    let clientSecret =
      typeof body.clientSecret === "string" ? body.clientSecret : "";
    const partial =
      (clientId && !clientSecret) || (!clientId && clientSecret);
    if (partial) {
      return res.status(400).json({
        ok: false,
        message:
          "Provide both clientId and clientSecret to test new credentials, or leave both blank to test the saved override.",
      });
    }
    if (!clientId && !clientSecret) {
      const [override] = await db
        .select()
        .from(businessGoogleOauthConfigsTable)
        .where(eq(businessGoogleOauthConfigsTable.businessId, businessId))
        .limit(1);
      if (!override) {
        return res.status(400).json({
          ok: false,
          message: "Provide clientId and clientSecret, or save an override first.",
        });
      }
      clientId = override.clientId;
      clientSecret = decryptSecret(override.encryptedClientSecret);
    }
    try {
      // Test by trying to exchange credentials for a token using client_credentials
      // (for Google, we just do a basic tokeninfo-style check: attempt an OAuth2
      // token request with grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer
      // is not useful here). Instead we verify the client_id by calling
      // https://oauth2.googleapis.com/token with an intentionally bad auth code
      // and checking for "invalid_grant" (credentials recognized) vs "invalid_client".
      const body2 = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: "test_probe",
        grant_type: "authorization_code",
        redirect_uri: "https://example.com",
      });
      const r = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body2,
      });
      const text = await r.text();
      let parsed: { error?: string; error_description?: string } = {};
      try {
        parsed = JSON.parse(text) as { error?: string; error_description?: string };
      } catch {
        // leave empty
      }
      // "invalid_grant" means Google recognized the client but the code is bad — credentials are valid.
      // "invalid_client" means the client_id/secret are wrong.
      if (parsed.error === "invalid_grant" || parsed.error === "redirect_uri_mismatch") {
        return res.json({
          ok: true,
          message: "Google accepted the credentials. Client ID and Secret are valid.",
        });
      }
      const msg = parsed.error_description ?? parsed.error ?? text.slice(0, 240);
      return res.json({
        ok: false,
        message: `Google rejected the credentials: ${msg.slice(0, 240)}`,
      });
    } catch (err) {
      return res.json({
        ok: false,
        message: `Couldn't reach Google: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }),
);

export default router;

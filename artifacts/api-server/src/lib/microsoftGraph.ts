import {
  db,
  userIntegrationsTable,
  businessMicrosoftOauthConfigsTable,
  type UserIntegration,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import type { Request } from "express";
import { encryptSecret, decryptSecret } from "./crypto";
import { logger } from "./logger";

export const MS_GRAPH_BASE = "https://graph.microsoft.com/v1.0";
export const MS_LOGIN_BASE = "https://login.microsoftonline.com";

export const MS_DEFAULT_SCOPES = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "User.Read",
  "User.ReadBasic.All",
  "Mail.Read",
  "Mail.Send",
  "Channel.ReadBasic.All",
  "ChannelMessage.Read.All",
  "ChannelMessage.Send",
  "Chat.ReadWrite",
  // Elevated directory read — needed only to read a user's `birthday` field
  // (best-effort contact enrichment). Requires admin consent; the rest of the
  // app degrades gracefully when it is not granted. Existing connections must
  // reconnect for this scope to take effect.
  "User.Read.All",
];

export type MicrosoftEnv = {
  clientId: string;
  clientSecret: string;
  tenant: string;
  redirectUri: string;
  source: "platform" | "business";
};

const CALLBACK_PATH = "/api/integrations/microsoft365/callback";

/**
 * Resolve the OAuth redirect URI that we'll send to Azure (and that the admin
 * must register in their Azure App Registration). Resolution order:
 *   1. `MICROSOFT_REDIRECT_URI` env var (explicit override).
 *   2. `REPLIT_DEV_DOMAIN` env var (Replit's public https domain).
 *   3. The request's forwarded/host header (the actual public origin).
 *   4. Localhost fallback (used only when running outside Replit with no req).
 */
export function getDefaultRedirectUri(req?: Request): string {
  if (process.env.MICROSOFT_REDIRECT_URI) {
    return process.env.MICROSOFT_REDIRECT_URI;
  }
  const replitDomain = process.env.REPLIT_DEV_DOMAIN;
  if (replitDomain) {
    return `https://${replitDomain}${CALLBACK_PATH}`;
  }
  const replitDomains = process.env.REPLIT_DOMAINS;
  if (replitDomains) {
    const first = replitDomains.split(",")[0]?.trim();
    if (first) return `https://${first}${CALLBACK_PATH}`;
  }
  if (req) {
    const forwardedHost = req.get("x-forwarded-host");
    const host = forwardedHost || req.get("host");
    if (host) {
      const forwardedProto = req.get("x-forwarded-proto");
      const proto =
        forwardedProto ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}${CALLBACK_PATH}`;
    }
  }
  return `http://localhost:5000${CALLBACK_PATH}`;
}

export function getPlatformMicrosoftEnv(req?: Request): MicrosoftEnv | null {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const tenant = process.env.MICROSOFT_TENANT_ID || "common";
  return {
    clientId,
    clientSecret,
    tenant,
    redirectUri: getDefaultRedirectUri(req),
    source: "platform",
  };
}

/**
 * Resolve the Microsoft OAuth env to use for a given business. Prefers a
 * per-business override row when present; otherwise falls back to the platform
 * env vars; otherwise returns null. When `businessId` is null, only the
 * platform default can apply.
 */
export async function getMicrosoftEnvForBusiness(
  businessId: number | null,
  req?: Request,
): Promise<MicrosoftEnv | null> {
  if (businessId != null) {
    const [override] = await db
      .select()
      .from(businessMicrosoftOauthConfigsTable)
      .where(eq(businessMicrosoftOauthConfigsTable.businessId, businessId))
      .limit(1);
    if (override) {
      return {
        clientId: override.clientId,
        clientSecret: decryptSecret(override.encryptedClientSecret),
        tenant: override.tenantId || "common",
        redirectUri: getDefaultRedirectUri(req),
        source: "business",
      };
    }
  }
  return getPlatformMicrosoftEnv(req);
}

export function buildAuthorizeUrl(env: MicrosoftEnv, state: string): string {
  const params = new URLSearchParams({
    client_id: env.clientId,
    response_type: "code",
    redirect_uri: env.redirectUri,
    response_mode: "query",
    scope: MS_DEFAULT_SCOPES.join(" "),
    state,
  });
  return `${MS_LOGIN_BASE}/${env.tenant}/oauth2/v2.0/authorize?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
};

export async function exchangeCodeForToken(
  env: MicrosoftEnv,
  code: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    client_id: env.clientId,
    client_secret: env.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: env.redirectUri,
    scope: MS_DEFAULT_SCOPES.join(" "),
  });
  const res = await fetch(`${MS_LOGIN_BASE}/${env.tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Microsoft token exchange failed (${res.status}): ${t.slice(0, 240)}`);
  }
  return (await res.json()) as TokenResponse;
}

async function refreshAccessToken(
  env: MicrosoftEnv,
  refreshToken: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    client_id: env.clientId,
    client_secret: env.clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    scope: MS_DEFAULT_SCOPES.join(" "),
  });
  const res = await fetch(`${MS_LOGIN_BASE}/${env.tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Microsoft token refresh failed (${res.status}): ${t.slice(0, 240)}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function getMicrosoftIntegration(
  userId: number,
  businessId: number,
  scope: "user" | "shared" = "user",
): Promise<UserIntegration | null> {
  const [row] = await db
    .select()
    .from(userIntegrationsTable)
    .where(
      and(
        eq(userIntegrationsTable.userId, userId),
        eq(userIntegrationsTable.businessId, businessId),
        eq(userIntegrationsTable.provider, "microsoft365"),
        eq(userIntegrationsTable.scope, scope),
        eq(userIntegrationsTable.isActive, true),
      ),
    )
    .orderBy(desc(userIntegrationsTable.id))
    .limit(1);
  return row ?? null;
}

export async function getSharedMicrosoftIntegrationForBusiness(
  businessId: number,
): Promise<UserIntegration | null> {
  const [row] = await db
    .select()
    .from(userIntegrationsTable)
    .where(
      and(
        eq(userIntegrationsTable.businessId, businessId),
        eq(userIntegrationsTable.provider, "microsoft365"),
        eq(userIntegrationsTable.scope, "shared"),
        eq(userIntegrationsTable.isActive, true),
      ),
    )
    .orderBy(desc(userIntegrationsTable.id))
    .limit(1);
  return row ?? null;
}

async function persistTokens(
  rowId: number,
  tokens: TokenResponse,
  fallbackRefreshToken: string | null,
): Promise<void> {
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  await db
    .update(userIntegrationsTable)
    .set({
      encryptedAccessToken: encryptSecret(tokens.access_token),
      encryptedRefreshToken: tokens.refresh_token
        ? encryptSecret(tokens.refresh_token)
        : fallbackRefreshToken
          ? encryptSecret(fallbackRefreshToken)
          : null,
      tokenExpiresAt: expiresAt,
      scopes: tokens.scope ?? MS_DEFAULT_SCOPES.join(" "),
    })
    .where(eq(userIntegrationsTable.id, rowId));
}

/**
 * Returns a usable Microsoft Graph access token for the integration row,
 * refreshing it transparently when expired or near-expiry. Throws if a
 * refresh token is unavailable or the refresh fails.
 */
export async function getValidAccessToken(
  integration: UserIntegration,
): Promise<string> {
  const env = await getMicrosoftEnvForBusiness(integration.businessId);
  if (!env) {
    throw new Error(
      "Microsoft 365 is not configured for this business (no override and platform env vars are missing).",
    );
  }
  const expiresAt = integration.tokenExpiresAt
    ? integration.tokenExpiresAt.getTime()
    : 0;
  const stillValid = expiresAt > Date.now() + 60 * 1000; // 1 min skew
  if (stillValid) {
    return decryptSecret(integration.encryptedAccessToken);
  }
  if (!integration.encryptedRefreshToken) {
    throw new Error("Microsoft 365 token expired and no refresh token is stored. Please reconnect.");
  }
  const refresh = decryptSecret(integration.encryptedRefreshToken);
  const tokens = await refreshAccessToken(env, refresh);
  await persistTokens(integration.id, tokens, refresh);
  return tokens.access_token;
}

export type GraphRequestInit = {
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
};

export async function graphRequest<T = unknown>(
  integration: UserIntegration,
  path: string,
  init: GraphRequestInit = {},
): Promise<T> {
  const token = await getValidAccessToken(integration);
  const url = new URL(`${MS_GRAPH_BASE}${path}`);
  for (const [k, v] of Object.entries(init.query ?? {})) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });
  if (!res.ok) {
    const text = await res.text();
    logger.warn(
      { status: res.status, path, body: text.slice(0, 240) },
      "Microsoft Graph request failed",
    );
    throw new Error(`Graph ${init.method ?? "GET"} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) return undefined as T;
  return (await res.json()) as T;
}

export type DirectoryProfile = {
  /** Job title / designation, when present in the directory. */
  jobTitle: string | null;
  /**
   * Birthday in `YYYY-MM-DD` form, when both the elevated `User.Read.All`
   * permission is granted AND the directory has a value. Null otherwise.
   */
  birthday: string | null;
};

/**
 * Best-effort directory enrichment for an internal org member, keyed by their
 * Azure AD object id. Reads `jobTitle` (covered by the basic profile scope the
 * app already holds) and attempts `birthday` (gated behind `User.Read.All`).
 *
 * This NEVER throws: a permission denial, missing user, or any other Graph
 * failure resolves to nulls so the caller's sync loop is not disrupted. The
 * birthday request is made separately from jobTitle so that losing access to
 * birthday does not also drop the reliably-available job title.
 */
export async function fetchDirectoryProfile(
  integration: UserIntegration,
  aadId: string,
  opts: { signal?: AbortSignal } = {},
): Promise<DirectoryProfile> {
  const result: DirectoryProfile = { jobTitle: null, birthday: null };
  const userPath = `/users/${encodeURIComponent(aadId)}`;

  try {
    const basic = await graphRequest<{ jobTitle?: string | null }>(
      integration,
      userPath,
      { query: { $select: "id,jobTitle" }, signal: opts.signal },
    );
    const jt = basic?.jobTitle?.trim();
    if (jt) result.jobTitle = jt;
  } catch (err) {
    logger.warn(
      { err: String(err), aadId },
      "fetchDirectoryProfile: jobTitle lookup failed",
    );
  }

  try {
    const bday = await graphRequest<{ birthday?: string | null }>(
      integration,
      userPath,
      { query: { $select: "birthday" }, signal: opts.signal },
    );
    // Graph returns birthday as an ISO datetime (e.g. 2000-03-04T00:00:00Z) or
    // an empty string when unset. Keep only the date portion. A zero/epoch
    // value is treated as "no birthday".
    const raw = bday?.birthday?.trim();
    if (raw && !raw.startsWith("0001-01-01")) {
      const datePart = raw.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) result.birthday = datePart;
    }
  } catch (err) {
    // Expected when User.Read.All has not been admin-consented. Logged at debug
    // level rather than warn since this is a normal, supported degraded state.
    logger.debug(
      { err: String(err), aadId },
      "fetchDirectoryProfile: birthday unavailable (likely missing User.Read.All consent)",
    );
  }

  return result;
}

export async function fetchMicrosoftProfile(
  accessToken: string,
): Promise<{ id: string; displayName: string; mail: string | null; userPrincipalName: string }> {
  const res = await fetch(`${MS_GRAPH_BASE}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Microsoft Graph /me failed (${res.status})`);
  return (await res.json()) as {
    id: string;
    displayName: string;
    mail: string | null;
    userPrincipalName: string;
  };
}

/**
 * Persist or refresh a user's Microsoft 365 integration row after OAuth
 * completes. Returns the saved integration.
 */
export async function upsertUserMicrosoftIntegration(args: {
  userId: number;
  businessId: number;
  scope: "user" | "shared";
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
  scopeString: string;
  accountEmail: string | null;
  accountName: string | null;
}): Promise<UserIntegration> {
  const expiresAt = new Date(Date.now() + args.expiresInSeconds * 1000);
  const [existing] = await db
    .select()
    .from(userIntegrationsTable)
    .where(
      and(
        eq(userIntegrationsTable.userId, args.userId),
        eq(userIntegrationsTable.provider, "microsoft365"),
        eq(userIntegrationsTable.scope, args.scope),
      ),
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(userIntegrationsTable)
      .set({
        businessId: args.businessId,
        encryptedAccessToken: encryptSecret(args.accessToken),
        encryptedRefreshToken: args.refreshToken
          ? encryptSecret(args.refreshToken)
          : existing.encryptedRefreshToken,
        tokenExpiresAt: expiresAt,
        scopes: args.scopeString,
        accountEmail: args.accountEmail,
        accountName: args.accountName,
        isActive: true,
      })
      .where(eq(userIntegrationsTable.id, existing.id))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(userIntegrationsTable)
    .values({
      userId: args.userId,
      businessId: args.businessId,
      provider: "microsoft365",
      scope: args.scope,
      encryptedAccessToken: encryptSecret(args.accessToken),
      encryptedRefreshToken: args.refreshToken
        ? encryptSecret(args.refreshToken)
        : null,
      tokenExpiresAt: expiresAt,
      scopes: args.scopeString,
      accountEmail: args.accountEmail,
      accountName: args.accountName,
      isActive: true,
    })
    .returning();
  return created;
}

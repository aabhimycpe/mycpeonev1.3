import {
  db,
  userIntegrationsTable,
  businessGoogleOauthConfigsTable,
  type UserIntegration,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import type { Request } from "express";
import { encryptSecret, decryptSecret } from "./crypto";
import { logger } from "./logger";

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1";
export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "profile",
  "email",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.send",
];

export type GoogleEnv = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  source: "platform" | "business";
};

const CALLBACK_PATH = "/api/integrations/gmail/callback";

export function getGmailDefaultRedirectUri(req?: Request): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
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

export function getPlatformGoogleEnv(req?: Request): GoogleEnv | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: getGmailDefaultRedirectUri(req),
    source: "platform",
  };
}

export async function getGoogleEnvForBusiness(
  businessId: number | null,
  req?: Request,
): Promise<GoogleEnv | null> {
  if (businessId != null) {
    const [override] = await db
      .select()
      .from(businessGoogleOauthConfigsTable)
      .where(eq(businessGoogleOauthConfigsTable.businessId, businessId))
      .limit(1);
    if (override) {
      return {
        clientId: override.clientId,
        clientSecret: decryptSecret(override.encryptedClientSecret),
        redirectUri: getGmailDefaultRedirectUri(req),
        source: "business",
      };
    }
  }
  return getPlatformGoogleEnv(req);
}

export function buildGoogleAuthorizeUrl(env: GoogleEnv, state: string): string {
  const params = new URLSearchParams({
    client_id: env.clientId,
    redirect_uri: env.redirectUri,
    response_type: "code",
    scope: GOOGLE_OAUTH_SCOPES.join(" "),
    state,
    access_type: "offline",
    prompt: "consent",
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
};

export async function exchangeGoogleCodeForToken(
  env: GoogleEnv,
  code: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    client_id: env.clientId,
    client_secret: env.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: env.redirectUri,
  });
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Google token exchange failed (${res.status}): ${t.slice(0, 240)}`);
  }
  return (await res.json()) as TokenResponse;
}

async function refreshGoogleAccessToken(
  env: GoogleEnv,
  refreshToken: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    client_id: env.clientId,
    client_secret: env.clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Google token refresh failed (${res.status}): ${t.slice(0, 240)}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function fetchGoogleProfile(
  accessToken: string,
): Promise<{ id: string; name: string; email: string }> {
  const res = await fetch(
    "https://www.googleapis.com/oauth2/v2/userinfo",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) throw new Error(`Google userinfo failed (${res.status})`);
  return (await res.json()) as { id: string; name: string; email: string };
}

export async function getGmailIntegration(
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
        eq(userIntegrationsTable.provider, "gmail"),
        eq(userIntegrationsTable.scope, scope),
        eq(userIntegrationsTable.isActive, true),
      ),
    )
    .orderBy(desc(userIntegrationsTable.id))
    .limit(1);
  return row ?? null;
}

export async function getSharedGmailIntegrationForBusiness(
  businessId: number,
): Promise<UserIntegration | null> {
  const [row] = await db
    .select()
    .from(userIntegrationsTable)
    .where(
      and(
        eq(userIntegrationsTable.businessId, businessId),
        eq(userIntegrationsTable.provider, "gmail"),
        eq(userIntegrationsTable.scope, "shared"),
        eq(userIntegrationsTable.isActive, true),
      ),
    )
    .orderBy(desc(userIntegrationsTable.id))
    .limit(1);
  return row ?? null;
}

async function persistGoogleTokens(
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
      scopes: tokens.scope ?? GOOGLE_OAUTH_SCOPES.join(" "),
    })
    .where(eq(userIntegrationsTable.id, rowId));
}

export async function getValidGoogleAccessToken(
  integration: UserIntegration,
): Promise<string> {
  const env = await getGoogleEnvForBusiness(integration.businessId);
  if (!env) {
    throw new Error(
      "Gmail is not configured for this business (no override and platform env vars are missing).",
    );
  }
  const expiresAt = integration.tokenExpiresAt
    ? integration.tokenExpiresAt.getTime()
    : 0;
  const stillValid = expiresAt > Date.now() + 60 * 1000;
  if (stillValid) {
    return decryptSecret(integration.encryptedAccessToken);
  }
  if (!integration.encryptedRefreshToken) {
    throw new Error("Gmail token expired and no refresh token is stored. Please reconnect.");
  }
  const refresh = decryptSecret(integration.encryptedRefreshToken);
  const tokens = await refreshGoogleAccessToken(env, refresh);
  await persistGoogleTokens(integration.id, tokens, refresh);
  return tokens.access_token;
}

export type GmailRequestInit = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
};

export async function gmailRequest<T = unknown>(
  integration: UserIntegration,
  path: string,
  init: GmailRequestInit = {},
): Promise<T> {
  const token = await getValidGoogleAccessToken(integration);
  const url = new URL(`${GMAIL_API_BASE}${path}`);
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
      "Gmail API request failed",
    );
    throw new Error(`Gmail ${init.method ?? "GET"} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) return undefined as T;
  return (await res.json()) as T;
}

export async function upsertUserGmailIntegration(args: {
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
        eq(userIntegrationsTable.provider, "gmail"),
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
      provider: "gmail",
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

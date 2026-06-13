import { Router, type IRouter } from "express";
import { GetCurrentUserResponse } from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";
import { getActiveCredential, PROVIDER_MODEL_OPTIONS, PROVIDER_DEFAULT_MODELS, type AiProvider } from "../lib/aiClient";
import { db, businessAiCredentialsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const router: IRouter = Router();

export type VoiceReadinessReason =
  | "not_authenticated"
  | "no_business"
  | "module_disabled"
  | "no_key"
  | "wrong_provider";

export type VoiceReadinessResponse =
  | { ready: true }
  | { ready: false; reason: VoiceReadinessReason; message: string; provider?: string };

const REASON_MESSAGES: Record<VoiceReadinessReason, string> = {
  not_authenticated: "Sign in to use voice mode.",
  no_business: "Voice mode requires a business workspace.",
  module_disabled: "The recruitment module is not enabled for your workspace.",
  no_key: "Ask an admin to add an OpenAI API key in Settings.",
  wrong_provider:
    "Voice mode requires an OpenAI API key. Ask an admin to add one in Settings.",
};

router.get(
  "/me/voice-readiness",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      const body: VoiceReadinessResponse = {
        ready: false,
        reason: "not_authenticated",
        message: REASON_MESSAGES.not_authenticated,
      };
      res.status(401).json(body);
      return;
    }
    if (req.user.businessId == null) {
      const body: VoiceReadinessResponse = {
        ready: false,
        reason: "no_business",
        message: REASON_MESSAGES.no_business,
      };
      res.json(body);
      return;
    }
    if (
      req.user.role !== "superadmin" &&
      !req.user.allowedModules.includes("recruitment")
    ) {
      const body: VoiceReadinessResponse = {
        ready: false,
        reason: "module_disabled",
        message: REASON_MESSAGES.module_disabled,
      };
      res.json(body);
      return;
    }
    const cred = await getActiveCredential(req.user.businessId);
    if (!cred) {
      const body: VoiceReadinessResponse = {
        ready: false,
        reason: "no_key",
        message: REASON_MESSAGES.no_key,
      };
      res.json(body);
      return;
    }
    if (cred.provider !== "openai") {
      const body: VoiceReadinessResponse = {
        ready: false,
        reason: "wrong_provider",
        message: REASON_MESSAGES.wrong_provider,
        provider: cred.provider,
      };
      res.json(body);
      return;
    }
    const body: VoiceReadinessResponse = { ready: true };
    res.json(body);
  }),
);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    const data = GetCurrentUserResponse.parse({
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      avatarUrl: req.user.avatarUrl,
      businessId: req.user.businessId,
      businessName: req.user.businessName,
      allowedModules: req.user.allowedModules,
      clientCompanyId: req.user.clientCompanyId,
      clientCompanyName: req.user.clientCompanyName,
      subscription: req.user.subscription,
    });
    res.json(data);
  }),
);

router.get(
  "/me/ai-providers",
  asyncHandler(async (req, res) => {
    if (!req.user || !req.user.businessId) {
      res.status(401).json({ providers: [] });
      return;
    }
    const rows = await db
      .select({
        provider: businessAiCredentialsTable.provider,
        model: businessAiCredentialsTable.model,
        isActive: businessAiCredentialsTable.isActive,
        isDefault: businessAiCredentialsTable.isDefault,
      })
      .from(businessAiCredentialsTable)
      .where(
        and(
          eq(businessAiCredentialsTable.businessId, req.user.businessId),
          eq(businessAiCredentialsTable.isActive, true),
        ),
      );
    const providers = rows.map((r) => ({
      provider: r.provider,
      defaultModel: r.model || PROVIDER_DEFAULT_MODELS[r.provider as AiProvider],
      models: PROVIDER_MODEL_OPTIONS[r.provider as AiProvider] ?? [r.model],
      isDefault: r.isDefault,
    }));
    res.json({ providers });
  }),
);

export default router;

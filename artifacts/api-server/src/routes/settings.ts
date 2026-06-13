import { Router, type IRouter } from "express";
import { db, businessScrapingConfigsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { asyncHandler } from "../lib/asyncHandler";
import { requireBusinessAdmin } from "../lib/auth";
import { encryptSecret, decryptSecret, lastFour } from "../lib/crypto";
import { logger } from "../lib/logger";

const SCRAPINGBEE_TEST_URL = "https://www.example.com";

const UpsertScrapingConfigBody = z.object({ apiKey: z.string().min(1) });

const router: IRouter = Router();

router.use("/settings", requireBusinessAdmin);

router.get(
  "/settings/scraping",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [row] = await db
      .select()
      .from(businessScrapingConfigsTable)
      .where(eq(businessScrapingConfigsTable.businessId, businessId))
      .limit(1);

    if (row) {
      res.json({ configured: true, keyLastFour: row.keyLastFour });
    } else {
      res.json({ configured: false });
    }
  }),
);

router.put(
  "/settings/scraping",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const parsed = UpsertScrapingConfigBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "apiKey is required." });
      return;
    }

    const key = parsed.data.apiKey.trim();
    if (key.length < 8) {
      res.status(400).json({ error: "API key is too short." });
      return;
    }

    const encrypted = encryptSecret(key);
    const kl4 = lastFour(key);

    await db
      .insert(businessScrapingConfigsTable)
      .values({ businessId, encryptedScrapingBeeKey: encrypted, keyLastFour: kl4 })
      .onConflictDoUpdate({
        target: businessScrapingConfigsTable.businessId,
        set: {
          encryptedScrapingBeeKey: encrypted,
          keyLastFour: kl4,
          updatedAt: new Date(),
        },
      });

    res.json({ configured: true, keyLastFour: kl4 });
  }),
);

router.delete(
  "/settings/scraping",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    await db
      .delete(businessScrapingConfigsTable)
      .where(eq(businessScrapingConfigsTable.businessId, businessId));
    res.json({ ok: true });
  }),
);

router.post(
  "/settings/scraping/test",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [row] = await db
      .select()
      .from(businessScrapingConfigsTable)
      .where(eq(businessScrapingConfigsTable.businessId, businessId))
      .limit(1);

    if (!row) {
      res.status(400).json({ error: "No ScrapingBee key configured." });
      return;
    }

    let apiKey: string;
    try {
      apiKey = decryptSecret(row.encryptedScrapingBeeKey);
    } catch {
      res.status(500).json({ error: "Failed to decrypt key." });
      return;
    }

    try {
      const url = new URL("https://app.scrapingbee.com/api/v1/");
      url.searchParams.set("api_key", apiKey);
      url.searchParams.set("url", SCRAPINGBEE_TEST_URL);
      url.searchParams.set("render_js", "false");
      url.searchParams.set("return_page_source", "true");

      const response = await fetch(url.toString(), {
        signal: AbortSignal.timeout(15000),
      });

      if (response.status === 401 || response.status === 403) {
        res.json({ ok: false, error: "Invalid API key — ScrapingBee rejected it." });
        return;
      }

      if (!response.ok) {
        res.json({ ok: false, error: `ScrapingBee returned HTTP ${response.status}.` });
        return;
      }

      res.json({ ok: true, message: "ScrapingBee connection is working." });
    } catch (err) {
      logger.warn({ err: String(err) }, "ScrapingBee test failed");
      res.json({ ok: false, error: "Connection to ScrapingBee failed." });
    }
  }),
);

export default router;

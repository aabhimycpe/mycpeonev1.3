import type { ToolContext, ToolResult } from "./types";
import type { OutputPreset } from "./outputPresets";
import { logger } from "../logger";
import { db, businessScrapingConfigsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { decryptSecret } from "../crypto";

const CRAWLER_SERVICE_URL =
  process.env.CRAWLER_SERVICE_URL || "http://127.0.0.1:8000";

// Known applicant-tracking systems / embedded job boards. When a careers page
// has no readable postings but mentions one of these, the real listings almost
// always live inside an iframe / external board the text crawler can't reach —
// we detect the name to give the user an actionable, honest message.
// Needles are host/path-specific (not bare brand words) so common English words
// like "workday" or "workable" appearing in marketing copy don't trigger a
// false "hosted on an ATS" message.
const ATS_PROVIDERS: Array<{ needle: string; name: string }> = [
  { needle: "greenhouse.io", name: "Greenhouse" },
  { needle: "lever.co", name: "Lever" },
  { needle: "myworkdayjobs", name: "Workday" },
  { needle: "ashbyhq.com", name: "Ashby" },
  { needle: "bamboohr.com", name: "BambooHR" },
  { needle: "recruitee.com", name: "Recruitee" },
  { needle: "smartrecruiters.com", name: "SmartRecruiters" },
  { needle: "teamtailor.com", name: "Teamtailor" },
  { needle: "jobvite.com", name: "Jobvite" },
  { needle: "icims.com", name: "iCIMS" },
  { needle: "taleo.net", name: "Taleo" },
  { needle: "breezy.hr", name: "Breezy" },
  { needle: "workable.com", name: "Workable" },
  { needle: "jazz.co", name: "JazzHR" },
  { needle: "applytojob.com", name: "JazzHR" },
  { needle: "personio.", name: "Personio" },
  { needle: "successfactors.com", name: "SAP SuccessFactors" },
  { needle: "rippling.com", name: "Rippling" },
];

type CrawledPage = { url: string; markdown: string };
type CrawlResponse = {
  rootUrl: string;
  pages: CrawledPage[];
  error?: string | null;
};

export type ExtractRow = Record<string, unknown>;
export type ExtractFn = (
  businessId: number | null,
  page: CrawledPage,
) => Promise<ExtractRow[] | null>;

async function getScrapingBeeKey(businessId: number): Promise<string | null> {
  try {
    const [row] = await db
      .select()
      .from(businessScrapingConfigsTable)
      .where(eq(businessScrapingConfigsTable.businessId, businessId))
      .limit(1);
    if (!row) return null;
    return decryptSecret(row.encryptedScrapingBeeKey);
  } catch (err) {
    logger.warn({ err: String(err), businessId }, "crawl-extract: failed to load ScrapingBee key");
    return null;
  }
}

// Shared crawl-and-extract engine. Crawls a site via the crawler microservice,
// runs the supplied (schema-driven) extractor per page, dedupes per the preset,
// and shapes both the lightweight model payload and the ui_block. WHAT is
// pulled out + HOW it renders comes entirely from the OutputPreset.
export async function runCrawlExtract(
  ctx: ToolContext,
  args: Record<string, unknown>,
  preset: OutputPreset,
  extract: ExtractFn,
): Promise<ToolResult> {
  const url = String(args.url ?? "").trim();
  if (!url) {
    return { modelJson: { error: "No URL was provided to crawl." } };
  }
  const requestedPages = Number(args.maxPages ?? 8);
  const maxPages = Number.isFinite(requestedPages)
    ? Math.min(20, Math.max(1, Math.floor(requestedPages)))
    : 8;

  // Look up a ScrapingBee API key for this business; passed to the crawler so
  // it can fall back to ScrapingBee when the target site blocks headless Chromium.
  const scrapingBeeApiKey = await getScrapingBeeKey(ctx.businessId);

  let crawl: CrawlResponse;
  try {
    // Hard 180-second cap so a slow/hanging Playwright crawl never blocks the
    // agent turn indefinitely. This must comfortably exceed a full ScrapingBee
    // fallback (root + concurrent sub-page fetches): an earlier 90s cap aborted
    // mid-fallback and discarded an otherwise-successful multi-page result. The
    // user's request signal (browser disconnect) is also respected — whichever
    // fires first wins.
    const timeoutSignal = AbortSignal.timeout(180_000);
    const crawlSignal = AbortSignal.any
      ? AbortSignal.any([ctx.signal, timeoutSignal])
      : timeoutSignal;
    const res = await fetch(`${CRAWLER_SERVICE_URL}/crawl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        maxPages,
        maxDepth: 1,
        ...(scrapingBeeApiKey ? { scrapingBeeApiKey } : {}),
      }),
      signal: crawlSignal,
    });
    if (!res.ok) throw new Error(`crawler service responded ${res.status}`);
    crawl = (await res.json()) as CrawlResponse;
  } catch (err) {
    logger.warn(
      { err: String(err), url, preset: preset.key },
      "crawl-extract: crawler service request failed",
    );
    return {
      modelJson: {
        url,
        count: 0,
        [preset.arrayKey]: [],
        error: preset.crawlerUnavailableMessage,
      },
    };
  }

  const pages = Array.isArray(crawl.pages) ? crawl.pages : [];
  if (crawl.error || pages.length === 0) {
    return {
      modelJson: {
        url,
        count: 0,
        [preset.arrayKey]: [],
        note: crawl.error
          ? `The crawl could not be completed: ${crawl.error}`
          : "No readable pages were found at that URL.",
      },
    };
  }

  const perPage = await Promise.all(pages.map((p) => extract(ctx.businessId, p)));

  // null === no AI credential configured for this business (so extraction could
  // not run at all). [] === ran but found nothing on that page.
  const aiRan = perPage.some((r) => r !== null);
  if (!aiRan) {
    return {
      modelJson: {
        url,
        count: 0,
        [preset.arrayKey]: [],
        note: `No AI credential is configured for this business, so ${preset.noun} could not be extracted from the crawled pages.`,
      },
    };
  }

  const all: ExtractRow[] = perPage
    .filter((r): r is ExtractRow[] => Array.isArray(r))
    .flat();

  // Dedupe across pages by the preset's dedupe keys.
  const caseSensitive = new Set(preset.dedupeCaseSensitiveKeys ?? []);
  const seen = new Set<string>();
  const deduped: ExtractRow[] = [];
  for (const row of all) {
    const key = preset.dedupeKeys
      .map((k) => {
        const v = String(row[k] ?? "");
        return caseSensitive.has(k) ? v : v.toLowerCase();
      })
      .join("::");
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(row);
  }
  const items: Array<Record<string, unknown>> = deduped
    .slice(0, 20)
    .map((row, i) => ({ id: i, ...row }));

  // Lightweight model payload: omit long free-text fields to keep context small.
  const lightKeys = preset.fields.filter((f) => !f.long).map((f) => f.key);
  const modelRows = items.map((row) => {
    const out: Record<string, unknown> = {};
    for (const k of lightKeys) out[k] = row[k] ?? null;
    out.sourceUrl = row.sourceUrl ?? null;
    return out;
  });

  // Honest empty handling for job postings: when the extractor (correctly)
  // returns nothing, do NOT fabricate a "0 jobs" card. Instead tell the model
  // why so it can reply truthfully. If the crawled text references a known
  // applicant-tracking system / embedded job board the crawler can't read, say
  // so and ask for that board's direct URL.
  let note: string | undefined;
  if (preset.uiKind === "job_postings" && items.length === 0) {
    const haystack = pages
      .map((p) => `${p.url}\n${p.markdown}`)
      .join("\n")
      .toLowerCase();
    const matchedAts = ATS_PROVIDERS.find((a) => haystack.includes(a.needle));
    note = matchedAts
      ? `No job postings could be read directly from the crawled pages. The openings appear to be hosted on an external job board / applicant tracking system (detected: ${matchedAts.name}) that this crawler cannot read. Ask the user for the direct URL of that job board so its real listings can be crawled.`
      : `No genuine, currently-open job postings were found on the crawled pages — the text looks like general / marketing / services content rather than current vacancies. Do not invent any roles. Tell the user no live openings were found, suggest confirming the exact careers URL, and note the roles may load from an embedded job board this crawler cannot read.`;
  }

  const modelJson = {
    url,
    pagesCrawled: pages.length,
    count: items.length,
    [preset.arrayKey]: modelRows,
    ...(note ? { note } : {}),
  };

  if (preset.uiKind === "job_postings") {
    // Skip the visual card entirely when there are no real postings — the model
    // relays the honest `note` above as plain text instead of an empty table.
    if (items.length === 0) {
      return { modelJson };
    }
    return {
      modelJson,
      uiBlock: {
        kind: "job_postings",
        payload: { sourceUrl: url, count: items.length, items },
      },
    };
  }

  return {
    modelJson,
    uiBlock: {
      kind: "extraction",
      payload: {
        sourceUrl: url,
        noun: preset.noun,
        count: items.length,
        columns: preset.fields.map((f) => ({ key: f.key, label: f.label })),
        items,
      },
    },
  };
}

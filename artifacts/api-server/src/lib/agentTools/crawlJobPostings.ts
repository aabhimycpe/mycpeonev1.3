import type { ToolDefinition } from "./types";
import { aiExtractJobPostings } from "../aiClient";
import { JOB_POSTINGS_PRESET } from "./outputPresets";
import { runCrawlExtract } from "./crawlExtractCore";

export const crawlJobPostingsTool: ToolDefinition = {
  name: "crawl_job_postings",
  description:
    "Crawl a careers page or external job board (following links across several pages of the same site) and extract the job postings found there. Use this when the recruiter gives you a URL to a company's careers page or a job listing site and wants to pull the open roles into the system. Returns posting cards (title, location, employment type, summary, source link) that the recruiter can save as DRAFT jobs.",
  parameters: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description:
          "The careers page or job board URL to crawl (e.g. https://acme.com/careers).",
      },
      maxPages: {
        type: "number",
        description:
          "Maximum number of pages to crawl while following links (default 8, max 20).",
      },
    },
    required: ["url"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Crawling ${String(args.url ?? "site")} for job postings`,
  execute: (ctx, args) =>
    runCrawlExtract(ctx, args, JOB_POSTINGS_PRESET, (businessId, page) =>
      aiExtractJobPostings(businessId, page),
    ),
};

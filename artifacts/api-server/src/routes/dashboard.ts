import { Router, type IRouter } from "express";
import {
  db,
  jobsTable,
  candidatesTable,
  applicationsTable,
  activityTable,
} from "@workspace/db";
import { sql, desc, gte, eq, inArray, and } from "drizzle-orm";
import {
  GetDashboardSummaryResponse,
  GetRecentActivityResponse,
} from "@workspace/api-zod";
import { asyncHandler } from "../lib/asyncHandler";

const router: IRouter = Router();

router.get(
  "/dashboard/summary",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const [{ totalJobs }] = await db
      .select({ totalJobs: sql<number>`count(*)::int` })
      .from(jobsTable)
      .where(eq(jobsTable.businessId, businessId));
    const [{ publishedJobs }] = await db
      .select({ publishedJobs: sql<number>`count(*)::int` })
      .from(jobsTable)
      .where(and(eq(jobsTable.businessId, businessId), eq(jobsTable.status, "published")));
    const [{ draftJobs }] = await db
      .select({ draftJobs: sql<number>`count(*)::int` })
      .from(jobsTable)
      .where(and(eq(jobsTable.businessId, businessId), eq(jobsTable.status, "draft")));
    const [{ totalCandidates }] = await db
      .select({ totalCandidates: sql<number>`count(*)::int` })
      .from(candidatesTable)
      .where(eq(candidatesTable.businessId, businessId));

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const [{ newCandidatesThisWeek }] = await db
      .select({ newCandidatesThisWeek: sql<number>`count(*)::int` })
      .from(candidatesTable)
      .where(and(eq(candidatesTable.businessId, businessId), gte(candidatesTable.createdAt, sevenDaysAgo)));

    const [{ avg }] = await db
      .select({ avg: sql<number | null>`coalesce(avg(${applicationsTable.score}), 0)::int` })
      .from(applicationsTable)
      .where(eq(applicationsTable.businessId, businessId));

    const stages = ["applied", "screening", "interview", "selected", "rejected"];
    const stageCounts = await db
      .select({
        stage: applicationsTable.stage,
        count: sql<number>`count(*)::int`,
      })
      .from(applicationsTable)
      .where(eq(applicationsTable.businessId, businessId))
      .groupBy(applicationsTable.stage);
    const stageMap = new Map(stageCounts.map((s) => [s.stage, s.count]));
    const pipeline = stages.map((s) => ({ stage: s, count: stageMap.get(s) ?? 0 }));

    const topJobsRaw = await db
      .select({
        jobId: applicationsTable.jobId,
        count: sql<number>`count(*)::int`,
      })
      .from(applicationsTable)
      .where(eq(applicationsTable.businessId, businessId))
      .groupBy(applicationsTable.jobId)
      .orderBy(desc(sql`count(*)`))
      .limit(5);
    const topJobIds = topJobsRaw.map((t) => t.jobId);
    const topJobsDetail = topJobIds.length
      ? await db
          .select()
          .from(jobsTable)
          .where(inArray(jobsTable.id, topJobIds))
      : [];
    const topJobs = topJobsRaw.map((t) => {
      const job = topJobsDetail.find((j) => j.id === t.jobId);
      return {
        jobId: t.jobId,
        title: job?.title ?? "Unknown",
        candidateCount: t.count,
      };
    });

    const data = GetDashboardSummaryResponse.parse({
      totalJobs,
      publishedJobs,
      draftJobs,
      totalCandidates,
      newCandidatesThisWeek,
      avgMatchScore: avg ?? 0,
      pipeline,
      topJobs,
    });
    res.json(data);
  }),
);

router.get(
  "/dashboard/activity",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const rows = await db
      .select()
      .from(activityTable)
      .where(eq(activityTable.businessId, businessId))
      .orderBy(desc(activityTable.createdAt))
      .limit(20);
    const data = GetRecentActivityResponse.parse(
      rows.map((r) => ({
        id: r.id,
        type: r.type,
        actor: r.actor,
        message: r.message,
        relatedJobId: r.relatedJobId,
        relatedCandidateId: r.relatedCandidateId,
        createdAt: r.createdAt.toISOString(),
      })),
    );
    res.json(data);
  }),
);

router.get(
  "/dashboard/activity/all",
  asyncHandler(async (req, res) => {
    const businessId = req.user!.businessId!;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const page = Math.max(1, Number(req.query.page) || 1);
    const offset = (page - 1) * limit;

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(activityTable)
      .where(eq(activityTable.businessId, businessId));

    const rows = await db
      .select()
      .from(activityTable)
      .where(eq(activityTable.businessId, businessId))
      .orderBy(desc(activityTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        actor: r.actor,
        message: r.message,
        relatedJobId: r.relatedJobId,
        relatedCandidateId: r.relatedCandidateId,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

export default router;

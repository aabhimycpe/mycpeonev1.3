import { db, embeddingBackfillJobsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { logger } from "./logger";

export type BackfillProgress = {
  running: boolean;
  total: number;
  processed: number;
  failed: number;
  percentage: number;
  model: string;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
};

let state: BackfillProgress = {
  running: false,
  total: 0,
  processed: 0,
  failed: 0,
  percentage: 0,
  model: "unknown",
  startedAt: null,
  finishedAt: null,
  lastError: null,
};

let currentJobId: number | null = null;

function recompute() {
  state.percentage =
    state.total === 0
      ? 100
      : Math.round(((state.processed + state.failed) / state.total) * 100);
}

async function persist(): Promise<void> {
  if (currentJobId == null) return;
  try {
    await db
      .update(embeddingBackfillJobsTable)
      .set({
        running: state.running,
        total: state.total,
        processed: state.processed,
        failed: state.failed,
        model: state.model,
        lastError: state.lastError,
        finishedAt: state.finishedAt ? new Date(state.finishedAt) : null,
      })
      .where(eq(embeddingBackfillJobsTable.id, currentJobId));
  } catch (err) {
    logger.warn(
      { err: String(err), currentJobId },
      "Failed to persist backfill progress",
    );
  }
}

/**
 * On startup, load the latest persisted job. If it's still flagged
 * `running` it was orphaned by a crash/restart — flip it off so a fresh
 * POST starts a clean run. The DB row remains as the historical record.
 */
export async function recoverBackfillState(): Promise<void> {
  try {
    const [latest] = await db
      .select()
      .from(embeddingBackfillJobsTable)
      .orderBy(desc(embeddingBackfillJobsTable.startedAt))
      .limit(1);
    if (!latest) return;
    if (latest.running) {
      await db
        .update(embeddingBackfillJobsTable)
        .set({
          running: false,
          finishedAt: new Date(),
          lastError:
            (latest.lastError ?? "") +
            (latest.lastError ? " | " : "") +
            "process restarted before completion",
        })
        .where(eq(embeddingBackfillJobsTable.id, latest.id));
      logger.warn(
        { jobId: latest.id },
        "Recovered orphaned backfill job — re-POST to resume",
      );
    }
    state = {
      running: false,
      total: latest.total,
      processed: latest.processed,
      failed: latest.failed,
      percentage:
        latest.total === 0
          ? 100
          : Math.round(
              ((latest.processed + latest.failed) / latest.total) * 100,
            ),
      model: latest.model,
      startedAt: latest.startedAt.toISOString(),
      finishedAt: (latest.finishedAt ?? new Date()).toISOString(),
      lastError: latest.lastError,
    };
  } catch (err) {
    logger.warn({ err: String(err) }, "Backfill state recovery failed");
  }
}

export function snapshot(): BackfillProgress {
  return { ...state };
}

export function isRunning(): boolean {
  return state.running;
}

// Synchronously set running=true so callers polling immediately after
// POST don't see the prior run's completed snapshot.
export function markStarting(): void {
  state = {
    running: true,
    total: 0,
    processed: 0,
    failed: 0,
    percentage: 0,
    model: "starting",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    lastError: null,
  };
}

export async function start(total: number, model: string): Promise<void> {
  const now = new Date();
  state = {
    running: true,
    total,
    processed: 0,
    failed: 0,
    percentage: total === 0 ? 100 : 0,
    model,
    startedAt: now.toISOString(),
    finishedAt: null,
    lastError: null,
  };
  try {
    const [row] = await db
      .insert(embeddingBackfillJobsTable)
      .values({
        running: true,
        total,
        processed: 0,
        failed: 0,
        model,
        startedAt: now,
      })
      .returning({ id: embeddingBackfillJobsTable.id });
    currentJobId = row.id;
  } catch (err) {
    logger.warn(
      { err: String(err) },
      "Failed to record backfill job start row",
    );
    currentJobId = null;
  }
}

export async function bumpProcessed(model: string): Promise<void> {
  state.processed += 1;
  state.model = model;
  recompute();
  // Persist on every Nth bump to keep DB writes manageable; here every 5.
  if ((state.processed + state.failed) % 5 === 0) {
    await persist();
  }
}

export async function bumpFailed(err: string): Promise<void> {
  state.failed += 1;
  state.lastError = err.slice(0, 500);
  recompute();
  await persist();
}

export async function finish(): Promise<void> {
  state.running = false;
  state.finishedAt = new Date().toISOString();
  state.percentage = 100;
  await persist();
  currentJobId = null;
}

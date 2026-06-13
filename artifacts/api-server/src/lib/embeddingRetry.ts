import {
  db,
  candidatesTable,
  embeddingRetryQueueTable,
} from "@workspace/db";
import { and, eq, lte, sql } from "drizzle-orm";
import { embedAndStoreCandidate } from "./embeddings";
import { logger } from "./logger";

const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 30_000; // 30s, then 1m, 2m, 4m, 8m
const WORKER_INTERVAL_MS = 30_000;

function backoffFor(attempts: number): number {
  return Math.min(
    BASE_BACKOFF_MS * 2 ** Math.max(0, attempts),
    8 * 60 * 1000,
  );
}

/**
 * Record a candidate that failed to embed during create/update flow so it
 * can be retried later by the background worker. Idempotent: re-enqueueing
 * an existing row resets the schedule and bumps the recorded error.
 */
export async function enqueueEmbeddingRetry(
  businessId: number,
  candidateId: number,
  error: unknown,
): Promise<void> {
  const msg = String(error).slice(0, 1000);
  const next = new Date(Date.now() + backoffFor(0));
  try {
    await db
      .insert(embeddingRetryQueueTable)
      .values({
        businessId,
        candidateId,
        attempts: 0,
        lastError: msg,
        nextAttemptAt: next,
      })
      .onConflictDoUpdate({
        target: [
          embeddingRetryQueueTable.businessId,
          embeddingRetryQueueTable.candidateId,
        ],
        set: {
          attempts: 0,
          lastError: msg,
          nextAttemptAt: next,
        },
      });
    logger.info(
      { businessId, candidateId, nextAttemptAt: next.toISOString() },
      "Embedding retry queued",
    );
  } catch (err) {
    logger.error(
      { err: String(err), businessId, candidateId },
      "Failed to enqueue embedding retry",
    );
  }
}

async function processOne(row: {
  id: number;
  businessId: number;
  candidateId: number;
  attempts: number;
}): Promise<void> {
  const [candidate] = await db
    .select()
    .from(candidatesTable)
    .where(
      and(
        eq(candidatesTable.id, row.candidateId),
        eq(candidatesTable.businessId, row.businessId),
      ),
    )
    .limit(1);
  if (!candidate) {
    // Candidate was deleted; drop the queue entry.
    await db
      .delete(embeddingRetryQueueTable)
      .where(eq(embeddingRetryQueueTable.id, row.id));
    return;
  }
  try {
    await embedAndStoreCandidate(candidate);
    await db
      .delete(embeddingRetryQueueTable)
      .where(eq(embeddingRetryQueueTable.id, row.id));
    logger.info(
      { candidateId: row.candidateId, businessId: row.businessId },
      "Embedding retry succeeded",
    );
  } catch (err) {
    const newAttempts = row.attempts + 1;
    const msg = String(err).slice(0, 1000);
    if (newAttempts >= MAX_ATTEMPTS) {
      logger.warn(
        {
          candidateId: row.candidateId,
          businessId: row.businessId,
          attempts: newAttempts,
          err: msg,
        },
        "Embedding retry exceeded max attempts; leaving in queue for manual backfill",
      );
      await db
        .update(embeddingRetryQueueTable)
        .set({
          attempts: newAttempts,
          lastError: msg,
          nextAttemptAt: new Date(Date.now() + 60 * 60 * 1000),
        })
        .where(eq(embeddingRetryQueueTable.id, row.id));
    } else {
      await db
        .update(embeddingRetryQueueTable)
        .set({
          attempts: newAttempts,
          lastError: msg,
          nextAttemptAt: new Date(Date.now() + backoffFor(newAttempts)),
        })
        .where(eq(embeddingRetryQueueTable.id, row.id));
    }
  }
}

let working = false;

async function processDue(): Promise<void> {
  if (working) return;
  working = true;
  try {
    const due = await db
      .select({
        id: embeddingRetryQueueTable.id,
        businessId: embeddingRetryQueueTable.businessId,
        candidateId: embeddingRetryQueueTable.candidateId,
        attempts: embeddingRetryQueueTable.attempts,
      })
      .from(embeddingRetryQueueTable)
      .where(
        and(
          lte(embeddingRetryQueueTable.nextAttemptAt, new Date()),
          sql`${embeddingRetryQueueTable.attempts} < ${MAX_ATTEMPTS}`,
        ),
      )
      .limit(20);
    for (const row of due) {
      await processOne(row);
    }
  } catch (err) {
    logger.error({ err: String(err) }, "Embedding retry worker tick failed");
  } finally {
    working = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startEmbeddingRetryWorker(): void {
  if (timer) return;
  // Run shortly after boot, then on a fixed interval.
  setTimeout(() => void processDue(), 5_000);
  timer = setInterval(() => void processDue(), WORKER_INTERVAL_MS);
  logger.info(
    { intervalMs: WORKER_INTERVAL_MS, maxAttempts: MAX_ATTEMPTS },
    "Embedding retry worker started",
  );
}

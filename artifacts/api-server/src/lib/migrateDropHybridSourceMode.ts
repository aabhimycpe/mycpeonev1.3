import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

/**
 * Idempotent boot-time migration: collapses the retired "hybrid" source mode to
 * "auto" in persisted rows. "hybrid" is no longer part of the API contract, so
 * any stale rows must be normalized or they would leak an invalid enum value to
 * the frontend. Safe no-op once no rows contain "hybrid". Errors are caught so
 * this never blocks startup.
 */
export async function migrateDropHybridSourceMode(): Promise<void> {
  try {
    const profiles = await db.execute(
      sql`UPDATE assessment_profiles SET source_mode = 'auto' WHERE source_mode = 'hybrid'`,
    );
    const assessments = await db.execute(
      sql`UPDATE assessments SET quiz_source = 'auto' WHERE quiz_source = 'hybrid'`,
    );
    const profileCount = profiles.rowCount ?? 0;
    const assessmentCount = assessments.rowCount ?? 0;
    if (profileCount > 0 || assessmentCount > 0) {
      logger.info(
        { profiles: profileCount, assessments: assessmentCount },
        "source-mode: migrated legacy 'hybrid' rows to 'auto'",
      );
    }
  } catch (err) {
    logger.warn(
      { err: String(err) },
      "source-mode: drop-hybrid migration failed (non-fatal)",
    );
  }
}

import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

/**
 * Idempotent boot-time migration: copies the first legacy
 * `business_r2_configs` row into `platform_r2_configs` when the platform
 * singleton is empty. Safe no-op if the legacy table is gone or the platform
 * row already exists. Errors are caught so this never blocks startup.
 */
export async function migratePlatformR2ConfigFromLegacy(): Promise<void> {
  try {
    const legacyExists = await db.execute<{ exists: boolean }>(
      sql`SELECT to_regclass('business_r2_configs') IS NOT NULL AS exists`,
    );
    if (!legacyExists.rows[0]?.exists) return;

    const platformCount = await db.execute<{ count: number }>(
      sql`SELECT count(*)::int AS count FROM platform_r2_configs`,
    );
    if ((platformCount.rows[0]?.count ?? 0) > 0) return;

    const legacyRow = await db.execute<{
      account_id: string;
      encrypted_access_key_id: string;
      access_key_id_last_four: string;
      encrypted_secret_access_key: string;
      secret_last_four: string;
      bucket_name: string;
      region: string;
    }>(
      sql`SELECT account_id, encrypted_access_key_id, access_key_id_last_four,
                encrypted_secret_access_key, secret_last_four, bucket_name, region
            FROM business_r2_configs
            ORDER BY id ASC
            LIMIT 1`,
    );
    const row = legacyRow.rows[0];
    if (!row) return;

    await db.execute(sql`
      INSERT INTO platform_r2_configs (
        singleton, account_id, encrypted_access_key_id, access_key_id_last_four,
        encrypted_secret_access_key, secret_last_four, bucket_name, region,
        key_rotated_at, created_at, updated_at
      ) VALUES (
        true, ${row.account_id}, ${row.encrypted_access_key_id},
        ${row.access_key_id_last_four}, ${row.encrypted_secret_access_key},
        ${row.secret_last_four}, ${row.bucket_name}, ${row.region},
        now(), now(), now()
      )
      ON CONFLICT DO NOTHING
    `);

    logger.info(
      { bucket: row.bucket_name },
      "r2: migrated legacy business_r2_configs row into platform_r2_configs",
    );
  } catch (err) {
    logger.warn(
      { err: String(err) },
      "r2: legacy business_r2_configs migration check failed (non-fatal)",
    );
  }
}

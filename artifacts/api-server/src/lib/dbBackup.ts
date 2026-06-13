import { spawn } from "node:child_process";
import { createGzip, createGunzip } from "node:zlib";
import { PassThrough, Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { db, platformDbBackupsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "./logger";
import { getR2Config, buildR2Client, type R2Config } from "./r2Storage";

function timestampSlug(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}_${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}`;
}

export function buildBackupObjectKey(createdAt: Date, backupId: number): string {
  return `db-backups/${timestampSlug(createdAt)}_id${backupId}.dump.gz`;
}

interface ParsedDbUrl {
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
  sslmode: string | null;
}

function parseDatabaseUrl(url: string): ParsedDbUrl {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port || "5432",
    database: u.pathname.replace(/^\//, ""),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    sslmode: u.searchParams.get("sslmode"),
  };
}

function dbEnvFor(parsed: ParsedDbUrl): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PGHOST: parsed.host,
    PGPORT: parsed.port,
    PGDATABASE: parsed.database,
    PGUSER: parsed.user,
    PGPASSWORD: parsed.password,
    PGSSLMODE: parsed.sslmode ?? "require",
  };
}

export async function getPgVersion(): Promise<string | null> {
  try {
    const result = await db.execute<{ server_version: string }>(
      sql`SHOW server_version`,
    );
    const rows = (result as unknown as { rows?: Array<{ server_version?: string }> }).rows ?? [];
    return rows[0]?.server_version ?? null;
  } catch {
    return null;
  }
}

const R2_NOT_CONFIGURED_MESSAGE =
  "Cloudflare R2 storage is not configured. Open the Database tab and save platform R2 credentials before creating backups.";

/**
 * Streaming backup pipeline:
 *   pg_dump -Fc  ──►  gzip  ──►  R2 multipart upload
 *
 * Nothing is buffered to disk. R2 receives chunks as they're produced.
 */
export async function runBackup(backupId: number): Promise<void> {
  const startedAt = Date.now();
  logger.info({ backupId }, "db-backup: starting");

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    await markBackupFailed(backupId, "DATABASE_URL is not set");
    return;
  }

  const r2Config = await getR2Config();
  if (!r2Config) {
    await markBackupFailed(backupId, R2_NOT_CONFIGURED_MESSAGE);
    return;
  }

  const [row] = await db
    .select()
    .from(platformDbBackupsTable)
    .where(eq(platformDbBackupsTable.id, backupId))
    .limit(1);
  if (!row) {
    logger.error({ backupId }, "db-backup: row missing");
    return;
  }

  const objectKey = buildBackupObjectKey(row.createdAt, backupId);
  const parsed = parseDatabaseUrl(databaseUrl);

  await db
    .update(platformDbBackupsTable)
    .set({ status: "running", r2ObjectKey: objectKey })
    .where(eq(platformDbBackupsTable.id, backupId));

  // Spawn pg_dump with custom format (-Fc) — best for restore flexibility.
  // Credentials are passed via env vars, never on the command line.
  const dump = spawn(
    "pg_dump",
    ["-Fc", "--no-owner", "--no-acl"],
    {
      env: dbEnvFor(parsed),
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  const gzip = createGzip({ level: 6 });
  const passthrough = new PassThrough();

  let dumpStderr = "";
  dump.stderr.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    dumpStderr += text;
    if (dumpStderr.length > 8000) {
      dumpStderr = dumpStderr.slice(-8000);
    }
  });

  let bytesUploaded = 0;
  passthrough.on("data", (chunk: Buffer | string) => {
    bytesUploaded += typeof chunk === "string" ? Buffer.byteLength(chunk) : chunk.length;
  });

  // Wire the streaming pipeline: pg_dump stdout -> gzip -> passthrough -> Upload
  dump.stdout.pipe(gzip).pipe(passthrough);

  const dumpExited = new Promise<number>((resolve) => {
    dump.on("close", (code) => resolve(code ?? -1));
  });

  // Surface upstream errors onto the upload stream so Upload aborts cleanly.
  dump.stdout.on("error", (err) => passthrough.destroy(err));
  gzip.on("error", (err) => passthrough.destroy(err));
  dump.on("error", (err) => passthrough.destroy(err));

  const client = buildR2Client(r2Config);
  const upload = new Upload({
    client,
    params: {
      Bucket: r2Config.bucketName,
      Key: objectKey,
      Body: passthrough,
      ContentType: "application/octet-stream",
      ContentDisposition: `attachment; filename="${objectKey.split("/").pop()}"`,
    },
    queueSize: 4,
    partSize: 8 * 1024 * 1024,
  });

  try {
    await upload.done();
    const exitCode = await dumpExited;
    if (exitCode !== 0) {
      throw new Error(`pg_dump exited with code ${exitCode}: ${dumpStderr.trim() || "no stderr"}`);
    }

    const pgVersion = await getPgVersion();
    await db
      .update(platformDbBackupsTable)
      .set({
        status: "complete",
        sizeBytes: bytesUploaded,
        pgVersion,
        durationMs: Date.now() - startedAt,
        completedAt: new Date(),
        errorMessage: null,
      })
      .where(eq(platformDbBackupsTable.id, backupId));
    logger.info(
      { backupId, objectKey, bytesUploaded, durationMs: Date.now() - startedAt },
      "db-backup: complete",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ backupId, err: message, dumpStderr }, "db-backup: failed");
    // Best-effort cleanup of any partial object
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: r2Config.bucketName, Key: objectKey }),
      );
    } catch {
      // ignore
    }
    await markBackupFailed(backupId, `${message}${dumpStderr ? `\n--- pg_dump stderr ---\n${dumpStderr}` : ""}`);
    // Make sure pg_dump doesn't keep running
    if (!dump.killed) {
      dump.kill("SIGTERM");
    }
  }
}

async function markBackupFailed(backupId: number, errorMessage: string): Promise<void> {
  await db
    .update(platformDbBackupsTable)
    .set({
      status: "failed",
      errorMessage: errorMessage.slice(0, 4000),
      completedAt: new Date(),
    })
    .where(eq(platformDbBackupsTable.id, backupId));
}

export async function deleteBackupObject(objectKey: string): Promise<void> {
  const r2Config = await getR2Config();
  if (!r2Config) return;
  const client = buildR2Client(r2Config);
  await client.send(
    new DeleteObjectCommand({ Bucket: r2Config.bucketName, Key: objectKey }),
  );
}

/**
 * Streaming restore pipeline:
 *   R2 GetObject ──► gunzip ──► pg_restore stdin
 *
 * Restores into the same DATABASE_URL. The caller is responsible for
 * gating this with a strong confirmation prompt — this function does not
 * make any safety checks itself.
 */
export async function runRestore(backupId: number): Promise<void> {
  const startedAt = Date.now();
  logger.warn({ backupId }, "db-restore: starting (DESTRUCTIVE)");

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }

  const r2Config: R2Config | null = await getR2Config();
  if (!r2Config) {
    throw new Error(R2_NOT_CONFIGURED_MESSAGE);
  }

  const [row] = await db
    .select()
    .from(platformDbBackupsTable)
    .where(eq(platformDbBackupsTable.id, backupId))
    .limit(1);
  if (!row) {
    throw new Error("Backup record not found");
  }
  if (row.status !== "complete" || !row.r2ObjectKey) {
    throw new Error("Backup is not in a restorable state");
  }

  const parsed = parseDatabaseUrl(databaseUrl);
  const client = buildR2Client(r2Config);
  const obj = await client.send(
    new GetObjectCommand({ Bucket: r2Config.bucketName, Key: row.r2ObjectKey }),
  );
  if (!obj.Body) {
    throw new Error("Backup object has no body");
  }

  const bodyStream = obj.Body as Readable;
  const gunzip = createGunzip();

  const restore = spawn(
    "pg_restore",
    ["--clean", "--if-exists", "--no-owner", "--no-acl", "-d", parsed.database],
    {
      env: dbEnvFor(parsed),
      stdio: ["pipe", "pipe", "pipe"],
    },
  );

  let restoreStderr = "";
  restore.stderr.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    restoreStderr += text;
    if (restoreStderr.length > 8000) {
      restoreStderr = restoreStderr.slice(-8000);
    }
  });

  bodyStream.pipe(gunzip).pipe(restore.stdin);
  bodyStream.on("error", (err) => restore.stdin.destroy(err));
  gunzip.on("error", (err) => restore.stdin.destroy(err));

  const exitCode: number = await new Promise((resolve) => {
    restore.on("close", (code) => resolve(code ?? -1));
  });

  if (exitCode !== 0) {
    throw new Error(`pg_restore exited with code ${exitCode}: ${restoreStderr.trim() || "no stderr"}`);
  }

  logger.warn(
    { backupId, durationMs: Date.now() - startedAt },
    "db-restore: complete",
  );
}

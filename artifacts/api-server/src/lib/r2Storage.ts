import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  type GetObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import { eq } from "drizzle-orm";
import { db, platformR2ConfigsTable } from "@workspace/db";
import { decryptSecret } from "./crypto";
import { logger } from "./logger";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  region: string;
}

/**
 * Read the singleton platform-wide R2 config. Returns `null` when no row
 * exists yet (initial setup) or when stored credentials cannot be decrypted.
 */
export async function getR2Config(): Promise<R2Config | null> {
  const [row] = await db
    .select()
    .from(platformR2ConfigsTable)
    .where(eq(platformR2ConfigsTable.singleton, true))
    .limit(1);
  if (!row) return null;
  try {
    return {
      accountId: row.accountId,
      accessKeyId: decryptSecret(row.encryptedAccessKeyId),
      secretAccessKey: decryptSecret(row.encryptedSecretAccessKey),
      bucketName: row.bucketName,
      region: row.region,
    };
  } catch (err) {
    logger.error({ err: String(err) }, "r2: failed to decrypt platform credentials");
    return null;
  }
}

export function buildR2Client(config: R2Config): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function buildObjectKey(businessId: number, candidateId: number, originalName: string): string {
  const safe = originalName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);
  return `resumes/${businessId}/${candidateId}/${uuidv4()}-${safe}`;
}

// Assessment video answers live under their own key prefix so they are easy to
// scope by lifecycle policy and never collide with resumes.
export function buildAssessmentVideoKey(
  businessId: number,
  attemptId: number,
  questionIndex: number,
  originalName: string,
): string {
  const safe = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return `assessments/${businessId}/${attemptId}/q${questionIndex}-${uuidv4()}-${safe}`;
}

export async function uploadResumeFile(
  config: R2Config,
  objectKey: string,
  buffer: Buffer,
  mimeType: string,
): Promise<void> {
  const client = buildR2Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
      Body: buffer,
      ContentType: mimeType,
      ContentDisposition: "inline",
    }),
  );
}

export interface SignedResumeUrlOptions {
  expiresIn?: number;
  disposition?: "inline" | "attachment";
  fileName?: string;
  contentType?: string;
}

function quoteFileName(fileName: string): string {
  return fileName.replace(/[\r\n"\\]/g, "_");
}

export async function getSignedResumeUrl(
  config: R2Config,
  objectKey: string,
  options: SignedResumeUrlOptions = {},
): Promise<string> {
  const {
    expiresIn = 900,
    disposition = "inline",
    fileName,
    contentType,
  } = options;
  const client = buildR2Client(config);
  const responseContentDisposition = fileName
    ? `${disposition}; filename="${quoteFileName(fileName)}"`
    : disposition;
  const cmd = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: objectKey,
    ResponseContentDisposition: responseContentDisposition,
    ResponseContentType: contentType,
  });
  return getSignedUrl(client, cmd, { expiresIn });
}

export async function getResumeObjectStream(
  config: R2Config,
  objectKey: string,
): Promise<GetObjectCommandOutput> {
  const client = buildR2Client(config);
  return client.send(
    new GetObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
    }),
  );
}

export async function deleteR2Object(
  config: R2Config,
  objectKey: string,
): Promise<void> {
  const client = buildR2Client(config);
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
    }),
  );
}

// ─────────────────────────────────────────────────────────────────────
// Agent artifact helpers (CSV/Excel/PDF/DOCX file exports). Kept on the
// same R2 bucket but under a separate `business/{id}/agent-artifacts/...`
// key prefix so the lifecycle policy (Task #21) can target them alone.
// ─────────────────────────────────────────────────────────────────────

export const ARTIFACT_URL_TTL_SEC = 900; // 15 minutes

export async function uploadArtifactFile(
  config: R2Config,
  objectKey: string,
  buffer: Buffer,
  mimeType: string,
): Promise<void> {
  const client = buildR2Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
      Body: buffer,
      ContentType: mimeType,
      ContentDisposition: "attachment",
    }),
  );
}

export interface SignedArtifactUrlOptions {
  expiresIn?: number;
  fileName?: string;
  contentType?: string;
}

export async function getSignedArtifactUrl(
  config: R2Config,
  objectKey: string,
  options: SignedArtifactUrlOptions = {},
): Promise<string> {
  const { expiresIn = ARTIFACT_URL_TTL_SEC, fileName, contentType } = options;
  const client = buildR2Client(config);
  const responseContentDisposition = fileName
    ? `attachment; filename="${quoteFileName(fileName)}"`
    : "attachment";
  const cmd = new GetObjectCommand({
    Bucket: config.bucketName,
    Key: objectKey,
    ResponseContentDisposition: responseContentDisposition,
    ResponseContentType: contentType,
  });
  return getSignedUrl(client, cmd, { expiresIn });
}

export async function testR2Connection(config: R2Config): Promise<{ ok: boolean; error?: string }> {
  const testKey = `_test/${uuidv4()}.txt`;
  try {
    await uploadResumeFile(config, testKey, Buffer.from("mycpe-r2-test"), "text/plain");
    await deleteR2Object(config, testKey);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

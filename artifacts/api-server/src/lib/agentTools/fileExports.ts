import { v4 as uuidv4 } from "uuid";
import ExcelJS from "exceljs";
import { db, agentArtifactsTable } from "@workspace/db";
import { and, eq, gte, sql } from "drizzle-orm";
import type { ToolContext, ToolDefinition, ToolResult } from "./types";
import {
  getR2Config,
  uploadArtifactFile,
  getSignedArtifactUrl,
  ARTIFACT_URL_TTL_SEC,
} from "../r2Storage";
import { logger } from "../logger";

const MAX_ROWS = 50_000;
const MAX_COLS = 200;
const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_HOUR_BUSINESS = 50;
export const MAX_FILES_PER_HOUR_USER = 20;
export const ARTIFACT_TTL_DAYS = 30;
export const WINDOW_MS_EXPORT = 60 * 60 * 1000;
export const ARTIFACT_MAX_BYTES = MAX_BYTES;

const CSV_MIME = "text/csv";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function sanitizeFilename(input: string, fallback: string, ext: string): string {
  const raw = String(input ?? "").trim() || fallback;
  // strip path separators, control chars, and weird unicode; collapse whitespace
  let safe = raw
    .replace(/[\u0000-\u001f/\\:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  if (!safe) safe = fallback;
  const dot = ext.startsWith(".") ? ext : `.${ext}`;
  if (!safe.toLowerCase().endsWith(dot)) safe += dot;
  return safe;
}

// CWE-1236: prevent CSV/Excel formula injection. Some spreadsheet importers
// trim leading whitespace/control characters before evaluating the first
// character, so a value like "  =2+2" can still be interpreted as a formula.
// Match any cell whose first non-whitespace/control character is one of
// =, +, -, @, TAB, or CR and prefix it with a single quote.
const FORMULA_PREFIX_REGEX = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;
function sanitizeCellString(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "string" ? v : String(v);
  if (s.length === 0) return s;
  return FORMULA_PREFIX_REGEX.test(s) ? `'${s}` : s;
}

// CSV-quote per RFC 4180. Always quote so embedded commas/newlines/quotes are safe.
function csvEscape(s: string): string {
  return `"${s.replace(/"/g, '""')}"`;
}

type NormalizedTable = {
  headers: string[];
  rows: string[][];
};

type ColumnSpec = { key: string; label: string };

function normalizeTable(args: Record<string, unknown>): NormalizedTable | string {
  const rowsArg = args.rows;
  if (!Array.isArray(rowsArg) || rowsArg.length === 0) {
    return "rows must be a non-empty array of row objects.";
  }
  if (rowsArg.length > MAX_ROWS) {
    return `Too many rows (${rowsArg.length}). Max is ${MAX_ROWS}.`;
  }

  // Three accepted shapes for column specification, in priority order:
  //   1) `columns: [{ key, label }]` — explicit key→display-label mapping
  //   2) `headers: string[]`         — keys double as labels
  //   3) inferred from row object keys, first-seen order
  let columnSpecs: ColumnSpec[] = [];
  const columnsArg = args.columns;
  const headersArg = args.headers;

  if (Array.isArray(columnsArg) && columnsArg.length > 0) {
    for (const c of columnsArg) {
      if (!c || typeof c !== "object" || Array.isArray(c)) {
        return "Each `columns` entry must be { key, label }.";
      }
      const rec = c as Record<string, unknown>;
      const key = typeof rec.key === "string" ? rec.key.trim() : "";
      if (!key) return "Each `columns` entry needs a non-empty `key`.";
      const label = typeof rec.label === "string" && rec.label.trim() ? rec.label : key;
      columnSpecs.push({ key, label: String(label).slice(0, 200) });
      if (columnSpecs.length >= MAX_COLS) break;
    }
  } else if (Array.isArray(headersArg) && headersArg.length > 0) {
    columnSpecs = headersArg.slice(0, MAX_COLS).map((h) => {
      const s = String(h ?? "").slice(0, 200);
      return { key: s, label: s };
    });
  } else {
    const seen = new Set<string>();
    for (const r of rowsArg) {
      if (r && typeof r === "object" && !Array.isArray(r)) {
        for (const k of Object.keys(r as Record<string, unknown>)) {
          if (!seen.has(k)) {
            seen.add(k);
            columnSpecs.push({ key: k, label: k });
            if (columnSpecs.length >= MAX_COLS) break;
          }
        }
      }
      if (columnSpecs.length >= MAX_COLS) break;
    }
  }

  if (columnSpecs.length === 0) {
    return "Could not infer columns — pass `columns` / `headers` or use row objects with keys.";
  }
  if (columnSpecs.length > MAX_COLS) {
    return `Too many columns (${columnSpecs.length}). Max is ${MAX_COLS}.`;
  }

  const rows: string[][] = [];
  for (const r of rowsArg) {
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      return "Each row must be a JSON object keyed by column name.";
    }
    const rec = r as Record<string, unknown>;
    const row: string[] = columnSpecs.map((c) => sanitizeCellString(rec[c.key]));
    rows.push(row);
  }

  return {
    headers: columnSpecs.map((c) => sanitizeCellString(c.label)),
    rows,
  };
}

function buildCsvBuffer(table: NormalizedTable): Buffer {
  const lines: string[] = [];
  lines.push(table.headers.map(csvEscape).join(","));
  for (const row of table.rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  // UTF-8 BOM so Excel opens UTF-8 CSVs correctly.
  return Buffer.concat([Buffer.from("\uFEFF", "utf8"), Buffer.from(lines.join("\r\n"), "utf8")]);
}

type XlsxOptions = {
  sheetName: string;
  title?: string;
  freezeHeader?: boolean;
};

async function buildXlsxBuffer(
  table: NormalizedTable,
  opts: XlsxOptions,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MyCPE One";
  wb.created = new Date();
  const safeSheet = (opts.sheetName || "Sheet1")
    .replace(/[\\/?*\[\]:]/g, " ")
    .trim()
    .slice(0, 31) || "Sheet1";
  const ws = wb.addWorksheet(safeSheet);

  // Optional title row above the table — merged across all columns, bold.
  // We deliberately do NOT formula-escape it (it's not user-cell data) but
  // we do strip control chars to be safe.
  let headerRowIndex = 1;
  if (opts.title && opts.title.trim()) {
    const titleText = opts.title.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 200);
    ws.addRow([titleText]);
    ws.mergeCells(1, 1, 1, Math.max(1, table.headers.length));
    const tr = ws.getRow(1);
    tr.font = { bold: true, size: 14 };
    tr.alignment = { vertical: "middle" };
    headerRowIndex = 2;
  }

  ws.addRow(table.headers);
  const headerRow = ws.getRow(headerRowIndex);
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: "middle" };

  for (const row of table.rows) {
    ws.addRow(row);
  }

  if (opts.freezeHeader) {
    ws.views = [{ state: "frozen", ySplit: headerRowIndex }];
  }

  // Auto-fit-ish column widths: cap to a sane range based on header / sample content.
  const sampleCount = Math.min(table.rows.length, 200);
  table.headers.forEach((h, i) => {
    let max = h.length;
    for (let r = 0; r < sampleCount; r++) {
      const v = table.rows[r][i] ?? "";
      if (v.length > max) max = v.length;
    }
    ws.getColumn(i + 1).width = Math.min(50, Math.max(10, max + 2));
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

// ─────────────────────────────────────────────────────────────────────
// Rate limiter — in-memory sliding window per business + per user.
// Sufficient for the single-process api-server; replace with Redis or
// a DB-backed counter when we scale out.
// ─────────────────────────────────────────────────────────────────────

const WINDOW_MS = WINDOW_MS_EXPORT;
const recentByBusiness = new Map<number, number[]>();
const recentByUser = new Map<number, number[]>();

function pruneAndCheck(
  map: Map<number, number[]>,
  key: number,
  limit: number,
  now: number,
): { ok: boolean; retryAfterSec: number } {
  const arr = (map.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= limit) {
    const oldest = arr[0];
    const retry = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    map.set(key, arr);
    return { ok: false, retryAfterSec: retry };
  }
  arr.push(now);
  map.set(key, arr);
  return { ok: true, retryAfterSec: 0 };
}

export function checkAndRecordExportRate(
  businessId: number,
  userId: number,
): { ok: true } | { ok: false; reason: string; retryAfterSec: number } {
  const now = Date.now();
  const b = pruneAndCheck(recentByBusiness, businessId, MAX_FILES_PER_HOUR_BUSINESS, now);
  if (!b.ok) {
    return {
      ok: false,
      reason: `Workspace has hit the limit of ${MAX_FILES_PER_HOUR_BUSINESS} generated files per hour. Try again in ~${b.retryAfterSec}s.`,
      retryAfterSec: b.retryAfterSec,
    };
  }
  const u = pruneAndCheck(recentByUser, userId, MAX_FILES_PER_HOUR_USER, now);
  if (!u.ok) {
    // Roll back the business reservation we just took so this user's
    // overage doesn't consume the workspace quota too.
    const bArr = recentByBusiness.get(businessId);
    if (bArr) {
      bArr.pop();
      recentByBusiness.set(businessId, bArr);
    }
    return {
      ok: false,
      reason: `You've generated ${MAX_FILES_PER_HOUR_USER} files in the past hour. Try again in ~${u.retryAfterSec}s.`,
      retryAfterSec: u.retryAfterSec,
    };
  }
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────
// Shared executor
// ─────────────────────────────────────────────────────────────────────

type Kind = "csv" | "excel";

async function executeFileExport(
  kind: Kind,
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  // Belt-and-braces DB-side cap (covers multi-process deploys + restarts).
  const sinceDate = new Date(Date.now() - WINDOW_MS);
  const [{ cnt }] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(agentArtifactsTable)
    .where(
      and(
        eq(agentArtifactsTable.businessId, ctx.businessId),
        gte(agentArtifactsTable.createdAt, sinceDate),
      ),
    );
  if (cnt >= MAX_FILES_PER_HOUR_BUSINESS) {
    return {
      modelJson: {
        error: `Workspace file-generation limit reached (${MAX_FILES_PER_HOUR_BUSINESS}/hour). Try again shortly.`,
      },
    };
  }

  const rl = checkAndRecordExportRate(ctx.businessId, ctx.userId);
  if (!rl.ok) {
    return { modelJson: { error: rl.reason } };
  }

  const table = normalizeTable(args);
  if (typeof table === "string") {
    return { modelJson: { error: table } };
  }

  const ext = kind === "csv" ? "csv" : "xlsx";
  const mime = kind === "csv" ? CSV_MIME : XLSX_MIME;
  const fallback = kind === "csv" ? "export.csv" : "export.xlsx";
  const filename = sanitizeFilename(String(args.filename ?? ""), fallback, ext);
  const sheetName =
    typeof args.sheetName === "string" && args.sheetName.trim()
      ? args.sheetName.trim()
      : "Sheet1";
  const title =
    typeof args.title === "string" && args.title.trim() ? args.title.trim() : undefined;
  const freezeHeader = args.freezeHeader === true;

  let buffer: Buffer;
  try {
    buffer =
      kind === "csv"
        ? buildCsvBuffer(table)
        : await buildXlsxBuffer(table, { sheetName, title, freezeHeader });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg, kind }, "fileExports: build buffer failed");
    return { modelJson: { error: `Failed to build the file: ${msg}` } };
  }

  if (buffer.byteLength > MAX_BYTES) {
    return {
      modelJson: {
        error: `Generated file is too large (${buffer.byteLength} bytes). Max is ${MAX_BYTES}. Try fewer rows or columns.`,
      },
    };
  }

  const r2 = await getR2Config();
  if (!r2) {
    return {
      modelJson: {
        error:
          "File storage isn't configured for this platform yet. Ask your administrator to set up Cloudflare R2 in the Superadmin Console.",
      },
    };
  }

  const artifactId = uuidv4();
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const objectKey = `business/${ctx.businessId}/agent-artifacts/${ctx.threadId}/${yyyy}/${mm}/${artifactId}-${filename}`;

  try {
    await uploadArtifactFile(r2, objectKey, buffer, mime);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, objectKey }, "fileExports: R2 upload failed");
    return { modelJson: { error: `Failed to upload the file: ${msg}` } };
  }

  const expiresAt = new Date(now.getTime() + ARTIFACT_TTL_DAYS * 86_400_000);
  let dbId = artifactId;
  try {
    const [row] = await db
      .insert(agentArtifactsTable)
      .values({
        id: artifactId,
        businessId: ctx.businessId,
        threadId: ctx.threadId,
        userId: ctx.userId,
        toolName: kind === "csv" ? "generate_csv" : "generate_excel",
        objectKey,
        filename,
        mimeType: mime,
        sizeBytes: buffer.byteLength,
        expiresAt,
      })
      .returning({ id: agentArtifactsTable.id });
    dbId = row.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, objectKey }, "fileExports: DB insert failed");
    return { modelJson: { error: `Failed to record the file metadata: ${msg}` } };
  }

  // Pre-sign an immediate download URL so the user can click without an extra
  // round trip. The frontend may refresh via /agents/artifacts/:id/download.
  let downloadUrl: string;
  try {
    downloadUrl = await getSignedArtifactUrl(r2, objectKey, {
      fileName: filename,
      contentType: mime,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg }, "fileExports: initial sign failed");
    return {
      modelJson: {
        error: `Uploaded but couldn't generate a download link: ${msg}. The link can be regenerated from the chip.`,
      },
    };
  }

  const urlExpiresAt = new Date(Date.now() + ARTIFACT_URL_TTL_SEC * 1000).toISOString();

  return {
    modelJson: {
      ok: true,
      artifactId: dbId,
      filename,
      mimeType: mime,
      sizeBytes: buffer.byteLength,
      rowCount: table.rows.length,
      columnCount: table.headers.length,
    },
    uiBlock: {
      kind: "file_artifact",
      payload: {
        artifactId: dbId,
        filename,
        mimeType: mime,
        sizeBytes: buffer.byteLength,
        rowCount: table.rows.length,
        columnCount: table.headers.length,
        kind,
        downloadUrl,
        urlExpiresAt,
      },
    },
  };
}

// ─────────────────────────────────────────────────────────────────────
// Tool definitions — shared parameter schema
// ─────────────────────────────────────────────────────────────────────

const sharedParameters = {
  type: "object",
  properties: {
    filename: {
      type: "string",
      description:
        "Filename WITHOUT path. Extension is added automatically if missing. Max 80 chars.",
    },
    columns: {
      type: "array",
      description:
        "Preferred column specification: explicit ordered list of { key, label } objects. `key` matches the field in each row object; `label` is the human-friendly header text rendered in the file. Use this when row keys aren't user-facing (e.g. snake_case) or when you need a specific column order.",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          label: { type: "string" },
        },
        required: ["key", "label"],
      },
    },
    headers: {
      type: "array",
      items: { type: "string" },
      description:
        "Alternative to `columns` when keys and labels are the same. Explicit column order. If both `columns` and `headers` are omitted, headers are inferred from the first occurrence of each key across rows.",
    },
    rows: {
      type: "array",
      items: { type: "object" },
      description: `Array of row objects keyed by column name (max ${MAX_ROWS} rows, max ${MAX_COLS} columns). Values may be strings, numbers, booleans, or null.`,
    },
    sheetName: {
      type: "string",
      description: "(Excel only) Worksheet tab name. Max 31 chars.",
    },
    title: {
      type: "string",
      description:
        "(Excel only) Optional title row rendered above the header, merged across all columns, bold.",
    },
    freezeHeader: {
      type: "boolean",
      description:
        "(Excel only) When true, freezes the header row (and the title row if present) so it stays visible while scrolling.",
    },
  },
  required: ["rows"],
  additionalProperties: false,
} as const;

export const generateCsvTool: ToolDefinition = {
  name: "generate_csv",
  description:
    "Build a downloadable CSV file from tabular data and present it to the user as a download chip in chat. Use whenever the user asks to 'export', 'download', 'give me a CSV', or otherwise needs structured tabular data as a file. Values are CSV-quoted (RFC 4180) and any cell starting with =, +, -, or @ is escaped to neutralize spreadsheet formula injection. Hard caps: 50,000 rows, 200 columns, 5MB output, 50 files per workspace per hour.",
  parameters: sharedParameters as unknown as Record<string, unknown>,
  humanLabel: (args) => {
    const fn = typeof args.filename === "string" && args.filename ? args.filename : "export.csv";
    return `Generating CSV '${fn}'`;
  },
  execute: (ctx, args) => executeFileExport("csv", ctx, args),
};

export const generateExcelTool: ToolDefinition = {
  name: "generate_excel",
  description:
    "Build a downloadable Excel (.xlsx) workbook from tabular data and present it to the user as a download chip in chat. Use whenever the user asks to 'export to Excel', 'download as xlsx', or wants a formatted spreadsheet with headers. Header row is bold; columns are auto-sized; any cell starting with =, +, -, or @ is escaped to neutralize spreadsheet formula injection. Hard caps: 50,000 rows, 200 columns, 5MB output, 50 files per workspace per hour.",
  parameters: sharedParameters as unknown as Record<string, unknown>,
  humanLabel: (args) => {
    const fn = typeof args.filename === "string" && args.filename ? args.filename : "export.xlsx";
    return `Generating Excel '${fn}'`;
  },
  execute: (ctx, args) => executeFileExport("excel", ctx, args),
};

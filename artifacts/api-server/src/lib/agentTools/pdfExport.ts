import { v4 as uuidv4 } from "uuid";
import PDFDocument from "pdfkit";
import { db, agentArtifactsTable, businessesTable } from "@workspace/db";
import { and, eq, gte, sql } from "drizzle-orm";
import type { ToolContext, ToolDefinition, ToolResult } from "./types";
import {
  getR2Config,
  uploadArtifactFile,
  getSignedArtifactUrl,
  ARTIFACT_URL_TTL_SEC,
} from "../r2Storage";
import { logger } from "../logger";
import {
  ARTIFACT_MAX_BYTES,
  ARTIFACT_TTL_DAYS,
  MAX_FILES_PER_HOUR_BUSINESS,
  WINDOW_MS_EXPORT,
  checkAndRecordExportRate,
  sanitizeFilename,
} from "./fileExports";

const PDF_MIME = "application/pdf";

const MAX_TABLE_ROWS = 50_000;
const MAX_TABLE_COLS = 20;
const MAX_DOC_SECTIONS = 200;
const MAX_TEXT_LEN = 50_000;
const MAX_CELL_LEN = 2_000;
const MAX_PAGES = 200;

// Strip ASCII control chars (except tab/newline) and zero-width / BiDi
// chars that could break the PDF layout or smuggle invisible content.
function stripControl(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, "")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, "");
}

function clean(v: unknown, max: number): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "string" ? v : String(v);
  return stripControl(s).slice(0, max);
}

type TableColumn = { key: string; label: string };
type TableInput = {
  mode: "table";
  title: string;
  subtitle?: string;
  columns: TableColumn[];
  rows: string[][];
  footer?: string;
};
type DocSection = { heading?: string; body: string };
type DocumentInput = {
  mode: "document";
  title: string;
  sections: DocSection[];
};
type Branding = { businessName: string; logoUrl?: string };

function detectMode(args: Record<string, unknown>): "table" | "document" | null {
  const hasSections = Array.isArray(args.sections) && args.sections.length > 0;
  const hasRows = Array.isArray(args.rows) && args.rows.length > 0;
  if (hasSections && hasRows) return null;
  if (hasSections) return "document";
  if (hasRows) return "table";
  return null;
}

function normalizeTable(args: Record<string, unknown>): TableInput | string {
  const rowsArg = args.rows;
  if (!Array.isArray(rowsArg) || rowsArg.length === 0) {
    return "rows must be a non-empty array of row objects.";
  }
  if (rowsArg.length > MAX_TABLE_ROWS) {
    return `Too many rows (${rowsArg.length}). Max is ${MAX_TABLE_ROWS}.`;
  }

  let columns: TableColumn[] = [];
  const colsArg = args.columns;
  const headersArg = args.headers;
  if (Array.isArray(colsArg) && colsArg.length > 0) {
    for (const c of colsArg) {
      if (!c || typeof c !== "object" || Array.isArray(c)) {
        return "Each `columns` entry must be { key, label }.";
      }
      const rec = c as Record<string, unknown>;
      const key = typeof rec.key === "string" ? rec.key.trim() : "";
      if (!key) return "Each `columns` entry needs a non-empty `key`.";
      const label =
        typeof rec.label === "string" && rec.label.trim() ? rec.label : key;
      columns.push({ key, label: clean(label, 200) });
      if (columns.length >= MAX_TABLE_COLS) break;
    }
  } else if (Array.isArray(headersArg) && headersArg.length > 0) {
    columns = headersArg.slice(0, MAX_TABLE_COLS).map((h) => {
      const s = clean(h, 200);
      return { key: s, label: s };
    });
  } else {
    const seen = new Set<string>();
    for (const r of rowsArg) {
      if (r && typeof r === "object" && !Array.isArray(r)) {
        for (const k of Object.keys(r as Record<string, unknown>)) {
          if (!seen.has(k)) {
            seen.add(k);
            columns.push({ key: k, label: k });
            if (columns.length >= MAX_TABLE_COLS) break;
          }
        }
      }
      if (columns.length >= MAX_TABLE_COLS) break;
    }
  }
  if (columns.length === 0) {
    return "Could not infer columns — pass `columns` / `headers` or use row objects with keys.";
  }

  const rows: string[][] = [];
  for (const r of rowsArg) {
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      return "Each row must be a JSON object keyed by column name.";
    }
    const rec = r as Record<string, unknown>;
    rows.push(columns.map((c) => clean(rec[c.key], MAX_CELL_LEN)));
  }

  return {
    mode: "table",
    title: clean(args.title, 200) || "Report",
    subtitle: clean(args.subtitle, 300) || undefined,
    columns,
    rows,
    footer: clean(args.footer, 300) || undefined,
  };
}

function normalizeDocument(args: Record<string, unknown>): DocumentInput | string {
  const sectionsArg = args.sections;
  if (!Array.isArray(sectionsArg) || sectionsArg.length === 0) {
    return "sections must be a non-empty array of { heading?, body } objects.";
  }
  if (sectionsArg.length > MAX_DOC_SECTIONS) {
    return `Too many sections (${sectionsArg.length}). Max is ${MAX_DOC_SECTIONS}.`;
  }
  const sections: DocSection[] = [];
  for (const s of sectionsArg) {
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      return "Each section must be a JSON object with at least a `body`.";
    }
    const rec = s as Record<string, unknown>;
    const heading = clean(rec.heading, 200);
    const body = clean(rec.body, MAX_TEXT_LEN);
    if (!body) return "Each section needs a non-empty `body`.";
    sections.push({ heading: heading || undefined, body });
  }
  return {
    mode: "document",
    title: clean(args.title, 200) || "Document",
    sections,
  };
}

function normalizeBranding(args: Record<string, unknown>): Branding | null | string {
  const raw = args.branding;
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return "branding must be { businessName, logoUrl? }.";
  }
  const rec = raw as Record<string, unknown>;
  const businessName = clean(rec.businessName, 120);
  if (!businessName) return "branding.businessName is required when branding is provided.";
  // logoUrl is intentionally ignored for v1 — no remote fetch surface yet.
  // We still accept it for forward-compat but do not render it.
  return { businessName };
}

async function resolveBranding(
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<Branding | null> {
  const provided = normalizeBranding(args);
  if (typeof provided === "string") return null; // validation handled separately
  if (provided) return provided;
  try {
    const [biz] = await db
      .select({ name: businessesTable.name })
      .from(businessesTable)
      .where(eq(businessesTable.id, ctx.businessId))
      .limit(1);
    if (biz?.name) return { businessName: clean(biz.name, 120) };
  } catch (err) {
    logger.warn({ err: String(err) }, "pdfExport: failed to resolve business name");
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────
// PDF rendering
// ─────────────────────────────────────────────────────────────────────

type RenderOpts = {
  branding: Branding | null;
};

function renderHeaderFooter(
  doc: PDFKit.PDFDocument,
  branding: Branding | null,
  footerText: string | undefined,
) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const { width, height, margins } = doc.page;
    // Header
    if (branding) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#666666")
        .text(branding.businessName, margins.left, 20, {
          width: width - margins.left - margins.right,
          align: "left",
          lineBreak: false,
        });
    }
    // Footer: page number + optional footer text
    const footerY = height - 30;
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#666666");
    if (footerText) {
      doc.text(footerText, margins.left, footerY, {
        width: width - margins.left - margins.right - 80,
        align: "left",
        lineBreak: false,
      });
    }
    doc.text(
      `Page ${i + 1} of ${range.count}`,
      width - margins.right - 80,
      footerY,
      { width: 80, align: "right", lineBreak: false },
    );
    doc.fillColor("#000000");
  }
}

function computeColumnWidths(
  columns: TableColumn[],
  rows: string[][],
  available: number,
): number[] {
  // Weight each column by max content length (header + sample of rows).
  const sample = Math.min(rows.length, 200);
  const weights = columns.map((c, i) => {
    let max = c.label.length;
    for (let r = 0; r < sample; r++) {
      const v = rows[r][i] ?? "";
      const len = Math.min(v.length, 60); // cap weight so one huge cell doesn't starve others
      if (len > max) max = len;
    }
    return Math.max(4, max);
  });
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const min = 40;
  // Initial proportional allocation.
  let widths = weights.map((w) => Math.max(min, (available * w) / total));
  // Renormalize to fit exactly.
  const sum = widths.reduce((s, w) => s + w, 0);
  if (sum !== available) {
    const scale = available / sum;
    widths = widths.map((w) => w * scale);
  }
  return widths;
}

function attachPageLimit(doc: PDFKit.PDFDocument): void {
  // pdfkit emits `pageAdded` synchronously when a new page is started
  // (either explicitly via addPage() or implicitly by text overflow). We
  // turn the (200+1)th page into a hard error that propagates through
  // the document's error channel — this is the only point that catches
  // BOTH explicit and implicit page breaks during rendering.
  let pages = 0;
  doc.on("pageAdded", () => {
    pages += 1;
    if (pages > MAX_PAGES) {
      doc.emit(
        "error",
        new Error(
          `PDF exceeded max pages (${MAX_PAGES}). Reduce the number of rows or shorten the document.`,
        ),
      );
    }
  });
}

function buildTablePdf(input: TableInput, opts: RenderOpts): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: 54, bottom: 54, left: 48, right: 48 },
      bufferPages: true,
      autoFirstPage: true,
      info: { Title: input.title.slice(0, 120), Creator: "MyCPE One" },
    });
    const chunks: Buffer[] = [];
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => settle(() => resolve(Buffer.concat(chunks))));
    doc.on("error", (err) => settle(() => reject(err)));
    attachPageLimit(doc);

    const { width, margins } = doc.page;
    const usableWidth = width - margins.left - margins.right;

    // Title block
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#111111")
      .text(input.title, margins.left, margins.top, {
        width: usableWidth,
        align: "left",
      });
    if (input.subtitle) {
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#555555")
        .moveDown(0.2)
        .text(input.subtitle, { width: usableWidth, align: "left" });
    }
    doc.moveDown(0.6);
    doc.fillColor("#000000");

    const columns = input.columns;
    const widths = computeColumnWidths(columns, input.rows, usableWidth);
    const cellPadY = 5;
    const cellPadX = 6;
    const headerFont = "Helvetica-Bold";
    const bodyFont = "Helvetica";
    const fontSize = 9;

    const measureRowHeight = (cells: string[], font: string): number => {
      doc.font(font).fontSize(fontSize);
      let max = 0;
      for (let i = 0; i < cells.length; i++) {
        const w = Math.max(10, widths[i] - cellPadX * 2);
        const h = doc.heightOfString(cells[i] ?? "", { width: w });
        if (h > max) max = h;
      }
      return max + cellPadY * 2;
    };

    const drawRow = (cells: string[], font: string, y: number, isHeader: boolean): number => {
      const h = measureRowHeight(cells, font);
      // Background for header row
      if (isHeader) {
        doc
          .save()
          .rect(margins.left, y, usableWidth, h)
          .fill("#f2f4f7")
          .restore();
      }
      // Borders + text
      doc.font(font).fontSize(fontSize).fillColor("#111111");
      let x = margins.left;
      for (let i = 0; i < cells.length; i++) {
        doc
          .save()
          .lineWidth(0.5)
          .strokeColor("#d0d5dd")
          .rect(x, y, widths[i], h)
          .stroke()
          .restore();
        doc.text(cells[i] ?? "", x + cellPadX, y + cellPadY, {
          width: Math.max(10, widths[i] - cellPadX * 2),
          align: "left",
        });
        x += widths[i];
      }
      return h;
    };

    let cursorY = doc.y;
    const labelRow = columns.map((c) => c.label);

    // Page-break helper that re-draws the header on each new page. The
    // hard page cap is enforced centrally by attachPageLimit() — both
    // explicit addPage() calls here AND any implicit page break triggered
    // by long text in drawRow() will fire `pageAdded` and reject the
    // promise once MAX_PAGES is exceeded.
    const ensureSpace = (needed: number) => {
      const limit = doc.page.height - doc.page.margins.bottom - 30; // leave room for footer
      if (cursorY + needed > limit) {
        doc.addPage();
        cursorY = doc.page.margins.top;
        const headerH = drawRow(labelRow, headerFont, cursorY, true);
        cursorY += headerH;
      }
    };

    // Initial header row
    const initialHeaderH = drawRow(labelRow, headerFont, cursorY, true);
    cursorY += initialHeaderH;

    for (const row of input.rows) {
      const h = measureRowHeight(row, bodyFont);
      ensureSpace(h);
      const drawn = drawRow(row, bodyFont, cursorY, false);
      cursorY += drawn;
    }

    renderHeaderFooter(doc, opts.branding, input.footer);
    doc.end();
  });
}

function buildDocumentPdf(input: DocumentInput, opts: RenderOpts): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: 54, bottom: 54, left: 64, right: 64 },
      bufferPages: true,
      autoFirstPage: true,
      info: { Title: input.title.slice(0, 120), Creator: "MyCPE One" },
    });
    const chunks: Buffer[] = [];
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => settle(() => resolve(Buffer.concat(chunks))));
    doc.on("error", (err) => settle(() => reject(err)));
    attachPageLimit(doc);

    const { width, margins } = doc.page;
    const usableWidth = width - margins.left - margins.right;

    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor("#111111")
      .text(input.title, margins.left, margins.top, {
        width: usableWidth,
        align: "left",
      });
    doc.moveDown(0.8);

    // Hard page cap is enforced centrally by attachPageLimit() — it catches
    // both explicit addPage() and implicit page breaks triggered by long
    // body text, in either mode.
    for (const section of input.sections) {
      if (section.heading) {
        // Keep heading with at least one line of body.
        if (doc.y > doc.page.height - doc.page.margins.bottom - 60) {
          doc.addPage();
        }
        doc
          .font("Helvetica-Bold")
          .fontSize(13)
          .fillColor("#111111")
          .text(section.heading, { width: usableWidth, align: "left" });
        doc.moveDown(0.3);
      }
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#222222")
        .text(section.body, {
          width: usableWidth,
          align: "left",
          lineGap: 2,
        });
      doc.moveDown(0.8);
    }

    renderHeaderFooter(doc, opts.branding, undefined);
    doc.end();
  });
}

// ─────────────────────────────────────────────────────────────────────
// Tool definition
// ─────────────────────────────────────────────────────────────────────

const parameters = {
  type: "object",
  properties: {
    filename: {
      type: "string",
      description:
        "Filename WITHOUT path. `.pdf` is added automatically if missing. Max 80 chars.",
    },
    title: {
      type: "string",
      description: "Document title rendered prominently at the top of page 1.",
    },
    subtitle: {
      type: "string",
      description: "(Table mode only) Optional subtitle rendered under the title.",
    },
    columns: {
      type: "array",
      description:
        "(Table mode) Explicit ordered list of { key, label } objects. `key` matches the field in each row object.",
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
        "(Table mode) Alternative to `columns` when keys and labels are the same.",
    },
    rows: {
      type: "array",
      items: { type: "object" },
      description: `(Table mode) Array of row objects keyed by column name (max ${MAX_TABLE_ROWS} rows, max ${MAX_TABLE_COLS} columns). Triggers table mode.`,
    },
    footer: {
      type: "string",
      description: "(Table mode) Optional left-aligned footer line on every page.",
    },
    sections: {
      type: "array",
      description: `(Document mode) Array of { heading?, body } sections (max ${MAX_DOC_SECTIONS}). Triggers document mode. Body is plain text — newlines preserved, no Markdown / HTML rendering.`,
      items: {
        type: "object",
        properties: {
          heading: { type: "string" },
          body: { type: "string" },
        },
        required: ["body"],
      },
    },
    branding: {
      type: "object",
      description:
        "Optional header branding. If omitted, the caller's business name is auto-injected.",
      properties: {
        businessName: { type: "string" },
        logoUrl: {
          type: "string",
          description: "Reserved for future use — not rendered in v1.",
        },
      },
      required: ["businessName"],
    },
  },
  required: ["title"],
  additionalProperties: false,
} as const;

async function execute(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolResult> {
  // Belt-and-braces DB-side cap shared with CSV/Excel.
  const sinceDate = new Date(Date.now() - WINDOW_MS_EXPORT);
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

  const mode = detectMode(args);
  if (!mode) {
    return {
      modelJson: {
        error:
          "Pass either `rows` (table mode) or `sections` (document mode), but not both.",
      },
    };
  }

  // Validate branding shape up-front (resolveBranding swallows non-string returns)
  const brandingCheck = normalizeBranding(args);
  if (typeof brandingCheck === "string") {
    return { modelJson: { error: brandingCheck } };
  }
  const branding = await resolveBranding(args, ctx);

  let buffer: Buffer;
  let pageCount = 0;
  let summary: { rowCount?: number; columnCount?: number; sectionCount?: number };
  try {
    if (mode === "table") {
      const tbl = normalizeTable(args);
      if (typeof tbl === "string") return { modelJson: { error: tbl } };
      buffer = await buildTablePdf(tbl, { branding });
      summary = { rowCount: tbl.rows.length, columnCount: tbl.columns.length };
    } else {
      const docInput = normalizeDocument(args);
      if (typeof docInput === "string") return { modelJson: { error: docInput } };
      buffer = await buildDocumentPdf(docInput, { branding });
      summary = { sectionCount: docInput.sections.length };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg, mode }, "pdfExport: build failed");
    return { modelJson: { error: `Failed to build the PDF: ${msg}` } };
  }

  if (buffer.byteLength > ARTIFACT_MAX_BYTES) {
    return {
      modelJson: {
        error: `Generated PDF is too large (${buffer.byteLength} bytes). Max is ${ARTIFACT_MAX_BYTES}. Try fewer rows or shorter sections.`,
      },
    };
  }
  // Rough page count from /Count tag — best-effort, used only for the
  // modelJson summary; not a hard cap (MAX_PAGES is enforced during render).
  try {
    const m = buffer.toString("latin1").match(/\/Type\s*\/Pages[\s\S]*?\/Count\s+(\d+)/);
    pageCount = m ? Number(m[1]) : 0;
  } catch {
    pageCount = 0;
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

  const filename = sanitizeFilename(
    String(args.filename ?? ""),
    mode === "table" ? "report.pdf" : "document.pdf",
    "pdf",
  );
  const artifactId = uuidv4();
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const objectKey = `business/${ctx.businessId}/agent-artifacts/${ctx.threadId}/${yyyy}/${mm}/${artifactId}-${filename}`;

  try {
    await uploadArtifactFile(r2, objectKey, buffer, PDF_MIME);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, objectKey }, "pdfExport: R2 upload failed");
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
        toolName: "generate_pdf",
        objectKey,
        filename,
        mimeType: PDF_MIME,
        sizeBytes: buffer.byteLength,
        expiresAt,
      })
      .returning({ id: agentArtifactsTable.id });
    dbId = row.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, objectKey }, "pdfExport: DB insert failed");
    return { modelJson: { error: `Failed to record the file metadata: ${msg}` } };
  }

  let downloadUrl: string;
  try {
    downloadUrl = await getSignedArtifactUrl(r2, objectKey, {
      fileName: filename,
      contentType: PDF_MIME,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg }, "pdfExport: initial sign failed");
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
      mimeType: PDF_MIME,
      sizeBytes: buffer.byteLength,
      pageCount: pageCount || undefined,
      mode,
      ...summary,
    },
    uiBlock: {
      kind: "file_artifact",
      payload: {
        artifactId: dbId,
        filename,
        mimeType: PDF_MIME,
        sizeBytes: buffer.byteLength,
        rowCount: summary.rowCount,
        columnCount: summary.columnCount,
        kind: "pdf",
        downloadUrl,
        urlExpiresAt,
      },
    },
  };
}

export const generatePdfTool: ToolDefinition = {
  name: "generate_pdf",
  description:
    "Build a downloadable PDF artifact and present it to the user as a download chip in chat. Two modes selected by input shape: TABLE MODE (pass `columns`+`rows` plus a `title`) renders a polished tabular report with column borders, repeated header on page breaks, and page numbers in the footer — use for 'export to PDF', 'download my open jobs as a PDF', 'print-ready report'. DOCUMENT MODE (pass `sections:[{heading?,body}]` plus `title`) renders a clean text document with section headings — use for welcome letters, summaries, briefs, written deliverables. Optional `branding:{businessName,logoUrl?}` header; if omitted the caller's business name is auto-injected. Plain text only — no Markdown / HTML / script execution. Hard caps: 50,000 table rows, 200 sections, 200 pages, 5MB output, 50 files per workspace per hour.",
  parameters: parameters as unknown as Record<string, unknown>,
  humanLabel: (args) => {
    const fn =
      typeof args.filename === "string" && args.filename ? args.filename : "document.pdf";
    return `Generating PDF '${fn}'`;
  },
  execute,
};

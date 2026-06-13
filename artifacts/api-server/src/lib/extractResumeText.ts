import { createRequire } from "module";
import { pathToFileURL } from "url";
import { type AiProvider, getActiveCredential, runProviderVision } from "./aiClient";
import { logger } from "./logger";

const SCANNED_NO_KEY_ERROR =
  "Scanned resume — configure an AI key (OpenAI, Anthropic, or Gemini) to process image-based files";

/**
 * Render the first page of a PDF to a PNG buffer using pdfjs-dist + @napi-rs/canvas.
 *
 * pdfjs-dist v5 render API:
 *   - page.render({ canvas, viewport }) — `canvas` is the required parameter (not canvasContext).
 *   - canvasFactory is NOT a getDocument() parameter in v5; it is only a read-only getter.
 *   - workerSrc must be set to the real worker file URL (empty string fails in v5).
 *   - We cast @napi-rs/canvas's Canvas as HTMLCanvasElement (compatible interface).
 *   - pdfjs-dist is externalized from the esbuild bundle so require.resolve() works.
 *
 * Returns null on failure (malformed PDF, rendering error, etc.).
 */
async function pdfPageToPng(pdfBuffer: Buffer): Promise<Buffer | null> {
  try {
    const [pdfjs, { createCanvas }] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("@napi-rs/canvas"),
    ]);

    const _require = createRequire(import.meta.url);
    const workerPath = _require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(pdfBuffer),
      verbosity: 0,
    });
    const doc = await loadingTask.promise;

    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1.5 });

    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));

    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
    }).promise;

    page.cleanup();
    await doc.destroy();

    const pngBuf = await canvas.encode("png");
    return pngBuf;
  } catch (err) {
    logger.warn({ err: String(err) }, "pdfjs-dist page rasterization failed");
    return null;
  }
}

/**
 * Use an AI vision model to extract text from an image or PDF buffer.
 *
 * Gemini accepts raw PDF bytes (application/pdf).
 * OpenAI/Anthropic require an image; scanned PDFs are rasterized to PNG via pdfjs-dist + @napi-rs/canvas.
 */
async function ocrWithVision(
  buffer: Buffer,
  mimeType: string,
  businessId: number,
): Promise<string> {
  const cred = await getActiveCredential(businessId);
  if (!cred) throw new Error(SCANNED_NO_KEY_ERROR);

  const provider = cred.provider as AiProvider;

  if (mimeType === "application/pdf") {
    if (provider === "gemini") {
      return runProviderVision(cred, buffer, "application/pdf");
    }

    const imgBuf = await pdfPageToPng(buffer);
    if (!imgBuf) {
      throw new Error(
        "Scanned PDF — could not rasterize this PDF for vision processing. " +
          "Switch to the Gemini AI provider (which accepts raw PDF) or convert the PDF to JPG/PNG first.",
      );
    }
    return runProviderVision(cred, imgBuf, "image/png");
  }

  return runProviderVision(cred, buffer, mimeType);
}

export type ExtractResult =
  | { ok: true; text: string; usedVision: boolean }
  | { ok: false; error: string };

/**
 * Extract plain text from an uploaded resume file.
 *
 * Supported formats: PDF, DOCX, TXT, JPG, JPEG, PNG.
 *
 * - TXT:  direct buffer decode
 * - DOCX: mammoth text extraction
 * - PDF:  pdf-parse v2 PDFParse for digital PDFs; if < 50 chars, falls back to AI vision
 *         (Gemini accepts raw PDF; OpenAI/Anthropic get a pdfjs-dist-rendered PNG)
 * - Images: AI vision directly
 */
export async function extractResumeText(
  buffer: Buffer,
  originalName: string,
  businessId: number,
): Promise<ExtractResult> {
  const ext = originalName.toLowerCase().split(".").pop() ?? "";

  try {
    if (ext === "txt") {
      return { ok: true, text: buffer.toString("utf8"), usedVision: false };
    }

    if (ext === "docx") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      return { ok: true, text: result.value, usedVision: false };
    }

    if (ext === "pdf") {
      let text = "";
      try {
        const { PDFParse } = await import("pdf-parse");
        const parser = new PDFParse({ data: buffer });
        const result = await parser.getText();
        text = result.text?.trim() ?? "";
      } catch (err) {
        logger.warn(
          { err: String(err), file: originalName },
          "pdf-parse failed; treating as image-based",
        );
      }

      if (text.length >= 50) {
        return { ok: true, text, usedVision: false };
      }

      logger.info({ file: originalName }, "PDF appears image-based; falling back to AI vision");
      const visionText = await ocrWithVision(buffer, "application/pdf", businessId);
      return { ok: true, text: visionText, usedVision: true };
    }

    if (ext === "jpg" || ext === "jpeg") {
      const text = await ocrWithVision(buffer, "image/jpeg", businessId);
      return { ok: true, text, usedVision: true };
    }

    if (ext === "png") {
      const text = await ocrWithVision(buffer, "image/png", businessId);
      return { ok: true, text, usedVision: true };
    }

    return { ok: false, error: `Unsupported file type: .${ext}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ err: msg, file: originalName }, "extractResumeText failed");
    return { ok: false, error: msg };
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function fromCodePointSafe(cp: number): string {
  if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return "";
  try {
    return String.fromCodePoint(cp);
  } catch {
    return "";
  }
}

/**
 * Decode the common HTML entities found in Outlook/Teams message bodies so they
 * render as plain text instead of literal `&nbsp;` / `&amp;` etc. Handles named
 * entities plus numeric decimal (`&#160;`) and hex (`&#xA0;`) references.
 */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) =>
      fromCodePointSafe(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_m, dec) => fromCodePointSafe(parseInt(dec, 10)))
    .replace(/&(nbsp|amp|lt|gt|quot|apos);/g, (m, name) =>
      NAMED_ENTITIES[name] ?? m,
    );
}

/**
 * Convert a plain-text message body into safe HTML for Microsoft Graph
 * (Teams chat/channel messages are posted with `contentType: "html"`). Without
 * this, `\n` line breaks collapse and the whole message renders on one line.
 * HTML special characters are escaped first to avoid breaking markup or
 * injection, then line breaks become `<br>` and paragraph breaks are preserved.
 */
export function plainTextToHtml(input: string | undefined | null): string {
  if (!input) return "";
  const escaped = input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  // Normalize CRLF/CR to LF, then turn each newline into a <br>.
  return escaped.replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
}

/**
 * Build a clean plain-text snippet from a message body: strip HTML tags, decode
 * HTML entities, collapse whitespace, trim, and truncate to `max` chars.
 */
export function snippetOf(
  text: string | undefined | null,
  max = 800,
): string {
  if (!text) return "";
  const stripped = text.replace(/<[^>]+>/g, " ");
  const decoded = decodeHtmlEntities(stripped);
  const t = decoded.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max) : t;
}

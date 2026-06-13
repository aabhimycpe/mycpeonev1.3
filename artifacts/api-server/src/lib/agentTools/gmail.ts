import type { ToolDefinition, ToolContext, ToolResult } from "./types";
import {
  gmailRequest,
  getGmailIntegration,
} from "../googleWorkspace";
import { db, activityTable, type UserIntegration } from "@workspace/db";

async function requireUserGmail(
  ctx: ToolContext,
): Promise<UserIntegration | { error: string }> {
  const row = await getGmailIntegration(ctx.userId, ctx.businessId, "user");
  if (!row) {
    return {
      error:
        "Gmail not connected for this user. Connect your account on the Integrations page first.",
    };
  }
  return row;
}

async function logActivity(
  ctx: ToolContext,
  type: string,
  message: string,
): Promise<void> {
  try {
    await db.insert(activityTable).values({
      businessId: ctx.businessId,
      type,
      actor: "AI agent",
      message,
    });
  } catch {
    // best-effort audit log
  }
}

// ─── Gmail message types ───────────────────────────────────────────────────

type GmailMessageHeader = { name: string; value: string };

type GmailMessagePartBody = { data?: string; size?: number };

type GmailMessagePart = {
  partId?: string;
  mimeType?: string;
  headers?: GmailMessageHeader[];
  body?: GmailMessagePartBody;
  parts?: GmailMessagePart[];
};

type GmailMessage = {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailMessagePart;
  internalDate?: string;
};

type GmailListResponse = {
  messages?: Array<{ id: string; threadId: string }>;
  nextPageToken?: string;
  resultSizeEstimate?: number;
};

type EmailUiItem = {
  id: string;
  subject: string;
  fromName: string;
  fromAddress: string;
  to: Array<{ name: string; address: string }>;
  receivedAt: string | null;
  bodyText: string;
  snippet: string;
};

function decodeBase64Url(s: string): string {
  try {
    const padded = s.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(padded, "base64").toString("utf-8");
  } catch {
    return "";
  }
}

function extractPartText(part: GmailMessagePart): string {
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts) {
    for (const child of part.parts) {
      const t = extractPartText(child);
      if (t) return t;
    }
  }
  return "";
}

function getHeader(headers: GmailMessageHeader[] | undefined, name: string): string {
  return headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function parseEmailAddress(raw: string): { name: string; address: string } {
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] ?? "").replace(/^"(.+)"$/, "$1").trim(),
      address: (match[2] ?? "").trim(),
    };
  }
  return { name: "", address: raw.trim() };
}

function buildEmailUiItem(msg: GmailMessage): EmailUiItem {
  const headers = msg.payload?.headers ?? [];
  const subject = getHeader(headers, "Subject") || "(no subject)";
  const from = parseEmailAddress(getHeader(headers, "From"));
  const toRaw = getHeader(headers, "To");
  const to = toRaw
    ? toRaw.split(",").map((s) => parseEmailAddress(s.trim())).filter((t) => t.address)
    : [];
  const date = getHeader(headers, "Date");
  let receivedAt: string | null = null;
  if (msg.internalDate) {
    receivedAt = new Date(Number(msg.internalDate)).toISOString();
  } else if (date) {
    const d = new Date(date);
    receivedAt = isNaN(d.getTime()) ? null : d.toISOString();
  }
  const bodyText = msg.payload ? extractPartText(msg.payload) : msg.snippet ?? "";
  return {
    id: msg.id,
    subject,
    fromName: from.name,
    fromAddress: from.address,
    to,
    receivedAt,
    bodyText: bodyText.slice(0, 1000),
    snippet: msg.snippet ?? "",
  };
}

function summarizeForModel(items: EmailUiItem[]) {
  return items.map((it) => ({
    id: it.id,
    subject: it.subject,
    from: it.fromAddress,
    fromName: it.fromName,
    receivedAt: it.receivedAt,
    bodyExcerpt: it.bodyText.slice(0, 600),
  }));
}

async function fetchFullMessage(
  integration: UserIntegration,
  id: string,
  signal?: AbortSignal,
): Promise<GmailMessage> {
  return gmailRequest<GmailMessage>(
    integration,
    `/users/me/messages/${encodeURIComponent(id)}`,
    { query: { format: "full" }, signal },
  );
}

// ─── Tool: read_gmail_emails ───────────────────────────────────────────────

export const readGmailEmailsTool: ToolDefinition = {
  name: "read_gmail_emails",
  description:
    "Read the most recent emails from the connected user's Gmail inbox. Returns subject, sender, snippet, and received time. Read-only.",
  parameters: {
    type: "object",
    properties: {
      top: {
        type: "number",
        description: "How many emails to fetch (max 25, default 10).",
      },
      label: {
        type: ["string", "null"],
        description:
          "Optional Gmail label to read from (e.g. 'INBOX', 'SENT', 'SPAM'). Defaults to INBOX.",
      },
    },
    additionalProperties: false,
  },
  humanLabel: () => "Reading recent Gmail emails",
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserGmail(ctx);
    if ("error" in integ) return { modelJson: integ };
    const top = Math.min(25, Math.max(1, Number(args.top ?? 10)));
    const label = typeof args.label === "string" ? args.label.toUpperCase() : "INBOX";
    try {
      const list = await gmailRequest<GmailListResponse>(
        integ,
        "/users/me/messages",
        { query: { maxResults: top, labelIds: label }, signal: ctx.signal },
      );
      const messageIds = list.messages ?? [];
      const messages = await Promise.all(
        messageIds.map((m) => fetchFullMessage(integ, m.id, ctx.signal)),
      );
      const items = messages.map(buildEmailUiItem);
      return {
        modelJson: {
          label,
          count: items.length,
          emails: summarizeForModel(items),
          note: "Full email bodies are shown to the user in a UI card. Do NOT paste the full body into your reply — refer to the card instead.",
        },
        uiBlock: {
          kind: "emails",
          payload: { folder: label, items },
        },
      };
    } catch (err) {
      return { modelJson: { error: err instanceof Error ? err.message : String(err) } };
    }
  },
};

// ─── Tool: send_gmail_email ────────────────────────────────────────────────

function buildRawEmail(args: {
  from: string;
  to: string[];
  cc?: string[] | null;
  subject: string;
  body: string;
  isHtml: boolean;
}): string {
  const mimeType = args.isHtml ? "text/html" : "text/plain";
  const toHeader = args.to.join(", ");
  const ccHeader = args.cc && args.cc.length > 0 ? `Cc: ${args.cc.join(", ")}\r\n` : "";
  const raw =
    `From: ${args.from}\r\n` +
    `To: ${toHeader}\r\n` +
    `${ccHeader}` +
    `Subject: ${args.subject}\r\n` +
    `MIME-Version: 1.0\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n` +
    `\r\n` +
    args.body;
  return Buffer.from(raw).toString("base64url");
}

export const sendGmailEmailTool: ToolDefinition = {
  name: "send_gmail_email",
  description:
    "Send an email from the connected user's Gmail account. Use this AFTER the user has reviewed and approved the draft. Always pass the full final subject and body.",
  parameters: {
    type: "object",
    properties: {
      to: {
        type: "array",
        items: { type: "string" },
        description: "Recipient email addresses.",
      },
      subject: { type: "string" },
      body: { type: "string", description: "Plain text or HTML body." },
      isHtml: { type: ["boolean", "null"] },
      cc: { type: ["array", "null"], items: { type: "string" } },
    },
    required: ["to", "subject", "body"],
    additionalProperties: false,
  },
  humanLabel: (args) =>
    `Sending Gmail to ${(Array.isArray(args.to) ? (args.to as string[]).join(", ") : "")}`,
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserGmail(ctx);
    if ("error" in integ) return { modelJson: integ };
    const to = (args.to as string[] | undefined) ?? [];
    const subject = String(args.subject ?? "");
    const body = String(args.body ?? "");
    const isHtml = Boolean(args.isHtml);
    const cc = (args.cc as string[] | null | undefined) ?? null;
    if (to.length === 0 || !subject || !body) {
      return { modelJson: { error: "to, subject and body are required." } };
    }
    try {
      // Gmail ignores the From: header for the authenticated user — omit it.
      const raw = buildRawEmail({ from: "", to, cc, subject, body, isHtml });
      await gmailRequest(integ, "/users/me/messages/send", {
        method: "POST",
        body: { raw },
        signal: ctx.signal,
      });
      await logActivity(ctx, "email_sent", `Sent Gmail "${subject}" to ${to.join(", ")}`);
      return { modelJson: { sent: true, to, subject, channel: "gmail" } };
    } catch (err) {
      return { modelJson: { error: err instanceof Error ? err.message : String(err) } };
    }
  },
};

// ─── Tool: search_gmail_by_contact ────────────────────────────────────────

export const searchGmailByContactTool: ToolDefinition = {
  name: "search_gmail_by_contact",
  description:
    "Search the connected user's Gmail for emails sent to or received from a specific contact (by email address or name). Read-only.",
  parameters: {
    type: "object",
    properties: {
      contact: {
        type: "string",
        description: "Email address or display name to search for.",
      },
      top: { type: "number", description: "Max results, default 10, max 25." },
    },
    required: ["contact"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Searching Gmail for "${args.contact}"`,
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserGmail(ctx);
    if ("error" in integ) return { modelJson: integ };
    const contact = String(args.contact ?? "").trim();
    const top = Math.min(25, Math.max(1, Number(args.top ?? 10)));
    if (!contact) return { modelJson: { error: "contact is required." } };
    try {
      // Gmail search query: from:X OR to:X
      const isEmail = contact.includes("@");
      const q = isEmail
        ? `from:${contact} OR to:${contact}`
        : `from:"${contact}" OR to:"${contact}"`;
      const list = await gmailRequest<GmailListResponse>(
        integ,
        "/users/me/messages",
        { query: { maxResults: top, q }, signal: ctx.signal },
      );
      const messageIds = list.messages ?? [];
      const messages = await Promise.all(
        messageIds.map((m) => fetchFullMessage(integ, m.id, ctx.signal)),
      );
      const items = messages.map(buildEmailUiItem);
      return {
        modelJson: {
          contact,
          count: items.length,
          emails: summarizeForModel(items),
          note: "Full email bodies are shown to the user in a UI card. Do NOT paste the full body into your reply — refer to the card instead.",
        },
        uiBlock: {
          kind: "emails",
          payload: { contact, items },
        },
      };
    } catch (err) {
      return { modelJson: { error: err instanceof Error ? err.message : String(err) } };
    }
  },
};

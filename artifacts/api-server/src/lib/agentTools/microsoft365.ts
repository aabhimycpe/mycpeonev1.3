import type { ToolDefinition, ToolContext, ToolResult } from "./types";
import {
  graphRequest,
  getMicrosoftIntegration,
  getSharedMicrosoftIntegrationForBusiness,
} from "../microsoftGraph";
import {
  db,
  activityTable,
  messageTemplatesTable,
  type UserIntegration,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { plainTextToHtml } from "../aiCommunication/text";

async function requireUserMs(
  ctx: ToolContext,
): Promise<UserIntegration | { error: string }> {
  const row = await getMicrosoftIntegration(
    ctx.userId,
    ctx.businessId,
    "user",
  );
  if (!row) {
    return {
      error:
        "Microsoft 365 not connected for this user. Connect your account on the Integrations page first.",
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

function escapeOData(s: string): string {
  return s.replace(/'/g, "''");
}

function renderTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) =>
    Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : "",
  );
}

type GraphMessage = {
  id: string;
  subject?: string;
  bodyPreview?: string;
  body?: { contentType?: string; content?: string };
  from?: { emailAddress?: { name?: string; address?: string } };
  toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
  receivedDateTime?: string;
  webLink?: string;
};

type EmailUiItem = {
  id: string;
  subject: string;
  fromName: string;
  fromAddress: string;
  to: Array<{ name: string; address: string }>;
  receivedAt: string | null;
  bodyHtml: string | null;
  bodyText: string;
  webLink: string | null;
};

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildEmailUiItem(m: GraphMessage): EmailUiItem {
  const contentType = (m.body?.contentType ?? "").toLowerCase();
  const rawBody = m.body?.content ?? "";
  const bodyHtml = contentType === "html" ? rawBody : null;
  const bodyText =
    contentType === "html"
      ? htmlToPlainText(rawBody)
      : rawBody || m.bodyPreview || "";
  return {
    id: m.id,
    subject: m.subject ?? "(no subject)",
    fromName: m.from?.emailAddress?.name ?? "",
    fromAddress: m.from?.emailAddress?.address ?? "",
    to: (m.toRecipients ?? [])
      .map((r) => ({
        name: r.emailAddress?.name ?? "",
        address: r.emailAddress?.address ?? "",
      }))
      .filter((r) => r.address),
    receivedAt: m.receivedDateTime ?? null,
    bodyHtml,
    bodyText,
    webLink: m.webLink ?? null,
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

type GraphChannelMessage = {
  id: string;
  body?: { content?: string; contentType?: string };
  from?: { user?: { displayName?: string } };
  createdDateTime?: string;
  webUrl?: string;
};

export const readEmailsTool: ToolDefinition = {
  name: "read_emails",
  description:
    "Read the most recent emails from the connected user's Microsoft 365 inbox. Returns subject, sender, snippet, and received time. Read-only.",
  parameters: {
    type: "object",
    properties: {
      top: {
        type: "number",
        description: "How many emails to fetch (max 25, default 10).",
      },
      folder: {
        type: ["string", "null"],
        description:
          "Optional folder name (e.g. 'Inbox', 'SentItems'). Defaults to Inbox.",
      },
    },
    additionalProperties: false,
  },
  humanLabel: () => "Reading recent emails",
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
    if ("error" in integ) return { modelJson: integ };
    const top = Math.min(25, Math.max(1, Number(args.top ?? 10)));
    const folder = typeof args.folder === "string" ? args.folder : "Inbox";
    try {
      const data = await graphRequest<{ value?: GraphMessage[] }>(
        integ,
        `/me/mailFolders/${encodeURIComponent(folder)}/messages`,
        {
          query: {
            $top: top,
            $select:
              "id,subject,bodyPreview,body,from,toRecipients,receivedDateTime,webLink",
            $orderby: "receivedDateTime desc",
          },
          signal: ctx.signal,
        },
      );
      const items = (data.value ?? []).map(buildEmailUiItem);
      return {
        modelJson: {
          folder,
          count: items.length,
          emails: summarizeForModel(items),
          note: "Full email bodies and an 'Open in Outlook' link are shown to the user in a UI card. Do NOT paste webLink URLs or the full body into your reply — refer to the card instead.",
        },
        uiBlock: {
          kind: "emails",
          payload: { folder, items },
        },
      };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const sendEmailTool: ToolDefinition = {
  name: "send_email",
  description:
    "Send an email from the connected user's Microsoft 365 mailbox. Use this AFTER the user has reviewed and approved the draft. Always pass the full final subject and body — do not call this tool speculatively.",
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
    `Sending email to ${(Array.isArray(args.to) ? (args.to as string[]).join(", ") : "")}`,
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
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
      await graphRequest(integ, "/me/sendMail", {
        method: "POST",
        body: {
          message: {
            subject,
            body: { contentType: isHtml ? "HTML" : "Text", content: body },
            toRecipients: to.map((address) => ({ emailAddress: { address } })),
            ccRecipients: cc?.map((address) => ({ emailAddress: { address } })),
          },
          saveToSentItems: true,
        },
        signal: ctx.signal,
      });
      await logActivity(
        ctx,
        "email_sent",
        `Sent email "${subject}" to ${to.join(", ")}`,
      );
      return {
        modelJson: { sent: true, to, subject, channel: "outlook" },
      };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const searchEmailsByContactTool: ToolDefinition = {
  name: "search_emails_by_contact",
  description:
    "Search the connected user's mailbox for emails sent to or received from a specific contact (by email address or name). Read-only.",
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
  humanLabel: (args) => `Searching emails for "${args.contact}"`,
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
    if ("error" in integ) return { modelJson: integ };
    const contact = String(args.contact ?? "").trim();
    const top = Math.min(25, Math.max(1, Number(args.top ?? 10)));
    if (!contact) return { modelJson: { error: "contact is required." } };
    try {
      const isEmail = contact.includes("@");
      const filter = isEmail
        ? `(from/emailAddress/address eq '${escapeOData(contact)}') or (toRecipients/any(r:r/emailAddress/address eq '${escapeOData(contact)}'))`
        : `contains(from/emailAddress/name, '${escapeOData(contact)}')`;
      const data = await graphRequest<{ value?: GraphMessage[] }>(
        integ,
        "/me/messages",
        {
          query: {
            $top: top,
            $select:
              "id,subject,bodyPreview,body,from,toRecipients,receivedDateTime,webLink",
            $orderby: "receivedDateTime desc",
            $filter: filter,
          },
          signal: ctx.signal,
        },
      );
      const items = (data.value ?? []).map(buildEmailUiItem);
      return {
        modelJson: {
          contact,
          count: items.length,
          emails: summarizeForModel(items),
          note: "Full email bodies and an 'Open in Outlook' link are shown to the user in a UI card. Do NOT paste webLink URLs or the full body into your reply — refer to the card instead.",
        },
        uiBlock: {
          kind: "emails",
          payload: { contact, items },
        },
      };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const readTeamsMessagesTool: ToolDefinition = {
  name: "read_teams_messages",
  description:
    "Read recent messages from a Microsoft Teams channel the connected user has access to. Read-only.",
  parameters: {
    type: "object",
    properties: {
      teamId: { type: "string" },
      channelId: { type: "string" },
      top: { type: "number" },
    },
    required: ["teamId", "channelId"],
    additionalProperties: false,
  },
  humanLabel: () => "Reading Teams channel messages",
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
    if ("error" in integ) return { modelJson: integ };
    const teamId = String(args.teamId ?? "");
    const channelId = String(args.channelId ?? "");
    const top = Math.min(50, Math.max(1, Number(args.top ?? 20)));
    if (!teamId || !channelId) {
      return { modelJson: { error: "teamId and channelId are required." } };
    }
    try {
      const data = await graphRequest<{ value?: GraphChannelMessage[] }>(
        integ,
        `/teams/${encodeURIComponent(teamId)}/channels/${encodeURIComponent(channelId)}/messages`,
        { query: { $top: top }, signal: ctx.signal },
      );
      const items = (data.value ?? []).map((m) => ({
        id: m.id,
        from: m.from?.user?.displayName ?? "Unknown",
        snippet: (m.body?.content ?? "").replace(/<[^>]+>/g, "").slice(0, 240),
        createdAt: m.createdDateTime ?? null,
        webUrl: m.webUrl ?? null,
      }));
      return { modelJson: { count: items.length, messages: items } };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const sendTeamsMessageTool: ToolDefinition = {
  name: "send_teams_message",
  description:
    "Post a single message into a Microsoft Teams channel using the connected user's identity. Always pass the final approved message body.",
  parameters: {
    type: "object",
    properties: {
      teamId: { type: "string" },
      channelId: { type: "string" },
      body: { type: "string" },
    },
    required: ["teamId", "channelId", "body"],
    additionalProperties: false,
  },
  humanLabel: () => "Posting Teams message",
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
    if ("error" in integ) return { modelJson: integ };
    const teamId = String(args.teamId ?? "");
    const channelId = String(args.channelId ?? "");
    const body = String(args.body ?? "");
    if (!teamId || !channelId || !body) {
      return {
        modelJson: { error: "teamId, channelId and body are required." },
      };
    }
    try {
      await graphRequest(
        integ,
        `/teams/${encodeURIComponent(teamId)}/channels/${encodeURIComponent(channelId)}/messages`,
        {
          method: "POST",
          body: { body: { contentType: "html", content: plainTextToHtml(body) } },
          signal: ctx.signal,
        },
      );
      await logActivity(
        ctx,
        "teams_message_sent",
        `Posted Teams message to channel ${channelId}`,
      );
      return { modelJson: { sent: true, channel: "teams" } };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const sendTeamsDirectMessageTool: ToolDefinition = {
  name: "send_teams_direct_message",
  description:
    "Send a direct (1:1) message to an individual person on Microsoft Teams by their work email address. Use this when the user wants to message a specific person, NOT a team channel. Creates or reuses the 1:1 chat thread between the connected user and the recipient, then posts the message. Always pass the final approved message body.",
  parameters: {
    type: "object",
    properties: {
      userEmail: {
        type: "string",
        description:
          "The recipient's Microsoft 365 / Teams work email address (their userPrincipalName).",
      },
      body: {
        type: "string",
        description: "The message body (plain text or simple HTML).",
      },
    },
    required: ["userEmail", "body"],
    additionalProperties: false,
  },
  humanLabel: (args) =>
    `Sending Teams DM to ${typeof args.userEmail === "string" ? args.userEmail : "user"}`,
  execute: async (ctx, args): Promise<ToolResult> => {
    const integ = await requireUserMs(ctx);
    if ("error" in integ) return { modelJson: integ };
    const userEmail = String(args.userEmail ?? "").trim();
    const body = String(args.body ?? "");
    if (!userEmail || !body) {
      return { modelJson: { error: "userEmail and body are required." } };
    }
    try {
      // 1. Resolve the recipient's Azure AD user id from their email.
      const recipient = await graphRequest<{ id?: string; displayName?: string }>(
        integ,
        `/users/${encodeURIComponent(userEmail)}`,
        { query: { $select: "id,displayName" }, signal: ctx.signal },
      );
      if (!recipient?.id) {
        return {
          modelJson: {
            error: `Could not find a Microsoft 365 user with email "${userEmail}".`,
          },
        };
      }

      // 2. Resolve the connected user's own Azure AD id.
      const me = await graphRequest<{ id?: string }>(integ, "/me", {
        query: { $select: "id" },
        signal: ctx.signal,
      });
      if (!me?.id) {
        return {
          modelJson: { error: "Could not resolve connected user's Teams identity." },
        };
      }

      // Guard: Microsoft Teams does not support a 1:1 chat where both members
      // are the same user. Surface a friendly message instead of a raw 400.
      if (me.id === recipient.id) {
        return {
          modelJson: {
            error:
              "Microsoft Teams doesn't support a direct chat with yourself. To send yourself a note, use the email tool instead or post in a personal channel.",
          },
        };
      }

      // 3. Create (or reuse) a 1:1 chat between the two users.
      const chat = await graphRequest<{ id?: string }>(integ, "/chats", {
        method: "POST",
        body: {
          chatType: "oneOnOne",
          members: [
            {
              "@odata.type": "#microsoft.graph.aadUserConversationMember",
              roles: ["owner"],
              "user@odata.bind": `https://graph.microsoft.com/v1.0/users('${me.id}')`,
            },
            {
              "@odata.type": "#microsoft.graph.aadUserConversationMember",
              roles: ["owner"],
              "user@odata.bind": `https://graph.microsoft.com/v1.0/users('${recipient.id}')`,
            },
          ],
        },
        signal: ctx.signal,
      });
      if (!chat?.id) {
        return { modelJson: { error: "Failed to create or open Teams 1:1 chat." } };
      }

      // 4. Post the message into that chat.
      await graphRequest(
        integ,
        `/chats/${encodeURIComponent(chat.id)}/messages`,
        {
          method: "POST",
          body: { body: { contentType: "html", content: plainTextToHtml(body) } },
          signal: ctx.signal,
        },
      );

      await logActivity(
        ctx,
        "teams_dm_sent",
        `Sent Teams DM to ${recipient.displayName ?? userEmail} <${userEmail}>`,
      );
      return {
        modelJson: {
          sent: true,
          channel: "teams_dm",
          recipientEmail: userEmail,
          recipientName: recipient.displayName ?? null,
          chatId: chat.id,
        },
      };
    } catch (err) {
      return {
        modelJson: { error: err instanceof Error ? err.message : String(err) },
      };
    }
  },
};

export const broadcastTeamsMessageTool: ToolDefinition = {
  name: "broadcast_teams_message",
  description:
    "Render a saved message template (with {{variable}} placeholders) and post it to one or more Teams channels. Uses the business's shared Microsoft 365 service account if connected, otherwise falls back to the user's account.",
  parameters: {
    type: "object",
    properties: {
      templateId: { type: "number" },
      channels: {
        type: "array",
        description: "List of {teamId, channelId} pairs to post to.",
        items: {
          type: "object",
          properties: {
            teamId: { type: "string" },
            channelId: { type: "string" },
          },
          required: ["teamId", "channelId"],
        },
      },
      variables: {
        type: "object",
        description: "Map of variable name → string value used in the template.",
        additionalProperties: { type: "string" },
      },
    },
    required: ["templateId", "channels"],
    additionalProperties: false,
  },
  humanLabel: () => "Broadcasting Teams template",
  execute: async (ctx, args): Promise<ToolResult> => {
    const templateId = Number(args.templateId);
    const channels = Array.isArray(args.channels)
      ? (args.channels as Array<{ teamId: string; channelId: string }>)
      : [];
    const vars = (args.variables as Record<string, string> | undefined) ?? {};
    if (!templateId || channels.length === 0) {
      return {
        modelJson: { error: "templateId and at least one channel are required." },
      };
    }
    const [tpl] = await db
      .select()
      .from(messageTemplatesTable)
      .where(
        and(
          eq(messageTemplatesTable.id, templateId),
          eq(messageTemplatesTable.businessId, ctx.businessId),
        ),
      )
      .limit(1);
    if (!tpl) return { modelJson: { error: "Template not found." } };
    if (tpl.channel !== "teams") {
      return {
        modelJson: { error: "Template channel must be 'teams' for this tool." },
      };
    }
    const integ =
      (await getSharedMicrosoftIntegrationForBusiness(ctx.businessId)) ??
      (await getMicrosoftIntegration(ctx.userId, ctx.businessId, "user"));
    if (!integ) {
      return {
        modelJson: {
          error:
            "Microsoft 365 not connected. Connect your account or ask an admin to configure the shared service account.",
        },
      };
    }
    const rendered = renderTemplate(tpl.bodyTemplate, vars);
    const results: Array<{
      teamId: string;
      channelId: string;
      ok: boolean;
      error?: string;
    }> = [];
    for (const ch of channels) {
      try {
        await graphRequest(
          integ,
          `/teams/${encodeURIComponent(ch.teamId)}/channels/${encodeURIComponent(ch.channelId)}/messages`,
          {
            method: "POST",
            body: { body: { contentType: "html", content: plainTextToHtml(rendered) } },
            signal: ctx.signal,
          },
        );
        results.push({ ...ch, ok: true });
        await logActivity(
          ctx,
          "teams_message_sent",
          `Broadcast template "${tpl.name}" (id ${tpl.id}) posted to team ${ch.teamId} channel ${ch.channelId}`,
        );
      } catch (err) {
        results.push({
          ...ch,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    const okCount = results.filter((r) => r.ok).length;
    await logActivity(
      ctx,
      "teams_broadcast",
      `Broadcast template "${tpl.name}" to ${okCount}/${results.length} channels`,
    );
    return {
      modelJson: {
        templateId,
        templateName: tpl.name,
        renderedPreview: rendered.slice(0, 240),
        attempted: results.length,
        succeeded: okCount,
        results,
      },
    };
  },
};

import {
  db,
  communicationInteractionsTable,
  type UserIntegration,
  type CommunicationInteraction,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { graphRequest } from "../microsoftGraph";
import { upsertContact, normalizeEmail } from "./contacts";
import { snippetOf, plainTextToHtml } from "./text";

export async function sendEmailToContact(
  integration: UserIntegration,
  args: {
    contactEmail: string;
    contactDisplayName?: string | null;
    subject: string;
    body: string;
    isHtml?: boolean;
    cc?: string[];
    signal?: AbortSignal;
  },
): Promise<CommunicationInteraction> {
  const to = normalizeEmail(args.contactEmail);
  // Use draft-then-send so we get a real Microsoft Graph message id back.
  // This avoids a duplicate row when a later sync re-fetches the same message
  // (the unique index on (business, channel, external_id) dedupes the sync
  // insert against the row we write here).
  const draft = await graphRequest<{ id?: string; webLink?: string }>(
    integration,
    "/me/messages",
    {
      method: "POST",
      body: {
        subject: args.subject,
        body: {
          contentType: args.isHtml ? "HTML" : "Text",
          content: args.body,
        },
        toRecipients: [{ emailAddress: { address: to } }],
        ccRecipients: (args.cc ?? []).map((address) => ({
          emailAddress: { address },
        })),
      },
      signal: args.signal,
    },
  );
  if (!draft?.id) throw new Error("Failed to create draft email.");
  await graphRequest(
    integration,
    `/me/messages/${encodeURIComponent(draft.id)}/send`,
    { method: "POST", signal: args.signal },
  );
  const sentAt = new Date();
  const contact = await upsertContact({
    businessId: integration.businessId,
    email: to,
    displayName: args.contactDisplayName ?? null,
    lastInteractionAt: sentAt,
  });
  const [row] = await db
    .insert(communicationInteractionsTable)
    .values({
      businessId: integration.businessId,
      ownerUserId: integration.userId,
      contactId: contact.id,
      channel: "email",
      direction: "outbound",
      externalId: draft.id,
      subject: args.subject,
      snippet: snippetOf(args.body, 800),
      webLink: draft.webLink ?? null,
      sentAt,
    })
    .onConflictDoNothing()
    .returning();
  if (row) return row;
  // Conflict: sync raced and already inserted this exact externalId — return it.
  const [existing] = await db
    .select()
    .from(communicationInteractionsTable)
    .where(
      and(
        eq(communicationInteractionsTable.businessId, integration.businessId),
        eq(communicationInteractionsTable.channel, "email"),
        eq(communicationInteractionsTable.externalId, draft.id),
      ),
    )
    .limit(1);
  if (!existing) throw new Error("Sent email but could not load its row.");
  return existing;
}

export async function sendTeamsDmToContact(
  integration: UserIntegration,
  args: {
    contactEmail: string;
    contactDisplayName?: string | null;
    body: string;
    signal?: AbortSignal;
  },
): Promise<CommunicationInteraction> {
  const recipientEmail = normalizeEmail(args.contactEmail);
  // Resolve recipient AAD id
  const recipient = await graphRequest<{ id?: string; displayName?: string }>(
    integration,
    `/users/${encodeURIComponent(recipientEmail)}`,
    { query: { $select: "id,displayName" }, signal: args.signal },
  );
  if (!recipient?.id) {
    throw new Error(
      `Could not find a Microsoft 365 user with email "${recipientEmail}".`,
    );
  }
  const me = await graphRequest<{ id?: string }>(integration, "/me", {
    query: { $select: "id" },
    signal: args.signal,
  });
  if (!me?.id) throw new Error("Could not resolve your Teams identity.");
  if (me.id === recipient.id) {
    throw new Error(
      "Microsoft Teams doesn't support sending a direct chat to yourself.",
    );
  }
  const chat = await graphRequest<{ id?: string }>(integration, "/chats", {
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
    signal: args.signal,
  });
  if (!chat?.id) throw new Error("Failed to open Teams 1:1 chat.");
  const posted = await graphRequest<{ id?: string; webUrl?: string }>(
    integration,
    `/chats/${encodeURIComponent(chat.id)}/messages`,
    {
      method: "POST",
      body: { body: { contentType: "html", content: plainTextToHtml(args.body) } },
      signal: args.signal,
    },
  );

  const sentAt = new Date();
  const contact = await upsertContact({
    businessId: integration.businessId,
    email: recipientEmail,
    displayName: args.contactDisplayName ?? recipient.displayName ?? null,
    aadObjectId: recipient.id,
    lastInteractionAt: sentAt,
  });
  const externalId =
    posted?.id ?? `local:teams_dm:${integration.id}:${sentAt.getTime()}`;
  const [row] = await db
    .insert(communicationInteractionsTable)
    .values({
      businessId: integration.businessId,
      ownerUserId: integration.userId,
      contactId: contact.id,
      channel: "teams_dm",
      direction: "outbound",
      externalId,
      subject: null,
      snippet: snippetOf(args.body, 800),
      webLink: posted?.webUrl ?? null,
      chatId: chat.id,
      sentAt,
    })
    .onConflictDoNothing()
    .returning();
  if (row) return row;
  const [existing] = await db
    .select()
    .from(communicationInteractionsTable)
    .where(
      and(
        eq(communicationInteractionsTable.businessId, integration.businessId),
        eq(communicationInteractionsTable.channel, "teams_dm"),
        eq(communicationInteractionsTable.externalId, externalId),
      ),
    )
    .limit(1);
  if (!existing)
    throw new Error("Sent Teams message but could not load its row.");
  return existing;
}

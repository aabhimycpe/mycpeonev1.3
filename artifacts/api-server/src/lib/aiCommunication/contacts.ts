import {
  db,
  communicationContactsTable,
  communicationContactIdentitiesTable,
  type CommunicationContact,
  type UserIntegration,
} from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { fetchDirectoryProfile } from "../microsoftGraph";
import { logger } from "../logger";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function domainFromEmail(email: string): string | null {
  const idx = email.indexOf("@");
  if (idx < 0) return null;
  return email.slice(idx + 1) || null;
}

/**
 * Upsert a business-scoped contact keyed by normalized email. Adds the email
 * to the identity alias table on first sight. Idempotent.
 */
export async function upsertContact(args: {
  businessId: number;
  email: string;
  displayName?: string | null;
  aadObjectId?: string | null;
  lastInteractionAt?: Date | null;
}): Promise<CommunicationContact> {
  const email = normalizeEmail(args.email);
  if (!email) throw new Error("upsertContact: empty email");
  const domain = domainFromEmail(email);

  // Try existing
  const [existing] = await db
    .select()
    .from(communicationContactsTable)
    .where(
      and(
        eq(communicationContactsTable.businessId, args.businessId),
        eq(communicationContactsTable.email, email),
      ),
    )
    .limit(1);

  let contact: CommunicationContact;
  if (existing) {
    const updates: Partial<typeof communicationContactsTable.$inferInsert> = {};
    if (args.displayName && !existing.displayName) {
      updates.displayName = args.displayName;
    }
    if (
      args.lastInteractionAt &&
      (!existing.lastInteractionAt ||
        args.lastInteractionAt > existing.lastInteractionAt)
    ) {
      updates.lastInteractionAt = args.lastInteractionAt;
    }
    if (Object.keys(updates).length > 0) {
      const [updated] = await db
        .update(communicationContactsTable)
        .set(updates)
        .where(eq(communicationContactsTable.id, existing.id))
        .returning();
      contact = updated;
    } else {
      contact = existing;
    }
  } else {
    const [created] = await db
      .insert(communicationContactsTable)
      .values({
        businessId: args.businessId,
        email,
        displayName: args.displayName ?? null,
        companyDomain: domain,
        lastInteractionAt: args.lastInteractionAt ?? null,
      })
      .returning();
    contact = created;
  }

  // Always ensure email identity row
  await db
    .insert(communicationContactIdentitiesTable)
    .values({
      contactId: contact.id,
      businessId: args.businessId,
      kind: "email",
      value: email,
    })
    .onConflictDoNothing();

  if (args.aadObjectId) {
    await db
      .insert(communicationContactIdentitiesTable)
      .values({
        contactId: contact.id,
        businessId: args.businessId,
        kind: "aad_id",
        value: args.aadObjectId,
      })
      .onConflictDoNothing();
  }

  return contact;
}

export async function getContactByAadId(
  businessId: number,
  aadId: string,
): Promise<CommunicationContact | null> {
  const [row] = await db
    .select({ contact: communicationContactsTable })
    .from(communicationContactIdentitiesTable)
    .innerJoin(
      communicationContactsTable,
      eq(
        communicationContactsTable.id,
        communicationContactIdentitiesTable.contactId,
      ),
    )
    .where(
      and(
        eq(communicationContactIdentitiesTable.businessId, businessId),
        eq(communicationContactIdentitiesTable.kind, "aad_id"),
        eq(communicationContactIdentitiesTable.value, aadId),
      ),
    )
    .limit(1);
  return row?.contact ?? null;
}

export async function touchContactLastInteraction(
  contactId: number,
  when: Date,
): Promise<void> {
  await db
    .update(communicationContactsTable)
    .set({ lastInteractionAt: when })
    .where(
      and(
        eq(communicationContactsTable.id, contactId),
        sql`${communicationContactsTable.lastInteractionAt} IS NULL OR ${communicationContactsTable.lastInteractionAt} < ${when}`,
      ),
    );
}

// Re-attempt directory enrichment at most once per this window so a sync that
// runs frequently doesn't hammer Graph for fields that rarely change.
const DIRECTORY_ENRICH_TTL_MS = 7 * 24 * 3600 * 1000;

/**
 * Find business contacts that have a resolved Azure AD identity but have not
 * been directory-enriched within the TTL. Used by the post-sync enrichment pass
 * so contacts with a known aad_id get designation/birthday even when no new
 * Teams message touched them this run. Capped by `limit` to bound Graph calls.
 */
export async function listContactsNeedingDirectoryEnrichment(
  businessId: number,
  limit = 50,
): Promise<Array<{ contactId: number; aadId: string }>> {
  const staleBefore = new Date(Date.now() - DIRECTORY_ENRICH_TTL_MS);
  const rows = await db
    .select({
      contactId: communicationContactsTable.id,
      aadId: communicationContactIdentitiesTable.value,
    })
    .from(communicationContactsTable)
    .innerJoin(
      communicationContactIdentitiesTable,
      and(
        eq(
          communicationContactIdentitiesTable.contactId,
          communicationContactsTable.id,
        ),
        eq(communicationContactIdentitiesTable.kind, "aad_id"),
        eq(communicationContactIdentitiesTable.businessId, businessId),
      ),
    )
    .where(
      and(
        eq(communicationContactsTable.businessId, businessId),
        sql`(${communicationContactsTable.directoryEnrichedAt} IS NULL OR ${communicationContactsTable.directoryEnrichedAt} < ${staleBefore})`,
      ),
    )
    .limit(limit);
  // Dedupe by contactId (a contact could in theory have multiple aad_id rows).
  const seen = new Set<number>();
  const out: Array<{ contactId: number; aadId: string }> = [];
  for (const r of rows) {
    if (seen.has(r.contactId)) continue;
    seen.add(r.contactId);
    out.push({ contactId: r.contactId, aadId: r.aadId });
  }
  return out;
}

/**
 * Best-effort: populate a contact's `designation` (and `birthday` when the
 * directory grants it) from Microsoft 365, keyed by the given Azure AD object
 * id. No-op for contacts without an aad_id (external contacts) and for contacts
 * enriched within the TTL. Never throws — failures are logged and swallowed so
 * the caller's sync loop is unaffected.
 */
export async function enrichContactFromDirectory(args: {
  integration: UserIntegration;
  contactId: number;
  aadId: string;
  signal?: AbortSignal;
  force?: boolean;
}): Promise<void> {
  const { integration, contactId, aadId } = args;
  try {
    const [row] = await db
      .select({
        directoryEnrichedAt: communicationContactsTable.directoryEnrichedAt,
      })
      .from(communicationContactsTable)
      .where(eq(communicationContactsTable.id, contactId))
      .limit(1);
    if (!row) return;
    if (
      !args.force &&
      row.directoryEnrichedAt &&
      Date.now() - row.directoryEnrichedAt.getTime() < DIRECTORY_ENRICH_TTL_MS
    ) {
      return;
    }

    const profile = await fetchDirectoryProfile(integration, aadId, {
      signal: args.signal,
    });

    const updates: Partial<typeof communicationContactsTable.$inferInsert> = {
      directoryEnrichedAt: new Date(),
    };
    if (profile.jobTitle) updates.designation = profile.jobTitle;
    if (profile.birthday) updates.birthday = profile.birthday;

    await db
      .update(communicationContactsTable)
      .set(updates)
      .where(eq(communicationContactsTable.id, contactId));
  } catch (err) {
    logger.warn(
      { err: String(err), contactId, aadId },
      "enrichContactFromDirectory: failed",
    );
  }
}

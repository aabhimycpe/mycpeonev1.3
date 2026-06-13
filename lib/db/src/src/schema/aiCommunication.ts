import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const communicationContactsTable = pgTable(
  "communication_contacts",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    email: text("email").notNull(),
    displayName: text("display_name"),
    companyDomain: text("company_domain"),
    // Job title / designation sourced best-effort from the Microsoft 365
    // directory during sync enrichment (only for contacts with a resolved
    // aad_id). Null for external contacts or before enrichment runs.
    designation: text("designation"),
    // Birthday (date-only) sourced best-effort from the directory. Requires the
    // elevated User.Read.All Graph permission and is frequently empty, so this
    // stays null unless the directory both grants access and has a value.
    birthday: date("birthday"),
    // When directory enrichment was last attempted, so sync can skip recently
    // enriched contacts and avoid redundant Graph calls.
    directoryEnrichedAt: timestamp("directory_enriched_at", {
      withTimezone: true,
    }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastInteractionAt: timestamp("last_interaction_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    businessEmailUnique: uniqueIndex(
      "communication_contacts_business_email_idx",
    ).on(t.businessId, t.email),
  }),
);

export const communicationContactIdentitiesTable = pgTable(
  "communication_contact_identities",
  {
    id: serial("id").primaryKey(),
    contactId: integer("contact_id").notNull(),
    businessId: integer("business_id").notNull(),
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("communication_contact_identities_unique_idx").on(
      t.businessId,
      t.kind,
      t.value,
    ),
  }),
);

export const communicationInteractionsTable = pgTable(
  "communication_interactions",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    ownerUserId: integer("owner_user_id").notNull(),
    contactId: integer("contact_id").notNull(),
    channel: text("channel").notNull(),
    direction: text("direction").notNull(),
    externalId: text("external_id").notNull(),
    subject: text("subject"),
    snippet: text("snippet").notNull().default(""),
    webLink: text("web_link"),
    chatId: text("chat_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("communication_interactions_unique_idx").on(
      t.businessId,
      t.channel,
      t.externalId,
    ),
    contactIdx: index("communication_interactions_contact_idx").on(
      t.contactId,
      t.sentAt,
    ),
    ownerIdx: index("communication_interactions_owner_idx").on(
      t.ownerUserId,
      t.sentAt,
    ),
  }),
);

export type CommunicationProfileData = {
  firstContactAt: string | null;
  lastContactAt: string | null;
  relationshipNature: string;
  topBusinessTopics: string[];
  sentimentTrend30d: Array<{ date: string; score: number }>;
  channelMix: { email: number; teams_dm: number };
  responseTimeEstimate: string;
  summary: string;
};

export const communicationContactProfilesTable = pgTable(
  "communication_contact_profiles",
  {
    id: serial("id").primaryKey(),
    contactId: integer("contact_id").notNull(),
    ownerUserId: integer("owner_user_id").notNull(),
    businessId: integer("business_id").notNull(),
    data: jsonb("data").$type<CommunicationProfileData>().notNull(),
    interactionCount: integer("interaction_count").notNull().default(0),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("communication_contact_profiles_contact_owner_idx").on(
      t.contactId,
      t.ownerUserId,
    ),
  }),
);

// A look-back-window summary of the relationship with one contact (e.g. last
// 3/6/12 months or all time). Lets the user see how communication and topics
// evolved over time to evaluate the relationship.
export type CommunicationPeriodSummaryData = {
  window: "3m" | "6m" | "12m" | "all";
  summary: string;
  topTopics: string[];
  stats: {
    total: number;
    email: number;
    teams: number;
    inbound: number;
    outbound: number;
    firstAt: string | null;
    lastAt: string | null;
    responseTimeEstimate: string;
    cadence: string;
  };
  trend: {
    direction: "up" | "down" | "steady" | "none";
    label: string;
    currentCount: number;
    previousCount: number;
  };
};

export const communicationContactPeriodSummariesTable = pgTable(
  "communication_contact_period_summaries",
  {
    id: serial("id").primaryKey(),
    contactId: integer("contact_id").notNull(),
    ownerUserId: integer("owner_user_id").notNull(),
    businessId: integer("business_id").notNull(),
    window: text("window").notNull(),
    data: jsonb("data").$type<CommunicationPeriodSummaryData>().notNull(),
    interactionCount: integer("interaction_count").notNull().default(0),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex(
      "communication_contact_period_summaries_owner_contact_window_idx",
    ).on(t.ownerUserId, t.contactId, t.window),
  }),
);

// Contacts the user has explicitly added to the Profiling board. Profiling is
// curated per owner (not auto-applied to every synced contact). Firm-wide views
// (admin) read the union across owners in the business.
export const communicationProfiledContactsTable = pgTable(
  "communication_profiled_contacts",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    ownerUserId: integer("owner_user_id").notNull(),
    contactId: integer("contact_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("communication_profiled_contacts_owner_contact_idx").on(
      t.ownerUserId,
      t.contactId,
    ),
  }),
);

// AI Triage Dashboard cache. One row per owner + business holds the ranked
// "needs my reply" list plus consolidated action items. Needs-reply detection is
// deterministic (latest interaction with a contact is inbound/unanswered); AI
// only adds the reason, priority ranking, and action items. Firm-wide (admin)
// triage is generated ephemerally and never persisted (mirrors profiles).
export type CommunicationTriageItem = {
  contactId: number;
  email: string;
  displayName: string | null;
  channel: "email" | "teams_dm";
  subject: string | null;
  snippet: string;
  webLink: string | null;
  // ISO timestamp of the latest unanswered inbound message (waiting since).
  waitingSince: string;
  priority: "high" | "medium" | "low";
  reason: string;
};

export type CommunicationTriageActionItem = {
  text: string;
  contactId: number;
  contactName: string;
};

export type CommunicationTriageData = {
  items: CommunicationTriageItem[];
  actionItems: CommunicationTriageActionItem[];
  // True when an AI credential was available and used to enrich/rank; false
  // when the deterministic baseline was served (no key or AI failure).
  aiUsed: boolean;
};

export const communicationTriageSummariesTable = pgTable(
  "communication_triage_summaries",
  {
    id: serial("id").primaryKey(),
    ownerUserId: integer("owner_user_id").notNull(),
    businessId: integer("business_id").notNull(),
    data: jsonb("data").$type<CommunicationTriageData>().notNull(),
    itemCount: integer("item_count").notNull().default(0),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("communication_triage_summaries_owner_idx").on(
      t.ownerUserId,
      t.businessId,
    ),
  }),
);

export const communicationSyncCursorsTable = pgTable(
  "communication_sync_cursors",
  {
    id: serial("id").primaryKey(),
    userIntegrationId: integer("user_integration_id").notNull(),
    channel: text("channel").notNull(),
    cursor: text("cursor"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    uniq: uniqueIndex("communication_sync_cursors_unique_idx").on(
      t.userIntegrationId,
      t.channel,
    ),
  }),
);

export type CommunicationContact = typeof communicationContactsTable.$inferSelect;
export type CommunicationInteraction =
  typeof communicationInteractionsTable.$inferSelect;
export type CommunicationContactProfile =
  typeof communicationContactProfilesTable.$inferSelect;
export type CommunicationProfiledContact =
  typeof communicationProfiledContactsTable.$inferSelect;
export type CommunicationContactPeriodSummary =
  typeof communicationContactPeriodSummariesTable.$inferSelect;
export type CommunicationTriageSummary =
  typeof communicationTriageSummariesTable.$inferSelect;

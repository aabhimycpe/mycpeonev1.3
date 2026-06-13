import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  index,
  uniqueIndex,
  vector,
} from "drizzle-orm/pg-core";

export const EMBEDDING_DIM = 1536;

export type EmbeddingSection =
  | "summary"
  | "skills"
  | "work_history"
  | "education";

export const candidateEmbeddingsTable = pgTable(
  "candidate_embeddings",
  {
    id: serial("id").primaryKey(),
    businessId: integer("business_id").notNull(),
    candidateId: integer("candidate_id").notNull(),
    section: text("section").$type<EmbeddingSection>().notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIM }).notNull(),
    embeddingModel: text("embedding_model").notNull(),
    embeddingVersion: integer("embedding_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("candidate_embeddings_tenant_idx").on(
      t.businessId,
      t.candidateId,
      t.section,
    ),
    uniqueIndex("candidate_embeddings_unique_section_model").on(
      t.businessId,
      t.candidateId,
      t.section,
      t.embeddingModel,
    ),
    index("candidate_embeddings_hnsw_idx")
      .using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

export type CandidateEmbedding = typeof candidateEmbeddingsTable.$inferSelect;
export type InsertCandidateEmbedding =
  typeof candidateEmbeddingsTable.$inferInsert;

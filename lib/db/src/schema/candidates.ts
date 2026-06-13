import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";

export type EducationItem = {
  degree: string;
  institution: string;
  year: number;
};

export type WorkHistoryItem = {
  title: string;
  company: string;
  startYear: number;
  endYear: number | null;
};

export type ParsedResumeData = {
  skills: string[];
  yearsOfExperience: number;
  education: EducationItem[];
  workHistory: WorkHistoryItem[];
};

export const candidatesTable = pgTable("candidates", {
  id: serial("id").primaryKey(),
  businessId: integer("business_id").notNull(),
  // Links this candidate profile to an external portal login account (role
  // "candidate"). Null for staff-created candidate records.
  userId: integer("user_id"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  currentTitle: text("current_title"),
  currentCompany: text("current_company"),
  location: text("location"),
  // Configurable industry taxonomy key (e.g. "accounting", "it"). Null until set.
  industry: text("industry"),
  source: text("source").notNull().default("career_page"),
  avatarUrl: text("avatar_url"),
  resumeFileName: text("resume_file_name"),
  resumeText: text("resume_text"),
  parsedResume: jsonb("parsed_resume").$type<ParsedResumeData>(),
  yearsOfExperience: integer("years_of_experience").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Candidate = typeof candidatesTable.$inferSelect;
export type InsertCandidate = typeof candidatesTable.$inferInsert;

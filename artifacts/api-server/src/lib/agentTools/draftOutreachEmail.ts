import type { ToolDefinition } from "./types";
import { db, candidatesTable, jobsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const OUTREACH_SYSTEM = `You are a senior recruiter writing personalised outreach emails to candidates. Tone: warm, specific, professional. No emojis. No fluff. Reference 1-2 concrete details from the candidate's background.`;

export const draftOutreachEmailTool: ToolDefinition = {
  name: "draft_outreach_email",
  description:
    "Draft a personalised outreach email to a single candidate, optionally tailored to a specific job. Returns subject + body. Does NOT send the email — the recruiter copies and sends manually.",
  parameters: {
    type: "object",
    properties: {
      candidateId: { type: "number" },
      jobId: {
        type: ["number", "null"],
        description: "Optional job to pitch. Null for a general 'we'd love to chat' outreach.",
      },
      tone: {
        type: ["string", "null"],
        description:
          "Optional override: 'warm', 'concise', 'enthusiastic'. Defaults to warm + specific.",
      },
    },
    required: ["candidateId"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Drafting outreach to candidate #${args.candidateId}`,
  execute: async (ctx, args) => {
    const candidateId = Number(args.candidateId);
    const jobId = typeof args.jobId === "number" ? args.jobId : null;
    const tone = typeof args.tone === "string" ? args.tone : "warm and specific";

    const [c] = await db
      .select()
      .from(candidatesTable)
      .where(and(eq(candidatesTable.id, candidateId), eq(candidatesTable.businessId, ctx.businessId)))
      .limit(1);
    if (!c) return { modelJson: { error: "Candidate not found" } };

    let job: typeof jobsTable.$inferSelect | undefined;
    if (jobId != null) {
      const [j] = await db
        .select()
        .from(jobsTable)
        .where(and(eq(jobsTable.id, jobId), eq(jobsTable.businessId, ctx.businessId)))
        .limit(1);
      job = j;
    }

    const skills = (c.parsedResume?.skills ?? []).slice(0, 8).join(", ");
    const recentRole = (c.parsedResume?.workHistory ?? [])[0];
    const userPrompt = `Write an outreach email (90-150 words). Tone: ${tone}.

Candidate:
- Name: ${c.name}
- Current: ${c.currentTitle ?? "n/a"}${c.currentCompany ? ` at ${c.currentCompany}` : ""}
- Location: ${c.location ?? "n/a"}
- Years of experience: ${c.yearsOfExperience}
- Top skills: ${skills || "n/a"}
- Most recent role: ${recentRole ? `${recentRole.title} at ${recentRole.company} (${recentRole.startYear}-${recentRole.endYear ?? "now"})` : "n/a"}

${
  job
    ? `Pitching this role:
- Title: ${job.title}
- Department: ${job.department}
- Location: ${job.location}
- Required skills: ${job.skills.join(", ")}
- Experience: ${job.experienceMin}-${job.experienceMax} years`
    : "No specific role — open conversation about future opportunities."
}

Reference 1-2 specific details from the candidate's background. Address them by first name. End with a clear, low-friction call to action (15-min chat).

Return strict JSON: { "subject": "string", "body": "string with paragraphs separated by \\n\\n" }`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ctx.apiKey}`,
      },
      body: JSON.stringify({
        model: ctx.model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: OUTREACH_SYSTEM },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 600,
        temperature: 0.6,
      }),
      signal: ctx.signal,
    });
    if (!res.ok) {
      const t = await res.text();
      return { modelJson: { error: `OpenAI ${res.status}: ${t.slice(0, 160)}` } };
    }
    const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = j.choices?.[0]?.message?.content ?? "{}";
    let parsed: { subject?: string; body?: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
    const subject = String(parsed.subject ?? "").trim() || `Quick note for ${c.name.split(" ")[0]}`;
    const body = String(parsed.body ?? "").trim();
    if (!body) return { modelJson: { error: "Model returned empty email body" } };

    const payload = {
      candidateId: c.id,
      candidateName: c.name,
      candidateEmail: c.email,
      jobId: job?.id ?? null,
      jobTitle: job?.title ?? null,
      subject,
      body,
    };

    return {
      // Only expose minimal fields to the model's conversation history.
      // Keeping subject/body out of modelJson prevents the model from
      // echoing the full email in its prose reply — the card already shows it.
      modelJson: {
        status: "outreach_draft_rendered_in_ui",
        candidateId: c.id,
        candidateName: c.name,
        jobId: job?.id ?? null,
      },
      uiBlock: { kind: "outreach", payload },
    };
  },
};

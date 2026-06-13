import type { ToolDefinition } from "./types";
import { db, candidatesTable, candidateFilesTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";

export const getCandidateResumeTool: ToolDefinition = {
  name: "get_candidate_resume",
  description:
    "This is the ONLY tool to use when the recruiter wants to SEE / OPEN / VIEW / PULL UP the actual resume FILE or CV PDF of a single candidate. Renders a clickable resume card; clicking opens the PDF in a popup viewer. USE THIS for messages like: 'show me his resume', 'open the CV', 'let me see her resume', 'pull up the PDF', 'view his resume'. DO NOT use this when the recruiter wants a summary, description, profile, or background of the candidate — use get_candidate_detail for those (e.g. 'summarize his resume', 'tell me about her', 'what's her background').",
  parameters: {
    type: "object",
    properties: {
      candidateId: {
        type: "number",
        description: "The candidate's numeric ID (from a prior search or detail result).",
      },
    },
    required: ["candidateId"],
    additionalProperties: false,
  },
  humanLabel: (args) => `Fetching resume for candidate #${args.candidateId}`,
  execute: async (ctx, args) => {
    const candidateId = Number(args.candidateId);
    const [c] = await db
      .select({
        id: candidatesTable.id,
        name: candidatesTable.name,
        avatarUrl: candidatesTable.avatarUrl,
        resumeFileName: candidatesTable.resumeFileName,
      })
      .from(candidatesTable)
      .where(
        and(
          eq(candidatesTable.id, candidateId),
          eq(candidatesTable.businessId, ctx.businessId),
        ),
      )
      .limit(1);

    if (!c) {
      return {
        modelJson: { error: "Candidate not found in this workspace." },
      };
    }

    const [primaryFile] = await db
      .select({
        originalName: candidateFilesTable.originalName,
        uploadStatus: candidateFilesTable.uploadStatus,
      })
      .from(candidateFilesTable)
      .where(
        and(
          eq(candidateFilesTable.candidateId, candidateId),
          eq(candidateFilesTable.businessId, ctx.businessId),
          eq(candidateFilesTable.isPrimary, true),
        ),
      )
      .orderBy(desc(candidateFilesTable.createdAt))
      .limit(1);

    const fileName = primaryFile?.originalName ?? c.resumeFileName ?? null;
    // Only consider the file viewable when the upload is complete — pending /
    // failed uploads would 404 in the viewer and look broken.
    const hasFile = Boolean(primaryFile && primaryFile.uploadStatus === "uploaded");

    const payload = {
      candidateId: c.id,
      candidateName: c.name,
      avatarUrl: c.avatarUrl ?? null,
      fileName,
      hasFile,
    };

    return {
      modelJson: {
        status: "resume_card_rendered_in_ui",
        candidateId: c.id,
        candidateName: c.name,
        hasFile,
      },
      uiBlock: { kind: "candidate_resume", payload },
    };
  },
};

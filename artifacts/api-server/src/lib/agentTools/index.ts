import type { ToolDefinition } from "./types";
import { clarifyWithUserTool } from "./clarifyWithUser";
import { searchCandidatesTool } from "./searchCandidates";
import { getCandidateDetailTool } from "./getCandidateDetail";
import { getCandidateResumeTool } from "./getCandidateResume";
import { compareCandidatesTool } from "./compareCandidates";
import { refineSearchTool } from "./refineSearch";
import { listOpenJobsTool } from "./listOpenJobs";
import { getJobDetailTool } from "./getJobDetail";
import { saveShortlistTool } from "./saveShortlist";
import { draftOutreachEmailTool } from "./draftOutreachEmail";
import { summarizeCandidateNotesTool } from "./summarizeCandidateNotes";
import {
  readEmailsTool,
  sendEmailTool,
  searchEmailsByContactTool,
  readTeamsMessagesTool,
  sendTeamsMessageTool,
  sendTeamsDirectMessageTool,
  broadcastTeamsMessageTool,
} from "./microsoft365";
import { handoffToAgentTool } from "./handoffToAgent";
import { generateCsvTool, generateExcelTool } from "./fileExports";
import { generatePdfTool } from "./pdfExport";
import { crawlJobPostingsTool } from "./crawlJobPostings";
import { crawlExtractTool } from "./crawlExtract";
import {
  readGmailEmailsTool,
  sendGmailEmailTool,
  searchGmailByContactTool,
} from "./gmail";

export const ALL_TOOLS: ToolDefinition[] = [
  handoffToAgentTool,
  generateCsvTool,
  generateExcelTool,
  generatePdfTool,
  clarifyWithUserTool,
  searchCandidatesTool,
  refineSearchTool,
  getCandidateDetailTool,
  getCandidateResumeTool,
  compareCandidatesTool,
  listOpenJobsTool,
  getJobDetailTool,
  saveShortlistTool,
  draftOutreachEmailTool,
  summarizeCandidateNotesTool,
  readEmailsTool,
  sendEmailTool,
  searchEmailsByContactTool,
  readTeamsMessagesTool,
  sendTeamsMessageTool,
  sendTeamsDirectMessageTool,
  broadcastTeamsMessageTool,
  readGmailEmailsTool,
  sendGmailEmailTool,
  searchGmailByContactTool,
  crawlJobPostingsTool,
  crawlExtractTool,
];

export { handoffToAgentTool, listHandoffTargetsForBusiness } from "./handoffToAgent";

export const TOOLS_BY_NAME: Record<string, ToolDefinition> = Object.fromEntries(
  ALL_TOOLS.map((t) => [t.name, t]),
);

export type { ToolDefinition, ToolContext, ToolResult, ToolUiBlock } from "./types";

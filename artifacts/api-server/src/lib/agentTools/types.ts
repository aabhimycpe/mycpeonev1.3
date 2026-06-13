export type ToolContext = {
  businessId: number;
  userId: number;
  threadId: number;
  apiKey: string;
  model: string;
  signal: AbortSignal;
};

export type ToolUiBlock = {
  kind:
    | "candidates"
    | "comparison"
    | "outreach"
    | "clarify"
    | "candidate_detail"
    | "candidate_resume"
    | "file_artifact"
    | "emails"
    | "job_postings"
    | "extraction";
  payload: unknown;
};

export type ToolResult = {
  modelJson: unknown;
  uiBlock?: ToolUiBlock;
};

export type ToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  humanLabel: (args: Record<string, unknown>) => string;
  execute: (ctx: ToolContext, args: Record<string, unknown>) => Promise<ToolResult>;
};

// Resolve TS2308 ambiguities: these names are exported by both generated/api
// (as Zod schema constants) and generated/types (as TypeScript interfaces).
// The explicit re-exports below "win" over the wildcard re-exports and silence
// the ambiguity error — TypeScript skips the wildcard for these names.
export {
  BulkImportCandidatesBody,
  UploadPortalAssessmentVideoBody,
  GetCandidateResumeParams,
  StreamCandidateResumeFileParams,
  GenerateWorkflowResponse,
} from "./generated/api";
export * from "./generated/api";
export * from "./generated/types";

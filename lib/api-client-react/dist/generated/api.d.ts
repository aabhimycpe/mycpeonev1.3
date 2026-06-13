import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import type { ActivityList, AddToShortlistInput, AgentAiDraftTurnRequest, AgentDraftTurnResult, AgentTemplateList, AgentToolList, AgentWorkflowList, AgentWorkflowResponse, AiCredential, AiCredentialList, AiProvider, Application, ApplicationList, ApplyToJobInput, AssessmentAttemptReviewList, AssessmentDefinition, AssessmentList, AssessmentProfile, AssessmentProfileList, AssessmentSettings, BackfillEmbeddingsResult, BuiltinDepartment, BuiltinDepartmentList, BulkImportCandidatesBody, BulkStatusInput, BulkStatusResult, BusinessAgentList, BusinessAgentResponse, BusinessDetail, BusinessList, BusinessUser, BusinessUserList, Call, CallList, Candidate, CandidateDetail, CandidateList, CandidateRegisterInput, CandidateResumeUrl, ClientCompanyDetail, ClientCompanyList, ClientCompanySummary, ClientInterviewRequest, ClientInterviewRequestList, ClientListing, ClientMarketplaceListResponse, ClientMe, ClientRegisterInput, ClientShortlistItem, ClientShortlistResponse, CreateAgentInput, CreateApplicationInput, CreateAssessmentInput, CreateAssessmentProfileInput, CreateBusinessInput, CreateBusinessUserInput, CreateCallInput, CreateCandidateInput, CreateDepartmentInput, CreateIndustryInput, CreateInterviewRequestInput, CreateJobInput, CreateMessageTemplateInput, CreateNoteInput, CreatePlatformDbBackupInput, CreateQuestionBankItemInput, CurationInput, CurationResult, CurrentUser, DashboardSummary, DeleteAgent200, DeleteDepartment200, DeleteIntegration200, DeleteMessageTemplate200, DeletePlatformDbBackup200, DeletePlatformR2Config200, DeleteScrapingConfig200, DeleteWorkflow200, Department, DepartmentList, DistributionList, ErrorResponse, GenerateJDInput, GenerateQuestionsInput, GenerateQuestionsResult, GenerateWorkflowInput, GenerateWorkflowResponse, GeneratedJD, GetCandidateResumeParams, GetGmailAuthorizeUrl200, GetGmailAuthorizeUrlParams, GetMicrosoft365AuthorizeUrl200, GetMicrosoft365AuthorizeUrlParams, GmailOAuthCallbackParams, GmailOauthConfigStatus, GmailOauthConfigTestResult, HealthStatus, ImportQuestionsInput, ImportQuestionsResult, Industry, IndustryList, IntegrationsListResponse, Job, JobList, ListApplicationsParams, ListCandidatesParams, ListClientMarketplaceParams, ListJobsParams, ListMarketplaceParams, ListQuestionBankItemsParams, ListStaffInterviewRequestsParams, LoginInput, MarketplaceConfig, MarketplaceListResponse, MarketplaceListing, MessageTemplateList, MessageTemplateResponse, Microsoft365OAuthCallbackParams, Microsoft365OauthConfigStatus, Microsoft365OauthConfigTestResult, ModuleList, Note, NoteList, OkResponse, PlatformDbBackup, PlatformDbBackupList, PlatformR2Config, PortalApplication, PortalApplicationList, PortalAssessmentState, PortalJob, PortalJobList, PortalProfile, PromoteSharedResponse, PromoteToMarketplaceInput, PublishJobInput, PublishJobResult, QuestionBankItem, QuestionBankItemList, RankedCandidateList, RecomputeMarketplaceResult, RestorePlatformDbBackupInput, RestorePlatformDbBackupResult, RunWorkflowInput, ScrapingConfig, SearchCandidatesInput, SearchCandidatesResult, SearchMarketplaceInput, SearchMarketplaceResult, SetModulesInput, StaffInterviewRequest, StaffInterviewRequestList, StreamCandidateResumeFileParams, SubmitQuizInput, TestAiCredentialResult, TestR2ConfigResult, TestScrapingConfigResult, UpdateAgentInput, UpdateAiCredentialInput, UpdateAssessmentInput, UpdateAssessmentProfileInput, UpdateAssessmentSettingsInput, UpdateBuiltinDepartmentInput, UpdateBusinessUserInput, UpdateCandidateInput, UpdateClientSubscriptionInput, UpdateDepartmentInput, UpdateIndustryInput, UpdateInterviewRequestInput, UpdateJobInput, UpdateMarketplaceConfigInput, UpdateMarketplaceListingInput, UpdateMessageTemplateInput, UpdatePortalProfileInput, UpdateQuestionBankItemInput, UpdateStageInput, UploadPortalAssessmentVideoBody, UpsertAiCredentialInput, UpsertGmailOauthConfigInput, UpsertMicrosoft365OauthConfigInput, UpsertR2ConfigInput, UpsertScrapingConfigInput, UpsertWorkflowInput, WorkflowRunList, WorkflowRunResponse } from './api.schemas';
import { customFetch } from '../custom-fetch';
import type { ErrorType, BodyType } from '../custom-fetch';
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
export declare const getHealthCheckUrl: () => string;
/**
 * Returns server health status
 * @summary Health check
 */
export declare const healthCheck: (options?: RequestInit) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getLoginUrl: () => string;
/**
 * @summary Sign in with email and password
 */
export declare const login: (loginInput: LoginInput, options?: RequestInit) => Promise<CurrentUser>;
export declare const getLoginMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export type LoginMutationResult = NonNullable<Awaited<ReturnType<typeof login>>>;
export type LoginMutationBody = BodyType<LoginInput>;
export type LoginMutationError = ErrorType<ErrorResponse>;
/**
* @summary Sign in with email and password
*/
export declare const useLogin: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export declare const getLogoutUrl: () => string;
/**
 * @summary Sign out current user
 */
export declare const logout: (options?: RequestInit) => Promise<void>;
export declare const getLogoutMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
export type LogoutMutationResult = NonNullable<Awaited<ReturnType<typeof logout>>>;
export type LogoutMutationError = ErrorType<unknown>;
/**
* @summary Sign out current user
*/
export declare const useLogout: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
export declare const getRegisterCandidateUrl: () => string;
/**
 * @summary Self-signup for an external candidate account
 */
export declare const registerCandidate: (candidateRegisterInput: CandidateRegisterInput, options?: RequestInit) => Promise<CurrentUser>;
export declare const getRegisterCandidateMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerCandidate>>, TError, {
        data: BodyType<CandidateRegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof registerCandidate>>, TError, {
    data: BodyType<CandidateRegisterInput>;
}, TContext>;
export type RegisterCandidateMutationResult = NonNullable<Awaited<ReturnType<typeof registerCandidate>>>;
export type RegisterCandidateMutationBody = BodyType<CandidateRegisterInput>;
export type RegisterCandidateMutationError = ErrorType<ErrorResponse>;
/**
* @summary Self-signup for an external candidate account
*/
export declare const useRegisterCandidate: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerCandidate>>, TError, {
        data: BodyType<CandidateRegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof registerCandidate>>, TError, {
    data: BodyType<CandidateRegisterInput>;
}, TContext>;
export declare const getListPortalJobsUrl: () => string;
/**
 * @summary List published jobs visible to candidates
 */
export declare const listPortalJobs: (options?: RequestInit) => Promise<PortalJobList>;
export declare const getListPortalJobsQueryKey: () => readonly ["/api/portal/jobs"];
export declare const getListPortalJobsQueryOptions: <TData = Awaited<ReturnType<typeof listPortalJobs>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalJobs>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPortalJobs>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPortalJobsQueryResult = NonNullable<Awaited<ReturnType<typeof listPortalJobs>>>;
export type ListPortalJobsQueryError = ErrorType<unknown>;
/**
 * @summary List published jobs visible to candidates
 */
export declare function useListPortalJobs<TData = Awaited<ReturnType<typeof listPortalJobs>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalJobs>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPortalJobUrl: (id: number) => string;
/**
 * @summary Get a single published job
 */
export declare const getPortalJob: (id: number, options?: RequestInit) => Promise<PortalJob>;
export declare const getGetPortalJobQueryKey: (id: number) => readonly [`/api/portal/jobs/${number}`];
export declare const getGetPortalJobQueryOptions: <TData = Awaited<ReturnType<typeof getPortalJob>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalJob>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPortalJob>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPortalJobQueryResult = NonNullable<Awaited<ReturnType<typeof getPortalJob>>>;
export type GetPortalJobQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a single published job
 */
export declare function useGetPortalJob<TData = Awaited<ReturnType<typeof getPortalJob>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalJob>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getApplyToJobUrl: (id: number) => string;
/**
 * @summary Apply to a published job
 */
export declare const applyToJob: (id: number, applyToJobInput?: ApplyToJobInput, options?: RequestInit) => Promise<PortalApplication>;
export declare const getApplyToJobMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof applyToJob>>, TError, {
        id: number;
        data?: BodyType<ApplyToJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof applyToJob>>, TError, {
    id: number;
    data?: BodyType<ApplyToJobInput>;
}, TContext>;
export type ApplyToJobMutationResult = NonNullable<Awaited<ReturnType<typeof applyToJob>>>;
export type ApplyToJobMutationBody = BodyType<ApplyToJobInput> | undefined;
export type ApplyToJobMutationError = ErrorType<ErrorResponse>;
/**
* @summary Apply to a published job
*/
export declare const useApplyToJob: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof applyToJob>>, TError, {
        id: number;
        data?: BodyType<ApplyToJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof applyToJob>>, TError, {
    id: number;
    data?: BodyType<ApplyToJobInput>;
}, TContext>;
export declare const getGetPortalProfileUrl: () => string;
/**
 * @summary Get the signed-in candidate's profile
 */
export declare const getPortalProfile: (options?: RequestInit) => Promise<PortalProfile>;
export declare const getGetPortalProfileQueryKey: () => readonly ["/api/portal/profile"];
export declare const getGetPortalProfileQueryOptions: <TData = Awaited<ReturnType<typeof getPortalProfile>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPortalProfile>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPortalProfileQueryResult = NonNullable<Awaited<ReturnType<typeof getPortalProfile>>>;
export type GetPortalProfileQueryError = ErrorType<unknown>;
/**
 * @summary Get the signed-in candidate's profile
 */
export declare function useGetPortalProfile<TData = Awaited<ReturnType<typeof getPortalProfile>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdatePortalProfileUrl: () => string;
/**
 * @summary Update the signed-in candidate's profile
 */
export declare const updatePortalProfile: (updatePortalProfileInput: UpdatePortalProfileInput, options?: RequestInit) => Promise<PortalProfile>;
export declare const getUpdatePortalProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePortalProfile>>, TError, {
        data: BodyType<UpdatePortalProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updatePortalProfile>>, TError, {
    data: BodyType<UpdatePortalProfileInput>;
}, TContext>;
export type UpdatePortalProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updatePortalProfile>>>;
export type UpdatePortalProfileMutationBody = BodyType<UpdatePortalProfileInput>;
export type UpdatePortalProfileMutationError = ErrorType<unknown>;
/**
* @summary Update the signed-in candidate's profile
*/
export declare const useUpdatePortalProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updatePortalProfile>>, TError, {
        data: BodyType<UpdatePortalProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updatePortalProfile>>, TError, {
    data: BodyType<UpdatePortalProfileInput>;
}, TContext>;
export declare const getListPortalApplicationsUrl: () => string;
/**
 * @summary List the signed-in candidate's applications
 */
export declare const listPortalApplications: (options?: RequestInit) => Promise<PortalApplicationList>;
export declare const getListPortalApplicationsQueryKey: () => readonly ["/api/portal/applications"];
export declare const getListPortalApplicationsQueryOptions: <TData = Awaited<ReturnType<typeof listPortalApplications>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPortalApplications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPortalApplicationsQueryResult = NonNullable<Awaited<ReturnType<typeof listPortalApplications>>>;
export type ListPortalApplicationsQueryError = ErrorType<unknown>;
/**
 * @summary List the signed-in candidate's applications
 */
export declare function useListPortalApplications<TData = Awaited<ReturnType<typeof listPortalApplications>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListPortalIndustriesUrl: () => string;
/**
 * @summary List active industries available to the signed-in candidate
 */
export declare const listPortalIndustries: (options?: RequestInit) => Promise<IndustryList>;
export declare const getListPortalIndustriesQueryKey: () => readonly ["/api/portal/industries"];
export declare const getListPortalIndustriesQueryOptions: <TData = Awaited<ReturnType<typeof listPortalIndustries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalIndustries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPortalIndustries>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPortalIndustriesQueryResult = NonNullable<Awaited<ReturnType<typeof listPortalIndustries>>>;
export type ListPortalIndustriesQueryError = ErrorType<unknown>;
/**
 * @summary List active industries available to the signed-in candidate
 */
export declare function useListPortalIndustries<TData = Awaited<ReturnType<typeof listPortalIndustries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPortalIndustries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPortalAssessmentUrl: (id: number) => string;
/**
 * @summary Get the assessment state for one of the candidate's applications
 */
export declare const getPortalAssessment: (id: number, options?: RequestInit) => Promise<PortalAssessmentState>;
export declare const getGetPortalAssessmentQueryKey: (id: number) => readonly [`/api/portal/applications/${number}/assessment`];
export declare const getGetPortalAssessmentQueryOptions: <TData = Awaited<ReturnType<typeof getPortalAssessment>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalAssessment>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPortalAssessment>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPortalAssessmentQueryResult = NonNullable<Awaited<ReturnType<typeof getPortalAssessment>>>;
export type GetPortalAssessmentQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get the assessment state for one of the candidate's applications
 */
export declare function useGetPortalAssessment<TData = Awaited<ReturnType<typeof getPortalAssessment>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPortalAssessment>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getStartPortalAssessmentUrl: (id: number) => string;
/**
 * @summary Begin the assessment (generates the quiz questions on first call)
 */
export declare const startPortalAssessment: (id: number, options?: RequestInit) => Promise<PortalAssessmentState>;
export declare const getStartPortalAssessmentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof startPortalAssessment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof startPortalAssessment>>, TError, {
    id: number;
}, TContext>;
export type StartPortalAssessmentMutationResult = NonNullable<Awaited<ReturnType<typeof startPortalAssessment>>>;
export type StartPortalAssessmentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Begin the assessment (generates the quiz questions on first call)
*/
export declare const useStartPortalAssessment: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof startPortalAssessment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof startPortalAssessment>>, TError, {
    id: number;
}, TContext>;
export declare const getSubmitPortalQuizUrl: (id: number) => string;
/**
 * @summary Submit quiz answers for auto-grading
 */
export declare const submitPortalQuiz: (id: number, submitQuizInput: SubmitQuizInput, options?: RequestInit) => Promise<PortalAssessmentState>;
export declare const getSubmitPortalQuizMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPortalQuiz>>, TError, {
        id: number;
        data: BodyType<SubmitQuizInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitPortalQuiz>>, TError, {
    id: number;
    data: BodyType<SubmitQuizInput>;
}, TContext>;
export type SubmitPortalQuizMutationResult = NonNullable<Awaited<ReturnType<typeof submitPortalQuiz>>>;
export type SubmitPortalQuizMutationBody = BodyType<SubmitQuizInput>;
export type SubmitPortalQuizMutationError = ErrorType<ErrorResponse>;
/**
* @summary Submit quiz answers for auto-grading
*/
export declare const useSubmitPortalQuiz: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPortalQuiz>>, TError, {
        id: number;
        data: BodyType<SubmitQuizInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitPortalQuiz>>, TError, {
    id: number;
    data: BodyType<SubmitQuizInput>;
}, TContext>;
export declare const getUploadPortalAssessmentVideoUrl: (id: number) => string;
/**
 * Accepts multipart/form-data with a single `file` (webm/mp4) and the `questionIndex` of the video prompt being answered.
 * @summary Upload a recorded video answer for one assessment question
 */
export declare const uploadPortalAssessmentVideo: (id: number, uploadPortalAssessmentVideoBody: UploadPortalAssessmentVideoBody, options?: RequestInit) => Promise<PortalAssessmentState>;
export declare const getUploadPortalAssessmentVideoMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadPortalAssessmentVideo>>, TError, {
        id: number;
        data: BodyType<UploadPortalAssessmentVideoBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof uploadPortalAssessmentVideo>>, TError, {
    id: number;
    data: BodyType<UploadPortalAssessmentVideoBody>;
}, TContext>;
export type UploadPortalAssessmentVideoMutationResult = NonNullable<Awaited<ReturnType<typeof uploadPortalAssessmentVideo>>>;
export type UploadPortalAssessmentVideoMutationBody = BodyType<UploadPortalAssessmentVideoBody>;
export type UploadPortalAssessmentVideoMutationError = ErrorType<ErrorResponse>;
/**
* @summary Upload a recorded video answer for one assessment question
*/
export declare const useUploadPortalAssessmentVideo: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadPortalAssessmentVideo>>, TError, {
        id: number;
        data: BodyType<UploadPortalAssessmentVideoBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof uploadPortalAssessmentVideo>>, TError, {
    id: number;
    data: BodyType<UploadPortalAssessmentVideoBody>;
}, TContext>;
export declare const getListAssessmentsUrl: () => string;
/**
 * @summary List assessment definitions for the business
 */
export declare const listAssessments: (options?: RequestInit) => Promise<AssessmentList>;
export declare const getListAssessmentsQueryKey: () => readonly ["/api/assessments"];
export declare const getListAssessmentsQueryOptions: <TData = Awaited<ReturnType<typeof listAssessments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAssessments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAssessments>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAssessmentsQueryResult = NonNullable<Awaited<ReturnType<typeof listAssessments>>>;
export type ListAssessmentsQueryError = ErrorType<unknown>;
/**
 * @summary List assessment definitions for the business
 */
export declare function useListAssessments<TData = Awaited<ReturnType<typeof listAssessments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAssessments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateAssessmentUrl: () => string;
/**
 * @summary Create an assessment definition
 */
export declare const createAssessment: (createAssessmentInput: CreateAssessmentInput, options?: RequestInit) => Promise<AssessmentDefinition>;
export declare const getCreateAssessmentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAssessment>>, TError, {
        data: BodyType<CreateAssessmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAssessment>>, TError, {
    data: BodyType<CreateAssessmentInput>;
}, TContext>;
export type CreateAssessmentMutationResult = NonNullable<Awaited<ReturnType<typeof createAssessment>>>;
export type CreateAssessmentMutationBody = BodyType<CreateAssessmentInput>;
export type CreateAssessmentMutationError = ErrorType<unknown>;
/**
* @summary Create an assessment definition
*/
export declare const useCreateAssessment: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAssessment>>, TError, {
        data: BodyType<CreateAssessmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAssessment>>, TError, {
    data: BodyType<CreateAssessmentInput>;
}, TContext>;
export declare const getUpdateAssessmentUrl: (id: number) => string;
/**
 * @summary Update an assessment definition
 */
export declare const updateAssessment: (id: number, updateAssessmentInput: UpdateAssessmentInput, options?: RequestInit) => Promise<AssessmentDefinition>;
export declare const getUpdateAssessmentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessment>>, TError, {
        id: number;
        data: BodyType<UpdateAssessmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAssessment>>, TError, {
    id: number;
    data: BodyType<UpdateAssessmentInput>;
}, TContext>;
export type UpdateAssessmentMutationResult = NonNullable<Awaited<ReturnType<typeof updateAssessment>>>;
export type UpdateAssessmentMutationBody = BodyType<UpdateAssessmentInput>;
export type UpdateAssessmentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update an assessment definition
*/
export declare const useUpdateAssessment: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessment>>, TError, {
        id: number;
        data: BodyType<UpdateAssessmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAssessment>>, TError, {
    id: number;
    data: BodyType<UpdateAssessmentInput>;
}, TContext>;
export declare const getDeleteAssessmentUrl: (id: number) => string;
/**
 * @summary Delete an assessment definition
 */
export declare const deleteAssessment: (id: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteAssessmentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAssessment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAssessment>>, TError, {
    id: number;
}, TContext>;
export type DeleteAssessmentMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAssessment>>>;
export type DeleteAssessmentMutationError = ErrorType<unknown>;
/**
* @summary Delete an assessment definition
*/
export declare const useDeleteAssessment: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAssessment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAssessment>>, TError, {
    id: number;
}, TContext>;
export declare const getListCandidateAssessmentAttemptsUrl: (candidateId: number) => string;
/**
 * @summary List a candidate's assessment attempts with results for staff review
 */
export declare const listCandidateAssessmentAttempts: (candidateId: number, options?: RequestInit) => Promise<AssessmentAttemptReviewList>;
export declare const getListCandidateAssessmentAttemptsQueryKey: (candidateId: number) => readonly [`/api/candidates/${number}/assessment-attempts`];
export declare const getListCandidateAssessmentAttemptsQueryOptions: <TData = Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>, TError = ErrorType<unknown>>(candidateId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCandidateAssessmentAttemptsQueryResult = NonNullable<Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>>;
export type ListCandidateAssessmentAttemptsQueryError = ErrorType<unknown>;
/**
 * @summary List a candidate's assessment attempts with results for staff review
 */
export declare function useListCandidateAssessmentAttempts<TData = Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>, TError = ErrorType<unknown>>(candidateId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateAssessmentAttempts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListAssessmentProfilesUrl: () => string;
/**
 * @summary List L&D assessment profiles for the business
 */
export declare const listAssessmentProfiles: (options?: RequestInit) => Promise<AssessmentProfileList>;
export declare const getListAssessmentProfilesQueryKey: () => readonly ["/api/ld/assessment-profiles"];
export declare const getListAssessmentProfilesQueryOptions: <TData = Awaited<ReturnType<typeof listAssessmentProfiles>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAssessmentProfiles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAssessmentProfiles>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAssessmentProfilesQueryResult = NonNullable<Awaited<ReturnType<typeof listAssessmentProfiles>>>;
export type ListAssessmentProfilesQueryError = ErrorType<unknown>;
/**
 * @summary List L&D assessment profiles for the business
 */
export declare function useListAssessmentProfiles<TData = Awaited<ReturnType<typeof listAssessmentProfiles>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAssessmentProfiles>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateAssessmentProfileUrl: () => string;
/**
 * @summary Create an assessment profile
 */
export declare const createAssessmentProfile: (createAssessmentProfileInput: CreateAssessmentProfileInput, options?: RequestInit) => Promise<AssessmentProfile>;
export declare const getCreateAssessmentProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAssessmentProfile>>, TError, {
        data: BodyType<CreateAssessmentProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAssessmentProfile>>, TError, {
    data: BodyType<CreateAssessmentProfileInput>;
}, TContext>;
export type CreateAssessmentProfileMutationResult = NonNullable<Awaited<ReturnType<typeof createAssessmentProfile>>>;
export type CreateAssessmentProfileMutationBody = BodyType<CreateAssessmentProfileInput>;
export type CreateAssessmentProfileMutationError = ErrorType<unknown>;
/**
* @summary Create an assessment profile
*/
export declare const useCreateAssessmentProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAssessmentProfile>>, TError, {
        data: BodyType<CreateAssessmentProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAssessmentProfile>>, TError, {
    data: BodyType<CreateAssessmentProfileInput>;
}, TContext>;
export declare const getUpdateAssessmentProfileUrl: (id: number) => string;
/**
 * @summary Update an assessment profile
 */
export declare const updateAssessmentProfile: (id: number, updateAssessmentProfileInput: UpdateAssessmentProfileInput, options?: RequestInit) => Promise<AssessmentProfile>;
export declare const getUpdateAssessmentProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentProfile>>, TError, {
        id: number;
        data: BodyType<UpdateAssessmentProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentProfile>>, TError, {
    id: number;
    data: BodyType<UpdateAssessmentProfileInput>;
}, TContext>;
export type UpdateAssessmentProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updateAssessmentProfile>>>;
export type UpdateAssessmentProfileMutationBody = BodyType<UpdateAssessmentProfileInput>;
export type UpdateAssessmentProfileMutationError = ErrorType<unknown>;
/**
* @summary Update an assessment profile
*/
export declare const useUpdateAssessmentProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentProfile>>, TError, {
        id: number;
        data: BodyType<UpdateAssessmentProfileInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAssessmentProfile>>, TError, {
    id: number;
    data: BodyType<UpdateAssessmentProfileInput>;
}, TContext>;
export declare const getDeleteAssessmentProfileUrl: (id: number) => string;
/**
 * @summary Delete an assessment profile
 */
export declare const deleteAssessmentProfile: (id: number, options?: RequestInit) => Promise<OkResponse>;
export declare const getDeleteAssessmentProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAssessmentProfile>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAssessmentProfile>>, TError, {
    id: number;
}, TContext>;
export type DeleteAssessmentProfileMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAssessmentProfile>>>;
export type DeleteAssessmentProfileMutationError = ErrorType<unknown>;
/**
* @summary Delete an assessment profile
*/
export declare const useDeleteAssessmentProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAssessmentProfile>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAssessmentProfile>>, TError, {
    id: number;
}, TContext>;
export declare const getListProfileItemsUrl: (id: number) => string;
/**
 * @summary List the curated bank items for a profile
 */
export declare const listProfileItems: (id: number, options?: RequestInit) => Promise<QuestionBankItemList>;
export declare const getListProfileItemsQueryKey: (id: number) => readonly [`/api/ld/assessment-profiles/${number}/items`];
export declare const getListProfileItemsQueryOptions: <TData = Awaited<ReturnType<typeof listProfileItems>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listProfileItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listProfileItems>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListProfileItemsQueryResult = NonNullable<Awaited<ReturnType<typeof listProfileItems>>>;
export type ListProfileItemsQueryError = ErrorType<unknown>;
/**
 * @summary List the curated bank items for a profile
 */
export declare function useListProfileItems<TData = Awaited<ReturnType<typeof listProfileItems>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listProfileItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSetProfileItemsUrl: (id: number) => string;
/**
 * @summary Replace the curated bank item set for a profile
 */
export declare const setProfileItems: (id: number, curationInput: CurationInput, options?: RequestInit) => Promise<CurationResult>;
export declare const getSetProfileItemsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setProfileItems>>, TError, {
        id: number;
        data: BodyType<CurationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setProfileItems>>, TError, {
    id: number;
    data: BodyType<CurationInput>;
}, TContext>;
export type SetProfileItemsMutationResult = NonNullable<Awaited<ReturnType<typeof setProfileItems>>>;
export type SetProfileItemsMutationBody = BodyType<CurationInput>;
export type SetProfileItemsMutationError = ErrorType<unknown>;
/**
* @summary Replace the curated bank item set for a profile
*/
export declare const useSetProfileItems: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setProfileItems>>, TError, {
        id: number;
        data: BodyType<CurationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setProfileItems>>, TError, {
    id: number;
    data: BodyType<CurationInput>;
}, TContext>;
export declare const getListQuestionBankItemsUrl: (params?: ListQuestionBankItemsParams) => string;
/**
 * @summary List question bank items
 */
export declare const listQuestionBankItems: (params?: ListQuestionBankItemsParams, options?: RequestInit) => Promise<QuestionBankItemList>;
export declare const getListQuestionBankItemsQueryKey: (params?: ListQuestionBankItemsParams) => readonly ["/api/ld/question-bank", ...ListQuestionBankItemsParams[]];
export declare const getListQuestionBankItemsQueryOptions: <TData = Awaited<ReturnType<typeof listQuestionBankItems>>, TError = ErrorType<unknown>>(params?: ListQuestionBankItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listQuestionBankItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listQuestionBankItems>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListQuestionBankItemsQueryResult = NonNullable<Awaited<ReturnType<typeof listQuestionBankItems>>>;
export type ListQuestionBankItemsQueryError = ErrorType<unknown>;
/**
 * @summary List question bank items
 */
export declare function useListQuestionBankItems<TData = Awaited<ReturnType<typeof listQuestionBankItems>>, TError = ErrorType<unknown>>(params?: ListQuestionBankItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listQuestionBankItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateQuestionBankItemUrl: () => string;
/**
 * @summary Author a single question bank item
 */
export declare const createQuestionBankItem: (createQuestionBankItemInput: CreateQuestionBankItemInput, options?: RequestInit) => Promise<QuestionBankItem>;
export declare const getCreateQuestionBankItemMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createQuestionBankItem>>, TError, {
        data: BodyType<CreateQuestionBankItemInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createQuestionBankItem>>, TError, {
    data: BodyType<CreateQuestionBankItemInput>;
}, TContext>;
export type CreateQuestionBankItemMutationResult = NonNullable<Awaited<ReturnType<typeof createQuestionBankItem>>>;
export type CreateQuestionBankItemMutationBody = BodyType<CreateQuestionBankItemInput>;
export type CreateQuestionBankItemMutationError = ErrorType<unknown>;
/**
* @summary Author a single question bank item
*/
export declare const useCreateQuestionBankItem: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createQuestionBankItem>>, TError, {
        data: BodyType<CreateQuestionBankItemInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createQuestionBankItem>>, TError, {
    data: BodyType<CreateQuestionBankItemInput>;
}, TContext>;
export declare const getUpdateQuestionBankItemUrl: (id: number) => string;
/**
 * @summary Edit a question bank item
 */
export declare const updateQuestionBankItem: (id: number, updateQuestionBankItemInput: UpdateQuestionBankItemInput, options?: RequestInit) => Promise<QuestionBankItem>;
export declare const getUpdateQuestionBankItemMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateQuestionBankItem>>, TError, {
        id: number;
        data: BodyType<UpdateQuestionBankItemInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateQuestionBankItem>>, TError, {
    id: number;
    data: BodyType<UpdateQuestionBankItemInput>;
}, TContext>;
export type UpdateQuestionBankItemMutationResult = NonNullable<Awaited<ReturnType<typeof updateQuestionBankItem>>>;
export type UpdateQuestionBankItemMutationBody = BodyType<UpdateQuestionBankItemInput>;
export type UpdateQuestionBankItemMutationError = ErrorType<unknown>;
/**
* @summary Edit a question bank item
*/
export declare const useUpdateQuestionBankItem: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateQuestionBankItem>>, TError, {
        id: number;
        data: BodyType<UpdateQuestionBankItemInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateQuestionBankItem>>, TError, {
    id: number;
    data: BodyType<UpdateQuestionBankItemInput>;
}, TContext>;
export declare const getBulkSetQuestionStatusUrl: () => string;
/**
 * @summary Bulk approve/archive/move question bank items
 */
export declare const bulkSetQuestionStatus: (bulkStatusInput: BulkStatusInput, options?: RequestInit) => Promise<BulkStatusResult>;
export declare const getBulkSetQuestionStatusMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkSetQuestionStatus>>, TError, {
        data: BodyType<BulkStatusInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof bulkSetQuestionStatus>>, TError, {
    data: BodyType<BulkStatusInput>;
}, TContext>;
export type BulkSetQuestionStatusMutationResult = NonNullable<Awaited<ReturnType<typeof bulkSetQuestionStatus>>>;
export type BulkSetQuestionStatusMutationBody = BodyType<BulkStatusInput>;
export type BulkSetQuestionStatusMutationError = ErrorType<unknown>;
/**
* @summary Bulk approve/archive/move question bank items
*/
export declare const useBulkSetQuestionStatus: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkSetQuestionStatus>>, TError, {
        data: BodyType<BulkStatusInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof bulkSetQuestionStatus>>, TError, {
    data: BodyType<BulkStatusInput>;
}, TContext>;
export declare const getImportQuestionBankItemsUrl: () => string;
/**
 * @summary Bulk import questions (dry-run or commit)
 */
export declare const importQuestionBankItems: (importQuestionsInput: ImportQuestionsInput, options?: RequestInit) => Promise<ImportQuestionsResult>;
export declare const getImportQuestionBankItemsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof importQuestionBankItems>>, TError, {
        data: BodyType<ImportQuestionsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof importQuestionBankItems>>, TError, {
    data: BodyType<ImportQuestionsInput>;
}, TContext>;
export type ImportQuestionBankItemsMutationResult = NonNullable<Awaited<ReturnType<typeof importQuestionBankItems>>>;
export type ImportQuestionBankItemsMutationBody = BodyType<ImportQuestionsInput>;
export type ImportQuestionBankItemsMutationError = ErrorType<unknown>;
/**
* @summary Bulk import questions (dry-run or commit)
*/
export declare const useImportQuestionBankItems: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof importQuestionBankItems>>, TError, {
        data: BodyType<ImportQuestionsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof importQuestionBankItems>>, TError, {
    data: BodyType<ImportQuestionsInput>;
}, TContext>;
export declare const getGenerateQuestionBankItemsUrl: () => string;
/**
 * @summary AI-generate a batch of candidate questions into the review queue
 */
export declare const generateQuestionBankItems: (generateQuestionsInput: GenerateQuestionsInput, options?: RequestInit) => Promise<GenerateQuestionsResult>;
export declare const getGenerateQuestionBankItemsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateQuestionBankItems>>, TError, {
        data: BodyType<GenerateQuestionsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateQuestionBankItems>>, TError, {
    data: BodyType<GenerateQuestionsInput>;
}, TContext>;
export type GenerateQuestionBankItemsMutationResult = NonNullable<Awaited<ReturnType<typeof generateQuestionBankItems>>>;
export type GenerateQuestionBankItemsMutationBody = BodyType<GenerateQuestionsInput>;
export type GenerateQuestionBankItemsMutationError = ErrorType<unknown>;
/**
* @summary AI-generate a batch of candidate questions into the review queue
*/
export declare const useGenerateQuestionBankItems: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateQuestionBankItems>>, TError, {
        data: BodyType<GenerateQuestionsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateQuestionBankItems>>, TError, {
    data: BodyType<GenerateQuestionsInput>;
}, TContext>;
export declare const getGetAssessmentSettingsUrl: () => string;
/**
 * @summary Get the business screening policy
 */
export declare const getAssessmentSettings: (options?: RequestInit) => Promise<AssessmentSettings>;
export declare const getGetAssessmentSettingsQueryKey: () => readonly ["/api/ld/assessment-settings"];
export declare const getGetAssessmentSettingsQueryOptions: <TData = Awaited<ReturnType<typeof getAssessmentSettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAssessmentSettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAssessmentSettings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAssessmentSettingsQueryResult = NonNullable<Awaited<ReturnType<typeof getAssessmentSettings>>>;
export type GetAssessmentSettingsQueryError = ErrorType<unknown>;
/**
 * @summary Get the business screening policy
 */
export declare function useGetAssessmentSettings<TData = Awaited<ReturnType<typeof getAssessmentSettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAssessmentSettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateAssessmentSettingsUrl: () => string;
/**
 * @summary Update the business screening policy
 */
export declare const updateAssessmentSettings: (updateAssessmentSettingsInput: UpdateAssessmentSettingsInput, options?: RequestInit) => Promise<AssessmentSettings>;
export declare const getUpdateAssessmentSettingsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentSettings>>, TError, {
        data: BodyType<UpdateAssessmentSettingsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentSettings>>, TError, {
    data: BodyType<UpdateAssessmentSettingsInput>;
}, TContext>;
export type UpdateAssessmentSettingsMutationResult = NonNullable<Awaited<ReturnType<typeof updateAssessmentSettings>>>;
export type UpdateAssessmentSettingsMutationBody = BodyType<UpdateAssessmentSettingsInput>;
export type UpdateAssessmentSettingsMutationError = ErrorType<unknown>;
/**
* @summary Update the business screening policy
*/
export declare const useUpdateAssessmentSettings: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAssessmentSettings>>, TError, {
        data: BodyType<UpdateAssessmentSettingsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAssessmentSettings>>, TError, {
    data: BodyType<UpdateAssessmentSettingsInput>;
}, TContext>;
export declare const getListMarketplaceUrl: (params?: ListMarketplaceParams) => string;
/**
 * @summary Browse the business's talent pool (staff, full tier)
 */
export declare const listMarketplace: (params?: ListMarketplaceParams, options?: RequestInit) => Promise<MarketplaceListResponse>;
export declare const getListMarketplaceQueryKey: (params?: ListMarketplaceParams) => readonly ["/api/marketplace", ...ListMarketplaceParams[]];
export declare const getListMarketplaceQueryOptions: <TData = Awaited<ReturnType<typeof listMarketplace>>, TError = ErrorType<unknown>>(params?: ListMarketplaceParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMarketplace>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listMarketplace>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListMarketplaceQueryResult = NonNullable<Awaited<ReturnType<typeof listMarketplace>>>;
export type ListMarketplaceQueryError = ErrorType<unknown>;
/**
 * @summary Browse the business's talent pool (staff, full tier)
 */
export declare function useListMarketplace<TData = Awaited<ReturnType<typeof listMarketplace>>, TError = ErrorType<unknown>>(params?: ListMarketplaceParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMarketplace>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getPromoteToMarketplaceUrl: () => string;
/**
 * @summary Manually add (promote) a candidate to the talent pool
 */
export declare const promoteToMarketplace: (promoteToMarketplaceInput: PromoteToMarketplaceInput, options?: RequestInit) => Promise<MarketplaceListing>;
export declare const getPromoteToMarketplaceMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof promoteToMarketplace>>, TError, {
        data: BodyType<PromoteToMarketplaceInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof promoteToMarketplace>>, TError, {
    data: BodyType<PromoteToMarketplaceInput>;
}, TContext>;
export type PromoteToMarketplaceMutationResult = NonNullable<Awaited<ReturnType<typeof promoteToMarketplace>>>;
export type PromoteToMarketplaceMutationBody = BodyType<PromoteToMarketplaceInput>;
export type PromoteToMarketplaceMutationError = ErrorType<ErrorResponse>;
/**
* @summary Manually add (promote) a candidate to the talent pool
*/
export declare const usePromoteToMarketplace: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof promoteToMarketplace>>, TError, {
        data: BodyType<PromoteToMarketplaceInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof promoteToMarketplace>>, TError, {
    data: BodyType<PromoteToMarketplaceInput>;
}, TContext>;
export declare const getGetMarketplaceConfigUrl: () => string;
/**
 * @summary Get the business's qualification configuration
 */
export declare const getMarketplaceConfig: (options?: RequestInit) => Promise<MarketplaceConfig>;
export declare const getGetMarketplaceConfigQueryKey: () => readonly ["/api/marketplace/config"];
export declare const getGetMarketplaceConfigQueryOptions: <TData = Awaited<ReturnType<typeof getMarketplaceConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceConfig>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMarketplaceConfigQueryResult = NonNullable<Awaited<ReturnType<typeof getMarketplaceConfig>>>;
export type GetMarketplaceConfigQueryError = ErrorType<unknown>;
/**
 * @summary Get the business's qualification configuration
 */
export declare function useGetMarketplaceConfig<TData = Awaited<ReturnType<typeof getMarketplaceConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateMarketplaceConfigUrl: () => string;
/**
 * @summary Update the business's qualification configuration
 */
export declare const updateMarketplaceConfig: (updateMarketplaceConfigInput: UpdateMarketplaceConfigInput, options?: RequestInit) => Promise<MarketplaceConfig>;
export declare const getUpdateMarketplaceConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceConfig>>, TError, {
        data: BodyType<UpdateMarketplaceConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceConfig>>, TError, {
    data: BodyType<UpdateMarketplaceConfigInput>;
}, TContext>;
export type UpdateMarketplaceConfigMutationResult = NonNullable<Awaited<ReturnType<typeof updateMarketplaceConfig>>>;
export type UpdateMarketplaceConfigMutationBody = BodyType<UpdateMarketplaceConfigInput>;
export type UpdateMarketplaceConfigMutationError = ErrorType<unknown>;
/**
* @summary Update the business's qualification configuration
*/
export declare const useUpdateMarketplaceConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceConfig>>, TError, {
        data: BodyType<UpdateMarketplaceConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateMarketplaceConfig>>, TError, {
    data: BodyType<UpdateMarketplaceConfigInput>;
}, TContext>;
export declare const getRecomputeMarketplaceUrl: () => string;
/**
 * @summary Recompute qualification for every candidate in the business
 */
export declare const recomputeMarketplace: (options?: RequestInit) => Promise<RecomputeMarketplaceResult>;
export declare const getRecomputeMarketplaceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recomputeMarketplace>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof recomputeMarketplace>>, TError, void, TContext>;
export type RecomputeMarketplaceMutationResult = NonNullable<Awaited<ReturnType<typeof recomputeMarketplace>>>;
export type RecomputeMarketplaceMutationError = ErrorType<unknown>;
/**
* @summary Recompute qualification for every candidate in the business
*/
export declare const useRecomputeMarketplace: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recomputeMarketplace>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof recomputeMarketplace>>, TError, void, TContext>;
export declare const getSearchMarketplaceUrl: () => string;
/**
 * Embeds the natural-language query and ranks talent-pool listings by the semantic relevance of their linked candidate's resume. Respects visibility scoping and the same facet filters as the browse endpoint.
 * @summary Smart semantic search across the talent pool (staff, full tier)
 */
export declare const searchMarketplace: (searchMarketplaceInput: SearchMarketplaceInput, options?: RequestInit) => Promise<SearchMarketplaceResult>;
export declare const getSearchMarketplaceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof searchMarketplace>>, TError, {
        data: BodyType<SearchMarketplaceInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof searchMarketplace>>, TError, {
    data: BodyType<SearchMarketplaceInput>;
}, TContext>;
export type SearchMarketplaceMutationResult = NonNullable<Awaited<ReturnType<typeof searchMarketplace>>>;
export type SearchMarketplaceMutationBody = BodyType<SearchMarketplaceInput>;
export type SearchMarketplaceMutationError = ErrorType<unknown>;
/**
* @summary Smart semantic search across the talent pool (staff, full tier)
*/
export declare const useSearchMarketplace: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof searchMarketplace>>, TError, {
        data: BodyType<SearchMarketplaceInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof searchMarketplace>>, TError, {
    data: BodyType<SearchMarketplaceInput>;
}, TContext>;
export declare const getGetMarketplaceListingUrl: (id: number) => string;
/**
 * @summary Get a single talent-pool listing (full tier)
 */
export declare const getMarketplaceListing: (id: number, options?: RequestInit) => Promise<MarketplaceListing>;
export declare const getGetMarketplaceListingQueryKey: (id: number) => readonly [`/api/marketplace/${number}`];
export declare const getGetMarketplaceListingQueryOptions: <TData = Awaited<ReturnType<typeof getMarketplaceListing>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceListing>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceListing>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMarketplaceListingQueryResult = NonNullable<Awaited<ReturnType<typeof getMarketplaceListing>>>;
export type GetMarketplaceListingQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a single talent-pool listing (full tier)
 */
export declare function useGetMarketplaceListing<TData = Awaited<ReturnType<typeof getMarketplaceListing>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMarketplaceListing>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateMarketplaceListingUrl: (id: number) => string;
/**
 * @summary Curate a listing (availability, override, profile fields)
 */
export declare const updateMarketplaceListing: (id: number, updateMarketplaceListingInput: UpdateMarketplaceListingInput, options?: RequestInit) => Promise<MarketplaceListing>;
export declare const getUpdateMarketplaceListingMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceListing>>, TError, {
        id: number;
        data: BodyType<UpdateMarketplaceListingInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceListing>>, TError, {
    id: number;
    data: BodyType<UpdateMarketplaceListingInput>;
}, TContext>;
export type UpdateMarketplaceListingMutationResult = NonNullable<Awaited<ReturnType<typeof updateMarketplaceListing>>>;
export type UpdateMarketplaceListingMutationBody = BodyType<UpdateMarketplaceListingInput>;
export type UpdateMarketplaceListingMutationError = ErrorType<ErrorResponse>;
/**
* @summary Curate a listing (availability, override, profile fields)
*/
export declare const useUpdateMarketplaceListing: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMarketplaceListing>>, TError, {
        id: number;
        data: BodyType<UpdateMarketplaceListingInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateMarketplaceListing>>, TError, {
    id: number;
    data: BodyType<UpdateMarketplaceListingInput>;
}, TContext>;
export declare const getSummarizeMarketplaceListingUrl: (id: number) => string;
/**
 * @summary Regenerate the AI headline + summary for a listing
 */
export declare const summarizeMarketplaceListing: (id: number, options?: RequestInit) => Promise<MarketplaceListing>;
export declare const getSummarizeMarketplaceListingMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof summarizeMarketplaceListing>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof summarizeMarketplaceListing>>, TError, {
    id: number;
}, TContext>;
export type SummarizeMarketplaceListingMutationResult = NonNullable<Awaited<ReturnType<typeof summarizeMarketplaceListing>>>;
export type SummarizeMarketplaceListingMutationError = ErrorType<ErrorResponse>;
/**
* @summary Regenerate the AI headline + summary for a listing
*/
export declare const useSummarizeMarketplaceListing: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof summarizeMarketplaceListing>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof summarizeMarketplaceListing>>, TError, {
    id: number;
}, TContext>;
export declare const getRegisterClientUrl: () => string;
/**
 * @summary Self-signup for a US client company account
 */
export declare const registerClient: (clientRegisterInput: ClientRegisterInput, options?: RequestInit) => Promise<CurrentUser>;
export declare const getRegisterClientMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerClient>>, TError, {
        data: BodyType<ClientRegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof registerClient>>, TError, {
    data: BodyType<ClientRegisterInput>;
}, TContext>;
export type RegisterClientMutationResult = NonNullable<Awaited<ReturnType<typeof registerClient>>>;
export type RegisterClientMutationBody = BodyType<ClientRegisterInput>;
export type RegisterClientMutationError = ErrorType<ErrorResponse>;
/**
* @summary Self-signup for a US client company account
*/
export declare const useRegisterClient: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerClient>>, TError, {
        data: BodyType<ClientRegisterInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof registerClient>>, TError, {
    data: BodyType<ClientRegisterInput>;
}, TContext>;
export declare const getGetClientMeUrl: () => string;
/**
 * @summary Get the signed-in client's company + subscription state
 */
export declare const getClientMe: (options?: RequestInit) => Promise<ClientMe>;
export declare const getGetClientMeQueryKey: () => readonly ["/api/client/me"];
export declare const getGetClientMeQueryOptions: <TData = Awaited<ReturnType<typeof getClientMe>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getClientMe>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetClientMeQueryResult = NonNullable<Awaited<ReturnType<typeof getClientMe>>>;
export type GetClientMeQueryError = ErrorType<unknown>;
/**
 * @summary Get the signed-in client's company + subscription state
 */
export declare function useGetClientMe<TData = Awaited<ReturnType<typeof getClientMe>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListClientMarketplaceUrl: (params?: ListClientMarketplaceParams) => string;
/**
 * @summary Browse MyCPE's talent pool (teaser by default, full when subscribed)
 */
export declare const listClientMarketplace: (params?: ListClientMarketplaceParams, options?: RequestInit) => Promise<ClientMarketplaceListResponse>;
export declare const getListClientMarketplaceQueryKey: (params?: ListClientMarketplaceParams) => readonly ["/api/client/marketplace", ...ListClientMarketplaceParams[]];
export declare const getListClientMarketplaceQueryOptions: <TData = Awaited<ReturnType<typeof listClientMarketplace>>, TError = ErrorType<unknown>>(params?: ListClientMarketplaceParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientMarketplace>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listClientMarketplace>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListClientMarketplaceQueryResult = NonNullable<Awaited<ReturnType<typeof listClientMarketplace>>>;
export type ListClientMarketplaceQueryError = ErrorType<unknown>;
/**
 * @summary Browse MyCPE's talent pool (teaser by default, full when subscribed)
 */
export declare function useListClientMarketplace<TData = Awaited<ReturnType<typeof listClientMarketplace>>, TError = ErrorType<unknown>>(params?: ListClientMarketplaceParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientMarketplace>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetClientMarketplaceListingUrl: (id: number) => string;
/**
 * @summary Get a single listing (teaser, or full when subscribed)
 */
export declare const getClientMarketplaceListing: (id: number, options?: RequestInit) => Promise<ClientListing>;
export declare const getGetClientMarketplaceListingQueryKey: (id: number) => readonly [`/api/client/marketplace/${number}`];
export declare const getGetClientMarketplaceListingQueryOptions: <TData = Awaited<ReturnType<typeof getClientMarketplaceListing>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientMarketplaceListing>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getClientMarketplaceListing>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetClientMarketplaceListingQueryResult = NonNullable<Awaited<ReturnType<typeof getClientMarketplaceListing>>>;
export type GetClientMarketplaceListingQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a single listing (teaser, or full when subscribed)
 */
export declare function useGetClientMarketplaceListing<TData = Awaited<ReturnType<typeof getClientMarketplaceListing>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientMarketplaceListing>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListClientShortlistUrl: () => string;
/**
 * @summary List the client company's shortlisted listings
 */
export declare const listClientShortlist: (options?: RequestInit) => Promise<ClientShortlistResponse>;
export declare const getListClientShortlistQueryKey: () => readonly ["/api/client/shortlist"];
export declare const getListClientShortlistQueryOptions: <TData = Awaited<ReturnType<typeof listClientShortlist>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientShortlist>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listClientShortlist>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListClientShortlistQueryResult = NonNullable<Awaited<ReturnType<typeof listClientShortlist>>>;
export type ListClientShortlistQueryError = ErrorType<unknown>;
/**
 * @summary List the client company's shortlisted listings
 */
export declare function useListClientShortlist<TData = Awaited<ReturnType<typeof listClientShortlist>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientShortlist>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getAddToClientShortlistUrl: () => string;
/**
 * @summary Add a listing to the shortlist (subscription required)
 */
export declare const addToClientShortlist: (addToShortlistInput: AddToShortlistInput, options?: RequestInit) => Promise<ClientShortlistItem>;
export declare const getAddToClientShortlistMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addToClientShortlist>>, TError, {
        data: BodyType<AddToShortlistInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof addToClientShortlist>>, TError, {
    data: BodyType<AddToShortlistInput>;
}, TContext>;
export type AddToClientShortlistMutationResult = NonNullable<Awaited<ReturnType<typeof addToClientShortlist>>>;
export type AddToClientShortlistMutationBody = BodyType<AddToShortlistInput>;
export type AddToClientShortlistMutationError = ErrorType<ErrorResponse>;
/**
* @summary Add a listing to the shortlist (subscription required)
*/
export declare const useAddToClientShortlist: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addToClientShortlist>>, TError, {
        data: BodyType<AddToShortlistInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof addToClientShortlist>>, TError, {
    data: BodyType<AddToShortlistInput>;
}, TContext>;
export declare const getRemoveFromClientShortlistUrl: (listingId: number) => string;
/**
 * @summary Remove a listing from the shortlist
 */
export declare const removeFromClientShortlist: (listingId: number, options?: RequestInit) => Promise<void>;
export declare const getRemoveFromClientShortlistMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeFromClientShortlist>>, TError, {
        listingId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof removeFromClientShortlist>>, TError, {
    listingId: number;
}, TContext>;
export type RemoveFromClientShortlistMutationResult = NonNullable<Awaited<ReturnType<typeof removeFromClientShortlist>>>;
export type RemoveFromClientShortlistMutationError = ErrorType<unknown>;
/**
* @summary Remove a listing from the shortlist
*/
export declare const useRemoveFromClientShortlist: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeFromClientShortlist>>, TError, {
        listingId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof removeFromClientShortlist>>, TError, {
    listingId: number;
}, TContext>;
export declare const getListClientInterviewRequestsUrl: () => string;
/**
 * @summary List the client company's interview requests
 */
export declare const listClientInterviewRequests: (options?: RequestInit) => Promise<ClientInterviewRequestList>;
export declare const getListClientInterviewRequestsQueryKey: () => readonly ["/api/client/interview-requests"];
export declare const getListClientInterviewRequestsQueryOptions: <TData = Awaited<ReturnType<typeof listClientInterviewRequests>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientInterviewRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listClientInterviewRequests>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListClientInterviewRequestsQueryResult = NonNullable<Awaited<ReturnType<typeof listClientInterviewRequests>>>;
export type ListClientInterviewRequestsQueryError = ErrorType<unknown>;
/**
 * @summary List the client company's interview requests
 */
export declare function useListClientInterviewRequests<TData = Awaited<ReturnType<typeof listClientInterviewRequests>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClientInterviewRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateClientInterviewRequestUrl: () => string;
/**
 * @summary Request an interview with a candidate (subscription required)
 */
export declare const createClientInterviewRequest: (createInterviewRequestInput: CreateInterviewRequestInput, options?: RequestInit) => Promise<ClientInterviewRequest>;
export declare const getCreateClientInterviewRequestMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createClientInterviewRequest>>, TError, {
        data: BodyType<CreateInterviewRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createClientInterviewRequest>>, TError, {
    data: BodyType<CreateInterviewRequestInput>;
}, TContext>;
export type CreateClientInterviewRequestMutationResult = NonNullable<Awaited<ReturnType<typeof createClientInterviewRequest>>>;
export type CreateClientInterviewRequestMutationBody = BodyType<CreateInterviewRequestInput>;
export type CreateClientInterviewRequestMutationError = ErrorType<ErrorResponse>;
/**
* @summary Request an interview with a candidate (subscription required)
*/
export declare const useCreateClientInterviewRequest: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createClientInterviewRequest>>, TError, {
        data: BodyType<CreateInterviewRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createClientInterviewRequest>>, TError, {
    data: BodyType<CreateInterviewRequestInput>;
}, TContext>;
export declare const getListClientsUrl: () => string;
/**
 * @summary List client companies (staff)
 */
export declare const listClients: (options?: RequestInit) => Promise<ClientCompanyList>;
export declare const getListClientsQueryKey: () => readonly ["/api/clients"];
export declare const getListClientsQueryOptions: <TData = Awaited<ReturnType<typeof listClients>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClients>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listClients>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListClientsQueryResult = NonNullable<Awaited<ReturnType<typeof listClients>>>;
export type ListClientsQueryError = ErrorType<unknown>;
/**
 * @summary List client companies (staff)
 */
export declare function useListClients<TData = Awaited<ReturnType<typeof listClients>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listClients>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListStaffInterviewRequestsUrl: (params?: ListStaffInterviewRequestsParams) => string;
/**
 * @summary List incoming client interview requests (staff)
 */
export declare const listStaffInterviewRequests: (params?: ListStaffInterviewRequestsParams, options?: RequestInit) => Promise<StaffInterviewRequestList>;
export declare const getListStaffInterviewRequestsQueryKey: (params?: ListStaffInterviewRequestsParams) => readonly ["/api/clients/interview-requests", ...ListStaffInterviewRequestsParams[]];
export declare const getListStaffInterviewRequestsQueryOptions: <TData = Awaited<ReturnType<typeof listStaffInterviewRequests>>, TError = ErrorType<unknown>>(params?: ListStaffInterviewRequestsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listStaffInterviewRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listStaffInterviewRequests>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListStaffInterviewRequestsQueryResult = NonNullable<Awaited<ReturnType<typeof listStaffInterviewRequests>>>;
export type ListStaffInterviewRequestsQueryError = ErrorType<unknown>;
/**
 * @summary List incoming client interview requests (staff)
 */
export declare function useListStaffInterviewRequests<TData = Awaited<ReturnType<typeof listStaffInterviewRequests>>, TError = ErrorType<unknown>>(params?: ListStaffInterviewRequestsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listStaffInterviewRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateStaffInterviewRequestUrl: (id: number) => string;
/**
 * @summary Schedule / update an incoming client interview request (staff)
 */
export declare const updateStaffInterviewRequest: (id: number, updateInterviewRequestInput: UpdateInterviewRequestInput, options?: RequestInit) => Promise<StaffInterviewRequest>;
export declare const getUpdateStaffInterviewRequestMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateStaffInterviewRequest>>, TError, {
        id: number;
        data: BodyType<UpdateInterviewRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateStaffInterviewRequest>>, TError, {
    id: number;
    data: BodyType<UpdateInterviewRequestInput>;
}, TContext>;
export type UpdateStaffInterviewRequestMutationResult = NonNullable<Awaited<ReturnType<typeof updateStaffInterviewRequest>>>;
export type UpdateStaffInterviewRequestMutationBody = BodyType<UpdateInterviewRequestInput>;
export type UpdateStaffInterviewRequestMutationError = ErrorType<ErrorResponse>;
/**
* @summary Schedule / update an incoming client interview request (staff)
*/
export declare const useUpdateStaffInterviewRequest: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateStaffInterviewRequest>>, TError, {
        id: number;
        data: BodyType<UpdateInterviewRequestInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateStaffInterviewRequest>>, TError, {
    id: number;
    data: BodyType<UpdateInterviewRequestInput>;
}, TContext>;
export declare const getGetClientCompanyUrl: (id: number) => string;
/**
 * @summary Get a client company with users + interview requests (staff)
 */
export declare const getClientCompany: (id: number, options?: RequestInit) => Promise<ClientCompanyDetail>;
export declare const getGetClientCompanyQueryKey: (id: number) => readonly [`/api/clients/${number}`];
export declare const getGetClientCompanyQueryOptions: <TData = Awaited<ReturnType<typeof getClientCompany>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientCompany>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getClientCompany>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetClientCompanyQueryResult = NonNullable<Awaited<ReturnType<typeof getClientCompany>>>;
export type GetClientCompanyQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a client company with users + interview requests (staff)
 */
export declare function useGetClientCompany<TData = Awaited<ReturnType<typeof getClientCompany>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getClientCompany>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateClientSubscriptionUrl: (id: number) => string;
/**
 * @summary Grant or revoke a client company's subscription (staff)
 */
export declare const updateClientSubscription: (id: number, updateClientSubscriptionInput: UpdateClientSubscriptionInput, options?: RequestInit) => Promise<ClientCompanySummary>;
export declare const getUpdateClientSubscriptionMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateClientSubscription>>, TError, {
        id: number;
        data: BodyType<UpdateClientSubscriptionInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateClientSubscription>>, TError, {
    id: number;
    data: BodyType<UpdateClientSubscriptionInput>;
}, TContext>;
export type UpdateClientSubscriptionMutationResult = NonNullable<Awaited<ReturnType<typeof updateClientSubscription>>>;
export type UpdateClientSubscriptionMutationBody = BodyType<UpdateClientSubscriptionInput>;
export type UpdateClientSubscriptionMutationError = ErrorType<ErrorResponse>;
/**
* @summary Grant or revoke a client company's subscription (staff)
*/
export declare const useUpdateClientSubscription: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateClientSubscription>>, TError, {
        id: number;
        data: BodyType<UpdateClientSubscriptionInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateClientSubscription>>, TError, {
    id: number;
    data: BodyType<UpdateClientSubscriptionInput>;
}, TContext>;
export declare const getListIndustriesUrl: () => string;
/**
 * @summary List industries for the business
 */
export declare const listIndustries: (options?: RequestInit) => Promise<IndustryList>;
export declare const getListIndustriesQueryKey: () => readonly ["/api/industries"];
export declare const getListIndustriesQueryOptions: <TData = Awaited<ReturnType<typeof listIndustries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listIndustries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listIndustries>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListIndustriesQueryResult = NonNullable<Awaited<ReturnType<typeof listIndustries>>>;
export type ListIndustriesQueryError = ErrorType<unknown>;
/**
 * @summary List industries for the business
 */
export declare function useListIndustries<TData = Awaited<ReturnType<typeof listIndustries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listIndustries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateIndustryUrl: () => string;
/**
 * @summary Create an industry
 */
export declare const createIndustry: (createIndustryInput: CreateIndustryInput, options?: RequestInit) => Promise<Industry>;
export declare const getCreateIndustryMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createIndustry>>, TError, {
        data: BodyType<CreateIndustryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createIndustry>>, TError, {
    data: BodyType<CreateIndustryInput>;
}, TContext>;
export type CreateIndustryMutationResult = NonNullable<Awaited<ReturnType<typeof createIndustry>>>;
export type CreateIndustryMutationBody = BodyType<CreateIndustryInput>;
export type CreateIndustryMutationError = ErrorType<ErrorResponse>;
/**
* @summary Create an industry
*/
export declare const useCreateIndustry: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createIndustry>>, TError, {
        data: BodyType<CreateIndustryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createIndustry>>, TError, {
    data: BodyType<CreateIndustryInput>;
}, TContext>;
export declare const getUpdateIndustryUrl: (id: number) => string;
/**
 * @summary Update an industry
 */
export declare const updateIndustry: (id: number, updateIndustryInput: UpdateIndustryInput, options?: RequestInit) => Promise<Industry>;
export declare const getUpdateIndustryMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateIndustry>>, TError, {
        id: number;
        data: BodyType<UpdateIndustryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateIndustry>>, TError, {
    id: number;
    data: BodyType<UpdateIndustryInput>;
}, TContext>;
export type UpdateIndustryMutationResult = NonNullable<Awaited<ReturnType<typeof updateIndustry>>>;
export type UpdateIndustryMutationBody = BodyType<UpdateIndustryInput>;
export type UpdateIndustryMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update an industry
*/
export declare const useUpdateIndustry: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateIndustry>>, TError, {
        id: number;
        data: BodyType<UpdateIndustryInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateIndustry>>, TError, {
    id: number;
    data: BodyType<UpdateIndustryInput>;
}, TContext>;
export declare const getDeleteIndustryUrl: (id: number) => string;
/**
 * @summary Delete an industry
 */
export declare const deleteIndustry: (id: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteIndustryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteIndustry>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteIndustry>>, TError, {
    id: number;
}, TContext>;
export type DeleteIndustryMutationResult = NonNullable<Awaited<ReturnType<typeof deleteIndustry>>>;
export type DeleteIndustryMutationError = ErrorType<unknown>;
/**
* @summary Delete an industry
*/
export declare const useDeleteIndustry: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteIndustry>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteIndustry>>, TError, {
    id: number;
}, TContext>;
export declare const getGetCurrentUserUrl: () => string;
/**
 * @summary Get current authenticated user
 */
export declare const getCurrentUser: (options?: RequestInit) => Promise<CurrentUser>;
export declare const getGetCurrentUserQueryKey: () => readonly ["/api/me"];
export declare const getGetCurrentUserQueryOptions: <TData = Awaited<ReturnType<typeof getCurrentUser>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCurrentUserQueryResult = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
export type GetCurrentUserQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get current authenticated user
 */
export declare function useGetCurrentUser<TData = Awaited<ReturnType<typeof getCurrentUser>>, TError = ErrorType<ErrorResponse>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCurrentUser>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListBusinessesUrl: () => string;
/**
 * @summary List all businesses (superadmin only)
 */
export declare const listBusinesses: (options?: RequestInit) => Promise<BusinessList>;
export declare const getListBusinessesQueryKey: () => readonly ["/api/admin/businesses"];
export declare const getListBusinessesQueryOptions: <TData = Awaited<ReturnType<typeof listBusinesses>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinesses>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listBusinesses>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListBusinessesQueryResult = NonNullable<Awaited<ReturnType<typeof listBusinesses>>>;
export type ListBusinessesQueryError = ErrorType<unknown>;
/**
 * @summary List all businesses (superadmin only)
 */
export declare function useListBusinesses<TData = Awaited<ReturnType<typeof listBusinesses>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinesses>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateBusinessUrl: () => string;
/**
 * @summary Create a business and its first business admin (superadmin only)
 */
export declare const createBusiness: (createBusinessInput: CreateBusinessInput, options?: RequestInit) => Promise<BusinessDetail>;
export declare const getCreateBusinessMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBusiness>>, TError, {
        data: BodyType<CreateBusinessInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBusiness>>, TError, {
    data: BodyType<CreateBusinessInput>;
}, TContext>;
export type CreateBusinessMutationResult = NonNullable<Awaited<ReturnType<typeof createBusiness>>>;
export type CreateBusinessMutationBody = BodyType<CreateBusinessInput>;
export type CreateBusinessMutationError = ErrorType<unknown>;
/**
* @summary Create a business and its first business admin (superadmin only)
*/
export declare const useCreateBusiness: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBusiness>>, TError, {
        data: BodyType<CreateBusinessInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBusiness>>, TError, {
    data: BodyType<CreateBusinessInput>;
}, TContext>;
export declare const getGetBusinessUrl: (id: number) => string;
/**
 * @summary Get a business with its users (superadmin only)
 */
export declare const getBusiness: (id: number, options?: RequestInit) => Promise<BusinessDetail>;
export declare const getGetBusinessQueryKey: (id: number) => readonly [`/api/admin/businesses/${number}`];
export declare const getGetBusinessQueryOptions: <TData = Awaited<ReturnType<typeof getBusiness>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBusiness>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBusiness>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBusinessQueryResult = NonNullable<Awaited<ReturnType<typeof getBusiness>>>;
export type GetBusinessQueryError = ErrorType<unknown>;
/**
 * @summary Get a business with its users (superadmin only)
 */
export declare function useGetBusiness<TData = Awaited<ReturnType<typeof getBusiness>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBusiness>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSetBusinessModulesUrl: (id: number) => string;
/**
 * @summary Set the modules a business is entitled to (superadmin only)
 */
export declare const setBusinessModules: (id: number, setModulesInput: SetModulesInput, options?: RequestInit) => Promise<BusinessDetail>;
export declare const getSetBusinessModulesMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setBusinessModules>>, TError, {
        id: number;
        data: BodyType<SetModulesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof setBusinessModules>>, TError, {
    id: number;
    data: BodyType<SetModulesInput>;
}, TContext>;
export type SetBusinessModulesMutationResult = NonNullable<Awaited<ReturnType<typeof setBusinessModules>>>;
export type SetBusinessModulesMutationBody = BodyType<SetModulesInput>;
export type SetBusinessModulesMutationError = ErrorType<unknown>;
/**
* @summary Set the modules a business is entitled to (superadmin only)
*/
export declare const useSetBusinessModules: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof setBusinessModules>>, TError, {
        id: number;
        data: BodyType<SetModulesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof setBusinessModules>>, TError, {
    id: number;
    data: BodyType<SetModulesInput>;
}, TContext>;
export declare const getListBusinessAiCredentialsUrl: (id: number) => string;
/**
 * @summary List AI provider credentials for a business (superadmin only)
 */
export declare const listBusinessAiCredentials: (id: number, options?: RequestInit) => Promise<AiCredentialList>;
export declare const getListBusinessAiCredentialsQueryKey: (id: number) => readonly [`/api/admin/businesses/${number}/ai-credentials`];
export declare const getListBusinessAiCredentialsQueryOptions: <TData = Awaited<ReturnType<typeof listBusinessAiCredentials>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinessAiCredentials>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listBusinessAiCredentials>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListBusinessAiCredentialsQueryResult = NonNullable<Awaited<ReturnType<typeof listBusinessAiCredentials>>>;
export type ListBusinessAiCredentialsQueryError = ErrorType<unknown>;
/**
 * @summary List AI provider credentials for a business (superadmin only)
 */
export declare function useListBusinessAiCredentials<TData = Awaited<ReturnType<typeof listBusinessAiCredentials>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinessAiCredentials>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertBusinessAiCredentialUrl: (id: number) => string;
/**
 * @summary Create or replace an AI provider credential for a business (superadmin only)
 */
export declare const upsertBusinessAiCredential: (id: number, upsertAiCredentialInput: UpsertAiCredentialInput, options?: RequestInit) => Promise<AiCredential>;
export declare const getUpsertBusinessAiCredentialMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertBusinessAiCredential>>, TError, {
        id: number;
        data: BodyType<UpsertAiCredentialInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertBusinessAiCredential>>, TError, {
    id: number;
    data: BodyType<UpsertAiCredentialInput>;
}, TContext>;
export type UpsertBusinessAiCredentialMutationResult = NonNullable<Awaited<ReturnType<typeof upsertBusinessAiCredential>>>;
export type UpsertBusinessAiCredentialMutationBody = BodyType<UpsertAiCredentialInput>;
export type UpsertBusinessAiCredentialMutationError = ErrorType<unknown>;
/**
* @summary Create or replace an AI provider credential for a business (superadmin only)
*/
export declare const useUpsertBusinessAiCredential: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertBusinessAiCredential>>, TError, {
        id: number;
        data: BodyType<UpsertAiCredentialInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertBusinessAiCredential>>, TError, {
    id: number;
    data: BodyType<UpsertAiCredentialInput>;
}, TContext>;
export declare const getDeleteBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
/**
 * @summary Delete an AI provider credential for a business (superadmin only)
 */
export declare const deleteBusinessAiCredential: (id: number, provider: AiProvider, options?: RequestInit) => Promise<AiCredentialList>;
export declare const getDeleteBusinessAiCredentialMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
}, TContext>;
export type DeleteBusinessAiCredentialMutationResult = NonNullable<Awaited<ReturnType<typeof deleteBusinessAiCredential>>>;
export type DeleteBusinessAiCredentialMutationError = ErrorType<unknown>;
/**
* @summary Delete an AI provider credential for a business (superadmin only)
*/
export declare const useDeleteBusinessAiCredential: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
}, TContext>;
export declare const getUpdateBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
/**
 * @summary Toggle isActive / isDefault for an AI provider credential (superadmin only)
 */
export declare const updateBusinessAiCredential: (id: number, provider: AiProvider, updateAiCredentialInput: UpdateAiCredentialInput, options?: RequestInit) => Promise<AiCredentialList>;
export declare const getUpdateBusinessAiCredentialMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
        data: BodyType<UpdateAiCredentialInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
    data: BodyType<UpdateAiCredentialInput>;
}, TContext>;
export type UpdateBusinessAiCredentialMutationResult = NonNullable<Awaited<ReturnType<typeof updateBusinessAiCredential>>>;
export type UpdateBusinessAiCredentialMutationBody = BodyType<UpdateAiCredentialInput>;
export type UpdateBusinessAiCredentialMutationError = ErrorType<unknown>;
/**
* @summary Toggle isActive / isDefault for an AI provider credential (superadmin only)
*/
export declare const useUpdateBusinessAiCredential: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
        data: BodyType<UpdateAiCredentialInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
    data: BodyType<UpdateAiCredentialInput>;
}, TContext>;
export declare const getTestBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
/**
 * @summary Send a tiny test prompt to verify an AI provider credential works (superadmin only)
 */
export declare const testBusinessAiCredential: (id: number, provider: AiProvider, options?: RequestInit) => Promise<TestAiCredentialResult>;
export declare const getTestBusinessAiCredentialMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
}, TContext>;
export type TestBusinessAiCredentialMutationResult = NonNullable<Awaited<ReturnType<typeof testBusinessAiCredential>>>;
export type TestBusinessAiCredentialMutationError = ErrorType<unknown>;
/**
* @summary Send a tiny test prompt to verify an AI provider credential works (superadmin only)
*/
export declare const useTestBusinessAiCredential: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testBusinessAiCredential>>, TError, {
        id: number;
        provider: AiProvider;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testBusinessAiCredential>>, TError, {
    id: number;
    provider: AiProvider;
}, TContext>;
export declare const getGetPlatformR2ConfigUrl: () => string;
/**
 * @summary Get the platform-wide Cloudflare R2 storage config (superadmin only)
 */
export declare const getPlatformR2Config: (options?: RequestInit) => Promise<PlatformR2Config | null>;
export declare const getGetPlatformR2ConfigQueryKey: () => readonly ["/api/admin/platform/r2-config"];
export declare const getGetPlatformR2ConfigQueryOptions: <TData = Awaited<ReturnType<typeof getPlatformR2Config>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlatformR2Config>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPlatformR2Config>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPlatformR2ConfigQueryResult = NonNullable<Awaited<ReturnType<typeof getPlatformR2Config>>>;
export type GetPlatformR2ConfigQueryError = ErrorType<unknown>;
/**
 * @summary Get the platform-wide Cloudflare R2 storage config (superadmin only)
 */
export declare function useGetPlatformR2Config<TData = Awaited<ReturnType<typeof getPlatformR2Config>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlatformR2Config>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertPlatformR2ConfigUrl: () => string;
/**
 * @summary Create or replace the platform-wide Cloudflare R2 config (superadmin only)
 */
export declare const upsertPlatformR2Config: (upsertR2ConfigInput: UpsertR2ConfigInput, options?: RequestInit) => Promise<PlatformR2Config | null>;
export declare const getUpsertPlatformR2ConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertPlatformR2Config>>, TError, {
        data: BodyType<UpsertR2ConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertPlatformR2Config>>, TError, {
    data: BodyType<UpsertR2ConfigInput>;
}, TContext>;
export type UpsertPlatformR2ConfigMutationResult = NonNullable<Awaited<ReturnType<typeof upsertPlatformR2Config>>>;
export type UpsertPlatformR2ConfigMutationBody = BodyType<UpsertR2ConfigInput>;
export type UpsertPlatformR2ConfigMutationError = ErrorType<unknown>;
/**
* @summary Create or replace the platform-wide Cloudflare R2 config (superadmin only)
*/
export declare const useUpsertPlatformR2Config: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertPlatformR2Config>>, TError, {
        data: BodyType<UpsertR2ConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertPlatformR2Config>>, TError, {
    data: BodyType<UpsertR2ConfigInput>;
}, TContext>;
export declare const getDeletePlatformR2ConfigUrl: () => string;
/**
 * @summary Delete the platform-wide Cloudflare R2 config (superadmin only)
 */
export declare const deletePlatformR2Config: (options?: RequestInit) => Promise<DeletePlatformR2Config200>;
export declare const getDeletePlatformR2ConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePlatformR2Config>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deletePlatformR2Config>>, TError, void, TContext>;
export type DeletePlatformR2ConfigMutationResult = NonNullable<Awaited<ReturnType<typeof deletePlatformR2Config>>>;
export type DeletePlatformR2ConfigMutationError = ErrorType<unknown>;
/**
* @summary Delete the platform-wide Cloudflare R2 config (superadmin only)
*/
export declare const useDeletePlatformR2Config: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePlatformR2Config>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deletePlatformR2Config>>, TError, void, TContext>;
export declare const getTestPlatformR2ConfigUrl: () => string;
/**
 * @summary Test the platform R2 connection by uploading and deleting a test object (superadmin only)
 */
export declare const testPlatformR2Config: (options?: RequestInit) => Promise<TestR2ConfigResult>;
export declare const getTestPlatformR2ConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testPlatformR2Config>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testPlatformR2Config>>, TError, void, TContext>;
export type TestPlatformR2ConfigMutationResult = NonNullable<Awaited<ReturnType<typeof testPlatformR2Config>>>;
export type TestPlatformR2ConfigMutationError = ErrorType<unknown>;
/**
* @summary Test the platform R2 connection by uploading and deleting a test object (superadmin only)
*/
export declare const useTestPlatformR2Config: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testPlatformR2Config>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testPlatformR2Config>>, TError, void, TContext>;
export declare const getListPlatformDbBackupsUrl: () => string;
/**
 * @summary List all platform PostgreSQL backups (superadmin only)
 */
export declare const listPlatformDbBackups: (options?: RequestInit) => Promise<PlatformDbBackupList>;
export declare const getListPlatformDbBackupsQueryKey: () => readonly ["/api/admin/database/backups"];
export declare const getListPlatformDbBackupsQueryOptions: <TData = Awaited<ReturnType<typeof listPlatformDbBackups>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPlatformDbBackups>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listPlatformDbBackups>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListPlatformDbBackupsQueryResult = NonNullable<Awaited<ReturnType<typeof listPlatformDbBackups>>>;
export type ListPlatformDbBackupsQueryError = ErrorType<unknown>;
/**
 * @summary List all platform PostgreSQL backups (superadmin only)
 */
export declare function useListPlatformDbBackups<TData = Awaited<ReturnType<typeof listPlatformDbBackups>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listPlatformDbBackups>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreatePlatformDbBackupUrl: () => string;
/**
 * @summary Trigger a new platform PostgreSQL backup (superadmin only)
 */
export declare const createPlatformDbBackup: (createPlatformDbBackupInput?: CreatePlatformDbBackupInput, options?: RequestInit) => Promise<PlatformDbBackup>;
export declare const getCreatePlatformDbBackupMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
        data?: BodyType<CreatePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
    data?: BodyType<CreatePlatformDbBackupInput>;
}, TContext>;
export type CreatePlatformDbBackupMutationResult = NonNullable<Awaited<ReturnType<typeof createPlatformDbBackup>>>;
export type CreatePlatformDbBackupMutationBody = BodyType<CreatePlatformDbBackupInput> | undefined;
export type CreatePlatformDbBackupMutationError = ErrorType<unknown>;
/**
* @summary Trigger a new platform PostgreSQL backup (superadmin only)
*/
export declare const useCreatePlatformDbBackup: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
        data?: BodyType<CreatePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
    data?: BodyType<CreatePlatformDbBackupInput>;
}, TContext>;
export declare const getGetPlatformDbBackupUrl: (id: number) => string;
/**
 * @summary Get a single platform DB backup record (superadmin only)
 */
export declare const getPlatformDbBackup: (id: number, options?: RequestInit) => Promise<PlatformDbBackup>;
export declare const getGetPlatformDbBackupQueryKey: (id: number) => readonly [`/api/admin/database/backups/${number}`];
export declare const getGetPlatformDbBackupQueryOptions: <TData = Awaited<ReturnType<typeof getPlatformDbBackup>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlatformDbBackup>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPlatformDbBackup>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPlatformDbBackupQueryResult = NonNullable<Awaited<ReturnType<typeof getPlatformDbBackup>>>;
export type GetPlatformDbBackupQueryError = ErrorType<unknown>;
/**
 * @summary Get a single platform DB backup record (superadmin only)
 */
export declare function useGetPlatformDbBackup<TData = Awaited<ReturnType<typeof getPlatformDbBackup>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPlatformDbBackup>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getDeletePlatformDbBackupUrl: (id: number) => string;
/**
 * @summary Delete a platform DB backup (removes R2 object and DB record, superadmin only)
 */
export declare const deletePlatformDbBackup: (id: number, options?: RequestInit) => Promise<DeletePlatformDbBackup200>;
export declare const getDeletePlatformDbBackupMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePlatformDbBackup>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deletePlatformDbBackup>>, TError, {
    id: number;
}, TContext>;
export type DeletePlatformDbBackupMutationResult = NonNullable<Awaited<ReturnType<typeof deletePlatformDbBackup>>>;
export type DeletePlatformDbBackupMutationError = ErrorType<unknown>;
/**
* @summary Delete a platform DB backup (removes R2 object and DB record, superadmin only)
*/
export declare const useDeletePlatformDbBackup: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deletePlatformDbBackup>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deletePlatformDbBackup>>, TError, {
    id: number;
}, TContext>;
export declare const getRestorePlatformDbBackupUrl: (id: number) => string;
/**
 * @summary Restore a platform DB backup (DESTRUCTIVE — overwrites current DB; superadmin only)
 */
export declare const restorePlatformDbBackup: (id: number, restorePlatformDbBackupInput: RestorePlatformDbBackupInput, options?: RequestInit) => Promise<RestorePlatformDbBackupResult>;
export declare const getRestorePlatformDbBackupMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof restorePlatformDbBackup>>, TError, {
        id: number;
        data: BodyType<RestorePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof restorePlatformDbBackup>>, TError, {
    id: number;
    data: BodyType<RestorePlatformDbBackupInput>;
}, TContext>;
export type RestorePlatformDbBackupMutationResult = NonNullable<Awaited<ReturnType<typeof restorePlatformDbBackup>>>;
export type RestorePlatformDbBackupMutationBody = BodyType<RestorePlatformDbBackupInput>;
export type RestorePlatformDbBackupMutationError = ErrorType<unknown>;
/**
* @summary Restore a platform DB backup (DESTRUCTIVE — overwrites current DB; superadmin only)
*/
export declare const useRestorePlatformDbBackup: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof restorePlatformDbBackup>>, TError, {
        id: number;
        data: BodyType<RestorePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof restorePlatformDbBackup>>, TError, {
    id: number;
    data: BodyType<RestorePlatformDbBackupInput>;
}, TContext>;
export declare const getListBusinessUsersUrl: () => string;
/**
 * @summary List users in the current business (business admin only)
 */
export declare const listBusinessUsers: (options?: RequestInit) => Promise<BusinessUserList>;
export declare const getListBusinessUsersQueryKey: () => readonly ["/api/users"];
export declare const getListBusinessUsersQueryOptions: <TData = Awaited<ReturnType<typeof listBusinessUsers>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinessUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listBusinessUsers>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListBusinessUsersQueryResult = NonNullable<Awaited<ReturnType<typeof listBusinessUsers>>>;
export type ListBusinessUsersQueryError = ErrorType<unknown>;
/**
 * @summary List users in the current business (business admin only)
 */
export declare function useListBusinessUsers<TData = Awaited<ReturnType<typeof listBusinessUsers>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBusinessUsers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateBusinessUserUrl: () => string;
/**
 * @summary Create a new user in the current business (business admin only)
 */
export declare const createBusinessUser: (createBusinessUserInput: CreateBusinessUserInput, options?: RequestInit) => Promise<BusinessUser>;
export declare const getCreateBusinessUserMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBusinessUser>>, TError, {
        data: BodyType<CreateBusinessUserInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createBusinessUser>>, TError, {
    data: BodyType<CreateBusinessUserInput>;
}, TContext>;
export type CreateBusinessUserMutationResult = NonNullable<Awaited<ReturnType<typeof createBusinessUser>>>;
export type CreateBusinessUserMutationBody = BodyType<CreateBusinessUserInput>;
export type CreateBusinessUserMutationError = ErrorType<unknown>;
/**
* @summary Create a new user in the current business (business admin only)
*/
export declare const useCreateBusinessUser: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createBusinessUser>>, TError, {
        data: BodyType<CreateBusinessUserInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createBusinessUser>>, TError, {
    data: BodyType<CreateBusinessUserInput>;
}, TContext>;
export declare const getUpdateBusinessUserUrl: (id: number) => string;
/**
 * @summary Update a user (role, modules, active flag, password) (business admin only)
 */
export declare const updateBusinessUser: (id: number, updateBusinessUserInput: UpdateBusinessUserInput, options?: RequestInit) => Promise<BusinessUser>;
export declare const getUpdateBusinessUserMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBusinessUser>>, TError, {
        id: number;
        data: BodyType<UpdateBusinessUserInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateBusinessUser>>, TError, {
    id: number;
    data: BodyType<UpdateBusinessUserInput>;
}, TContext>;
export type UpdateBusinessUserMutationResult = NonNullable<Awaited<ReturnType<typeof updateBusinessUser>>>;
export type UpdateBusinessUserMutationBody = BodyType<UpdateBusinessUserInput>;
export type UpdateBusinessUserMutationError = ErrorType<unknown>;
/**
* @summary Update a user (role, modules, active flag, password) (business admin only)
*/
export declare const useUpdateBusinessUser: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBusinessUser>>, TError, {
        id: number;
        data: BodyType<UpdateBusinessUserInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateBusinessUser>>, TError, {
    id: number;
    data: BodyType<UpdateBusinessUserInput>;
}, TContext>;
export declare const getListDepartmentsUrl: () => string;
/**
 * @summary List the current business's custom departments
 */
export declare const listDepartments: (options?: RequestInit) => Promise<DepartmentList>;
export declare const getListDepartmentsQueryKey: () => readonly ["/api/departments"];
export declare const getListDepartmentsQueryOptions: <TData = Awaited<ReturnType<typeof listDepartments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listDepartments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listDepartments>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListDepartmentsQueryResult = NonNullable<Awaited<ReturnType<typeof listDepartments>>>;
export type ListDepartmentsQueryError = ErrorType<unknown>;
/**
 * @summary List the current business's custom departments
 */
export declare function useListDepartments<TData = Awaited<ReturnType<typeof listDepartments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listDepartments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateDepartmentUrl: () => string;
/**
 * @summary Create a custom department for the current business (business admin only)
 */
export declare const createDepartment: (createDepartmentInput: CreateDepartmentInput, options?: RequestInit) => Promise<Department>;
export declare const getCreateDepartmentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createDepartment>>, TError, {
        data: BodyType<CreateDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createDepartment>>, TError, {
    data: BodyType<CreateDepartmentInput>;
}, TContext>;
export type CreateDepartmentMutationResult = NonNullable<Awaited<ReturnType<typeof createDepartment>>>;
export type CreateDepartmentMutationBody = BodyType<CreateDepartmentInput>;
export type CreateDepartmentMutationError = ErrorType<unknown>;
/**
* @summary Create a custom department for the current business (business admin only)
*/
export declare const useCreateDepartment: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createDepartment>>, TError, {
        data: BodyType<CreateDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createDepartment>>, TError, {
    data: BodyType<CreateDepartmentInput>;
}, TContext>;
export declare const getUpdateDepartmentUrl: (id: number) => string;
/**
 * @summary Rename a custom department (business admin only)
 */
export declare const updateDepartment: (id: number, updateDepartmentInput: UpdateDepartmentInput, options?: RequestInit) => Promise<Department>;
export declare const getUpdateDepartmentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateDepartment>>, TError, {
        id: number;
        data: BodyType<UpdateDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateDepartment>>, TError, {
    id: number;
    data: BodyType<UpdateDepartmentInput>;
}, TContext>;
export type UpdateDepartmentMutationResult = NonNullable<Awaited<ReturnType<typeof updateDepartment>>>;
export type UpdateDepartmentMutationBody = BodyType<UpdateDepartmentInput>;
export type UpdateDepartmentMutationError = ErrorType<unknown>;
/**
* @summary Rename a custom department (business admin only)
*/
export declare const useUpdateDepartment: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateDepartment>>, TError, {
        id: number;
        data: BodyType<UpdateDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateDepartment>>, TError, {
    id: number;
    data: BodyType<UpdateDepartmentInput>;
}, TContext>;
export declare const getDeleteDepartmentUrl: (id: number) => string;
/**
 * @summary Delete a custom department and revoke it from all users (business admin only)
 */
export declare const deleteDepartment: (id: number, options?: RequestInit) => Promise<DeleteDepartment200>;
export declare const getDeleteDepartmentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteDepartment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteDepartment>>, TError, {
    id: number;
}, TContext>;
export type DeleteDepartmentMutationResult = NonNullable<Awaited<ReturnType<typeof deleteDepartment>>>;
export type DeleteDepartmentMutationError = ErrorType<unknown>;
/**
* @summary Delete a custom department and revoke it from all users (business admin only)
*/
export declare const useDeleteDepartment: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteDepartment>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteDepartment>>, TError, {
    id: number;
}, TContext>;
export declare const getListBuiltinDepartmentsUrl: () => string;
/**
 * @summary List the current business's built-in (default) departments
 */
export declare const listBuiltinDepartments: (options?: RequestInit) => Promise<BuiltinDepartmentList>;
export declare const getListBuiltinDepartmentsQueryKey: () => readonly ["/api/departments/builtins"];
export declare const getListBuiltinDepartmentsQueryOptions: <TData = Awaited<ReturnType<typeof listBuiltinDepartments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBuiltinDepartments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listBuiltinDepartments>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListBuiltinDepartmentsQueryResult = NonNullable<Awaited<ReturnType<typeof listBuiltinDepartments>>>;
export type ListBuiltinDepartmentsQueryError = ErrorType<unknown>;
/**
 * @summary List the current business's built-in (default) departments
 */
export declare function useListBuiltinDepartments<TData = Awaited<ReturnType<typeof listBuiltinDepartments>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listBuiltinDepartments>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateBuiltinDepartmentUrl: (key: string) => string;
/**
 * @summary Rename or activate/deactivate a built-in department (business admin only)
 */
export declare const updateBuiltinDepartment: (key: string, updateBuiltinDepartmentInput: UpdateBuiltinDepartmentInput, options?: RequestInit) => Promise<BuiltinDepartment>;
export declare const getUpdateBuiltinDepartmentMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBuiltinDepartment>>, TError, {
        key: string;
        data: BodyType<UpdateBuiltinDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateBuiltinDepartment>>, TError, {
    key: string;
    data: BodyType<UpdateBuiltinDepartmentInput>;
}, TContext>;
export type UpdateBuiltinDepartmentMutationResult = NonNullable<Awaited<ReturnType<typeof updateBuiltinDepartment>>>;
export type UpdateBuiltinDepartmentMutationBody = BodyType<UpdateBuiltinDepartmentInput>;
export type UpdateBuiltinDepartmentMutationError = ErrorType<ErrorResponse>;
/**
* @summary Rename or activate/deactivate a built-in department (business admin only)
*/
export declare const useUpdateBuiltinDepartment: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBuiltinDepartment>>, TError, {
        key: string;
        data: BodyType<UpdateBuiltinDepartmentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateBuiltinDepartment>>, TError, {
    key: string;
    data: BodyType<UpdateBuiltinDepartmentInput>;
}, TContext>;
export declare const getListAgentToolsUrl: () => string;
/**
 * @summary List all tools available to AI agents (read-only catalog)
 */
export declare const listAgentTools: (options?: RequestInit) => Promise<AgentToolList>;
export declare const getListAgentToolsQueryKey: () => readonly ["/api/agent-tools"];
export declare const getListAgentToolsQueryOptions: <TData = Awaited<ReturnType<typeof listAgentTools>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgentTools>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAgentTools>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAgentToolsQueryResult = NonNullable<Awaited<ReturnType<typeof listAgentTools>>>;
export type ListAgentToolsQueryError = ErrorType<unknown>;
/**
 * @summary List all tools available to AI agents (read-only catalog)
 */
export declare function useListAgentTools<TData = Awaited<ReturnType<typeof listAgentTools>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgentTools>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListAgentTemplatesUrl: () => string;
/**
 * @summary List pre-built AI agent templates (business admin only)
 */
export declare const listAgentTemplates: (options?: RequestInit) => Promise<AgentTemplateList>;
export declare const getListAgentTemplatesQueryKey: () => readonly ["/api/agent-templates"];
export declare const getListAgentTemplatesQueryOptions: <TData = Awaited<ReturnType<typeof listAgentTemplates>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgentTemplates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAgentTemplates>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAgentTemplatesQueryResult = NonNullable<Awaited<ReturnType<typeof listAgentTemplates>>>;
export type ListAgentTemplatesQueryError = ErrorType<unknown>;
/**
 * @summary List pre-built AI agent templates (business admin only)
 */
export declare function useListAgentTemplates<TData = Awaited<ReturnType<typeof listAgentTemplates>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgentTemplates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getAgentAiDraftTurnUrl: () => string;
/**
 * @summary Run one turn of an AI-assisted agent drafting conversation
 */
export declare const agentAiDraftTurn: (agentAiDraftTurnRequest: AgentAiDraftTurnRequest, options?: RequestInit) => Promise<AgentDraftTurnResult>;
export declare const getAgentAiDraftTurnMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof agentAiDraftTurn>>, TError, {
        data: BodyType<AgentAiDraftTurnRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof agentAiDraftTurn>>, TError, {
    data: BodyType<AgentAiDraftTurnRequest>;
}, TContext>;
export type AgentAiDraftTurnMutationResult = NonNullable<Awaited<ReturnType<typeof agentAiDraftTurn>>>;
export type AgentAiDraftTurnMutationBody = BodyType<AgentAiDraftTurnRequest>;
export type AgentAiDraftTurnMutationError = ErrorType<ErrorResponse>;
/**
* @summary Run one turn of an AI-assisted agent drafting conversation
*/
export declare const useAgentAiDraftTurn: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof agentAiDraftTurn>>, TError, {
        data: BodyType<AgentAiDraftTurnRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof agentAiDraftTurn>>, TError, {
    data: BodyType<AgentAiDraftTurnRequest>;
}, TContext>;
export declare const getListAgentsUrl: () => string;
/**
 * @summary List AI agents in the current business
 */
export declare const listAgents: (options?: RequestInit) => Promise<BusinessAgentList>;
export declare const getListAgentsQueryKey: () => readonly ["/api/agents"];
export declare const getListAgentsQueryOptions: <TData = Awaited<ReturnType<typeof listAgents>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAgents>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAgentsQueryResult = NonNullable<Awaited<ReturnType<typeof listAgents>>>;
export type ListAgentsQueryError = ErrorType<unknown>;
/**
 * @summary List AI agents in the current business
 */
export declare function useListAgents<TData = Awaited<ReturnType<typeof listAgents>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAgents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateAgentUrl: () => string;
/**
 * @summary Create a new AI agent (business admin only)
 */
export declare const createAgent: (createAgentInput: CreateAgentInput, options?: RequestInit) => Promise<BusinessAgentResponse>;
export declare const getCreateAgentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAgent>>, TError, {
        data: BodyType<CreateAgentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAgent>>, TError, {
    data: BodyType<CreateAgentInput>;
}, TContext>;
export type CreateAgentMutationResult = NonNullable<Awaited<ReturnType<typeof createAgent>>>;
export type CreateAgentMutationBody = BodyType<CreateAgentInput>;
export type CreateAgentMutationError = ErrorType<unknown>;
/**
* @summary Create a new AI agent (business admin only)
*/
export declare const useCreateAgent: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAgent>>, TError, {
        data: BodyType<CreateAgentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAgent>>, TError, {
    data: BodyType<CreateAgentInput>;
}, TContext>;
export declare const getGetAgentUrl: (id: number) => string;
/**
 * @summary Get a single agent by id
 */
export declare const getAgent: (id: number, options?: RequestInit) => Promise<BusinessAgentResponse>;
export declare const getGetAgentQueryKey: (id: number) => readonly [`/api/agents/${number}`];
export declare const getGetAgentQueryOptions: <TData = Awaited<ReturnType<typeof getAgent>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAgent>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAgent>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAgentQueryResult = NonNullable<Awaited<ReturnType<typeof getAgent>>>;
export type GetAgentQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a single agent by id
 */
export declare function useGetAgent<TData = Awaited<ReturnType<typeof getAgent>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAgent>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateAgentUrl: (id: number) => string;
/**
 * @summary Update an agent (business admin only)
 */
export declare const updateAgent: (id: number, updateAgentInput: UpdateAgentInput, options?: RequestInit) => Promise<BusinessAgentResponse>;
export declare const getUpdateAgentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAgent>>, TError, {
        id: number;
        data: BodyType<UpdateAgentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAgent>>, TError, {
    id: number;
    data: BodyType<UpdateAgentInput>;
}, TContext>;
export type UpdateAgentMutationResult = NonNullable<Awaited<ReturnType<typeof updateAgent>>>;
export type UpdateAgentMutationBody = BodyType<UpdateAgentInput>;
export type UpdateAgentMutationError = ErrorType<unknown>;
/**
* @summary Update an agent (business admin only)
*/
export declare const useUpdateAgent: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAgent>>, TError, {
        id: number;
        data: BodyType<UpdateAgentInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAgent>>, TError, {
    id: number;
    data: BodyType<UpdateAgentInput>;
}, TContext>;
export declare const getDeleteAgentUrl: (id: number) => string;
/**
 * @summary Delete an agent (business admin only). System agents cannot be deleted.
 */
export declare const deleteAgent: (id: number, options?: RequestInit) => Promise<DeleteAgent200>;
export declare const getDeleteAgentMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAgent>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAgent>>, TError, {
    id: number;
}, TContext>;
export type DeleteAgentMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAgent>>>;
export type DeleteAgentMutationError = ErrorType<unknown>;
/**
* @summary Delete an agent (business admin only). System agents cannot be deleted.
*/
export declare const useDeleteAgent: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAgent>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAgent>>, TError, {
    id: number;
}, TContext>;
export declare const getListModulesUrl: () => string;
/**
 * @summary List all platform modules (Recruitment, HR & Admin, Learning & Development, Finance & Admin active; IT coming soon)
 */
export declare const listModules: (options?: RequestInit) => Promise<ModuleList>;
export declare const getListModulesQueryKey: () => readonly ["/api/modules"];
export declare const getListModulesQueryOptions: <TData = Awaited<ReturnType<typeof listModules>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listModules>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listModules>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListModulesQueryResult = NonNullable<Awaited<ReturnType<typeof listModules>>>;
export type ListModulesQueryError = ErrorType<unknown>;
/**
 * @summary List all platform modules (Recruitment, HR & Admin, Learning & Development, Finance & Admin active; IT coming soon)
 */
export declare function useListModules<TData = Awaited<ReturnType<typeof listModules>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listModules>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListJobsUrl: (params?: ListJobsParams) => string;
/**
 * @summary List all jobs
 */
export declare const listJobs: (params?: ListJobsParams, options?: RequestInit) => Promise<JobList>;
export declare const getListJobsQueryKey: (params?: ListJobsParams) => readonly ["/api/jobs", ...ListJobsParams[]];
export declare const getListJobsQueryOptions: <TData = Awaited<ReturnType<typeof listJobs>>, TError = ErrorType<unknown>>(params?: ListJobsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listJobs>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listJobs>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListJobsQueryResult = NonNullable<Awaited<ReturnType<typeof listJobs>>>;
export type ListJobsQueryError = ErrorType<unknown>;
/**
 * @summary List all jobs
 */
export declare function useListJobs<TData = Awaited<ReturnType<typeof listJobs>>, TError = ErrorType<unknown>>(params?: ListJobsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listJobs>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateJobUrl: () => string;
/**
 * @summary Create a new job
 */
export declare const createJob: (createJobInput: CreateJobInput, options?: RequestInit) => Promise<Job>;
export declare const getCreateJobMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createJob>>, TError, {
        data: BodyType<CreateJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createJob>>, TError, {
    data: BodyType<CreateJobInput>;
}, TContext>;
export type CreateJobMutationResult = NonNullable<Awaited<ReturnType<typeof createJob>>>;
export type CreateJobMutationBody = BodyType<CreateJobInput>;
export type CreateJobMutationError = ErrorType<unknown>;
/**
* @summary Create a new job
*/
export declare const useCreateJob: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createJob>>, TError, {
        data: BodyType<CreateJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createJob>>, TError, {
    data: BodyType<CreateJobInput>;
}, TContext>;
export declare const getGenerateJobDescriptionUrl: () => string;
/**
 * @summary AI-generated job description from a brief
 */
export declare const generateJobDescription: (generateJDInput: GenerateJDInput, options?: RequestInit) => Promise<GeneratedJD>;
export declare const getGenerateJobDescriptionMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateJobDescription>>, TError, {
        data: BodyType<GenerateJDInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateJobDescription>>, TError, {
    data: BodyType<GenerateJDInput>;
}, TContext>;
export type GenerateJobDescriptionMutationResult = NonNullable<Awaited<ReturnType<typeof generateJobDescription>>>;
export type GenerateJobDescriptionMutationBody = BodyType<GenerateJDInput>;
export type GenerateJobDescriptionMutationError = ErrorType<unknown>;
/**
* @summary AI-generated job description from a brief
*/
export declare const useGenerateJobDescription: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateJobDescription>>, TError, {
        data: BodyType<GenerateJDInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateJobDescription>>, TError, {
    data: BodyType<GenerateJDInput>;
}, TContext>;
export declare const getGetJobUrl: (id: number) => string;
/**
 * @summary Get a job by id
 */
export declare const getJob: (id: number, options?: RequestInit) => Promise<Job>;
export declare const getGetJobQueryKey: (id: number) => readonly [`/api/jobs/${number}`];
export declare const getGetJobQueryOptions: <TData = Awaited<ReturnType<typeof getJob>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getJob>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getJob>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetJobQueryResult = NonNullable<Awaited<ReturnType<typeof getJob>>>;
export type GetJobQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a job by id
 */
export declare function useGetJob<TData = Awaited<ReturnType<typeof getJob>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getJob>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateJobUrl: (id: number) => string;
/**
 * @summary Update a job
 */
export declare const updateJob: (id: number, updateJobInput: UpdateJobInput, options?: RequestInit) => Promise<Job>;
export declare const getUpdateJobMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateJob>>, TError, {
        id: number;
        data: BodyType<UpdateJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateJob>>, TError, {
    id: number;
    data: BodyType<UpdateJobInput>;
}, TContext>;
export type UpdateJobMutationResult = NonNullable<Awaited<ReturnType<typeof updateJob>>>;
export type UpdateJobMutationBody = BodyType<UpdateJobInput>;
export type UpdateJobMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update a job
*/
export declare const useUpdateJob: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateJob>>, TError, {
        id: number;
        data: BodyType<UpdateJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateJob>>, TError, {
    id: number;
    data: BodyType<UpdateJobInput>;
}, TContext>;
export declare const getDeleteJobUrl: (id: number) => string;
/**
 * @summary Delete a job
 */
export declare const deleteJob: (id: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteJobMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteJob>>, TError, {
    id: number;
}, TContext>;
export type DeleteJobMutationResult = NonNullable<Awaited<ReturnType<typeof deleteJob>>>;
export type DeleteJobMutationError = ErrorType<unknown>;
/**
* @summary Delete a job
*/
export declare const useDeleteJob: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteJob>>, TError, {
    id: number;
}, TContext>;
export declare const getPublishJobUrl: (id: number) => string;
/**
 * @summary Publish a job to selected job boards (mock distribution)
 */
export declare const publishJob: (id: number, publishJobInput?: PublishJobInput, options?: RequestInit) => Promise<PublishJobResult>;
export declare const getPublishJobMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
        id: number;
        data?: BodyType<PublishJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
    id: number;
    data?: BodyType<PublishJobInput>;
}, TContext>;
export type PublishJobMutationResult = NonNullable<Awaited<ReturnType<typeof publishJob>>>;
export type PublishJobMutationBody = BodyType<PublishJobInput> | undefined;
export type PublishJobMutationError = ErrorType<unknown>;
/**
* @summary Publish a job to selected job boards (mock distribution)
*/
export declare const usePublishJob: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
        id: number;
        data?: BodyType<PublishJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof publishJob>>, TError, {
    id: number;
    data?: BodyType<PublishJobInput>;
}, TContext>;
export declare const getCloseJobUrl: (id: number) => string;
/**
 * @summary Close a job
 */
export declare const closeJob: (id: number, options?: RequestInit) => Promise<Job>;
export declare const getCloseJobMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof closeJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof closeJob>>, TError, {
    id: number;
}, TContext>;
export type CloseJobMutationResult = NonNullable<Awaited<ReturnType<typeof closeJob>>>;
export type CloseJobMutationError = ErrorType<unknown>;
/**
* @summary Close a job
*/
export declare const useCloseJob: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof closeJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof closeJob>>, TError, {
    id: number;
}, TContext>;
export declare const getReopenJobUrl: (id: number) => string;
/**
 * @summary Reopen a closed job (sets status back to draft)
 */
export declare const reopenJob: (id: number, options?: RequestInit) => Promise<Job>;
export declare const getReopenJobMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reopenJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof reopenJob>>, TError, {
    id: number;
}, TContext>;
export type ReopenJobMutationResult = NonNullable<Awaited<ReturnType<typeof reopenJob>>>;
export type ReopenJobMutationError = ErrorType<ErrorResponse>;
/**
* @summary Reopen a closed job (sets status back to draft)
*/
export declare const useReopenJob: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reopenJob>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof reopenJob>>, TError, {
    id: number;
}, TContext>;
export declare const getGetJobDistributionsUrl: (id: number) => string;
/**
 * @summary List distribution status for a job (LinkedIn, Indeed, Naukri, Career Page)
 */
export declare const getJobDistributions: (id: number, options?: RequestInit) => Promise<DistributionList>;
export declare const getGetJobDistributionsQueryKey: (id: number) => readonly [`/api/jobs/${number}/distributions`];
export declare const getGetJobDistributionsQueryOptions: <TData = Awaited<ReturnType<typeof getJobDistributions>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getJobDistributions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getJobDistributions>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetJobDistributionsQueryResult = NonNullable<Awaited<ReturnType<typeof getJobDistributions>>>;
export type GetJobDistributionsQueryError = ErrorType<unknown>;
/**
 * @summary List distribution status for a job (LinkedIn, Indeed, Naukri, Career Page)
 */
export declare function useGetJobDistributions<TData = Awaited<ReturnType<typeof getJobDistributions>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getJobDistributions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListJobCandidatesUrl: (id: number) => string;
/**
 * @summary List candidates who applied to a job, with match scores
 */
export declare const listJobCandidates: (id: number, options?: RequestInit) => Promise<RankedCandidateList>;
export declare const getListJobCandidatesQueryKey: (id: number) => readonly [`/api/jobs/${number}/candidates`];
export declare const getListJobCandidatesQueryOptions: <TData = Awaited<ReturnType<typeof listJobCandidates>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listJobCandidates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listJobCandidates>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListJobCandidatesQueryResult = NonNullable<Awaited<ReturnType<typeof listJobCandidates>>>;
export type ListJobCandidatesQueryError = ErrorType<unknown>;
/**
 * @summary List candidates who applied to a job, with match scores
 */
export declare function useListJobCandidates<TData = Awaited<ReturnType<typeof listJobCandidates>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listJobCandidates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getBulkImportCandidatesUrl: () => string;
/**
 * Accepts multipart/form-data with up to 50 resume files (PDF, DOCX, TXT, JPG, PNG). Parses each file, extracts contact details via AI, deduplicates by email, creates candidate rows, and queues embeddings. Optionally links candidates to a job.
**This endpoint responds with Server-Sent Events (`text/event-stream`), not JSON.** It must be consumed with the Fetch API (streaming body), NOT the generated JSON client. Three named event types are emitted in order:
- `progress` — emitted twice per file (before extraction and before AI parsing).
  Data: `BulkImportProgressEvent`.
- `file` — emitted once per file with the final result.
  Data: `BulkImportFileResult`.
- `done` — emitted once after all files complete.
  Data: `BulkImportDoneEvent`.
 * @summary Upload up to 50 resume files and create candidate profiles
 */
export declare const bulkImportCandidates: (bulkImportCandidatesBody: BulkImportCandidatesBody, options?: RequestInit) => Promise<string>;
export declare const getBulkImportCandidatesMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkImportCandidates>>, TError, {
        data: BodyType<BulkImportCandidatesBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof bulkImportCandidates>>, TError, {
    data: BodyType<BulkImportCandidatesBody>;
}, TContext>;
export type BulkImportCandidatesMutationResult = NonNullable<Awaited<ReturnType<typeof bulkImportCandidates>>>;
export type BulkImportCandidatesMutationBody = BodyType<BulkImportCandidatesBody>;
export type BulkImportCandidatesMutationError = ErrorType<ErrorResponse>;
/**
* @summary Upload up to 50 resume files and create candidate profiles
*/
export declare const useBulkImportCandidates: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkImportCandidates>>, TError, {
        data: BodyType<BulkImportCandidatesBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof bulkImportCandidates>>, TError, {
    data: BodyType<BulkImportCandidatesBody>;
}, TContext>;
export declare const getSearchCandidatesUrl: () => string;
/**
 * Embeds the natural-language query and ranks candidates by cosine similarity against per-section resume embeddings. Strictly tenant-scoped.
 * @summary Smart semantic search across the business's candidates
 */
export declare const searchCandidates: (searchCandidatesInput: SearchCandidatesInput, options?: RequestInit) => Promise<SearchCandidatesResult>;
export declare const getSearchCandidatesMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof searchCandidates>>, TError, {
        data: BodyType<SearchCandidatesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof searchCandidates>>, TError, {
    data: BodyType<SearchCandidatesInput>;
}, TContext>;
export type SearchCandidatesMutationResult = NonNullable<Awaited<ReturnType<typeof searchCandidates>>>;
export type SearchCandidatesMutationBody = BodyType<SearchCandidatesInput>;
export type SearchCandidatesMutationError = ErrorType<unknown>;
/**
* @summary Smart semantic search across the business's candidates
*/
export declare const useSearchCandidates: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof searchCandidates>>, TError, {
        data: BodyType<SearchCandidatesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof searchCandidates>>, TError, {
    data: BodyType<SearchCandidatesInput>;
}, TContext>;
export declare const getGetCandidateEmbeddingsBackfillStatusUrl: () => string;
/**
 * @summary Live backfill progress (superadmin only)
 */
export declare const getCandidateEmbeddingsBackfillStatus: (options?: RequestInit) => Promise<BackfillEmbeddingsResult>;
export declare const getGetCandidateEmbeddingsBackfillStatusQueryKey: () => readonly ["/api/admin/embeddings/backfill"];
export declare const getGetCandidateEmbeddingsBackfillStatusQueryOptions: <TData = Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCandidateEmbeddingsBackfillStatusQueryResult = NonNullable<Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>>;
export type GetCandidateEmbeddingsBackfillStatusQueryError = ErrorType<unknown>;
/**
 * @summary Live backfill progress (superadmin only)
 */
export declare function useGetCandidateEmbeddingsBackfillStatus<TData = Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidateEmbeddingsBackfillStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getBackfillCandidateEmbeddingsUrl: () => string;
/**
 * @summary Start a batched, retrying, resumable embedding backfill (superadmin only). Returns immediately; poll GET for live progress.
 */
export declare const backfillCandidateEmbeddings: (options?: RequestInit) => Promise<BackfillEmbeddingsResult>;
export declare const getBackfillCandidateEmbeddingsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof backfillCandidateEmbeddings>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof backfillCandidateEmbeddings>>, TError, void, TContext>;
export type BackfillCandidateEmbeddingsMutationResult = NonNullable<Awaited<ReturnType<typeof backfillCandidateEmbeddings>>>;
export type BackfillCandidateEmbeddingsMutationError = ErrorType<unknown>;
/**
* @summary Start a batched, retrying, resumable embedding backfill (superadmin only). Returns immediately; poll GET for live progress.
*/
export declare const useBackfillCandidateEmbeddings: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof backfillCandidateEmbeddings>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof backfillCandidateEmbeddings>>, TError, void, TContext>;
export declare const getListCandidatesUrl: (params?: ListCandidatesParams) => string;
/**
 * @summary List all candidates
 */
export declare const listCandidates: (params?: ListCandidatesParams, options?: RequestInit) => Promise<CandidateList>;
export declare const getListCandidatesQueryKey: (params?: ListCandidatesParams) => readonly ["/api/candidates", ...ListCandidatesParams[]];
export declare const getListCandidatesQueryOptions: <TData = Awaited<ReturnType<typeof listCandidates>>, TError = ErrorType<unknown>>(params?: ListCandidatesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCandidates>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCandidatesQueryResult = NonNullable<Awaited<ReturnType<typeof listCandidates>>>;
export type ListCandidatesQueryError = ErrorType<unknown>;
/**
 * @summary List all candidates
 */
export declare function useListCandidates<TData = Awaited<ReturnType<typeof listCandidates>>, TError = ErrorType<unknown>>(params?: ListCandidatesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateCandidateUrl: () => string;
/**
 * @summary Create a candidate (career page intake or manual)
 */
export declare const createCandidate: (createCandidateInput: CreateCandidateInput, options?: RequestInit) => Promise<Candidate>;
export declare const getCreateCandidateMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidate>>, TError, {
        data: BodyType<CreateCandidateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCandidate>>, TError, {
    data: BodyType<CreateCandidateInput>;
}, TContext>;
export type CreateCandidateMutationResult = NonNullable<Awaited<ReturnType<typeof createCandidate>>>;
export type CreateCandidateMutationBody = BodyType<CreateCandidateInput>;
export type CreateCandidateMutationError = ErrorType<unknown>;
/**
* @summary Create a candidate (career page intake or manual)
*/
export declare const useCreateCandidate: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidate>>, TError, {
        data: BodyType<CreateCandidateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCandidate>>, TError, {
    data: BodyType<CreateCandidateInput>;
}, TContext>;
export declare const getGetCandidateUrl: (id: number) => string;
/**
 * @summary Get a candidate with parsed resume data
 */
export declare const getCandidate: (id: number, options?: RequestInit) => Promise<CandidateDetail>;
export declare const getGetCandidateQueryKey: (id: number) => readonly [`/api/candidates/${number}`];
export declare const getGetCandidateQueryOptions: <TData = Awaited<ReturnType<typeof getCandidate>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidate>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCandidate>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCandidateQueryResult = NonNullable<Awaited<ReturnType<typeof getCandidate>>>;
export type GetCandidateQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a candidate with parsed resume data
 */
export declare function useGetCandidate<TData = Awaited<ReturnType<typeof getCandidate>>, TError = ErrorType<ErrorResponse>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidate>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateCandidateUrl: (id: number) => string;
/**
 * @summary Update a candidate
 */
export declare const updateCandidate: (id: number, updateCandidateInput: UpdateCandidateInput, options?: RequestInit) => Promise<Candidate>;
export declare const getUpdateCandidateMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCandidate>>, TError, {
        id: number;
        data: BodyType<UpdateCandidateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateCandidate>>, TError, {
    id: number;
    data: BodyType<UpdateCandidateInput>;
}, TContext>;
export type UpdateCandidateMutationResult = NonNullable<Awaited<ReturnType<typeof updateCandidate>>>;
export type UpdateCandidateMutationBody = BodyType<UpdateCandidateInput>;
export type UpdateCandidateMutationError = ErrorType<unknown>;
/**
* @summary Update a candidate
*/
export declare const useUpdateCandidate: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCandidate>>, TError, {
        id: number;
        data: BodyType<UpdateCandidateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateCandidate>>, TError, {
    id: number;
    data: BodyType<UpdateCandidateInput>;
}, TContext>;
export declare const getDeleteCandidateUrl: (id: number) => string;
/**
 * @summary Delete a candidate
 */
export declare const deleteCandidate: (id: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteCandidateMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCandidate>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteCandidate>>, TError, {
    id: number;
}, TContext>;
export type DeleteCandidateMutationResult = NonNullable<Awaited<ReturnType<typeof deleteCandidate>>>;
export type DeleteCandidateMutationError = ErrorType<unknown>;
/**
* @summary Delete a candidate
*/
export declare const useDeleteCandidate: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCandidate>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteCandidate>>, TError, {
    id: number;
}, TContext>;
export declare const getListApplicationsUrl: (params?: ListApplicationsParams) => string;
/**
 * @summary List applications (for pipeline view)
 */
export declare const listApplications: (params?: ListApplicationsParams, options?: RequestInit) => Promise<ApplicationList>;
export declare const getListApplicationsQueryKey: (params?: ListApplicationsParams) => readonly ["/api/applications", ...ListApplicationsParams[]];
export declare const getListApplicationsQueryOptions: <TData = Awaited<ReturnType<typeof listApplications>>, TError = ErrorType<unknown>>(params?: ListApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listApplications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListApplicationsQueryResult = NonNullable<Awaited<ReturnType<typeof listApplications>>>;
export type ListApplicationsQueryError = ErrorType<unknown>;
/**
 * @summary List applications (for pipeline view)
 */
export declare function useListApplications<TData = Awaited<ReturnType<typeof listApplications>>, TError = ErrorType<unknown>>(params?: ListApplicationsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listApplications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateApplicationUrl: () => string;
/**
 * @summary Create an application (link candidate to job)
 */
export declare const createApplication: (createApplicationInput: CreateApplicationInput, options?: RequestInit) => Promise<Application>;
export declare const getCreateApplicationMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError, {
        data: BodyType<CreateApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError, {
    data: BodyType<CreateApplicationInput>;
}, TContext>;
export type CreateApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof createApplication>>>;
export type CreateApplicationMutationBody = BodyType<CreateApplicationInput>;
export type CreateApplicationMutationError = ErrorType<unknown>;
/**
* @summary Create an application (link candidate to job)
*/
export declare const useCreateApplication: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError, {
        data: BodyType<CreateApplicationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createApplication>>, TError, {
    data: BodyType<CreateApplicationInput>;
}, TContext>;
export declare const getUpdateApplicationStageUrl: (id: number) => string;
/**
 * @summary Move an application to a different pipeline stage
 */
export declare const updateApplicationStage: (id: number, updateStageInput: UpdateStageInput, options?: RequestInit) => Promise<Application>;
export declare const getUpdateApplicationStageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateApplicationStage>>, TError, {
        id: number;
        data: BodyType<UpdateStageInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateApplicationStage>>, TError, {
    id: number;
    data: BodyType<UpdateStageInput>;
}, TContext>;
export type UpdateApplicationStageMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationStage>>>;
export type UpdateApplicationStageMutationBody = BodyType<UpdateStageInput>;
export type UpdateApplicationStageMutationError = ErrorType<unknown>;
/**
* @summary Move an application to a different pipeline stage
*/
export declare const useUpdateApplicationStage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateApplicationStage>>, TError, {
        id: number;
        data: BodyType<UpdateStageInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateApplicationStage>>, TError, {
    id: number;
    data: BodyType<UpdateStageInput>;
}, TContext>;
export declare const getGetCandidateResumeUrl: (id: number, params?: GetCandidateResumeParams) => string;
/**
 * Returns a signed URL for the resume. The `mode` query parameter controls
the Content-Disposition header on the URL: `view` (default) serves the
file inline (suitable for an in-browser PDF viewer), `download` forces a
download with the original filename.

 * @summary Get a short-lived signed URL for a candidate's primary resume
 */
export declare const getCandidateResume: (id: number, params?: GetCandidateResumeParams, options?: RequestInit) => Promise<CandidateResumeUrl>;
export declare const getGetCandidateResumeQueryKey: (id: number, params?: GetCandidateResumeParams) => readonly [`/api/candidates/${number}/resume`, ...GetCandidateResumeParams[]];
export declare const getGetCandidateResumeQueryOptions: <TData = Awaited<ReturnType<typeof getCandidateResume>>, TError = ErrorType<ErrorResponse>>(id: number, params?: GetCandidateResumeParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidateResume>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getCandidateResume>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetCandidateResumeQueryResult = NonNullable<Awaited<ReturnType<typeof getCandidateResume>>>;
export type GetCandidateResumeQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Get a short-lived signed URL for a candidate's primary resume
 */
export declare function useGetCandidateResume<TData = Awaited<ReturnType<typeof getCandidateResume>>, TError = ErrorType<ErrorResponse>>(id: number, params?: GetCandidateResumeParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getCandidateResume>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getStreamCandidateResumeFileUrl: (id: number, params?: StreamCandidateResumeFileParams) => string;
/**
 * Streams the resume bytes through the API server (same-origin). This avoids
cross-origin iframe restrictions in browsers like Chrome that block embedded
PDFs hosted on a different origin (such as Cloudflare R2). Use this endpoint
as the `src` of an iframe or as a download link. The `mode` query parameter
controls Content-Disposition: `view` (default) serves inline, `download`
forces a download with the original filename.

 * @summary Stream a candidate's primary resume file directly through the API
 */
export declare const streamCandidateResumeFile: (id: number, params?: StreamCandidateResumeFileParams, options?: RequestInit) => Promise<Blob>;
export declare const getStreamCandidateResumeFileQueryKey: (id: number, params?: StreamCandidateResumeFileParams) => readonly [`/api/candidates/${number}/resume/file`, ...StreamCandidateResumeFileParams[]];
export declare const getStreamCandidateResumeFileQueryOptions: <TData = Awaited<ReturnType<typeof streamCandidateResumeFile>>, TError = ErrorType<ErrorResponse>>(id: number, params?: StreamCandidateResumeFileParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof streamCandidateResumeFile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof streamCandidateResumeFile>>, TError, TData> & {
    queryKey: QueryKey;
};
export type StreamCandidateResumeFileQueryResult = NonNullable<Awaited<ReturnType<typeof streamCandidateResumeFile>>>;
export type StreamCandidateResumeFileQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Stream a candidate's primary resume file directly through the API
 */
export declare function useStreamCandidateResumeFile<TData = Awaited<ReturnType<typeof streamCandidateResumeFile>>, TError = ErrorType<ErrorResponse>>(id: number, params?: StreamCandidateResumeFileParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof streamCandidateResumeFile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListCandidateNotesUrl: (id: number) => string;
/**
 * @summary List notes on a candidate
 */
export declare const listCandidateNotes: (id: number, options?: RequestInit) => Promise<NoteList>;
export declare const getListCandidateNotesQueryKey: (id: number) => readonly [`/api/candidates/${number}/notes`];
export declare const getListCandidateNotesQueryOptions: <TData = Awaited<ReturnType<typeof listCandidateNotes>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateNotes>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCandidateNotes>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCandidateNotesQueryResult = NonNullable<Awaited<ReturnType<typeof listCandidateNotes>>>;
export type ListCandidateNotesQueryError = ErrorType<unknown>;
/**
 * @summary List notes on a candidate
 */
export declare function useListCandidateNotes<TData = Awaited<ReturnType<typeof listCandidateNotes>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateNotes>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateCandidateNoteUrl: (id: number) => string;
/**
 * @summary Add a note to a candidate
 */
export declare const createCandidateNote: (id: number, createNoteInput: CreateNoteInput, options?: RequestInit) => Promise<Note>;
export declare const getCreateCandidateNoteMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidateNote>>, TError, {
        id: number;
        data: BodyType<CreateNoteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCandidateNote>>, TError, {
    id: number;
    data: BodyType<CreateNoteInput>;
}, TContext>;
export type CreateCandidateNoteMutationResult = NonNullable<Awaited<ReturnType<typeof createCandidateNote>>>;
export type CreateCandidateNoteMutationBody = BodyType<CreateNoteInput>;
export type CreateCandidateNoteMutationError = ErrorType<unknown>;
/**
* @summary Add a note to a candidate
*/
export declare const useCreateCandidateNote: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidateNote>>, TError, {
        id: number;
        data: BodyType<CreateNoteInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCandidateNote>>, TError, {
    id: number;
    data: BodyType<CreateNoteInput>;
}, TContext>;
export declare const getListCandidateCallsUrl: (id: number) => string;
/**
 * @summary List call recordings for a candidate
 */
export declare const listCandidateCalls: (id: number, options?: RequestInit) => Promise<CallList>;
export declare const getListCandidateCallsQueryKey: (id: number) => readonly [`/api/candidates/${number}/calls`];
export declare const getListCandidateCallsQueryOptions: <TData = Awaited<ReturnType<typeof listCandidateCalls>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateCalls>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCandidateCalls>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCandidateCallsQueryResult = NonNullable<Awaited<ReturnType<typeof listCandidateCalls>>>;
export type ListCandidateCallsQueryError = ErrorType<unknown>;
/**
 * @summary List call recordings for a candidate
 */
export declare function useListCandidateCalls<TData = Awaited<ReturnType<typeof listCandidateCalls>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCandidateCalls>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateCandidateCallUrl: (id: number) => string;
/**
 * @summary Upload a call recording (with mock AI summary)
 */
export declare const createCandidateCall: (id: number, createCallInput: CreateCallInput, options?: RequestInit) => Promise<Call>;
export declare const getCreateCandidateCallMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidateCall>>, TError, {
        id: number;
        data: BodyType<CreateCallInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCandidateCall>>, TError, {
    id: number;
    data: BodyType<CreateCallInput>;
}, TContext>;
export type CreateCandidateCallMutationResult = NonNullable<Awaited<ReturnType<typeof createCandidateCall>>>;
export type CreateCandidateCallMutationBody = BodyType<CreateCallInput>;
export type CreateCandidateCallMutationError = ErrorType<unknown>;
/**
* @summary Upload a call recording (with mock AI summary)
*/
export declare const useCreateCandidateCall: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCandidateCall>>, TError, {
        id: number;
        data: BodyType<CreateCallInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCandidateCall>>, TError, {
    id: number;
    data: BodyType<CreateCallInput>;
}, TContext>;
export declare const getGetDashboardSummaryUrl: () => string;
/**
 * @summary Aggregated dashboard counters and pipeline breakdown
 */
export declare const getDashboardSummary: (options?: RequestInit) => Promise<DashboardSummary>;
export declare const getGetDashboardSummaryQueryKey: () => readonly ["/api/dashboard/summary"];
export declare const getGetDashboardSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getDashboardSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getDashboardSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getDashboardSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetDashboardSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getDashboardSummary>>>;
export type GetDashboardSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Aggregated dashboard counters and pipeline breakdown
 */
export declare function useGetDashboardSummary<TData = Awaited<ReturnType<typeof getDashboardSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getDashboardSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetRecentActivityUrl: () => string;
/**
 * @summary Recent platform activity feed
 */
export declare const getRecentActivity: (options?: RequestInit) => Promise<ActivityList>;
export declare const getGetRecentActivityQueryKey: () => readonly ["/api/dashboard/activity"];
export declare const getGetRecentActivityQueryOptions: <TData = Awaited<ReturnType<typeof getRecentActivity>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRecentActivity>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getRecentActivity>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetRecentActivityQueryResult = NonNullable<Awaited<ReturnType<typeof getRecentActivity>>>;
export type GetRecentActivityQueryError = ErrorType<unknown>;
/**
 * @summary Recent platform activity feed
 */
export declare function useGetRecentActivity<TData = Awaited<ReturnType<typeof getRecentActivity>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRecentActivity>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getListIntegrationsUrl: () => string;
/**
 * @summary List the current user's integrations and any business-shared ones, plus per-provider configuration status.
 */
export declare const listIntegrations: (options?: RequestInit) => Promise<IntegrationsListResponse>;
export declare const getListIntegrationsQueryKey: () => readonly ["/api/integrations"];
export declare const getListIntegrationsQueryOptions: <TData = Awaited<ReturnType<typeof listIntegrations>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listIntegrations>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listIntegrations>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListIntegrationsQueryResult = NonNullable<Awaited<ReturnType<typeof listIntegrations>>>;
export type ListIntegrationsQueryError = ErrorType<unknown>;
/**
 * @summary List the current user's integrations and any business-shared ones, plus per-provider configuration status.
 */
export declare function useListIntegrations<TData = Awaited<ReturnType<typeof listIntegrations>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listIntegrations>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetMicrosoft365AuthorizeUrlUrl: (params?: GetMicrosoft365AuthorizeUrlParams) => string;
/**
 * @summary Build the Microsoft 365 OAuth consent URL for the current user.
 */
export declare const getMicrosoft365AuthorizeUrl: (params?: GetMicrosoft365AuthorizeUrlParams, options?: RequestInit) => Promise<GetMicrosoft365AuthorizeUrl200>;
export declare const getGetMicrosoft365AuthorizeUrlQueryKey: (params?: GetMicrosoft365AuthorizeUrlParams) => readonly ["/api/integrations/microsoft365/authorize", ...GetMicrosoft365AuthorizeUrlParams[]];
export declare const getGetMicrosoft365AuthorizeUrlQueryOptions: <TData = Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>, TError = ErrorType<ErrorResponse>>(params?: GetMicrosoft365AuthorizeUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMicrosoft365AuthorizeUrlQueryResult = NonNullable<Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>>;
export type GetMicrosoft365AuthorizeUrlQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Build the Microsoft 365 OAuth consent URL for the current user.
 */
export declare function useGetMicrosoft365AuthorizeUrl<TData = Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>, TError = ErrorType<ErrorResponse>>(params?: GetMicrosoft365AuthorizeUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365AuthorizeUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getMicrosoft365OAuthCallbackUrl: (params?: Microsoft365OAuthCallbackParams) => string;
/**
 * @summary Microsoft OAuth redirect target. Exchanges code for tokens and 302-redirects back to the Integrations page.
 */
export declare const microsoft365OAuthCallback: (params?: Microsoft365OAuthCallbackParams, options?: RequestInit) => Promise<unknown>;
export declare const getMicrosoft365OAuthCallbackQueryKey: (params?: Microsoft365OAuthCallbackParams) => readonly ["/api/integrations/microsoft365/callback", ...Microsoft365OAuthCallbackParams[]];
export declare const getMicrosoft365OAuthCallbackQueryOptions: <TData = Awaited<ReturnType<typeof microsoft365OAuthCallback>>, TError = ErrorType<void>>(params?: Microsoft365OAuthCallbackParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof microsoft365OAuthCallback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof microsoft365OAuthCallback>>, TError, TData> & {
    queryKey: QueryKey;
};
export type Microsoft365OAuthCallbackQueryResult = NonNullable<Awaited<ReturnType<typeof microsoft365OAuthCallback>>>;
export type Microsoft365OAuthCallbackQueryError = ErrorType<void>;
/**
 * @summary Microsoft OAuth redirect target. Exchanges code for tokens and 302-redirects back to the Integrations page.
 */
export declare function useMicrosoft365OAuthCallback<TData = Awaited<ReturnType<typeof microsoft365OAuthCallback>>, TError = ErrorType<void>>(params?: Microsoft365OAuthCallbackParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof microsoft365OAuthCallback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetMicrosoft365OauthConfigUrl: () => string;
/**
 * @summary Get the per-business Microsoft 365 OAuth app configuration (admin only).
 */
export declare const getMicrosoft365OauthConfig: (options?: RequestInit) => Promise<Microsoft365OauthConfigStatus>;
export declare const getGetMicrosoft365OauthConfigQueryKey: () => readonly ["/api/integrations/microsoft365/oauth-config"];
export declare const getGetMicrosoft365OauthConfigQueryOptions: <TData = Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMicrosoft365OauthConfigQueryResult = NonNullable<Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>>;
export type GetMicrosoft365OauthConfigQueryError = ErrorType<unknown>;
/**
 * @summary Get the per-business Microsoft 365 OAuth app configuration (admin only).
 */
export declare function useGetMicrosoft365OauthConfig<TData = Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMicrosoft365OauthConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertMicrosoft365OauthConfigUrl: () => string;
/**
 * @summary Create or replace the per-business Microsoft 365 OAuth app configuration (admin only).
 */
export declare const upsertMicrosoft365OauthConfig: (upsertMicrosoft365OauthConfigInput: UpsertMicrosoft365OauthConfigInput, options?: RequestInit) => Promise<Microsoft365OauthConfigStatus>;
export declare const getUpsertMicrosoft365OauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertMicrosoft365OauthConfig>>, TError, {
        data: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertMicrosoft365OauthConfig>>, TError, {
    data: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
export type UpsertMicrosoft365OauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof upsertMicrosoft365OauthConfig>>>;
export type UpsertMicrosoft365OauthConfigMutationBody = BodyType<UpsertMicrosoft365OauthConfigInput>;
export type UpsertMicrosoft365OauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Create or replace the per-business Microsoft 365 OAuth app configuration (admin only).
*/
export declare const useUpsertMicrosoft365OauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertMicrosoft365OauthConfig>>, TError, {
        data: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertMicrosoft365OauthConfig>>, TError, {
    data: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
export declare const getDeleteMicrosoft365OauthConfigUrl: () => string;
/**
 * @summary Revert this business to the platform default Microsoft 365 OAuth app (admin only).
 */
export declare const deleteMicrosoft365OauthConfig: (options?: RequestInit) => Promise<Microsoft365OauthConfigStatus>;
export declare const getDeleteMicrosoft365OauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMicrosoft365OauthConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteMicrosoft365OauthConfig>>, TError, void, TContext>;
export type DeleteMicrosoft365OauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof deleteMicrosoft365OauthConfig>>>;
export type DeleteMicrosoft365OauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Revert this business to the platform default Microsoft 365 OAuth app (admin only).
*/
export declare const useDeleteMicrosoft365OauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMicrosoft365OauthConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteMicrosoft365OauthConfig>>, TError, void, TContext>;
export declare const getTestMicrosoft365OauthConfigUrl: () => string;
/**
 * @summary Validate a Microsoft 365 OAuth app by requesting a token from Microsoft. Tests the saved override if the body is empty (admin only).
 */
export declare const testMicrosoft365OauthConfig: (upsertMicrosoft365OauthConfigInput?: UpsertMicrosoft365OauthConfigInput, options?: RequestInit) => Promise<Microsoft365OauthConfigTestResult>;
export declare const getTestMicrosoft365OauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
        data?: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
    data?: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
export type TestMicrosoft365OauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>>;
export type TestMicrosoft365OauthConfigMutationBody = BodyType<UpsertMicrosoft365OauthConfigInput> | undefined;
export type TestMicrosoft365OauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Validate a Microsoft 365 OAuth app by requesting a token from Microsoft. Tests the saved override if the body is empty (admin only).
*/
export declare const useTestMicrosoft365OauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
        data?: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
    data?: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
export declare const getGetGmailAuthorizeUrlUrl: (params?: GetGmailAuthorizeUrlParams) => string;
/**
 * @summary Build the Gmail OAuth consent URL for the current user.
 */
export declare const getGmailAuthorizeUrl: (params?: GetGmailAuthorizeUrlParams, options?: RequestInit) => Promise<GetGmailAuthorizeUrl200>;
export declare const getGetGmailAuthorizeUrlQueryKey: (params?: GetGmailAuthorizeUrlParams) => readonly ["/api/integrations/gmail/authorize", ...GetGmailAuthorizeUrlParams[]];
export declare const getGetGmailAuthorizeUrlQueryOptions: <TData = Awaited<ReturnType<typeof getGmailAuthorizeUrl>>, TError = ErrorType<ErrorResponse>>(params?: GetGmailAuthorizeUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getGmailAuthorizeUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getGmailAuthorizeUrl>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetGmailAuthorizeUrlQueryResult = NonNullable<Awaited<ReturnType<typeof getGmailAuthorizeUrl>>>;
export type GetGmailAuthorizeUrlQueryError = ErrorType<ErrorResponse>;
/**
 * @summary Build the Gmail OAuth consent URL for the current user.
 */
export declare function useGetGmailAuthorizeUrl<TData = Awaited<ReturnType<typeof getGmailAuthorizeUrl>>, TError = ErrorType<ErrorResponse>>(params?: GetGmailAuthorizeUrlParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getGmailAuthorizeUrl>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGmailOAuthCallbackUrl: (params?: GmailOAuthCallbackParams) => string;
/**
 * @summary Google OAuth redirect target. Exchanges code for tokens and 302-redirects back to the Integrations page.
 */
export declare const gmailOAuthCallback: (params?: GmailOAuthCallbackParams, options?: RequestInit) => Promise<unknown>;
export declare const getGmailOAuthCallbackQueryKey: (params?: GmailOAuthCallbackParams) => readonly ["/api/integrations/gmail/callback", ...GmailOAuthCallbackParams[]];
export declare const getGmailOAuthCallbackQueryOptions: <TData = Awaited<ReturnType<typeof gmailOAuthCallback>>, TError = ErrorType<void>>(params?: GmailOAuthCallbackParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof gmailOAuthCallback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof gmailOAuthCallback>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GmailOAuthCallbackQueryResult = NonNullable<Awaited<ReturnType<typeof gmailOAuthCallback>>>;
export type GmailOAuthCallbackQueryError = ErrorType<void>;
/**
 * @summary Google OAuth redirect target. Exchanges code for tokens and 302-redirects back to the Integrations page.
 */
export declare function useGmailOAuthCallback<TData = Awaited<ReturnType<typeof gmailOAuthCallback>>, TError = ErrorType<void>>(params?: GmailOAuthCallbackParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof gmailOAuthCallback>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetGmailOauthConfigUrl: () => string;
/**
 * @summary Get the per-business Gmail OAuth app configuration (admin only).
 */
export declare const getGmailOauthConfig: (options?: RequestInit) => Promise<GmailOauthConfigStatus>;
export declare const getGetGmailOauthConfigQueryKey: () => readonly ["/api/integrations/gmail/oauth-config"];
export declare const getGetGmailOauthConfigQueryOptions: <TData = Awaited<ReturnType<typeof getGmailOauthConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getGmailOauthConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getGmailOauthConfig>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetGmailOauthConfigQueryResult = NonNullable<Awaited<ReturnType<typeof getGmailOauthConfig>>>;
export type GetGmailOauthConfigQueryError = ErrorType<unknown>;
/**
 * @summary Get the per-business Gmail OAuth app configuration (admin only).
 */
export declare function useGetGmailOauthConfig<TData = Awaited<ReturnType<typeof getGmailOauthConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getGmailOauthConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertGmailOauthConfigUrl: () => string;
/**
 * @summary Create or replace the per-business Gmail OAuth app configuration (admin only).
 */
export declare const upsertGmailOauthConfig: (upsertGmailOauthConfigInput: UpsertGmailOauthConfigInput, options?: RequestInit) => Promise<GmailOauthConfigStatus>;
export declare const getUpsertGmailOauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertGmailOauthConfig>>, TError, {
        data: BodyType<UpsertGmailOauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertGmailOauthConfig>>, TError, {
    data: BodyType<UpsertGmailOauthConfigInput>;
}, TContext>;
export type UpsertGmailOauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof upsertGmailOauthConfig>>>;
export type UpsertGmailOauthConfigMutationBody = BodyType<UpsertGmailOauthConfigInput>;
export type UpsertGmailOauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Create or replace the per-business Gmail OAuth app configuration (admin only).
*/
export declare const useUpsertGmailOauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertGmailOauthConfig>>, TError, {
        data: BodyType<UpsertGmailOauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertGmailOauthConfig>>, TError, {
    data: BodyType<UpsertGmailOauthConfigInput>;
}, TContext>;
export declare const getDeleteGmailOauthConfigUrl: () => string;
/**
 * @summary Revert this business to the platform default Gmail OAuth app (admin only).
 */
export declare const deleteGmailOauthConfig: (options?: RequestInit) => Promise<GmailOauthConfigStatus>;
export declare const getDeleteGmailOauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteGmailOauthConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteGmailOauthConfig>>, TError, void, TContext>;
export type DeleteGmailOauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof deleteGmailOauthConfig>>>;
export type DeleteGmailOauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Revert this business to the platform default Gmail OAuth app (admin only).
*/
export declare const useDeleteGmailOauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteGmailOauthConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteGmailOauthConfig>>, TError, void, TContext>;
export declare const getTestGmailOauthConfigUrl: () => string;
/**
 * @summary Validate a Gmail OAuth app by probing Google. Tests saved override if body is empty (admin only).
 */
export declare const testGmailOauthConfig: (upsertGmailOauthConfigInput?: UpsertGmailOauthConfigInput, options?: RequestInit) => Promise<GmailOauthConfigTestResult>;
export declare const getTestGmailOauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testGmailOauthConfig>>, TError, {
        data?: BodyType<UpsertGmailOauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testGmailOauthConfig>>, TError, {
    data?: BodyType<UpsertGmailOauthConfigInput>;
}, TContext>;
export type TestGmailOauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof testGmailOauthConfig>>>;
export type TestGmailOauthConfigMutationBody = BodyType<UpsertGmailOauthConfigInput> | undefined;
export type TestGmailOauthConfigMutationError = ErrorType<unknown>;
/**
* @summary Validate a Gmail OAuth app by probing Google. Tests saved override if body is empty (admin only).
*/
export declare const useTestGmailOauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testGmailOauthConfig>>, TError, {
        data?: BodyType<UpsertGmailOauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testGmailOauthConfig>>, TError, {
    data?: BodyType<UpsertGmailOauthConfigInput>;
}, TContext>;
export declare const getDeleteIntegrationUrl: (id: number) => string;
/**
 * @summary Disconnect an integration. Owners can disconnect their own; business admins can disconnect any shared row in their business.
 */
export declare const deleteIntegration: (id: number, options?: RequestInit) => Promise<DeleteIntegration200>;
export declare const getDeleteIntegrationMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteIntegration>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteIntegration>>, TError, {
    id: number;
}, TContext>;
export type DeleteIntegrationMutationResult = NonNullable<Awaited<ReturnType<typeof deleteIntegration>>>;
export type DeleteIntegrationMutationError = ErrorType<ErrorResponse>;
/**
* @summary Disconnect an integration. Owners can disconnect their own; business admins can disconnect any shared row in their business.
*/
export declare const useDeleteIntegration: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteIntegration>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteIntegration>>, TError, {
    id: number;
}, TContext>;
export declare const getPromoteIntegrationToSharedUrl: (id: number) => string;
/**
 * @summary Promote a connected user integration into the business's shared service account (admin only).
 */
export declare const promoteIntegrationToShared: (id: number, options?: RequestInit) => Promise<PromoteSharedResponse>;
export declare const getPromoteIntegrationToSharedMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof promoteIntegrationToShared>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof promoteIntegrationToShared>>, TError, {
    id: number;
}, TContext>;
export type PromoteIntegrationToSharedMutationResult = NonNullable<Awaited<ReturnType<typeof promoteIntegrationToShared>>>;
export type PromoteIntegrationToSharedMutationError = ErrorType<ErrorResponse>;
/**
* @summary Promote a connected user integration into the business's shared service account (admin only).
*/
export declare const usePromoteIntegrationToShared: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof promoteIntegrationToShared>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof promoteIntegrationToShared>>, TError, {
    id: number;
}, TContext>;
export declare const getListMessageTemplatesUrl: () => string;
/**
 * @summary List message templates for the current business.
 */
export declare const listMessageTemplates: (options?: RequestInit) => Promise<MessageTemplateList>;
export declare const getListMessageTemplatesQueryKey: () => readonly ["/api/message-templates"];
export declare const getListMessageTemplatesQueryOptions: <TData = Awaited<ReturnType<typeof listMessageTemplates>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMessageTemplates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listMessageTemplates>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListMessageTemplatesQueryResult = NonNullable<Awaited<ReturnType<typeof listMessageTemplates>>>;
export type ListMessageTemplatesQueryError = ErrorType<unknown>;
/**
 * @summary List message templates for the current business.
 */
export declare function useListMessageTemplates<TData = Awaited<ReturnType<typeof listMessageTemplates>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMessageTemplates>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateMessageTemplateUrl: () => string;
/**
 * @summary Create a message template (admin only).
 */
export declare const createMessageTemplate: (createMessageTemplateInput: CreateMessageTemplateInput, options?: RequestInit) => Promise<MessageTemplateResponse>;
export declare const getCreateMessageTemplateMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createMessageTemplate>>, TError, {
        data: BodyType<CreateMessageTemplateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createMessageTemplate>>, TError, {
    data: BodyType<CreateMessageTemplateInput>;
}, TContext>;
export type CreateMessageTemplateMutationResult = NonNullable<Awaited<ReturnType<typeof createMessageTemplate>>>;
export type CreateMessageTemplateMutationBody = BodyType<CreateMessageTemplateInput>;
export type CreateMessageTemplateMutationError = ErrorType<unknown>;
/**
* @summary Create a message template (admin only).
*/
export declare const useCreateMessageTemplate: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createMessageTemplate>>, TError, {
        data: BodyType<CreateMessageTemplateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createMessageTemplate>>, TError, {
    data: BodyType<CreateMessageTemplateInput>;
}, TContext>;
export declare const getUpdateMessageTemplateUrl: (id: number) => string;
/**
 * @summary Update a template (admin only).
 */
export declare const updateMessageTemplate: (id: number, updateMessageTemplateInput: UpdateMessageTemplateInput, options?: RequestInit) => Promise<MessageTemplateResponse>;
export declare const getUpdateMessageTemplateMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMessageTemplate>>, TError, {
        id: number;
        data: BodyType<UpdateMessageTemplateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateMessageTemplate>>, TError, {
    id: number;
    data: BodyType<UpdateMessageTemplateInput>;
}, TContext>;
export type UpdateMessageTemplateMutationResult = NonNullable<Awaited<ReturnType<typeof updateMessageTemplate>>>;
export type UpdateMessageTemplateMutationBody = BodyType<UpdateMessageTemplateInput>;
export type UpdateMessageTemplateMutationError = ErrorType<ErrorResponse>;
/**
* @summary Update a template (admin only).
*/
export declare const useUpdateMessageTemplate: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMessageTemplate>>, TError, {
        id: number;
        data: BodyType<UpdateMessageTemplateInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateMessageTemplate>>, TError, {
    id: number;
    data: BodyType<UpdateMessageTemplateInput>;
}, TContext>;
export declare const getDeleteMessageTemplateUrl: (id: number) => string;
/**
 * @summary Delete a template (admin only).
 */
export declare const deleteMessageTemplate: (id: number, options?: RequestInit) => Promise<DeleteMessageTemplate200>;
export declare const getDeleteMessageTemplateMutationOptions: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMessageTemplate>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteMessageTemplate>>, TError, {
    id: number;
}, TContext>;
export type DeleteMessageTemplateMutationResult = NonNullable<Awaited<ReturnType<typeof deleteMessageTemplate>>>;
export type DeleteMessageTemplateMutationError = ErrorType<ErrorResponse>;
/**
* @summary Delete a template (admin only).
*/
export declare const useDeleteMessageTemplate: <TError = ErrorType<ErrorResponse>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMessageTemplate>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteMessageTemplate>>, TError, {
    id: number;
}, TContext>;
export declare const getGetScrapingConfigUrl: () => string;
/**
 * @summary Get ScrapingBee configuration for the current business (business admin only)
 */
export declare const getScrapingConfig: (options?: RequestInit) => Promise<ScrapingConfig>;
export declare const getGetScrapingConfigQueryKey: () => readonly ["/api/settings/scraping"];
export declare const getGetScrapingConfigQueryOptions: <TData = Awaited<ReturnType<typeof getScrapingConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScrapingConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getScrapingConfig>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetScrapingConfigQueryResult = NonNullable<Awaited<ReturnType<typeof getScrapingConfig>>>;
export type GetScrapingConfigQueryError = ErrorType<unknown>;
/**
 * @summary Get ScrapingBee configuration for the current business (business admin only)
 */
export declare function useGetScrapingConfig<TData = Awaited<ReturnType<typeof getScrapingConfig>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getScrapingConfig>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpsertScrapingConfigUrl: () => string;
/**
 * @summary Save or replace the ScrapingBee API key for the current business (business admin only)
 */
export declare const upsertScrapingConfig: (upsertScrapingConfigInput: UpsertScrapingConfigInput, options?: RequestInit) => Promise<ScrapingConfig>;
export declare const getUpsertScrapingConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertScrapingConfig>>, TError, {
        data: BodyType<UpsertScrapingConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof upsertScrapingConfig>>, TError, {
    data: BodyType<UpsertScrapingConfigInput>;
}, TContext>;
export type UpsertScrapingConfigMutationResult = NonNullable<Awaited<ReturnType<typeof upsertScrapingConfig>>>;
export type UpsertScrapingConfigMutationBody = BodyType<UpsertScrapingConfigInput>;
export type UpsertScrapingConfigMutationError = ErrorType<unknown>;
/**
* @summary Save or replace the ScrapingBee API key for the current business (business admin only)
*/
export declare const useUpsertScrapingConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof upsertScrapingConfig>>, TError, {
        data: BodyType<UpsertScrapingConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof upsertScrapingConfig>>, TError, {
    data: BodyType<UpsertScrapingConfigInput>;
}, TContext>;
export declare const getDeleteScrapingConfigUrl: () => string;
/**
 * @summary Remove the ScrapingBee API key for the current business (business admin only)
 */
export declare const deleteScrapingConfig: (options?: RequestInit) => Promise<DeleteScrapingConfig200>;
export declare const getDeleteScrapingConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteScrapingConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteScrapingConfig>>, TError, void, TContext>;
export type DeleteScrapingConfigMutationResult = NonNullable<Awaited<ReturnType<typeof deleteScrapingConfig>>>;
export type DeleteScrapingConfigMutationError = ErrorType<unknown>;
/**
* @summary Remove the ScrapingBee API key for the current business (business admin only)
*/
export declare const useDeleteScrapingConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteScrapingConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteScrapingConfig>>, TError, void, TContext>;
export declare const getTestScrapingConfigUrl: () => string;
/**
 * @summary Test the configured ScrapingBee key with a live request (business admin only)
 */
export declare const testScrapingConfig: (options?: RequestInit) => Promise<TestScrapingConfigResult>;
export declare const getTestScrapingConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testScrapingConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testScrapingConfig>>, TError, void, TContext>;
export type TestScrapingConfigMutationResult = NonNullable<Awaited<ReturnType<typeof testScrapingConfig>>>;
export type TestScrapingConfigMutationError = ErrorType<unknown>;
/**
* @summary Test the configured ScrapingBee key with a live request (business admin only)
*/
export declare const useTestScrapingConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testScrapingConfig>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testScrapingConfig>>, TError, void, TContext>;
export declare const getListWorkflowsUrl: () => string;
/**
 * @summary List agent workflows for the current business.
 */
export declare const listWorkflows: (options?: RequestInit) => Promise<AgentWorkflowList>;
export declare const getListWorkflowsQueryKey: () => readonly ["/api/workflows"];
export declare const getListWorkflowsQueryOptions: <TData = Awaited<ReturnType<typeof listWorkflows>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWorkflows>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listWorkflows>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListWorkflowsQueryResult = NonNullable<Awaited<ReturnType<typeof listWorkflows>>>;
export type ListWorkflowsQueryError = ErrorType<unknown>;
/**
 * @summary List agent workflows for the current business.
 */
export declare function useListWorkflows<TData = Awaited<ReturnType<typeof listWorkflows>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWorkflows>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateWorkflowUrl: () => string;
/**
 * @summary Create a workflow with steps (admin only).
 */
export declare const createWorkflow: (upsertWorkflowInput: UpsertWorkflowInput, options?: RequestInit) => Promise<AgentWorkflowResponse>;
export declare const getCreateWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createWorkflow>>, TError, {
        data: BodyType<UpsertWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createWorkflow>>, TError, {
    data: BodyType<UpsertWorkflowInput>;
}, TContext>;
export type CreateWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof createWorkflow>>>;
export type CreateWorkflowMutationBody = BodyType<UpsertWorkflowInput>;
export type CreateWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Create a workflow with steps (admin only).
*/
export declare const useCreateWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createWorkflow>>, TError, {
        data: BodyType<UpsertWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createWorkflow>>, TError, {
    data: BodyType<UpsertWorkflowInput>;
}, TContext>;
export declare const getGenerateWorkflowUrl: () => string;
/**
 * Turns a natural-language description into an unsaved draft workflow whose steps reference the business's EXISTING active agents. Uses the business's configured AI credential when available, otherwise a deterministic starter draft. Never invents agents.

 * @summary Generate a draft workflow from a plain-language description (admin only).
 */
export declare const generateWorkflow: (generateWorkflowInput: GenerateWorkflowInput, options?: RequestInit) => Promise<GenerateWorkflowResponse>;
export declare const getGenerateWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateWorkflow>>, TError, {
        data: BodyType<GenerateWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateWorkflow>>, TError, {
    data: BodyType<GenerateWorkflowInput>;
}, TContext>;
export type GenerateWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof generateWorkflow>>>;
export type GenerateWorkflowMutationBody = BodyType<GenerateWorkflowInput>;
export type GenerateWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Generate a draft workflow from a plain-language description (admin only).
*/
export declare const useGenerateWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateWorkflow>>, TError, {
        data: BodyType<GenerateWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateWorkflow>>, TError, {
    data: BodyType<GenerateWorkflowInput>;
}, TContext>;
export declare const getGetWorkflowUrl: (id: number) => string;
/**
 * @summary Get a single workflow with its steps.
 */
export declare const getWorkflow: (id: number, options?: RequestInit) => Promise<AgentWorkflowResponse>;
export declare const getGetWorkflowQueryKey: (id: number) => readonly [`/api/workflows/${number}`];
export declare const getGetWorkflowQueryOptions: <TData = Awaited<ReturnType<typeof getWorkflow>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflow>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkflow>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkflowQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkflow>>>;
export type GetWorkflowQueryError = ErrorType<unknown>;
/**
 * @summary Get a single workflow with its steps.
 */
export declare function useGetWorkflow<TData = Awaited<ReturnType<typeof getWorkflow>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflow>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateWorkflowUrl: (id: number) => string;
/**
 * @summary Update workflow metadata and (optionally) replace its steps (admin only).
 */
export declare const updateWorkflow: (id: number, upsertWorkflowInput: UpsertWorkflowInput, options?: RequestInit) => Promise<AgentWorkflowResponse>;
export declare const getUpdateWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateWorkflow>>, TError, {
        id: number;
        data: BodyType<UpsertWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateWorkflow>>, TError, {
    id: number;
    data: BodyType<UpsertWorkflowInput>;
}, TContext>;
export type UpdateWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof updateWorkflow>>>;
export type UpdateWorkflowMutationBody = BodyType<UpsertWorkflowInput>;
export type UpdateWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Update workflow metadata and (optionally) replace its steps (admin only).
*/
export declare const useUpdateWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateWorkflow>>, TError, {
        id: number;
        data: BodyType<UpsertWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateWorkflow>>, TError, {
    id: number;
    data: BodyType<UpsertWorkflowInput>;
}, TContext>;
export declare const getDeleteWorkflowUrl: (id: number) => string;
/**
 * @summary Delete a workflow (admin only).
 */
export declare const deleteWorkflow: (id: number, options?: RequestInit) => Promise<DeleteWorkflow200>;
export declare const getDeleteWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteWorkflow>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteWorkflow>>, TError, {
    id: number;
}, TContext>;
export type DeleteWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof deleteWorkflow>>>;
export type DeleteWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Delete a workflow (admin only).
*/
export declare const useDeleteWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteWorkflow>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteWorkflow>>, TError, {
    id: number;
}, TContext>;
export declare const getRunWorkflowUrl: (id: number) => string;
/**
 * @summary Trigger a manual run of a workflow.
 */
export declare const runWorkflow: (id: number, runWorkflowInput?: RunWorkflowInput, options?: RequestInit) => Promise<WorkflowRunResponse>;
export declare const getRunWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
        id: number;
        data?: BodyType<RunWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
    id: number;
    data?: BodyType<RunWorkflowInput>;
}, TContext>;
export type RunWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof runWorkflow>>>;
export type RunWorkflowMutationBody = BodyType<RunWorkflowInput> | undefined;
export type RunWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Trigger a manual run of a workflow.
*/
export declare const useRunWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
        id: number;
        data?: BodyType<RunWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof runWorkflow>>, TError, {
    id: number;
    data?: BodyType<RunWorkflowInput>;
}, TContext>;
export declare const getListWorkflowRunsUrl: (id: number) => string;
/**
 * @summary List execution history for a workflow.
 */
export declare const listWorkflowRuns: (id: number, options?: RequestInit) => Promise<WorkflowRunList>;
export declare const getListWorkflowRunsQueryKey: (id: number) => readonly [`/api/workflows/${number}/runs`];
export declare const getListWorkflowRunsQueryOptions: <TData = Awaited<ReturnType<typeof listWorkflowRuns>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWorkflowRuns>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listWorkflowRuns>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListWorkflowRunsQueryResult = NonNullable<Awaited<ReturnType<typeof listWorkflowRuns>>>;
export type ListWorkflowRunsQueryError = ErrorType<unknown>;
/**
 * @summary List execution history for a workflow.
 */
export declare function useListWorkflowRuns<TData = Awaited<ReturnType<typeof listWorkflowRuns>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listWorkflowRuns>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWorkflowRunUrl: (id: number, runId: number) => string;
/**
 * @summary Get a single workflow run.
 */
export declare const getWorkflowRun: (id: number, runId: number, options?: RequestInit) => Promise<WorkflowRunResponse>;
export declare const getGetWorkflowRunQueryKey: (id: number, runId: number) => readonly [`/api/workflows/${number}/runs/${number}`];
export declare const getGetWorkflowRunQueryOptions: <TData = Awaited<ReturnType<typeof getWorkflowRun>>, TError = ErrorType<unknown>>(id: number, runId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowRun>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkflowRun>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkflowRunQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkflowRun>>>;
export type GetWorkflowRunQueryError = ErrorType<unknown>;
/**
 * @summary Get a single workflow run.
 */
export declare function useGetWorkflowRun<TData = Awaited<ReturnType<typeof getWorkflowRun>>, TError = ErrorType<unknown>>(id: number, runId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowRun>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getApproveWorkflowRunUrl: (id: number, runId: number) => string;
/**
 * @summary Approve a paused step and resume the run (admin only).
 */
export declare const approveWorkflowRun: (id: number, runId: number, options?: RequestInit) => Promise<WorkflowRunResponse>;
export declare const getApproveWorkflowRunMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowRun>>, TError, {
        id: number;
        runId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowRun>>, TError, {
    id: number;
    runId: number;
}, TContext>;
export type ApproveWorkflowRunMutationResult = NonNullable<Awaited<ReturnType<typeof approveWorkflowRun>>>;
export type ApproveWorkflowRunMutationError = ErrorType<unknown>;
/**
* @summary Approve a paused step and resume the run (admin only).
*/
export declare const useApproveWorkflowRun: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowRun>>, TError, {
        id: number;
        runId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof approveWorkflowRun>>, TError, {
    id: number;
    runId: number;
}, TContext>;
export {};
//# sourceMappingURL=api.d.ts.map
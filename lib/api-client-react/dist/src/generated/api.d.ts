import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import type { ActivityList, AgentAiDraftTurnRequest, AgentDraftTurnResult, AgentTemplateList, AgentToolList, AgentWorkflowList, AgentWorkflowResponse, AiCredential, AiCredentialList, AiProvider, Application, ApplicationList, BackfillEmbeddingsResult, BulkImportCandidatesBody, BusinessAgentList, BusinessAgentResponse, BusinessDetail, BusinessList, BusinessUser, BusinessUserList, Call, CallList, Candidate, CandidateDetail, CandidateList, CandidateResumeUrl, CreateAgentInput, CreateApplicationInput, CreateBusinessInput, CreateBusinessUserInput, CreateCallInput, CreateCandidateInput, CreateJobInput, CreateMessageTemplateInput, CreateNoteInput, CreatePlatformDbBackupInput, CurrentUser, DashboardSummary, DeleteAgent200, DeleteIntegration200, DeleteMessageTemplate200, DeletePlatformDbBackup200, DeletePlatformR2Config200, DeleteWorkflow200, DistributionList, ErrorResponse, GenerateJDInput, GeneratedJD, GetCandidateResumeParams, GetMicrosoft365AuthorizeUrl200, GetMicrosoft365AuthorizeUrlParams, HealthStatus, IntegrationsListResponse, Job, JobList, ListApplicationsParams, ListCandidatesParams, ListJobsParams, LoginInput, MessageTemplateList, MessageTemplateResponse, Microsoft365OAuthCallbackParams, Microsoft365OauthConfigStatus, Microsoft365OauthConfigTestResult, ModuleList, Note, NoteList, PlatformDbBackup, PlatformDbBackupList, PlatformR2Config, PromoteSharedResponse, PublishJobInput, PublishJobResult, RankedCandidateList, RestorePlatformDbBackupInput, RestorePlatformDbBackupResult, RunWorkflowInput, SearchCandidatesInput, SearchCandidatesResult, SetModulesInput, StreamCandidateResumeFileParams, TestAiCredentialResult, TestR2ConfigResult, UpdateAgentInput, UpdateAiCredentialInput, UpdateBusinessUserInput, UpdateCandidateInput, UpdateJobInput, UpdateMessageTemplateInput, UpdateStageInput, UpsertAiCredentialInput, UpsertMicrosoft365OauthConfigInput, UpsertR2ConfigInput, UpsertWorkflowInput, WorkflowRunList, WorkflowRunResponse } from "./api.schemas";
import { customFetch } from "../custom-fetch";
import type { ErrorType, BodyType } from "../custom-fetch";
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
/**
 * Returns server health status
 * @summary Health check
 */
export declare const getHealthCheckUrl: () => string;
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
/**
 * @summary Sign in with email and password
 */
export declare const getLoginUrl: () => string;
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
/**
 * @summary Sign out current user
 */
export declare const getLogoutUrl: () => string;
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
/**
 * @summary Get current authenticated user
 */
export declare const getGetCurrentUserUrl: () => string;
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
/**
 * @summary List all businesses (superadmin only)
 */
export declare const getListBusinessesUrl: () => string;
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
/**
 * @summary Create a business and its first business admin (superadmin only)
 */
export declare const getCreateBusinessUrl: () => string;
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
/**
 * @summary Get a business with its users (superadmin only)
 */
export declare const getGetBusinessUrl: (id: number) => string;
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
/**
 * @summary Set the modules a business is entitled to (superadmin only)
 */
export declare const getSetBusinessModulesUrl: (id: number) => string;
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
/**
 * @summary List AI provider credentials for a business (superadmin only)
 */
export declare const getListBusinessAiCredentialsUrl: (id: number) => string;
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
/**
 * @summary Create or replace an AI provider credential for a business (superadmin only)
 */
export declare const getUpsertBusinessAiCredentialUrl: (id: number) => string;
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
/**
 * @summary Delete an AI provider credential for a business (superadmin only)
 */
export declare const getDeleteBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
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
/**
 * @summary Toggle isActive / isDefault for an AI provider credential (superadmin only)
 */
export declare const getUpdateBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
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
/**
 * @summary Send a tiny test prompt to verify an AI provider credential works (superadmin only)
 */
export declare const getTestBusinessAiCredentialUrl: (id: number, provider: AiProvider) => string;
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
/**
 * @summary Get the platform-wide Cloudflare R2 storage config (superadmin only)
 */
export declare const getGetPlatformR2ConfigUrl: () => string;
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
/**
 * @summary Create or replace the platform-wide Cloudflare R2 config (superadmin only)
 */
export declare const getUpsertPlatformR2ConfigUrl: () => string;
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
/**
 * @summary Delete the platform-wide Cloudflare R2 config (superadmin only)
 */
export declare const getDeletePlatformR2ConfigUrl: () => string;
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
/**
 * @summary Test the platform R2 connection by uploading and deleting a test object (superadmin only)
 */
export declare const getTestPlatformR2ConfigUrl: () => string;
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
/**
 * @summary List all platform PostgreSQL backups (superadmin only)
 */
export declare const getListPlatformDbBackupsUrl: () => string;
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
/**
 * @summary Trigger a new platform PostgreSQL backup (superadmin only)
 */
export declare const getCreatePlatformDbBackupUrl: () => string;
export declare const createPlatformDbBackup: (createPlatformDbBackupInput?: CreatePlatformDbBackupInput, options?: RequestInit) => Promise<PlatformDbBackup>;
export declare const getCreatePlatformDbBackupMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
        data: BodyType<CreatePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
    data: BodyType<CreatePlatformDbBackupInput>;
}, TContext>;
export type CreatePlatformDbBackupMutationResult = NonNullable<Awaited<ReturnType<typeof createPlatformDbBackup>>>;
export type CreatePlatformDbBackupMutationBody = BodyType<CreatePlatformDbBackupInput>;
export type CreatePlatformDbBackupMutationError = ErrorType<unknown>;
/**
 * @summary Trigger a new platform PostgreSQL backup (superadmin only)
 */
export declare const useCreatePlatformDbBackup: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
        data: BodyType<CreatePlatformDbBackupInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createPlatformDbBackup>>, TError, {
    data: BodyType<CreatePlatformDbBackupInput>;
}, TContext>;
/**
 * @summary Get a single platform DB backup record (superadmin only)
 */
export declare const getGetPlatformDbBackupUrl: (id: number) => string;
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
/**
 * @summary Delete a platform DB backup (removes R2 object and DB record, superadmin only)
 */
export declare const getDeletePlatformDbBackupUrl: (id: number) => string;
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
/**
 * @summary Restore a platform DB backup (DESTRUCTIVE — overwrites current DB; superadmin only)
 */
export declare const getRestorePlatformDbBackupUrl: (id: number) => string;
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
/**
 * @summary List users in the current business (business admin only)
 */
export declare const getListBusinessUsersUrl: () => string;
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
/**
 * @summary Create a new user in the current business (business admin only)
 */
export declare const getCreateBusinessUserUrl: () => string;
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
/**
 * @summary Update a user (role, modules, active flag, password) (business admin only)
 */
export declare const getUpdateBusinessUserUrl: (id: number) => string;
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
/**
 * @summary List all tools available to AI agents (read-only catalog)
 */
export declare const getListAgentToolsUrl: () => string;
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
/**
 * @summary List pre-built AI agent templates (business admin only)
 */
export declare const getListAgentTemplatesUrl: () => string;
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
/**
 * @summary Run one turn of an AI-assisted agent drafting conversation
 */
export declare const getAgentAiDraftTurnUrl: () => string;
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
/**
 * @summary List AI agents in the current business
 */
export declare const getListAgentsUrl: () => string;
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
/**
 * @summary Create a new AI agent (business admin only)
 */
export declare const getCreateAgentUrl: () => string;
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
/**
 * @summary Get a single agent by id
 */
export declare const getGetAgentUrl: (id: number) => string;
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
/**
 * @summary Update an agent (business admin only)
 */
export declare const getUpdateAgentUrl: (id: number) => string;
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
/**
 * @summary Delete an agent (business admin only). System agents cannot be deleted.
 */
export declare const getDeleteAgentUrl: (id: number) => string;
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
/**
 * @summary List all platform modules (Recruitment, HR & Admin, Learning & Development, Finance & Admin active; IT coming soon)
 */
export declare const getListModulesUrl: () => string;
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
/**
 * @summary List all jobs
 */
export declare const getListJobsUrl: (params?: ListJobsParams) => string;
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
/**
 * @summary Create a new job
 */
export declare const getCreateJobUrl: () => string;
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
/**
 * @summary AI-generated job description from a brief
 */
export declare const getGenerateJobDescriptionUrl: () => string;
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
/**
 * @summary Get a job by id
 */
export declare const getGetJobUrl: (id: number) => string;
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
/**
 * @summary Update a job
 */
export declare const getUpdateJobUrl: (id: number) => string;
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
/**
 * @summary Delete a job
 */
export declare const getDeleteJobUrl: (id: number) => string;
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
/**
 * @summary Publish a job to selected job boards (mock distribution)
 */
export declare const getPublishJobUrl: (id: number) => string;
export declare const publishJob: (id: number, publishJobInput?: PublishJobInput, options?: RequestInit) => Promise<PublishJobResult>;
export declare const getPublishJobMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
        id: number;
        data: BodyType<PublishJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
    id: number;
    data: BodyType<PublishJobInput>;
}, TContext>;
export type PublishJobMutationResult = NonNullable<Awaited<ReturnType<typeof publishJob>>>;
export type PublishJobMutationBody = BodyType<PublishJobInput>;
export type PublishJobMutationError = ErrorType<unknown>;
/**
 * @summary Publish a job to selected job boards (mock distribution)
 */
export declare const usePublishJob: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof publishJob>>, TError, {
        id: number;
        data: BodyType<PublishJobInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof publishJob>>, TError, {
    id: number;
    data: BodyType<PublishJobInput>;
}, TContext>;
/**
 * @summary Close a job
 */
export declare const getCloseJobUrl: (id: number) => string;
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
/**
 * @summary Reopen a closed job (sets status back to draft)
 */
export declare const getReopenJobUrl: (id: number) => string;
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
/**
 * @summary List distribution status for a job (LinkedIn, Indeed, Naukri, Career Page)
 */
export declare const getGetJobDistributionsUrl: (id: number) => string;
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
/**
 * @summary List candidates who applied to a job, with match scores
 */
export declare const getListJobCandidatesUrl: (id: number) => string;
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
export declare const getBulkImportCandidatesUrl: () => string;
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
/**
 * Embeds the natural-language query and ranks candidates by cosine similarity against per-section resume embeddings. Strictly tenant-scoped.
 * @summary Smart semantic search across the business's candidates
 */
export declare const getSearchCandidatesUrl: () => string;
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
/**
 * @summary Live backfill progress (superadmin only)
 */
export declare const getGetCandidateEmbeddingsBackfillStatusUrl: () => string;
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
/**
 * @summary Start a batched, retrying, resumable embedding backfill (superadmin only). Returns immediately; poll GET for live progress.
 */
export declare const getBackfillCandidateEmbeddingsUrl: () => string;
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
/**
 * @summary List all candidates
 */
export declare const getListCandidatesUrl: (params?: ListCandidatesParams) => string;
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
/**
 * @summary Create a candidate (career page intake or manual)
 */
export declare const getCreateCandidateUrl: () => string;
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
/**
 * @summary Get a candidate with parsed resume data
 */
export declare const getGetCandidateUrl: (id: number) => string;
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
/**
 * @summary Update a candidate
 */
export declare const getUpdateCandidateUrl: (id: number) => string;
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
/**
 * @summary Delete a candidate
 */
export declare const getDeleteCandidateUrl: (id: number) => string;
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
/**
 * @summary List applications (for pipeline view)
 */
export declare const getListApplicationsUrl: (params?: ListApplicationsParams) => string;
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
/**
 * @summary Create an application (link candidate to job)
 */
export declare const getCreateApplicationUrl: () => string;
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
/**
 * @summary Move an application to a different pipeline stage
 */
export declare const getUpdateApplicationStageUrl: (id: number) => string;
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
/**
 * Returns a signed URL for the resume. The `mode` query parameter controls
the Content-Disposition header on the URL: `view` (default) serves the
file inline (suitable for an in-browser PDF viewer), `download` forces a
download with the original filename.

 * @summary Get a short-lived signed URL for a candidate's primary resume
 */
export declare const getGetCandidateResumeUrl: (id: number, params?: GetCandidateResumeParams) => string;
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
/**
 * Streams the resume bytes through the API server (same-origin). This avoids
cross-origin iframe restrictions in browsers like Chrome that block embedded
PDFs hosted on a different origin (such as Cloudflare R2). Use this endpoint
as the `src` of an iframe or as a download link. The `mode` query parameter
controls Content-Disposition: `view` (default) serves inline, `download`
forces a download with the original filename.

 * @summary Stream a candidate's primary resume file directly through the API
 */
export declare const getStreamCandidateResumeFileUrl: (id: number, params?: StreamCandidateResumeFileParams) => string;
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
/**
 * @summary List notes on a candidate
 */
export declare const getListCandidateNotesUrl: (id: number) => string;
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
/**
 * @summary Add a note to a candidate
 */
export declare const getCreateCandidateNoteUrl: (id: number) => string;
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
/**
 * @summary List call recordings for a candidate
 */
export declare const getListCandidateCallsUrl: (id: number) => string;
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
/**
 * @summary Upload a call recording (with mock AI summary)
 */
export declare const getCreateCandidateCallUrl: (id: number) => string;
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
/**
 * @summary Aggregated dashboard counters and pipeline breakdown
 */
export declare const getGetDashboardSummaryUrl: () => string;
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
/**
 * @summary Recent platform activity feed
 */
export declare const getGetRecentActivityUrl: () => string;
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
/**
 * @summary List the current user's integrations and any business-shared ones, plus per-provider configuration status.
 */
export declare const getListIntegrationsUrl: () => string;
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
/**
 * @summary Build the Microsoft 365 OAuth consent URL for the current user.
 */
export declare const getGetMicrosoft365AuthorizeUrlUrl: (params?: GetMicrosoft365AuthorizeUrlParams) => string;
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
/**
 * @summary Microsoft OAuth redirect target. Exchanges code for tokens and 302-redirects back to the Integrations page.
 */
export declare const getMicrosoft365OAuthCallbackUrl: (params?: Microsoft365OAuthCallbackParams) => string;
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
/**
 * @summary Get the per-business Microsoft 365 OAuth app configuration (admin only).
 */
export declare const getGetMicrosoft365OauthConfigUrl: () => string;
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
/**
 * @summary Create or replace the per-business Microsoft 365 OAuth app configuration (admin only).
 */
export declare const getUpsertMicrosoft365OauthConfigUrl: () => string;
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
/**
 * @summary Revert this business to the platform default Microsoft 365 OAuth app (admin only).
 */
export declare const getDeleteMicrosoft365OauthConfigUrl: () => string;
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
/**
 * @summary Validate a Microsoft 365 OAuth app by requesting a token from Microsoft. Tests the saved override if the body is empty (admin only).
 */
export declare const getTestMicrosoft365OauthConfigUrl: () => string;
export declare const testMicrosoft365OauthConfig: (upsertMicrosoft365OauthConfigInput?: UpsertMicrosoft365OauthConfigInput, options?: RequestInit) => Promise<Microsoft365OauthConfigTestResult>;
export declare const getTestMicrosoft365OauthConfigMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
        data: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
    data: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
export type TestMicrosoft365OauthConfigMutationResult = NonNullable<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>>;
export type TestMicrosoft365OauthConfigMutationBody = BodyType<UpsertMicrosoft365OauthConfigInput>;
export type TestMicrosoft365OauthConfigMutationError = ErrorType<unknown>;
/**
 * @summary Validate a Microsoft 365 OAuth app by requesting a token from Microsoft. Tests the saved override if the body is empty (admin only).
 */
export declare const useTestMicrosoft365OauthConfig: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
        data: BodyType<UpsertMicrosoft365OauthConfigInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof testMicrosoft365OauthConfig>>, TError, {
    data: BodyType<UpsertMicrosoft365OauthConfigInput>;
}, TContext>;
/**
 * @summary Disconnect an integration. Owners can disconnect their own; business admins can disconnect any shared row in their business.
 */
export declare const getDeleteIntegrationUrl: (id: number) => string;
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
/**
 * @summary Promote a connected user integration into the business's shared service account (admin only).
 */
export declare const getPromoteIntegrationToSharedUrl: (id: number) => string;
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
/**
 * @summary List message templates for the current business.
 */
export declare const getListMessageTemplatesUrl: () => string;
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
/**
 * @summary Create a message template (admin only).
 */
export declare const getCreateMessageTemplateUrl: () => string;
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
/**
 * @summary Update a template (admin only).
 */
export declare const getUpdateMessageTemplateUrl: (id: number) => string;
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
/**
 * @summary Delete a template (admin only).
 */
export declare const getDeleteMessageTemplateUrl: (id: number) => string;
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
/**
 * @summary List agent workflows for the current business.
 */
export declare const getListWorkflowsUrl: () => string;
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
/**
 * @summary Create a workflow with steps (admin only).
 */
export declare const getCreateWorkflowUrl: () => string;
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
/**
 * @summary Get a single workflow with its steps.
 */
export declare const getGetWorkflowUrl: (id: number) => string;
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
/**
 * @summary Update workflow metadata and (optionally) replace its steps (admin only).
 */
export declare const getUpdateWorkflowUrl: (id: number) => string;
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
/**
 * @summary Delete a workflow (admin only).
 */
export declare const getDeleteWorkflowUrl: (id: number) => string;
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
/**
 * @summary Trigger a manual run of a workflow.
 */
export declare const getRunWorkflowUrl: (id: number) => string;
export declare const runWorkflow: (id: number, runWorkflowInput?: RunWorkflowInput, options?: RequestInit) => Promise<WorkflowRunResponse>;
export declare const getRunWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
        id: number;
        data: BodyType<RunWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
    id: number;
    data: BodyType<RunWorkflowInput>;
}, TContext>;
export type RunWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof runWorkflow>>>;
export type RunWorkflowMutationBody = BodyType<RunWorkflowInput>;
export type RunWorkflowMutationError = ErrorType<unknown>;
/**
 * @summary Trigger a manual run of a workflow.
 */
export declare const useRunWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runWorkflow>>, TError, {
        id: number;
        data: BodyType<RunWorkflowInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof runWorkflow>>, TError, {
    id: number;
    data: BodyType<RunWorkflowInput>;
}, TContext>;
/**
 * @summary List execution history for a workflow.
 */
export declare const getListWorkflowRunsUrl: (id: number) => string;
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
/**
 * @summary Get a single workflow run.
 */
export declare const getGetWorkflowRunUrl: (id: number, runId: number) => string;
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
/**
 * @summary Approve a paused step and resume the run (admin only).
 */
export declare const getApproveWorkflowRunUrl: (id: number, runId: number) => string;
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
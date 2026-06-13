CREATE TABLE "business_modules" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" serial NOT NULL,
	"module_key" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "businesses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "business_departments" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'layout-grid' NOT NULL,
	"accent" text DEFAULT 'primary' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_departments_business_id_key_unique" UNIQUE("business_id","key")
);
--> statement-breakpoint
CREATE TABLE "business_ai_credentials" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"provider" text NOT NULL,
	"encrypted_api_key" text NOT NULL,
	"key_last_four" text NOT NULL,
	"model" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_modules" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"module_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"client_company_id" integer,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"title" text NOT NULL,
	"department" text NOT NULL,
	"location" text NOT NULL,
	"employment_type" text NOT NULL,
	"experience_min" integer DEFAULT 0 NOT NULL,
	"experience_max" integer DEFAULT 0 NOT NULL,
	"salary_min" integer,
	"salary_max" integer,
	"description" text NOT NULL,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"industry" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"shareable_link" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "industries" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distributions" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_id" integer NOT NULL,
	"platform" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"external_url" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidates" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"user_id" integer,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"current_title" text,
	"current_company" text,
	"location" text,
	"industry" text,
	"source" text DEFAULT 'career_page' NOT NULL,
	"avatar_url" text,
	"resume_file_name" text,
	"resume_text" text,
	"parsed_resume" jsonb,
	"years_of_experience" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidate_embeddings" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"section" text NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"embedding_model" text NOT NULL,
	"embedding_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "embedding_retry_queue" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "embedding_backfill_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"model" text DEFAULT 'unknown' NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"processed" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"running" boolean DEFAULT false NOT NULL,
	"last_error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"job_id" integer NOT NULL,
	"stage" text DEFAULT 'applied' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"author" text DEFAULT 'Recruiter' NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"title" text NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"recording_url" text,
	"transcript" text,
	"summary" text DEFAULT '' NOT NULL,
	"sentiment" text DEFAULT 'neutral' NOT NULL,
	"key_points" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"type" text NOT NULL,
	"actor" text DEFAULT 'System' NOT NULL,
	"message" text NOT NULL,
	"related_job_id" integer,
	"related_candidate_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_r2_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"account_id" text NOT NULL,
	"encrypted_access_key_id" text NOT NULL,
	"access_key_id_last_four" text NOT NULL,
	"encrypted_secret_access_key" text NOT NULL,
	"secret_last_four" text NOT NULL,
	"bucket_name" text NOT NULL,
	"region" text DEFAULT 'auto' NOT NULL,
	"key_rotated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_r2_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"singleton" boolean DEFAULT true NOT NULL,
	"account_id" text NOT NULL,
	"encrypted_access_key_id" text NOT NULL,
	"access_key_id_last_four" text NOT NULL,
	"encrypted_secret_access_key" text NOT NULL,
	"secret_last_four" text NOT NULL,
	"bucket_name" text NOT NULL,
	"region" text DEFAULT 'auto' NOT NULL,
	"key_rotated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_r2_configs_singleton_true" CHECK ("platform_r2_configs"."singleton" = true)
);
--> statement-breakpoint
CREATE TABLE "candidate_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"object_key" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_provider" text DEFAULT 'r2' NOT NULL,
	"upload_status" text DEFAULT 'pending' NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_pool_matches" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"job_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"match_score" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'matched' NOT NULL,
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"llm_score" integer,
	"llm_reasoning" text,
	"llm_breakdown" jsonb
);
--> statement-breakpoint
CREATE TABLE "platform_db_backups" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"status" text NOT NULL,
	"r2_object_key" text,
	"size_bytes" bigint,
	"pg_version" text,
	"duration_ms" integer,
	"error_message" text,
	"triggered_by_user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"thread_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"role" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"tool_calls_json" jsonb,
	"tool_results_json" jsonb,
	"ui_blocks_json" jsonb,
	"steps_json" jsonb,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_threads" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"agent_id" integer,
	"title" text DEFAULT 'New conversation' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_tool_calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"thread_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"tool_name" text NOT NULL,
	"args_json" jsonb,
	"result_json" jsonb,
	"error_message" text,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidate_shortlist_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"shortlist_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidate_shortlists" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"created_by_user_id" integer NOT NULL,
	"name" text NOT NULL,
	"created_from_thread_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_agents" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"department" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"system_prompt_template" text NOT NULL,
	"enabled_tools" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"llm_provider" text DEFAULT 'openai' NOT NULL,
	"llm_model" text DEFAULT 'gpt-4o-mini' NOT NULL,
	"max_steps" integer DEFAULT 6 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"template_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_tool_definitions" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"required_integration" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_integrations" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"provider" text NOT NULL,
	"scope" text DEFAULT 'user' NOT NULL,
	"account_email" text,
	"account_name" text,
	"encrypted_access_token" text NOT NULL,
	"encrypted_refresh_token" text,
	"token_expires_at" timestamp with time zone,
	"scopes" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "message_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"channel" text NOT NULL,
	"subject_template" text DEFAULT '' NOT NULL,
	"body_template" text NOT NULL,
	"variables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_workflows" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"trigger_type" text DEFAULT 'manual' NOT NULL,
	"trigger_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_edges" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" integer NOT NULL,
	"from_step_id" integer,
	"to_step_id" integer NOT NULL,
	"condition_json" jsonb,
	"priority" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"triggered_by_user_id" integer,
	"trigger_input" text DEFAULT '' NOT NULL,
	"thread_id" integer,
	"status" text DEFAULT 'running' NOT NULL,
	"current_step_index" integer DEFAULT 0 NOT NULL,
	"steps_log" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "workflow_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"workflow_id" integer NOT NULL,
	"step_order" integer NOT NULL,
	"agent_id" integer NOT NULL,
	"approval_required" boolean DEFAULT false NOT NULL,
	"condition_json" jsonb,
	"instruction" text DEFAULT '' NOT NULL,
	"position_x" integer DEFAULT 0 NOT NULL,
	"position_y" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_microsoft_oauth_configs" (
	"business_id" integer PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"encrypted_client_secret" text NOT NULL,
	"client_id_last_four" text NOT NULL,
	"tenant_id" text DEFAULT 'common' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"department" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"system_prompt_template" text NOT NULL,
	"enabled_tools" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"llm_provider" text DEFAULT 'openai' NOT NULL,
	"llm_model" text DEFAULT 'gpt-4o-mini' NOT NULL,
	"max_steps" integer DEFAULT 6 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_templates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "agent_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" integer NOT NULL,
	"thread_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"tool_name" text NOT NULL,
	"object_key" text NOT NULL,
	"filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_contact_identities" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_contact_period_summaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"owner_user_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"window" text NOT NULL,
	"data" jsonb NOT NULL,
	"interaction_count" integer DEFAULT 0 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_contact_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"owner_user_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"data" jsonb NOT NULL,
	"interaction_count" integer DEFAULT 0 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"company_domain" text,
	"designation" text,
	"birthday" date,
	"directory_enriched_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_interaction_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_interactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"owner_user_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	"channel" text NOT NULL,
	"direction" text NOT NULL,
	"external_id" text NOT NULL,
	"subject" text,
	"snippet" text DEFAULT '' NOT NULL,
	"web_link" text,
	"chat_id" text,
	"sent_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_profiled_contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"owner_user_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_sync_cursors" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_integration_id" integer NOT NULL,
	"channel" text NOT NULL,
	"cursor" text,
	"last_synced_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_triage_summaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_user_id" integer NOT NULL,
	"business_id" integer NOT NULL,
	"data" jsonb NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_scraping_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"encrypted_scrapingbee_key" text NOT NULL,
	"key_last_four" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"assessment_id" integer NOT NULL,
	"application_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"quiz_questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quiz_answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quiz_score" integer,
	"video_responses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_summary" text DEFAULT '' NOT NULL,
	"qualified" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"job_id" integer,
	"industry" text,
	"quiz_enabled" boolean DEFAULT true NOT NULL,
	"quiz_question_count" integer DEFAULT 5 NOT NULL,
	"video_enabled" boolean DEFAULT false NOT NULL,
	"video_questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pass_score" integer DEFAULT 60 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketplace_config" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"min_quiz_score" integer DEFAULT 70 NOT NULL,
	"require_assessment_pass" boolean DEFAULT true NOT NULL,
	"min_stage" text DEFAULT 'selected' NOT NULL,
	"require_stage" boolean DEFAULT false NOT NULL,
	"auto_list" boolean DEFAULT true NOT NULL,
	"default_engagement_model" text DEFAULT 'full_time' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketplace_listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"qualified" boolean DEFAULT false NOT NULL,
	"override" text,
	"listed" boolean DEFAULT false NOT NULL,
	"qualification_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"qualified_at" timestamp with time zone,
	"availability" text DEFAULT 'available' NOT NULL,
	"available_from" timestamp with time zone,
	"role_title" text DEFAULT '' NOT NULL,
	"seniority" text DEFAULT '' NOT NULL,
	"years_experience" integer DEFAULT 0 NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"industry" text DEFAULT '' NOT NULL,
	"english_proficiency" text DEFAULT '' NOT NULL,
	"time_zone" text DEFAULT '' NOT NULL,
	"working_hours_overlap" text DEFAULT '' NOT NULL,
	"engagement_model" text DEFAULT '' NOT NULL,
	"headline" text DEFAULT '' NOT NULL,
	"ai_summary" text DEFAULT '' NOT NULL,
	"rate_placeholder" text DEFAULT '' NOT NULL,
	"internal_notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_companies" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" text NOT NULL,
	"subscription_tier" text DEFAULT 'free' NOT NULL,
	"subscription_source" text DEFAULT 'manual' NOT NULL,
	"subscribed_at" timestamp with time zone,
	"subscription_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_shortlist_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"client_company_id" integer NOT NULL,
	"listing_id" integer NOT NULL,
	"created_by_user_id" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interview_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"client_company_id" integer NOT NULL,
	"listing_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"requested_by_user_id" integer NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"proposed_times" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scheduled_at" timestamp with time zone,
	"meeting_link" text,
	"meeting_provider" text,
	"staff_notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_ai_credentials" ADD CONSTRAINT "business_ai_credentials_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "embedding_retry_queue" ADD CONSTRAINT "embedding_retry_queue_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "embedding_retry_queue" ADD CONSTRAINT "embedding_retry_queue_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_r2_configs" ADD CONSTRAINT "business_r2_configs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_files" ADD CONSTRAINT "candidate_files_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_files" ADD CONSTRAINT "candidate_files_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_agents" ADD CONSTRAINT "business_agents_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_integrations" ADD CONSTRAINT "user_integrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_integrations" ADD CONSTRAINT "user_integrations_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_workflows" ADD CONSTRAINT "agent_workflows_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_edges" ADD CONSTRAINT "workflow_edges_workflow_id_agent_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."agent_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_edges" ADD CONSTRAINT "workflow_edges_from_step_id_workflow_steps_id_fk" FOREIGN KEY ("from_step_id") REFERENCES "public"."workflow_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_edges" ADD CONSTRAINT "workflow_edges_to_step_id_workflow_steps_id_fk" FOREIGN KEY ("to_step_id") REFERENCES "public"."workflow_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_workflow_id_agent_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."agent_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_workflow_id_agent_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."agent_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_agent_id_business_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."business_agents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_microsoft_oauth_configs" ADD CONSTRAINT "business_microsoft_oauth_configs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_scraping_configs" ADD CONSTRAINT "business_scraping_configs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_config" ADD CONSTRAINT "marketplace_config_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_companies" ADD CONSTRAINT "client_companies_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_shortlist_items" ADD CONSTRAINT "client_shortlist_items_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_shortlist_items" ADD CONSTRAINT "client_shortlist_items_client_company_id_client_companies_id_fk" FOREIGN KEY ("client_company_id") REFERENCES "public"."client_companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_shortlist_items" ADD CONSTRAINT "client_shortlist_items_listing_id_marketplace_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."marketplace_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_requests" ADD CONSTRAINT "interview_requests_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_requests" ADD CONSTRAINT "interview_requests_client_company_id_client_companies_id_fk" FOREIGN KEY ("client_company_id") REFERENCES "public"."client_companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_requests" ADD CONSTRAINT "interview_requests_listing_id_marketplace_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."marketplace_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interview_requests" ADD CONSTRAINT "interview_requests_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_ai_credentials_biz_provider_idx" ON "business_ai_credentials" USING btree ("business_id","provider");--> statement-breakpoint
CREATE UNIQUE INDEX "business_ai_credentials_single_default_idx" ON "business_ai_credentials" USING btree ("business_id") WHERE "business_ai_credentials"."is_default" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "industries_business_slug_unique" ON "industries" USING btree ("business_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "distributions_job_platform_unique" ON "distributions" USING btree ("job_id","platform");--> statement-breakpoint
CREATE INDEX "candidate_embeddings_tenant_idx" ON "candidate_embeddings" USING btree ("business_id","candidate_id","section");--> statement-breakpoint
CREATE UNIQUE INDEX "candidate_embeddings_unique_section_model" ON "candidate_embeddings" USING btree ("business_id","candidate_id","section","embedding_model");--> statement-breakpoint
CREATE INDEX "candidate_embeddings_hnsw_idx" ON "candidate_embeddings" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "embedding_retry_queue_candidate_uniq" ON "embedding_retry_queue" USING btree ("business_id","candidate_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_r2_configs_business_id_idx" ON "business_r2_configs" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_r2_configs_singleton_idx" ON "platform_r2_configs" USING btree ("singleton");--> statement-breakpoint
CREATE UNIQUE INDEX "job_pool_matches_unique" ON "job_pool_matches" USING btree ("job_id","candidate_id");--> statement-breakpoint
CREATE INDEX "platform_db_backups_status_idx" ON "platform_db_backups" USING btree ("status");--> statement-breakpoint
CREATE INDEX "platform_db_backups_created_idx" ON "platform_db_backups" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "business_agents_biz_name_idx" ON "business_agents" USING btree ("business_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_tool_definitions_key_idx" ON "agent_tool_definitions" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "user_integrations_user_provider_scope_idx" ON "user_integrations" USING btree ("user_id","provider","scope");--> statement-breakpoint
CREATE UNIQUE INDEX "user_integrations_business_provider_shared_idx" ON "user_integrations" USING btree ("business_id","provider") WHERE "user_integrations"."scope" = 'shared';--> statement-breakpoint
CREATE UNIQUE INDEX "message_templates_biz_name_idx" ON "message_templates" USING btree ("business_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_workflows_biz_name_idx" ON "agent_workflows" USING btree ("business_id","name");--> statement-breakpoint
CREATE INDEX "agent_artifacts_business_created_idx" ON "agent_artifacts" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_artifacts_thread_idx" ON "agent_artifacts" USING btree ("thread_id");--> statement-breakpoint
CREATE INDEX "agent_artifacts_expires_at_idx" ON "agent_artifacts" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_contact_identities_unique_idx" ON "communication_contact_identities" USING btree ("business_id","kind","value");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_contact_period_summaries_owner_contact_window_idx" ON "communication_contact_period_summaries" USING btree ("owner_user_id","contact_id","window");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_contact_profiles_contact_owner_idx" ON "communication_contact_profiles" USING btree ("contact_id","owner_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_contacts_business_email_idx" ON "communication_contacts" USING btree ("business_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_interactions_unique_idx" ON "communication_interactions" USING btree ("business_id","channel","external_id");--> statement-breakpoint
CREATE INDEX "communication_interactions_contact_idx" ON "communication_interactions" USING btree ("contact_id","sent_at");--> statement-breakpoint
CREATE INDEX "communication_interactions_owner_idx" ON "communication_interactions" USING btree ("owner_user_id","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_profiled_contacts_owner_contact_idx" ON "communication_profiled_contacts" USING btree ("owner_user_id","contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_sync_cursors_unique_idx" ON "communication_sync_cursors" USING btree ("user_integration_id","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "communication_triage_summaries_owner_idx" ON "communication_triage_summaries" USING btree ("owner_user_id","business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "business_scraping_configs_biz_idx" ON "business_scraping_configs" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_attempts_application_unique" ON "assessment_attempts" USING btree ("application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_config_business_unique" ON "marketplace_config" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_listings_candidate_unique" ON "marketplace_listings" USING btree ("candidate_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_shortlist_company_listing_unique" ON "client_shortlist_items" USING btree ("client_company_id","listing_id");
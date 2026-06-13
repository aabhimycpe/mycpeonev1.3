# MyCPE One

MyCPE One is a modular enterprise SaaS platform providing recruitment, HR, and IT solutions to businesses.

## Run & Operate

- `pnpm run typecheck` — Type-check all packages
- `pnpm run build` — Type-check and build all packages
- `pnpm --filter @workspace/api-spec run codegen` — Regenerate API hooks and Zod schemas
- `pnpm --filter @workspace/db run push` — Push DB schema changes (development only)
- `pnpm --filter @workspace/api-server run dev` — Run API server locally

**Required Environment Variables:**
- `AI_KEYS_SECRET`: Used for AES-256-GCM encryption of AI API keys, R2 credentials, and Microsoft 365 OAuth tokens.

**Optional Environment Variables (Microsoft 365 OAuth — platform default):**
- `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`: Azure AD app registration used as the platform-wide default. Without these AND without a per-business override, the Integrations page reports "Not configured" and Microsoft 365 tools fail with a friendly error.
- `MICROSOFT_TENANT_ID` (default `common`), `MICROSOFT_REDIRECT_URI` (default `http://localhost:5000/api/integrations/microsoft365/callback`).
- Each business admin may override the platform default with their own Azure App on `/agents/integrations` (stored AES-256-GCM encrypted in `business_microsoft_oauth_configs`). Per-business overrides take precedence over env vars on a per-request basis.

## Stack

- **Monorepo**: pnpm workspaces
- **Runtime**: Node.js 24
- **Language**: TypeScript 5.9
- **API**: Express 5
- **Database**: PostgreSQL
- **ORM**: Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API Codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild

## Where things live

- `artifacts/mycpe-one`: React + Vite frontend
- `artifacts/api-server`: Express 5 API implementation
- `artifacts/crawler-service`: Python FastAPI + Crawl4AI microservice (port 8000) that renders pages with headless Chromium and returns visible page text for the agent crawl tools (`crawl_job_postings`, `crawl_extract`). Configured via `CRAWLER_SERVICE_URL` (default `http://127.0.0.1:8000`).
- `lib/api-spec`: OpenAPI specification (source of truth: `openapi.yaml`)
- `lib/api-client-react`: Orval-generated React Query hooks
- `lib/api-zod`: Orval-generated Zod request/response schemas
- `lib/db`: Drizzle ORM schemas (e.g., `lib/db/src/schema/candidateEmbeddings.ts`, `lib/db/src/schema/businessAiCredentials.ts`, `lib/db/src/schema/platformR2Configs.ts`)
- `artifacts/api-server/src/lib/embeddings.ts`: Embedding generation logic
- `artifacts/api-server/src/lib/realtimeVoiceService.ts`: Voice mode server implementation
- `artifacts/api-server/src/lib/aiClient.ts`: AI provider client
- `artifacts/api-server/src/lib/r2Storage.ts`: R2 storage helper
- `artifacts/mycpe-one/src/components/use-voice-session.ts`: Frontend voice session hook

## Architecture decisions

- **Multi-tier Identity Model**: Superadmin (no `business_id`), Business Admin (manages users/modules for their business), and Member (scoped access).
- **AI/Embedding Fallback**: When live AI/embedding services are unavailable or unconfigured, the system gracefully falls back to local models or deterministic mocks to maintain functionality.
- **Asynchronous Embedding Generation**: Candidate embeddings are generated non-blockingly after creation/update, with a retry mechanism for robustness.
- **Voice Mode Resilience**: The server maintains OpenAI WS connections for a 30s grace period if the client disconnects, allowing for resumable voice sessions. `voiceSessionId` is persisted in `sessionStorage`; the client auto-reconnects with exponential backoff (1→16s, max 5 attempts) unless the server explicitly closed the session or returned an auth/config code (1008/1011/4012).
- **Voice Audio Transport**: Browser ↔ api-server uses **binary PCM16** WebSocket frames in both directions (4096-sample ScriptProcessorNode → 24kHz PCM16 → `ArrayBuffer`; assistant audio is decoded from OpenAI base64 and forwarded as binary). Only control messages (`ready`, `interrupt`, `step`, `ui_block`, `assistant_delta`, `closed`, …) use JSON. The api-server's HTTP `upgrade` handler explicitly destroys any non-`/ws/voice` upgrade.
- **Voice Readiness API**: `GET /api/me/voice-readiness` returns `{ready:true}` or `{ready:false, reason, message, provider?}` with typed reasons `not_authenticated | no_business | module_disabled | no_key | wrong_provider`. The dashboard composer disables the mic and surfaces `message` in the tooltip; `Escape` stops an active voice session.
- **Encrypted Sensitive Data**: AI API keys and R2 credentials are AES-256-GCM encrypted using an environment variable for security.

## Product

- **Recruitment Module**: Dashboard, Jobs CRUD (with AI JD generation, multi-board publishing), Candidates CRUD (with AI resume parsing, semantic search), Drag-and-drop pipeline, Per-candidate notes/calls with AI summaries, Resource Pool Scanner.
- **Agent Web Extraction**: Two agent tools crawl a site (following links across pages). `crawl_job_postings` extracts job listings with a "save as draft jobs" flow. `crawl_extract` is fully agent-driven: the agent decides WHAT to pull by supplying a `fields` list at call time (derived from its Behaviour/output definition for stable workflow-chainable output, or from the user request) — there are no fixed extraction presets and no separate Tool Library. `buildCustomPreset` (`outputPresets.ts`) turns the supplied fields into an ad-hoc preset rendered with the generic schema-driven results table (CSV-exportable).
- **AI Agents → Integrations (Microsoft 365)**: Per-user OAuth connect to Microsoft Graph (Outlook + Teams). Tokens AES-256-GCM encrypted; auto-refresh on use. Business admins can promote a connected user to a shared "service account" used by broadcast tools. Business admins can also bring their own Azure App (per-business OAuth credentials) to override the platform default — managed at `/agents/integrations` with Test Connection + reconnect-required banner. Six new agent tools (`read_emails`, `send_email`, `search_emails_by_contact`, `read_teams_messages`, `send_teams_message`, `broadcast_teams_message`) declare `requiredIntegration: 'microsoft365'`; the agent form shows a green/amber status badge per tool based on live connection state. Reusable message templates (with `{{variable}}` placeholders) stored per business; admin CRUD at `/api/message-templates`.
- **Voice Mode (Hiring Copilot)**: Real-time, server-relayed AI assistant for recruitment tasks, with speech-to-text, text-to-speech, and tool integration.
- **Custom Departments**: Business Admins create generic custom departments (name + per-user access only — no department-specific AI/dashboards/pages) at `/departments`. Keys are slugified and cannot collide with built-in module keys. Custom departments are implicitly entitled to the business and appear as assignable modules alongside built-ins; members with only custom access land on a generic `/dept/:key` page. Deleting a department revokes it from all users. `allowedModules` = (business built-in entitlements ∪ custom dept keys) ∩ per-user grants.
- **Multi-tenancy & Access Control**: Business-scoped data and module-based access control for users.
- **Superadmin Console**: Management of businesses, module entitlements, AI API keys, and platform R2 configuration.
- **Mocks**: Intentional mock implementations for AI features and job board distributions to ensure immediate usability without third-party setup.

## User preferences

_Populate as you build_

## Gotchas

- **Express 5 types**: `@types/express-serve-static-core` must be installed in `artifacts/api-server`. Without it, route handlers cascade into TS2664 "Expected N type arguments" errors across many files even though the code is correct.
- **DB schema push needs a TTY**: `pnpm --filter @workspace/db run push` fails in the agent shell with "Interactive prompts require a TTY". Apply new tables/columns via `psql "$DATABASE_URL"` DDL instead (drizzle-kit is interactive).
- **R2 Configuration Migration**: The system includes an idempotent migration (`migratePlatformR2ConfigFromLegacy()`) to transition from `business_r2_configs` to `platform_r2_configs`.
- **pgvector**: The `pgvector` extension is enabled at API server startup (`ensureDatabaseExtensions()`) for self-healing in new environments.
- **Preview must point at port 5000 → external `:80` only**: The Vite frontend (port 5000, `host: 0.0.0.0`) is the single user-facing entry point and proxies `/api` + `/ws/voice` to `127.0.0.1:3000`. The Express api-server binds `127.0.0.1` (internal-only). If the preview goes blank, it drifted onto a non-frontend port (the API on 3000, or a duplicate server on 8080) — the address bar will show a `:3000`/`:8080` suffix and that port 404s on `/`. **Binding the API to localhost is necessary but NOT sufficient**: if a stray `[[ports]]` external mapping already exists, Replit's preview proxy still routes to it and the dead port stays selectable. `.replit` `[[ports]]` cannot be edited by the agent and there is no agent tool to remove a mapping — the user clears stray external ports (`:8080`, `:3000`, etc.) via the Networking panel `×`, keeping only `:80`. The duplicate workflows `artifacts/api-server: API Server`, `artifacts/mycpe-one: web`, `artifacts/mockup-sandbox: Component Preview Server` are artifact-managed, auto-start, and CANNOT be deleted (`removeWorkflow` → PROHIBITED_ACTION, though it does stop a running one as a side effect). `start.sh` ("Start application") already runs the API + frontend, so the duplicates are redundant noise.
- **Crawler rendering**: The crawler-service renders JS/SPA pages with headless Chromium (Playwright). Chromium needs its browser binary installed (`PLAYWRIGHT_BROWSERS_PATH`, set in `start.sh`) plus several NixOS system libraries. Extraction prefers the page's visible `innerText` (drops hidden mega-menu/link spam), falling back to cleaned markdown. SPAs use `wait_until="domcontentloaded"` (not `networkidle`, which races with client-side navigation) plus a render delay and a single retry. Sites behind a WAF/CDN (e.g. CloudFront) may rate-limit datacenter IPs and return a block page — surfaced to the caller as a friendly "site blocked the request" error. Validate crawler changes against a neutral JS site like `https://quotes.toscrape.com/js/` to avoid WAF noise.

## Pointers

- **pnpm-workspace skill**: For monorepo structure, TypeScript setup, and package details.
- **OpenAPI specification**: `lib/api-spec/openapi.yaml` for API contract details.
- **Drizzle ORM documentation**: For database schema definitions and migrations.
- **Orval documentation**: For API client and Zod schema generation.
- **Zod documentation**: For request/response validation.
- **Cloudflare R2 documentation**: For object storage details.
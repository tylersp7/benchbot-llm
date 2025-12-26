# FunnelLift AI Knowledge Notes

## Core References
- `README.md` — End-to-end setup for the Next.js full-stack application, plus deployment hints for Vercel.
- `ARCHITECTURE.md` — System blueprints covering multi-source data ingestion → AI insights → Dashboard/Reports.
- `PROJECT_STATE.md` — Current capability matrix, performance metrics, known issues, and future roadmap.
- `QUICK_REFERENCE.md`, `TROUBLESHOOTING.md` — Handy command lookups and fix-first checklists for common issues.

## FunnelLift AI Specs (FLA)
Key specification documents for the FunnelLift AI platform:
- `specs/FunnelLift_Simplified_Version_Spec_FLA.md` — Essentials tier for SMBs (simplified UI, plain language)
- `specs/FunnelLift_Pro_UI_Spec_FLA.md` — Pro tier for agencies (advanced analytics, multi-client)
- `specs/FunnelLift_Essentials_UI_Spec_FLA.md` — Essentials UI design specifications
- `specs/Onboarding_Flow_Spec_FLA.md` — Unified onboarding capturing business context
- `specs/Dashboard_Autogeneration_Spec_FLA.md` — Auto-generated dashboards based on inputs
- `specs/Data_Source_Normalization_Spec_FLA.md` — Unified data pipeline across sources
- `specs/FunnelLift_Forecasting_V2_Spec_FLA.md` — V2 forecasting with model selection and explainability
- `specs/Analyst_Notes_AI_Spec_FLA.md` — AI-powered analysis and recommendations
- `specs/Geographic_Map_Widget_Spec_FLA.md` — Geo maps with drill-down
- `specs/Public_Data_Integration_Spec_FLA.md` — BLS, Census, FRED integration
- `docs/Funnellift_Data_Sources_Spec_FLA.md` — Provider sync/token refresh, status API, dashboard wiring

## Operational Guides & Reports
- `AUTOMATION_WORKFLOW.md` + `CI_CD_SETUP_GUIDE.md` — GitHub Actions topology (quality gates, full test matrix, production health checks) and secrets/branch protections.
- `TESTING_GUIDE.md`, `TESTING.md`, `frontend/TESTING.md` — Comprehensive strategy documents detailing suite layout (`__tests__/`), coverage expectations (>95%), and command matrix for Jest-based tiers.
- `LOGGING.md`, `frontend/LOGGING.md`, `frontend/MONITORING.md` — JSON-structured logging conventions, diagnostics endpoints, and alert pipelines.
- `SECURITY_AUDIT_REPORT.md`, `SECURITY_AUDIT_REPORT_FULL.md`, `frontend/SECURITY_AUDIT_REPORT.md`, `frontend/SECURITY_FIXES.md` — Vulnerability findings, mitigation status, audit cadence.
- `PERFORMANCE_OPTIMIZATION_REPORT.md`, `frontend/PERFORMANCE_REPORT.md` — Benchmarks, bottlenecks, and size-budget tooling (size-limit, Lighthouse).
- Postgres rollout specs live in `BenchBot_Postgres_Spec.md` (core schema + ingest pipeline), `BenchBot_DB_Run_Spec.md` (merge + job orchestration), `BenchBot_DBTables_Spec.md` (auxiliary tables), and `BenchBot_ExternalDB_Spec.md` (industry data mirror).
- `DEPLOY_INSTRUCTIONS.md`, `DEPLOYMENT_SUMMARY.md`, `deploy.md` — Deployment playbooks (Vercel frontend, Fly.io backend) plus environment prerequisites.
- `DATABASE_INTEGRATION_ANALYSIS.md`, `MARKETING_STRATEGY_IMPLEMENTATION.md`, `HISTORY_ANALYSIS.md` — Strategic context, historical changes, and in-flight initiatives.

## Frontend Developer Resources
- `frontend/DEV_QUICKSTART.md`, `frontend/DEVELOPMENT.md`, `frontend/SESSION_SUMMARY.md` — Local workflows (`make` wrappers, scripts/dev-workflow.sh), VS Code configuration, and recent sprint notes.
- Unified homepage (`frontend/pages/index.tsx`) now gates upload/report flows with Clerk auth — landing view stays public, signed-in users auto-transition to the upload section, and sign-out snaps back to the marketing landing.
- Key directories: `frontend/components/`, `frontend/lib/`, `frontend/pages/`, `frontend/styles/`, `frontend/scripts/` (quality, security, and setup runners).
- PDF generation pipeline lives in `frontend/lib/report-dto.ts` (shared DTO adapters) and `frontend/lib/pdf-layout.ts` (jsPDF layout helpers). The parity blueprint sits in `BenchBot_PDF_Spec.md`.
- User onboarding content lives in `frontend/pages/user-guide.tsx` — update this page when flows, screenshots, or FAQs shift.
- Unit coverage for the export flow: `__tests__/unit/report-dto.test.ts`, `__tests__/unit/pdf-layout.test.ts`, `__tests__/unit/api/generate-pdf-report.test.ts`, alongside the long-standing `__tests__/unit/components/pdf-generator.test.tsx`.
- Forecast accuracy rollups: `frontend/components/analytics/AccuracySparkline.tsx` renders sparklines powered by `/api/accuracy/summary` (see `frontend/pages/api/accuracy/summary.ts`), with thresholds and winsorization helpers in `frontend/lib/accuracy-aggregation.ts`. Tests live in `frontend/__tests__/unit/components/accuracy-sparkline.test.tsx` and `frontend/__tests__/unit/api/accuracy-summary.test.ts`.
- Multi-LLM orchestration lives in `frontend/lib/llm/` (contracts, prompts, cache, client, orchestrator) with API routes in `frontend/pages/api/llm/*` and spec in `specs/FunnelLIFT_Multi_LLM_Spec_FLA.md`. Env controls: `LLM_MODEL`, `LLM_CACHE_ENABLED`, `LLM_SANITY_CHECK`, and `APP_VERSION`. Coverage: `frontend/__tests__/unit/lib/llm-orchestrator.test.ts` plus `frontend/__tests__/unit/api/llm/*`.
- Zero-lead guidance now ships via `frontend/lib/zero-lead-guidance.ts` and the `frontend/components/ZeroLeadGuidance.tsx` callout, with DTO wiring in `frontend/lib/report-dto.ts` and PDF rendering in `frontend/lib/pdf-layout.ts`. Coverage: `frontend/__tests__/unit/lib/zero-lead-guidance.test.ts` and `frontend/__tests__/integration/zero-lead-scenarios.test.ts`.
- Foundation model fallback for ultra-short series lives in `frontend/lib/server/forecasting-with-foundation-models.ts` with provider clients under `frontend/lib/server/foundation-models/` (TimeGPT + Chronos). Toggle via `FOUNDATION_MODELS_ENABLED`; configure with `TIMEGPT_API_KEY`, `TIMEGPT_BASE_URL`, `CHRONOS_ENDPOINT`, `CHRONOS_MODEL`, and optional `CHRONOS_API_KEY`. Usage/budget tracking tables and cache helpers ship in `postgres/migrations/014_foundation_models.sql`, while the architecture and decision log sit in `BenchBot_Foundation_Models_Spec.md`. `FORECAST_DEV_MODE=true` swaps in the local dev provider (`foundation-models/dev.ts`) so forecasts run without external calls/budget mutations. Coverage: `frontend/__tests__/unit/foundation-models.service.test.ts` verifies short-series routing, dev-mode output, and allowed-metric guards. New tooling: `npm run forecast:train-global` (populate `global_models` + statistics), `npm run forecast:benchmark` (JSON metrics under `benchmarks/results/`), and `npm run forecast:spec` (markdown spec generation in `benchmarks/specs/`).
- PDF snapshot regression suite (`frontend/__tests__/integration/pdf-snapshot.test.ts`) compares generated buffers against golden files in `frontend/test/__fixtures__/pdf-snapshots/`, using helpers from `frontend/test/utils/pdfSnapshot.ts` (`UPDATE_SNAPSHOTS=true` regenerates fixtures).
- Admin retry flow is covered by Playwright smoke (`frontend/__tests__/e2e/admin-retry.spec.ts`) with network intercepts for `/api/admin/jobs` + `/api/admin/jobs/:id/retry`; run locally with `npx playwright test --project=chromium`.
- Live external adapters respect `EXTERNAL_LIVE_FETCH=1` with vendor endpoints defined via `SEMRUSH_LIVE_ENDPOINT`, `GTRENDS_LIVE_ENDPOINT`, `MOZ_LIVE_ENDPOINT`, `AHREFS_LIVE_ENDPOINT`, and `SIMILARWEB_LIVE_ENDPOINT` (see `.env.local.example`); fall back to deterministic mocks when unset. Helpers live in `frontend/lib/external/live-config.ts` with tests under `frontend/__tests__/unit/external/live-fetch.test.ts`.
## Observability & Error Monitoring (Added October 21, 2025)

### Sentry Full-Stack Integration
- **Configuration Files**: `frontend/sentry.client.config.ts` (client), `frontend/sentry.server.config.ts` (server)
- **Custom Error Page**: `frontend/pages/_error.tsx` captures unhandled errors and sends to Sentry
- **Session Replay**: Privacy-first with `maskAllText: true` and `blockAllMedia: true`
- **Environment Variables**:
  - `NEXT_PUBLIC_SENTRY_DSN` - Client-side DSN (required)
  - `SENTRY_DSN` - Server-side DSN (fallback)
  - `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` - Performance tracing (default: 0.1 = 10%)
  - `NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE` - Session replay sampling (default: 0)
  - `NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE` - Error replay sampling (default: 1.0 = 100%)
  - `SENTRY_PROFILES_SAMPLE_RATE` - Server profiling (default: 0)
  - `SENTRY_AUTH_TOKEN` - Source map upload authentication
- **Source Maps**: Automatically uploaded to Sentry via Next.js webpack plugin (configured in `next.config.js`)
- **Tunnel Endpoint**: `/monitoring` bypasses ad-blockers for event submission
- **Cost Control**: Free tier includes 5,000 errors/month + 50 replays/month; configurable sample rates
- **Security**: DSNs are client-safe; auth tokens server-only; session replay masks PII

### TrackJS Client-Side Monitoring
- **Configuration**: `frontend/lib/trackjs.ts` with lazy initialization
- **Integration**: Initialized in `pages/_app.tsx` via `TrackJSInitializer` component
- **User Tracking**: Automatically syncs Clerk user ID and email to TrackJS
- **Metadata**: Captures environment, build time, and user context
- **Environment Variables**:
  - `NEXT_PUBLIC_TRACKJS_TOKEN` - TrackJS application token (required)
  - `NEXT_PUBLIC_TRACKJS_APPLICATION` - Application name (default: "benchbot-frontend")
  - `NEXT_PUBLIC_APP_VERSION` - Application version for tracking
  - `NEXT_PUBLIC_BUILD_TIME` - Build timestamp metadata
  - `NEXT_PUBLIC_ENVIRONMENT` - Environment label (production, staging, etc.)
- **Global Access**: `window.TrackJS` available in browser console for testing
- **Graceful Degradation**: No errors when token not configured; logs dev warning only

### Observability Self-Test Endpoint
- **Route**: `/api/observability/self-test`
- **Purpose**: Verify Sentry and TrackJS configuration status
- **Features**:
  - GET request returns configuration status (DSN/token presence)
  - POST or `?send=1` triggers test Sentry event and returns event ID
  - Optional authentication via `OBSERVABILITY_SELF_TEST_TOKEN` (header or query param)
  - Returns JSON with Sentry configuration, test status, and TrackJS configuration
- **Testing TrackJS**: Use browser console: `window.TrackJS?.track('Test error message')`
- **Security**: Token optional (bypassed if not set); useful for development convenience

### Implementation Details
- Sentry captures all unhandled errors via `_error.tsx` (skips 404s)
- TrackJS user context cleared on sign-out to prevent cross-user contamination
- Both services gracefully degrade when not configured (no runtime errors)
- Source maps kept server-side only (not exposed to client)
- Custom error page flushes Sentry events before responding (2-second timeout)
- Session replay only captures errors by default (0% session sampling for cost control)

### Best Practices
- **Development**: Run without DSN/tokens; warnings logged but no errors
- **Staging**: Enable Sentry with lower sample rates (0.05 = 5%)
- **Production**: Full Sentry + TrackJS with optimized sample rates
- **Testing**: Use self-test endpoint to verify configuration
- **Privacy**: Session replay automatically masks all text and media
- **Cost Control**: Adjust sample rates based on error volume and budget

### Monitoring Workflow
1. **Development**: Errors appear in browser console (no tracking)
2. **Staging**: Errors sent to Sentry with reduced sampling
3. **Production**: Full observability with Sentry + TrackJS
4. **Debugging**: Review Sentry dashboard for server errors; TrackJS for client errors
5. **Session Replay**: Sentry captures full user session context on errors (privacy-safe)

### Files Created/Modified (Session 16)
- `frontend/sentry.client.config.ts` (63 lines) - NEW
- `frontend/sentry.server.config.ts` (24 lines) - NEW
- `frontend/lib/trackjs.ts` (88 lines) - NEW
- `frontend/pages/_error.tsx` (33 lines) - NEW
- `frontend/pages/api/observability/self-test.ts` (84 lines) - NEW
- `frontend/pages/_app.tsx` - Modified (TrackJSInitializer added)
- `frontend/next.config.js` - Modified (Sentry webpack plugin)
- `frontend/package.json` - Modified (@sentry/nextjs, trackjs dependencies)
- Jest configs (`jest.config*.js`) handle layered suites; Playwright config reserved for browser automation if re-enabled.
- Tailwind + Prettier enforced via `.prettierrc.json` (2 spaces, double quotes, Tailwind plugin) and ESLint rules in `.eslintrc.json`.
- `frontend/package.json` scripts include `quality:check`, `workflow:*`, `perf:*`, `security:*`, and setup automation hooks.

## Postgres Data Platform
- Target state documented in `BenchBot_Postgres_Spec.md` — multi-tenant schema scoped by Clerk `org_id`/`user_id`, ingest staging tables, append-only `facts_daily`, forecast runs/accuracy, and immutable `reports`.
- Supporting specs: `BenchBot_DB_Run_Spec.md` (ingest orchestration, job ledger, trigger sequencing), `BenchBot_DBTables_Spec.md` (quality flags, attribution rules, FX, experiments), `BenchBot_ExternalDB_Spec.md` (external signal cache).
- Migration approach: adopt provided SQL DDL + `merge_upload(org_id, upload_id)` function, or translate via Prisma models included in the spec. Seed/demo script at bottom of `BenchBot_Postgres_Spec.md` exercises idempotent ingestion.
- API alignment: new routes (`/api/uploads/csv`, `/api/ingest/:upload_id/commit`, `/api/forecast/run`, `/api/reports/*`) must enforce Clerk auth, pass through `orgId`, and persist DTO snapshots + file paths.
- Telemetry checklist: emit `ingest.completed`, `forecast.run`, `accuracy.completed` events and alert on zero-row merges or forecast accuracy regressions as outlined in the spec.
- Initial implementation ships `postgres/migrations/` (core schema + `merge_upload`), `frontend/lib/db/*` (PG pool, tenancy/identity helpers, snapshot writer), and `/api/uploads/csv` endpoint that stages CSVs, invokes `merge_upload`, and returns inserted/updated counts for the org-scoped ingest.
- Report generation now relies on `resolveOrgContext` (Clerk org enforcement) and persists snapshots through `saveReportSnapshot`, writing DTOs to the `reports` table.
- Orchestrated ingest pipeline (`/api/ingest/commit`) promotes staged uploads, generates simple forecast runs (`forecast_runs`/`forecast_series_points`), queues `forecast_accuracy_samples`, and saves summary DTO snapshots for downstream reporting.
- Accuracy reconciliation endpoint (`/api/forecast/accuracy`) processes pending samples once actuals land—computes MAPE, sMAPE, pinball losses, and coverage rates, marking each sample `complete`.
- External signals storage lives in `postgres/migrations/003_external_signals.sql` (term sets, fetch runs, signals, series, annotations, report links) with helpers in `frontend/lib/external/signals-db.ts` and API access via `/api/external/signals`.
- `buildExternalContextPack` now pulls cached signals when available (by org/week), persists fresh fetches, and returns run references (`runs`) so `/api/generate-report` can link snapshots through `report_signal_links`.
- Supporting org tables (`postgres/migrations/004_additional_tables.sql`) cover data quality flags, attribution rules, FX rates, cost adjustments, experiments/cohorts, reusable report templates, LLM prompt/response caching, and the job ledger. Thin helpers live in `frontend/lib/db/org-settings.ts` and `frontend/lib/db/job-ledger.ts` for quick inserts/updates.
- Performance pack (`postgres/migrations/005_performance_pack.sql`) adds targeted indexes, KPI materialized views, a refresh helper, and the `apply_dq_rules` function used post-ingest for automatic data-quality guards.
- Maintenance endpoint (`/api/maintenance/refresh-metrics`) refreshes the KPI materialized views and records the action in the job ledger; secure with `MAINTENANCE_API_KEY`. Vercel cron-friendly proxy lives at `/api/cron/refresh-metrics`.
- Provider sync now stages data per spec: `raw_imported_metrics` carries provider-native slices (source object, metric name/value/text, payload) with dedupe guards, and `normalized_metrics_unified` captures canonical channel/metric rows keyed by provider/category. See `postgres/migrations/024_normalized_metrics.sql` and `frontend/lib/server/normalization.ts`; `syncDataSources` writes raw → normalized → existing facts.
- Normalized coverage is surfaced through `frontend/lib/server/coverage.ts` (90-day lookback), powering the connectors status endpoint, onboarding API, and dashboard generator so widget layouts and SimplifiedDashboard hints only appear when coverage includes the necessary channels/metrics; refer to `frontend/components/SimplifiedDashboard.tsx` and `frontend/__tests__/unit/lib/dashboard-generator.test.ts` for the gating logic plus hints about missing ads/analytics/ecom/email sources.
- Shopify is the first “coming soon” provider wired with a real fetcher: requires `shop_domain` + `access_token`, pulls last-30-day orders, aggregates revenue/conversions per day, and participates in the normalization pipeline.
- WooCommerce now supports API-key flow (store_url + consumer_key/consumer_secret), fetching completed orders from the last 30 days and aggregating revenue/conversions per day into normalized metrics.
- Forecast confidence tuning persists in `forecast_interval_tuning` (`postgres/migrations/007_external_advanced.sql`) and competitor catalog entries live in `ext_competitors`; `/api/cron/external-advance` recalibrates scales nightly.
- Per-sample accuracy rows now capture totals + CRPS (`forecast_accuracy_samples.actual_total`, `forecast_total_p*`, `crps`, migration `009_accuracy_crps.sql`) and geo weighting config lives in `org_geo_weights` (`010_geo_weights.sql`).
- Cheap-mode external adapters are controlled via `EXTERNAL_MODE`/`CHEAP_SOURCES` (see `lib/external/mode.ts`): `cheap` pulls free sources (Google Trends, Wikipedia, GDELT, internal proxies, calendar), `live` hits vendor APIs, default `stub` keeps deterministic seeds. Browserless scraping uses `BROWSERLESS_ENDPOINT`/`BROWSERLESS_API_KEY` when competitor creatives are enabled.
- UI now surfaces confidence reasons (`ConfidenceInsights.tsx`) and data-quality flags (`QualityFlags.tsx`) on the results page so analysts see why trust levels shifted.
- Job ledger endpoint (`/api/jobs/recent`) feeds the new sidebar activity panel (`JobActivity.tsx`) for quick visibility into ingest/report jobs.
- Forecast accuracy cron endpoint (`/api/maintenance/run-forecast-accuracy`) reuses `processForecastAccuracy`; schedule through `/api/cron/forecast-accuracy` or POST with `MAINTENANCE_API_KEY`.
- Report queue worker (`/api/maintenance/process-report-queue`) now exposes `/api/cron/process-report-queue` for Vercel scheduled execution.
- Dashboard starter queries live in `docs/OPERATIONS_DASHBOARDS.md` (KPI pulse, DQ watchlist, forecast accuracy, job ledger, external signals).
- Auth/Audit hardening ships with `auth_policies` + `audit_log` tables (`postgres/migrations/006_auth_policies_audit_log.sql`) and per-org seeding/trigger support (`008_seed_auth_policies.sql`).

## Historical & Archive Material
- `backend_archive_20250826/` — Legacy FastAPI implementation with its own architecture, changelog, decision log, and testing guide for reference; treat as read-only.
- `BACKEND_LOGIC_BACKUP.md`, `backend_performance_recommendations.md`, `DATABASE_INTEGRATION_ANALYSIS.md` — Deep dives into prior backend logic and optimization experiments.

## JSON & Config Highlights
- Root-level `package-lock.json`, `frontend/package-lock.json` — Lock states for reproducible installs.
- `frontend/.audit-ci.json` — Security severity thresholds (fail on moderate+).
- `frontend/tailwind.config.js`, `postcss.config.js`, `next.config.js` — Styling, PostCSS, and Next.js runtime settings (bundle analysis flags, performance budgets).
- `frontend/jest.setup.js` seeds safe defaults for OpenAI + Clerk env vars and globally mocks Clerk auth; adjust here when authentication behaviour changes across suites.
- `frontend/playwright.config.ts`, `frontent/tsconfig.json`, `.size-limit.json` — Browser tests placeholder, strict TypeScript configuration, and bundle budgets.
- `.github/pull_request_template.md`, issue templates — Contribution metadata gates.

## PDF & Data Artifacts
- PDF reports (`Benchbot Ad Analytics Confidence Spec.pdf`, `BenchBot Calculations.pdf`, `BenchBot Forecasting Update.pdf`, `website_report.pdf`, etc.) — Design, analytics, and stakeholder presentations; treat as read-only references (content extraction not available in CLI environment).
- CSV fixtures (`test_data.csv`, `test_forecasting_data_fixed.csv`, `frontend/test_forecasting_data.csv`) — Sample datasets for testing flows.
- JSON samples (`test_response.json`, `frontend/test-results.json`) — Reference outputs from automated suites.

## Scripts & Automation
- Root `scripts/test-runner.sh`, `health-monitor.sh`, `validate-environment.sh` — CI mirrors, production checks, and env validation.
- `frontend/scripts/` — `dev-workflow.sh` orchestrates setup/quality/commit flows; additional helpers cover cleanups, security scans, and PDF verification.
- `.githooks/` (frontend) — Optional hooks wired by `npm run prepare` to enforce quality gates locally.
- `scripts/post-deploy-health.sh` runs post-release pings for `/api/health` + `/api/health/db` (export `DEPLOYMENT_URL`/`CRON_SECRET` before invoking).
- Cron endpoints share validation via `frontend/lib/cron-middleware.ts` (`X-Cron-Token`, duration logging, structured JSON) and surface through `/api/cron/*` proxies (`health`, `refresh-metrics`, `forecast-accuracy`, `process-report-queue`, `external-advance`); covered by `frontend/__tests__/unit/cron-middleware.test.ts` and cron unit suites (see `frontend/__tests__/unit/api/cron/external-advance.test.ts`).
- Runbook references: `docs/DB_MIGRATION_RUNBOOK.md` (applying migrations 006–008) and `docs/EXTERNAL_SIGNAL_RUNBOOK.md` (enabling live adapters & scheduling cron).
- Geo widget defaults can be overridden via env: `NEXT_PUBLIC_COUNTY_GEOJSON_URL`, `NEXT_PUBLIC_ZIP_CENTROIDS_CSV_URL`.
- Public data cron: schedule `/api/cron/pull-public-data` every 6h (skip logic built-in; `?force=1` bypasses). Live data requires `FRED_API_KEY`, `CENSUS_API_KEY`, `BLS_API_KEY`; otherwise seed fallbacks apply.
- Combined CI gate lives in `.github/workflows/verify.yml` (lint → unit → integration → Playwright smoketest).

## Key Observations
- Coverage and quality gates enforce >95% test coverage with multi-tiered Jest suites and CI gating.
- Known hotspots: Pydantic settings regression, charting memory leak, PDF emoji support, large file timeouts (see `PROJECT_STATE.md`, `HISTORY_ANALYSIS.md`).
- Automation emphasizes documentation updates, security audits (`npm run security:*`), and performance budgets (size-limit, Lighthouse).
- High-level metrics pipeline applies winsorization, Bayesian CVR smoothing, and publishes confidence summaries—see `frontend/pages/api/generate-report.ts` and the UI panel in `frontend/components/MetricTable.tsx`.
- Primary active surface is the Next.js frontend; backend code in archive serves as design history rather than production runtime.
- API access now depends solely on a valid Clerk session — `frontend/pages/api/generate-report.ts` uses `getAuth(req)` to enforce authentication, so make sure `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` are present locally and mock settings stay aligned in tests.
- UX improvements: homepage remains publicly browsable, upload area auto-opens after sign-in, sign-out redirects to landing, and the new `frontend/pages/user-guide.tsx` provides a guided walkthrough for customers.
- GitHub Actions security scanning now includes the re-enabled JavaScript/TypeScript CodeQL workflow; keep dependencies patched and address static analysis alerts promptly.
- Advanced external signals now rely on `EXTERNAL_ADVANCED=1` (enables `/api/cron/external-advance`) and `EXTERNAL_LIVE_FETCH=1` (switches adapters from deterministic mocks to live vendor calls); cron requests require `CRON_SECRET` to match `X-Cron-Token`. Forecast tuning persists in `forecast_interval_tuning` and competitor metadata in `ext_competitors` (`postgres/migrations/007_external_advanced.sql`).

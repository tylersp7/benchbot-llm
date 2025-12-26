# FunnelLift AI Agent Workflows

Use these coordinated flows when collaborating with the FunnelLift AI subagents. Each workflow references existing documentation, scripts, and automation to keep changes consistent with project standards.

## 1. Change Request Intake
1. `funnellift-context-curator` reviews the request, scans `docs/AGENT_NOTES.md`, `PROJECT_STATE.md`, and `ARCHITECTURE.md`, then shares a 5-bullet situational brief with file references.
2. Confirm related historical context and flag mandated documentation updates (`README.md`, `CLAUDE.md`, etc.).
3. Identify if the change affects Essentials tier, Pro tier, or both, referencing the relevant FLA specs.
4. Hand off to the specialist best suited for implementation (frontend, quality, or other future agents).

## 2. Frontend Feature or Fix
1. `funnellift-frontend-specialist` scopes impacted components/pages using the intake brief.
2. Follow `frontend/DEV_QUICKSTART.md` to start the environment (`npm run dev` or `make dev`).
3. Confirm Clerk environment keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) are loaded—`frontend/pages/api/generate-report.ts` now enforces auth via `getAuth(req)` and fails fast without a session.
4. Implement changes respecting naming/style rules in `AGENTS.md` and configurations in `frontend/.prettierrc.json`, `tailwind.config.js`.
5. When forecasting logic changes, route new work through `frontend/lib/server/forecasting-with-foundation-models.ts` and the provider clients under `frontend/lib/server/foundation-models/`. Respect `FOUNDATION_MODELS_ENABLED` plus `TIMEGPT_*`/`CHRONOS_*` secrets, prefer the `foundationModelManager` helper for provider selection/budget checks, and use `FORECAST_DEV_MODE=true` locally to hit the deterministic dev provider instead of external APIs. Train or refresh the statistical ensemble with `npm run forecast:train-global`, capture regression data with `npm run forecast:benchmark -- --file <csv>`, and publish specs via `npm run forecast:spec -- --input <benchmark-json>`.
6. Keep observability configs colocated with `frontend/` (e.g., `sentry.client.config.ts`, `sentry.server.config.ts`) and wire DSNs through `.env.local` (`NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`) instead of hard-coding placeholders or leaving demo crash routes enabled in production; TrackJS uses `NEXT_PUBLIC_TRACKJS_TOKEN` + `NEXT_PUBLIC_TRACKJS_APPLICATION` and initializes via `frontend/lib/trackjs.ts`. Use `/api/observability/self-test` (with `OBSERVABILITY_SELF_TEST_TOKEN` if set) plus `window.TrackJS?.track('message')` to verify deployments.
7. When touching Multi-LLM orchestration, update `frontend/lib/llm/*`, keep prompt versions in `frontend/lib/llm/prompts`, and cover `/api/llm/*` routes; key suites are `__tests__/unit/lib/llm-orchestrator.test.ts` and `__tests__/unit/api/llm/*`. Validate `LLM_MODEL`, `LLM_CACHE_ENABLED`, `LLM_SANITY_CHECK`, and `APP_VERSION` in `.env.local` for consistent outputs.
8. Verify normalized coverage flows: `data-sources/status` exposes channel/metric coverage from `normalized_metrics_unified` via the `frontend/lib/server/coverage.ts` helper, and `buildDashboardConfig` now uses that coverage to hide widgets lacking data; document the gating behaviour in `docs/AGENT_NOTES.md` and the `README.md` (plus onboarding notes if needed) so future contributors understand why dashboards may drop cards.
9. Update or create tests in `frontend/__tests__/` and fixtures (`test_forecasting_data.csv`, etc.). Key suites: export/PDF (`unit/report-dto.test.ts`, `unit/pdf-layout.test.ts`, `unit/api/generate-pdf-report.test.ts`, `integration/pdf-snapshot.test.ts`), confidence panels (`integration/generate-report-api.test.ts`, `unit/components/metric-table.test.tsx`, `unit/components/ConfidenceInsights.test.tsx`), zero-lead guidance (`unit/lib/zero-lead-guidance.test.ts`, `integration/zero-lead-scenarios.test.ts`), accuracy rollups (`unit/api/accuracy-summary.test.ts`, `unit/components/accuracy-sparkline.test.tsx`), cron/policies (`unit/lib/authz.test.ts`, `unit/api/cron/external-advance.test.ts`), forecast tuning (`unit/lib/forecasting-tuning.test.ts`), data quality flags (`unit/components/QualityFlags.test.tsx`), job ledger (`integration/jobs-recent-api.test.ts`, `unit/components/job-activity.test.tsx`), and E2E smoke (`__tests__/e2e/admin-retry.spec.ts`). Use the global Clerk mocks from `jest.setup.js` and override `getAuth` per test when simulating unauthenticated flows.
10. Run local gates: `npm run lint`, `npm run type-check`, `CI=1 npm run test:unit -- --selectProjects unit --runInBand` (or target suites such as `--runTestsByPath __tests__/unit/report-dto.test.ts __tests__/unit/pdf-layout.test.ts __tests__/unit/api/generate-pdf-report.test.ts __tests__/unit/api/accuracy-summary.test.ts __tests__/unit/lib/authz.test.ts`), `CI=1 npm run test:integration -- --runTestsByPath __tests__/integration/pdf-snapshot.test.ts __tests__/integration/zero-lead-scenarios.test.ts`, and `npx playwright test --project=chromium` for browser smoke. Use `npm run quality:check` if broader validation is needed.
11. Record notable outcomes in `frontend/SESSION_SUMMARY.md` and notify `benchbot-quality-ops`.

### Test/Doc/Commit Loop
- After any major batch of changes, ensure new behaviour is covered by tests (add/adjust suites under `__tests__`), capture workflow/documentation updates, and commit all touched files before moving on.

## 3. Quality Verification & Release Prep
1. `funnellift-quality-ops` reviews the implementation summary and determines required suites (`npm run test:ci`, `scripts/test-runner.sh`, `npm run security:audit`, `npm run perf:size`, CodeQL workflows, `.github/workflows/verify.yml` coverage). The `verify.yml` workflow is the primary CI/CD pipeline, consolidating linting, unit tests, and integration tests.
2. Execute relevant commands, capturing pass/fail results and coverage notes (target ≥95%); when confidence logic changes, re-run `CI=1 npm run test:unit -- --runTestsByPath __tests__/unit/components/metric-table.test.tsx --runInBand` and the API suite via `CI=1 npm run test:integration`, and include PDF snapshot/accuracy rollup suites plus Playwright smoke (`npx playwright test --project=chromium`) if UI or reporting changed. For core workflow changes, also run the new workflow integration tests: `CI=1 npm run test:integration -- --runTestsByPath __tests__/integration/ingest-workflow.integration.test.ts __tests__/integration/forecast-workflow.integration.test.ts`. The `verify.yml` workflow now consolidates these checks.
3. Confirm CI alignment with `AUTOMATION_WORKFLOW.md` expectations; update issue trackers if failures persist. After deployment, monitor the post-deployment health checks.
4. Validate documentation updates per `CLAUDE.md` (SESSION_SUMMARY, PROJECT_STATE, DECISION_LOG if architectural).
5. Provide a deployment readiness note including risks and follow-up actions.

## 4. Documentation & Knowledge Refresh
1. All agents ensure `docs/AGENT_NOTES.md`, `AGENTS.md`, and `frontend/pages/user-guide.tsx` reflect new components, scripts, or user-facing guidance.
2. If new insights emerge (e.g., security findings, performance data), append to `SECURITY_AUDIT_REPORT.md`, `PERFORMANCE_OPTIMIZATION_REPORT.md`, or create a specialized memo.
3. Archive legacy patterns in `backend_archive_20250826/` only if historical context is needed; otherwise, prefer updating active frontend docs.
4. When external artifacts change (PDFs, CSVs), update references in `docs/AGENT_NOTES.md` and note storage expectations.

## 5. Postgres Data & Forecasting Pipeline
1. `funnellift-data-platform` reviews the Postgres specs alongside `FunnelLift_Forecasting_V2_Spec_FLA.md` and `Data_Source_Normalization_Spec_FLA.md` to confirm scope (ingestion, facts, forecasts, reports).
2. Plan migrations: start with the provided DDL + `merge_upload(org_id, upload_id)` function, wiring `org_id`/`user_id` via Clerk. Stage rows in `csv_rows_staging`, then run the merge to upsert dimensions and `facts_daily`.
3. Implement service orchestration via the Next.js API pipeline: `POST /api/uploads/csv` (stage + merge + counts) followed by `POST /api/ingest/commit` (merge confirmation, forecast runs, pending accuracy samples, report snapshot). Expand to background workers (`/api/forecast/run`, `/api/reports/create`) as automation grows. Log job status in the ledger (`job_ledger` from DB spec) and emit telemetry hooks.
4. Backfill/verify by running the seed script at the end of `BenchBot_Postgres_Spec.md`; ensure idempotent re-runs report 0 inserts/updates when data is unchanged and accuracy jobs populate `forecast_accuracy_samples`.
5. Persist external vendor signals using the `/api/external/signals` endpoint (term sets, fetch runs, normalized metrics) so `buildExternalContextPack` can reuse cached runs and link snapshots through `report_signal_links`.
6. Capture supporting org metadata: data quality flags, attribution rules, FX rates, cost adjustments, experiments/cohorts, report templates, and job ledger entries via the helpers in `frontend/lib/db/org-settings.ts` and `frontend/lib/db/job-ledger.ts` (migration `004_additional_tables.sql`).
7. Schedule maintenance cron (e.g., Vercel) to POST `/api/maintenance/refresh-metrics` and `/api/maintenance/run-forecast-accuracy` through the `/api/cron/*` proxies; `frontend/lib/cron-middleware.ts` validates `X-Cron-Token`, logs `{evt:'cron_run'}`, `/api/cron/health` exposes observability, and `/api/cron/external-advance` recalibrates forecast interval tuning when `EXTERNAL_ADVANCED=1` is set.
8. Ensure auth policies are seeded via migrations `006_auth_policies_audit_log.sql` + `008_seed_auth_policies.sql`; new orgs receive defaults via trigger, but existing tenants may require `SELECT seed_default_auth_policies(org_id)` to pick up changes.
9. Update app surfaces to consume persisted data (reports history UI, downloads, external insights) and capture changes in `frontend/SESSION_SUMMARY.md`, `docs/AGENT_NOTES.md`, and relevant runbooks; note which `EXTERNAL_MODE` (`stub`/`cheap`/`live`) was active for validation.
10. Roll out the foundation model layer with migration `postgres/migrations/014_foundation_models.sql`; confirm `foundation_model_usage`, `foundation_model_budgets`, `foundation_model_config`, and `foundation_model_cache` populate as forecasts run, wire `get_budget_status`, `track_foundation_model_usage`, `reset_monthly_budgets`, and `clean_expired_cache` into ops cron, and follow `BenchBot_Foundation_Models_Spec.md` for provider/budget decisions.

## Dry-Run Scenario Checklist
Use this simulated walkthrough when onboarding teammates or rehearsing collaboration:
1. **Intake** — `funnellift-context-curator` summarizes a hypothetical request to add a new widget to Essentials tier, citing `PROJECT_STATE.md`, `docs/AGENT_NOTES.md`, and relevant FLA specs; identifies whether it affects both tiers.
2. **Implementation** — `funnellift-frontend-specialist` plans changes in `frontend/components/widgets/`, updates tests under `frontend/__tests__/`, and prepares commands (`npm run dev`, `npm run lint`, `npm run test:unit`).
3. **Validation** — `funnellift-quality-ops` queues `npm run test:ci`, `npm run security:audit`, and `npm run perf:size`, confirming expectations from `AUTOMATION_WORKFLOW.md`.
4. **Docs Refresh** — All agents log outcomes, update `PROJECT_STATE.md` if capabilities shift, and append any new insights to `docs/AGENT_NOTES.md`.
5. **Handoff** — Provide a concise deployment readiness note referencing the commands run and any outstanding risks.

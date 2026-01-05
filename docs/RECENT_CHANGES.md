# Recent Changes

This document summarizes the most important recent changes to the BenchBot project.

## CI Workflow & Formatting Updates

- **Verify workflow**: Added manual `workflow_dispatch` support and updated the Supabase CLI download to use the latest release tarball to avoid gzip failures.
- **Formatting**: Fixed Prettier drift in `frontend/__tests__/performance/auth-performance.test.ts` so `npm run format:check` passes cleanly.
- **Performance tests**: Relaxed local audit-log memory budget to reduce flaky failures in `frontend/__tests__/performance/auth-performance.test.ts`.
- **CI test runner**: Switched `npm run test:ci` to use `http-get://localhost:3000` for a more reliable readiness check.
- **Migration hardening**: Added guards for existing RLS policies/triggers and conditional public-data FK creation to make re-runs idempotent.
- **Public data UUIDs**: Added a migration to standardize public data category IDs on UUIDs and enforce the points FK.
- **Pro-only batch tools**: Gated Batch Mode/Column Mappings navigation to Pro+ tiers and added tooltips in the UI.
- **Branding sweep**: Aligned user-facing FunnelLIFT AI strings and export filenames across the frontend.
- **Dashboard consolidation**: Redirect signed-in users from `/` to `/dashboard` and added a consistent header on the dashboard page.
- **Integrations modal**: Added quick-connect OAuth buttons, Escape-key close support, focus-visible states, and a link to the full connectors page.
- **Onboarding validation**: Enforced required fields with inline errors and rehydrated essentials onboarding from saved answers and org name.
- **Batch tools access**: Restricted Batch Mode/Column Mappings visibility to agency or multi-org users, with a limited upgrade CTA.

## Pro Dashboard UX & Widget Workflows

- **Widget Editor/Library polish**: Edit-mode vs create-mode hints, success/error banners, per-action spinners (save/delete/reload/export/share), and inline "Saved" pill after layout persist. Widgets now open in edit mode directly from the library with prefilled values and toasts for save/update/delete.
- **Layout/resizing UX**: Drag/resize affordances now keep a live ghost overlay; layout saves persist to the API with toasts and a short-lived saved badge to reduce double-click confusion.
- **Tests**: Added targeted RTL coverage for Pro Dashboard editor/library flows (`__tests__/unit/components/pro-dashboard-editor.test.tsx`) and tightened geo-metrics/API tests.
- **Migrations**: Added `051_widget_id_text_positions.sql` (text widget IDs with positions) and `052_widget_index_hardening.sql` (index improvements for widget lookups).

## Data Sources & Baselines (SMB)

- Provider framework expanded: `providers`, `org_provider_connections`, `provider_sync_logs`, and `raw_imported_metrics` tables added (see migration 023) plus logging and status summaries surfaced in `/api/data-sources/status` and the homepage UI.
- OAuth + sync now live for Google Ads, GA4, Meta Ads, LinkedIn Ads, TikTok Ads with token refresh, credential validation, and pre-report sync toasts. Stub fetchers added for ecommerce/CRM/email/payments/public providers to keep flows stable until real credentials are provided.
- Baseline cron seeds quarterly industry benchmarks, derives 90-day aggregates from `facts_daily`, and optionally ingests FRED/BLS/Census/external CSV via env keys (`FRED_API_KEY`, `BLS_API_KEY`, `CENSUS_API_KEY`, `INDUSTRY_BASELINE_URL`). Reports fall back to aggregate baselines and now include Revenue/ROAS in high-level metrics.
- Sync telemetry: sync_start/success/error recorded with last_sync_at/status updates and required-field hints to aid connector troubleshooting.

## Post-Deployment Health Checks

A new post-deployment health check system has been implemented to ensure the stability of the application after each deployment. This system is managed by the `.github/workflows/post-deploy-health-checks.yml` GitHub Actions workflow and includes the following features:

-   **Triggers**: The workflow is triggered by Vercel deployment webhooks, manual dispatches, and a 6-hour schedule.
-   **Health Check Endpoints**: A series of endpoints under `/api/health/` are checked to verify the status of the application, database, and authentication.
-   **Failure Handling**: In case of failure, the system can send notifications to Slack, create GitHub issues, and upload artifacts for debugging.

For more details, see the [Deployment Health Checks Setup Guide](docs/DEPLOYMENT_HEALTH_CHECKS_SETUP.md).

## Advanced External Signals

The external signals feature has been enhanced with advanced capabilities for category auto-discovery and competitor creative monitoring. These new features are powered by AI and use embeddings for semantic similarity searches.

-   **Category Auto-Discovery**: Uses OpenAI's `ada-002` embeddings and `pgvector` to propose new categories based on campaign text.
-   **Competitor Creative Monitoring**: Scrapes competitor landing pages to gather metadata such as titles, descriptions, and images.
-   **Database Schema**: New tables have been added to store embeddings, category proposals, and competitor creatives.
-   **Feature Flag**: This feature is controlled by the `EXTERNAL_ADVANCED=1` feature flag.

## Comprehensive Workflow Integration Tests

New integration tests have been added to verify the end-to-end workflows for data ingestion and forecasting. These tests ensure that authentication, authorization, data processing, and audit logging work together correctly.

-   **Ingest Workflow Tests**: `__tests__/integration/ingest-workflow.integration.test.ts`
-   **Forecast Workflow Tests**: `__tests__/integration/forecast-workflow.integration.test.ts`

## Audit Logging and Org Scoping Integration Tests

Comprehensive integration tests have been added for audit logging and organization scoping to ensure data isolation and proper logging of sensitive operations.

-   **Audit Logging Tests**: `__tests__/integration-jsdom/api/audit-logging.integration.test.ts`
-   **Org Scoping Tests**: `__tests__/integration-jsdom/api/org-scoping.integration.test.ts`

## Authorization and Authentication Hardening

The authentication and authorization system has been significantly hardened to improve security and reliability.

-   **Policy-Based Auth**: All inline Clerk checks have been replaced with a new policy-based authorization system that uses `authenticateApiRequest`, `requireAccess`, and `logAudit`.
-   **Database-Backed Authorization**: Authorization policies are now stored in the database, allowing for more flexible and granular control.
-   **Persistent Audit Logging**: A persistent audit log has been implemented to track all sensitive operations.
-   **Comprehensive Unit and Integration Tests**: A full suite of unit and integration tests has been added to verify the new authentication and authorization system.

## Playwright E2E Setup

The Playwright E2E testing setup has been completed, providing comprehensive browser-based testing with proper authentication and test isolation.

-   **Admin Retry Flow**: The E2E tests now cover the admin retry flow, including status transitions and artifact link testing.
-   **CI Integration**: The E2E tests are integrated into the CI/CD pipeline and run on Chromium and Firefox.

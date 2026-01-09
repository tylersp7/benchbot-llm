# FunnelLift FLA Implementation Plan

Scope: Deliver the new FLA specs (`*_Spec_FLA.md`) across data, onboarding, dashboard generation, forecasting V2, UI modes (Essentials/Pro/Simplified), maps, public data, and Analyst Notes.

## Architecture Alignment (reuse first)
- Reuse existing tables where possible: `facts_daily` as the unified metrics backbone; `forecast_runs`/`forecast_series_points` for forecasts; `orgs`/`user_profiles`/`memberships` for tenancy.
- Add only the missing tables: `data_sources`, `metric_mapping`, `geo_metrics`, `public_data_categories`, `public_data_points`, `analyst_notes`, `user_onboarding_answers`, `dashboard_configs`, plus feature flags (`user_mode`, `user_tier`, `report_mode`).
- Expose read views where the specs name different shapes (e.g., a `metrics_unified` view over `facts_daily` to keep downstream code simple).

## Milestones & Dependencies
- **M1: Data Foundations** (blocker for all): migrations for new tables + views; ETL scaffolding per source (GA4, Google Ads, Meta, TikTok, CSV); data-quality flags; ingestion cron wiring.
- **M2: Onboarding → Dashboard Auto-Gen** (depends on M1): unified onboarding UI/API → `user_onboarding_answers`; create `dashboard_configs` via rules engine; `/api/dashboard/regenerate` for source changes.
- **M3: Forecasting V2** (depends on M1 data + cron hooks): model selector + fallbacks, confidence scoring, explainability payloads; write to `forecast_series_points`; refresh forecast widgets.
- **M4: UI Modes** (depends on M2/M3): flag plumbing (`user_mode`, `user_tier`, `report_mode`), Essentials/Simplified layouts and gating, Pro high-density surfaces.
- **M5: Maps** (depends on M1 + public data ingestion): `geo_metrics` + overlays from `public_data_points`; map component with drill-down (Pro) vs single region (Essentials); caching/preprocessed GeoJSON.
- **M6: Analyst Notes AI** (depends on M1 + M3): `analyst_notes` table, context assembly, generation + “Ask the Analyst” endpoint/UI with mode-aware templates.
- **M7: Public Data Integration** (parallel to M1 once cron infra ready): ingestion cron `/api/cron/pull-public-data`, caching, benchmark APIs feeding forecasting and widgets.

## Immediate Sprint Backlog (2–3 days)
- [ ] Migrations: add `data_sources`, `metric_mapping`, `geo_metrics`, `public_data_categories`, `public_data_points`, `analyst_notes`, `user_onboarding_answers`, `dashboard_configs`, and flags on `orgs`/`user_profiles` (`user_mode`, `user_tier`, `report_mode`); create a `metrics_unified` view over `facts_daily`.
- [ ] ETL scaffolding: stub transformers per source writing to `facts_daily`/`metrics_unified`; add data-quality guards (missing date/cost, zero conversions, short window).
- [ ] Public data cron stub: endpoint + job ledger entry with caching scaffold; no-op ingest with mocks until keys/config ready.
- [ ] Onboarding API: `/api/onboarding/create-config` saves answers, registers `data_sources` profile, triggers dashboard generation job.
- [ ] Dashboard generator: JSON schema validation, widget selection rules per mode, forecast widget with “collecting data” fallback, `/api/dashboard/regenerate`.
- [ ] Forecasting V2 skeleton: model selector + low-data fallback, confidence computation, explainability fields; return shapes compatible with forecast widget (Essentials vs Pro text variants).
- [ ] Feature flags wiring: plumb `user_mode`/`user_tier`/`report_mode` into layout provider; gate Essentials/Simplified hero + forecast + rec cards vs Pro view.
- [ ] Analyst Notes baseline: `analyst_notes` persistence, background generation hook, simple “Ask the Analyst” API + UI stub with mode-aware templates.
- [ ] Tests: unit coverage for migrations (views exist), ETL validation helpers, onboarding API contract, dashboard generator rules, forecast selector/fallback, flag-based rendering snapshots.

## Notes
- Performance targets: dashboard generation <2s post-onboarding; map load <1.5s; forecast run ~1–2s/metric; cron/offline where possible.
- Safety: follow Supabase RLS patterns already in place; keep Clerk org scoping in all new API routes; cache public data to avoid throttling.
- Deliver incrementally: land migrations + stubs first to unblock parallel UI/UX work; iterate on forecast/model quality and Analyst Notes prompts after the skeleton is live.

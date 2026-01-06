# BenchBot Postgres Assets

Generated from `BenchBot_Postgres_Spec.md` and companion DB specs. Use these
migrations as the starting point for provisioning BenchBot's multi-tenant data
platform.

## Layout

- `migrations/001_core_schema.sql` – core tables (`orgs`, `user_profiles`,
  CSV staging, `dim_*`, `facts_daily`, forecasting runs/accuracy, `reports`).
- `migrations/002_merge_function.sql` – idempotent `merge_upload(org_id, upload_id)`
  function that promotes staged CSV rows into dimensions and facts.
- `migrations/095_schema_migrations.sql` – tracks applied migrations in
  `schema_migrations`.
- `migrations/096_update_merge_upload_normalize.sql` – extends `merge_upload`
  to also populate `normalized_metrics_unified` from CSV uploads.
- `migrations/003_external_signals.sql` – external vendor cache (`ext_term_sets`,
  `ext_fetch_runs`, `ext_signals`, `ext_series_points`, `ext_annotations`,
  `report_signal_links`).
- `migrations/004_additional_tables.sql` – supporting tables (data quality
  flags, attribution rules, FX rates, cost adjustments, experiments/cohorts,
  report templates, LLM prompt cache, job ledger).

Future migrations (e.g., quality flags, attribution rules, job ledger,
external signal cache) can be layered on using guidance from:

- `BenchBot_DBTables_Spec.md`
- `BenchBot_DB_Run_Spec.md`
- `BenchBot_ExternalDB_Spec.md`

## Usage

Run the SQL files sequentially against your Postgres database, for example:

```bash
psql "$BENCHBOT_DATABASE_URL" -f migrations/001_core_schema.sql
psql "$BENCHBOT_DATABASE_URL" -f migrations/002_merge_function.sql
psql "$BENCHBOT_DATABASE_URL" -f migrations/003_external_signals.sql
psql "$BENCHBOT_DATABASE_URL" -f migrations/004_additional_tables.sql
```

After applying the migrations, load CSV data by:

1. `POST /api/uploads/csv` — stages rows, calls `merge_upload`, and returns insert/update counts.
2. `POST /api/ingest/commit` — re-runs `merge_upload`, builds forecast runs, seeds `forecast_accuracy_samples`, and saves a report snapshot.
3. `POST /api/forecast/accuracy` — processes pending accuracy samples once actuals land.
4. `POST /api/external/signals` — persists normalized third-party metrics (`ext_fetch_runs`, `ext_signals`, annotations) to power cached external context packs.
5. Scheduling forecast accuracy recalculations + report archival according to
   `BenchBot_Postgres_Spec.md` (sections 5–11).

## Migration Tracking

Use the helper scripts to track and record migrations:

```bash
postgres/scripts/migrations-status.sh
postgres/scripts/record-migrations.sh
```

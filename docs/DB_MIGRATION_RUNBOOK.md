# BenchBot Database Migration Runbook

Operational guide for applying the latest Postgres changes (migrations `006`–`011`) and backfilling authorization policies.

**📚 For first-time database setup, see [DATABASE_SETUP.md](./DATABASE_SETUP.md)**

This runbook focuses on applying incremental migrations to existing databases. For initial setup, connection troubleshooting, schema overview, and performance tuning, refer to the comprehensive DATABASE_SETUP.md guide.

---

## 1. When to Run
- New migrations land under `postgres/migrations/`.
- RBAC/audit changes (`006`, `008`) and forecasting/competitor tuning (`007`) are pending in your environment.
- You’ve deployed new code that depends on `auth_policies`, `audit_log`, `ext_competitors`, or `forecast_interval_tuning`.

---

## 2. Prerequisites
1. **Database URL** – export in the current shell (adjust if you use a different env var):
   ```bash
   export BENCHBOT_DATABASE_URL="postgres://user:password@host:5432/benchbot"
   ```
2. **psql** client available (tested with v14+).  
3. Optional: run from the repo root for relative paths (`/home/.../benchbot`).

---

## 3. Apply Migrations
Execute each migration in order. All files are idempotent.

```bash
# Auth policies + audit log
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/006_auth_policies_audit_log.sql

# External competitors + forecast interval tuning tables
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/007_external_advanced.sql

# Default policy seeding function + trigger
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/008_seed_auth_policies.sql

# CRPS support columns
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/009_accuracy_crps.sql

# Geo weighting configuration
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/010_geo_weights.sql

# Extend external sources enum (cheap-mode support)
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/011_external_sources.sql
```

If you have a migration runner (e.g., sqitch, atlas), register these files there instead of calling `psql` directly.

---

## 4. Post-Migration Verification
Run the checks below to confirm the schema updates.

```sql
-- Tables created?
\dt auth_policies
\dt audit_log
\dt ext_competitors
\dt forecast_interval_tuning

-- Trigger installed?
\d orgs | grep seed_auth_policies
```

Seed function exists?
```sql
\df seed_default_auth_policies
```

---

## 5. Backfill Existing Organizations
`008_seed_auth_policies.sql` seeds every org during the migration, but you can re-run it if new defaults appear later.

```sql
-- Optional: re-seed a specific org
SELECT seed_default_auth_policies('org_123');

-- Re-seed everything (idempotent)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN SELECT org_id FROM orgs LOOP
    PERFORM seed_default_auth_policies(rec.org_id);
  END LOOP;
END;
$$;
```

Check results:
```sql
SELECT role, resource, action, allowed
FROM auth_policies
WHERE org_id = 'org_123'
ORDER BY role, resource, action;
```

Validate CRPS/geo structures:
```sql
SELECT actual_total, forecast_total_p50, crps
FROM forecast_accuracy_samples
ORDER BY computed_at DESC
LIMIT 5;

SELECT * FROM org_geo_weights LIMIT 5;

SELECT DISTINCT source FROM ext_fetch_runs;
```

---

## 6. Rollback Strategy
- These migrations are additive (new tables/functions). To rollback:
  1. Drop dependent code deployments first.
  2. Manually remove tables if necessary:
     ```sql
     DROP TABLE IF EXISTS audit_log CASCADE;
     DROP TABLE IF EXISTS auth_policies CASCADE;
     DROP TABLE IF EXISTS ext_competitors CASCADE;
     DROP TABLE IF EXISTS forecast_interval_tuning CASCADE;
     DROP FUNCTION IF EXISTS seed_default_auth_policies_trigger() CASCADE;
     DROP FUNCTION IF EXISTS seed_default_auth_policies(TEXT) CASCADE;
     ```
  3. Re-run earlier migrations if applicable.

Document any rollback in the deployment log / Jira ticket.

---

## 7. Related Commands
- **Local smoke** after migrations:
  ```bash
  npm run test:unit -- --runTestsByPath __tests__/unit/lib/authz.test.ts \
    __tests__/unit/api/admin/jobs.test.ts \
    __tests__/unit/api/admin/jobs-retry.test.ts
  ```
- **Cron replay** (once `EXTERNAL_ADVANCED=1`):
  ```bash
  curl -H "X-Cron-Token: $CRON_SECRET" https://<deploy>/api/cron/external-advance
  ```

---

## 8. Supabase Local Smoke + Webhook Guardrails
- **Local reset & apply**: `supabase db reset` (uses `supabase/config.toml` → `schema_paths = ["../postgres/migrations"]`, seeds disabled by default).
- **CLI start**: `supabase start --debug` (ensure Docker running).
- **Webhook hook-ups** (recommended):
  - Add a GitHub Actions step to hit a Slack/webhook on migration failure (`verify.yml` or a dedicated migration job).
  - Add a small “db reset smoke” job that runs `supabase db reset` inside a container with a clean volume to catch migration drift early.
- **Fast lane tests before deploy**:
  - `npm run test:unit -- --runTestsByPath __tests__/unit/ingest-orchestrator.test.ts __tests__/unit/api/alerts-dismiss.test.ts __tests__/unit/migrations-rls-casts.test.ts`
  - `npm run test:integration -- --runTestsByPath __tests__/integration/ingest-workflow.integration.test.ts` (or your subset)
  - Optional: `npm run quality:check` for lint/type-check on large changes.

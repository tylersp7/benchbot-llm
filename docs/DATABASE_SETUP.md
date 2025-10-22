# BenchBot Database Setup Guide

Complete guide for setting up and managing the PostgreSQL database for BenchBot, from initial setup to migrations and troubleshooting.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Database Provider Options](#database-provider-options)
3. [Initial Database Setup](#initial-database-setup)
4. [Schema Overview](#schema-overview)
5. [Running Migrations](#running-migrations)
6. [Troubleshooting](#troubleshooting)
7. [Performance Tuning](#performance-tuning)
8. [Maintenance](#maintenance)

---

## Quick Start

### Option 1: Supabase (Recommended for Production)

```bash
# 1. Create account at https://supabase.com (free tier available)
# 2. Create new project
# 3. Get connection string from Settings → Database → Connection String
# 4. Add to .env.local:
BENCHBOT_PG_CONNECTION_STRING="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require"

# 5. Run initial schema
cd /home/sparkstyler/dev/benchbot
psql "$BENCHBOT_PG_CONNECTION_STRING" -f postgres/schema.sql

# 6. Run all migrations
for f in postgres/migrations/*.sql; do
  echo "Applying $f..."
  psql "$BENCHBOT_PG_CONNECTION_STRING" -f "$f"
done
```

### Option 2: Railway (Easiest for Development)

```bash
# 1. Install Railway CLI
npm install -g @railway/cli

# 2. Login and create database
railway login
railway init
railway add postgresql

# 3. Get connection string
railway variables
# Copy POSTGRES_URL value

# 4. Add to .env.local
BENCHBOT_PG_CONNECTION_STRING="postgresql://..."

# 5. Run schema and migrations (same as above)
```

### Option 3: Local PostgreSQL

```bash
# 1. Install PostgreSQL (Mac: brew install postgresql, Ubuntu: apt install postgresql)
# 2. Start PostgreSQL service
# 3. Create database
createdb benchbot

# 4. Add to .env.local
BENCHBOT_PG_CONNECTION_STRING="postgresql://localhost:5432/benchbot"

# 5. Run schema and migrations (same as Supabase)
```

---

## Database Provider Options

### Comparison Matrix

| Provider | Free Tier | Best For | Pros | Cons |
|----------|-----------|----------|------|------|
| **Supabase** | 500MB, 2GB bandwidth | Production | Generous free tier, good UI, backups | EU region may have latency |
| **Railway** | $5 credit/month | Development | Simple CLI, auto-backups | Credit runs out quickly |
| **Neon** | 10GB storage | Serverless | Auto-scaling, branching | Newer, less mature |
| **Heroku** | None (paid only) | Enterprise | Battle-tested, reliable | No free tier anymore |
| **Local** | Unlimited | Development | Full control, no cost | Manual backups, no HA |

### Recommended Setup

- **Development**: Railway or Local PostgreSQL
- **Staging**: Supabase (free tier)
- **Production**: Supabase (paid tier) or Neon (serverless)

---

## Initial Database Setup

### Prerequisites

- PostgreSQL 14+ client (`psql`) installed
- Database connection string obtained from provider
- Repository cloned locally

### Step 1: Verify Connection

```bash
# Test connection
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "SELECT version();"

# Expected output:
# PostgreSQL 15.x ...
```

### Step 2: Create Initial Schema

```bash
# Run main schema file
cd /home/sparkstyler/dev/benchbot
psql "$BENCHBOT_PG_CONNECTION_STRING" -f postgres/schema.sql

# Verify tables created
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "\dt"
```

Expected tables:
- `orgs` - Organization/tenant data
- `reports` - Report metadata
- `report_metrics` - Daily aggregated metrics
- `campaigns` - Campaign-level data
- `forecast_runs` - Forecast metadata
- `forecast_projections` - Time-series forecasts
- `forecast_accuracy_samples` - Actual vs predicted values
- `data_quality_flags` - Data quality alerts
- `job_ledger` - Background job tracking
- `auth_policies` - RBAC authorization policies
- `audit_log` - Audit trail

### Step 3: Run All Migrations

```bash
# Apply migrations in order
for f in postgres/migrations/*.sql; do
  echo "Applying $f..."
  psql "$BENCHBOT_PG_CONNECTION_STRING" -f "$f" || exit 1
done

# Or run individually:
psql "$BENCHBOT_PG_CONNECTION_STRING" -f postgres/migrations/001_initial.sql
psql "$BENCHBOT_PG_CONNECTION_STRING" -f postgres/migrations/002_materialized_views.sql
# ... and so on
```

### Step 4: Verify Setup

```bash
# Check materialized views
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "\dm"

# Expected views:
# mv_org_kpis_daily
# mv_campaign_kpis_daily

# Test query
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "SELECT COUNT(*) FROM orgs;"
```

---

## Schema Overview

### Core Tables

#### Organizations & Reports
- **`orgs`** - Multi-tenant organization data (org_id, name, created_at)
- **`reports`** - Report metadata (report_id, org_id, analyst_notes, created_at)
- **`report_metrics`** - Daily KPI aggregations (spend, clicks, leads, conversions)
- **`campaigns`** - Campaign-level breakdown (campaign_id, campaign_name, metrics)

#### Forecasting System
- **`forecast_runs`** - Forecast metadata (run_id, report_id, industry, horizon_days)
- **`forecast_projections`** - Time-series predictions (date, metric, value, lower/upper bounds)
- **`forecast_accuracy_samples`** - Actuals vs predictions for accuracy tracking
- **`forecast_interval_tuning`** - CRPS-based confidence interval adjustments

#### Data Quality & Jobs
- **`data_quality_flags`** - Automatic quality alerts (severity, message, affected_metrics)
- **`job_ledger`** - Background job tracking (kind, status, error_message)

#### External Signals (Optional)
- **`ext_term_sets`** - Configured search terms by org/category
- **`ext_fetch_runs`** - Vendor fetch metadata
- **`ext_series_points`** - Raw time-series data
- **`ext_signals`** - Normalized signals (0-1 scale)
- **`ext_competitors`** - Competitor domain tracking
- **`ext_geo_weights`** - Geography-based trend weighting

#### Authorization & Audit
- **`auth_policies`** - Role-based access control (role, resource, action, allowed)
- **`audit_log`** - Audit trail (user_id, action, resource, ref_id, meta, timestamp)

### Materialized Views

#### `mv_org_kpis_daily`
Pre-aggregated daily KPIs by organization for fast dashboard queries.

**Columns**: org_id, date, spend, clicks, impressions, leads, conversions, ctr, cvr, cpl, cpa, cpc, cpm

**Refresh**: Daily at 2:00 AM via Vercel Cron (`/api/cron/refresh-metrics`)

#### `mv_campaign_kpis_daily`
Pre-aggregated campaign-level KPIs for drilldown analysis.

**Columns**: org_id, campaign_id, campaign_name, date, spend, clicks, leads, conversions, ctr, cvr, cpl

**Refresh**: Daily at 2:00 AM via Vercel Cron

---

## Running Migrations

See [DB_MIGRATION_RUNBOOK.md](./DB_MIGRATION_RUNBOOK.md) for detailed migration procedures.

**Quick Reference**:
```bash
# List available migrations
ls postgres/migrations/

# Apply specific migration
psql "$BENCHBOT_PG_CONNECTION_STRING" -f postgres/migrations/006_auth_policies_audit_log.sql

# Verify migration applied
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "\dt auth_policies"
```

---

## Troubleshooting

### Connection Issues

#### Error: "could not translate host name to address"
**Cause**: Invalid connection string or DNS issue
**Solution**:
```bash
# Verify connection string format
echo "$BENCHBOT_PG_CONNECTION_STRING"
# Should be: postgresql://user:password@host:5432/database

# Test DNS resolution
nslookup aws-0-us-east-1.pooler.supabase.com
```

#### Error: "FATAL: password authentication failed"
**Cause**: Incorrect password or expired credentials
**Solution**:
```bash
# Regenerate password in Supabase dashboard
# Settings → Database → Reset Database Password
# Update BENCHBOT_PG_CONNECTION_STRING with new password
```

#### Error: "FATAL: too many connections"
**Cause**: Connection pool exhausted
**Solution**:
```bash
# Check active connections
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "SELECT count(*) FROM pg_stat_activity;"

# Kill idle connections (Supabase)
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle';"

# Reduce pool size in .env.local
BENCHBOT_PG_POOL_MAX=3  # Default is 5
```

### Migration Errors

#### Error: "relation already exists"
**Cause**: Migration already applied
**Solution**: Migrations are idempotent - safe to re-run. If error persists, check for partial migration.

```sql
-- Check if table exists
SELECT tablename FROM pg_tables WHERE tablename = 'auth_policies';

-- If exists, migration succeeded despite error
```

#### Error: "permission denied for schema public"
**Cause**: Database user lacks CREATE permissions
**Solution**:
```sql
-- Grant permissions (run as superuser)
GRANT CREATE ON SCHEMA public TO your_user;
GRANT USAGE ON SCHEMA public TO your_user;
```

### Performance Issues

#### Slow Queries
**Diagnosis**:
```sql
-- Find slow queries (queries > 1 second)
SELECT pid, now() - pg_stat_activity.query_start AS duration, query
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '1 second'
  AND state = 'active';
```

**Solutions**:
1. Refresh materialized views: `REFRESH MATERIALIZED VIEW mv_org_kpis_daily;`
2. Add indexes on frequently queried columns
3. Reduce `BENCHBOT_PG_POOL_MAX` to avoid connection overhead

#### High Memory Usage
**Cause**: Too many connections or large result sets
**Solution**:
```bash
# Reduce connection pool
BENCHBOT_PG_POOL_MAX=3

# Add pagination to queries
SELECT * FROM reports ORDER BY created_at DESC LIMIT 100;
```

---

## Performance Tuning

### Connection Pooling Configuration

**Recommended Settings (Vercel Serverless)**:
```bash
# .env.local or Vercel Environment Variables
BENCHBOT_PG_POOL_MAX=5                    # Max connections (5 for serverless)
BENCHBOT_PG_IDLE_TIMEOUT_MS=30000         # 30 seconds
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=5000     # 5 seconds query timeout
BENCHBOT_PG_CONNECTION_TIMEOUT_MS=3000    # 3 seconds connection timeout
```

### Materialized View Refresh Strategy

**Automatic Refresh** (Recommended):
```bash
# Vercel Cron job configured in vercel.json
# Runs daily at 2:00 AM UTC
GET /api/cron/refresh-metrics
```

**Manual Refresh**:
```bash
# Via API (requires MAINTENANCE_API_KEY)
curl -X POST https://your-domain.vercel.app/api/maintenance/refresh-metrics \
  -H "Authorization: Bearer $MAINTENANCE_API_KEY"

# Via psql
psql "$BENCHBOT_PG_CONNECTION_STRING" -c "REFRESH MATERIALIZED VIEW CONCURRENTLY mv_org_kpis_daily;"
```

### Indexing Strategy

**Pre-created Indexes** (from schema.sql):
- `reports(org_id, created_at)` - Org-scoped report queries
- `report_metrics(report_id, date)` - Time-series lookups
- `forecast_projections(run_id, date)` - Forecast retrieval
- `data_quality_flags(report_id, severity)` - Quality filtering
- `job_ledger(org_id, kind, status)` - Job monitoring

**Add Custom Indexes**:
```sql
-- Example: Speed up campaign lookups
CREATE INDEX IF NOT EXISTS idx_campaigns_name ON campaigns(campaign_name);

-- Example: Speed up audit log queries by user
CREATE INDEX IF NOT EXISTS idx_audit_log_user ON audit_log(user_id, timestamp DESC);
```

---

## Maintenance

### Regular Tasks

#### Weekly
- [ ] Check job ledger for failed jobs: `SELECT * FROM job_ledger WHERE status = 'error';`
- [ ] Review data quality flags: `SELECT * FROM data_quality_flags WHERE severity = 'block';`
- [ ] Monitor connection pool usage in Vercel logs

#### Monthly
- [ ] Review and archive old reports (>90 days)
- [ ] Vacuum and analyze tables: `VACUUM ANALYZE;`
- [ ] Review forecast accuracy trends: `SELECT * FROM forecast_accuracy_samples;`

#### Quarterly
- [ ] Rotate database credentials
- [ ] Review and optimize slow queries
- [ ] Update materialized view definitions if schema changed

### Backup Strategy

**Supabase** (Automatic):
- Daily backups retained for 7 days (free tier)
- Point-in-time recovery (paid tiers)
- Manual backups: Settings → Database → Backups → Create Backup

**Railway** (Automatic):
- Daily snapshots retained for 7 days
- Manual snapshots: Dashboard → Database → Snapshots

**Self-Hosted**:
```bash
# Create backup
pg_dump "$BENCHBOT_PG_CONNECTION_STRING" > benchbot_backup_$(date +%Y%m%d).sql

# Restore backup
psql "$BENCHBOT_PG_CONNECTION_STRING" < benchbot_backup_20250101.sql
```

### Health Monitoring

**API Health Check**:
```bash
# System health with database connection check
curl https://your-domain.vercel.app/api/health

# Dedicated database health
curl https://your-domain.vercel.app/api/health/db
```

**Expected Response**:
```json
{
  "ok": true,
  "pool": {
    "total": 5,
    "idle": 3,
    "waiting": 0
  },
  "timestamp": "2025-10-21T12:00:00Z"
}
```

---

## Additional Resources

- **Main Documentation**: [DEPLOYMENT.md](../DEPLOYMENT.md) - Complete deployment guide
- **Environment Variables**: [ENVIRONMENT_VARIABLES.md](../ENVIRONMENT_VARIABLES.md) - Database configuration reference
- **Migration Guide**: [DB_MIGRATION_RUNBOOK.md](./DB_MIGRATION_RUNBOOK.md) - Detailed migration procedures
- **Architecture**: [ARCHITECTURE.md](../ARCHITECTURE.md) - Database architecture overview
- **PostgreSQL Docs**: https://www.postgresql.org/docs/15/

---

## Need Help?

**Common Questions**:
1. **Q**: Can I use MySQL instead of PostgreSQL?
   **A**: No, BenchBot requires PostgreSQL-specific features (materialized views, JSONB, CTEs).

2. **Q**: How do I reset my database?
   **A**: Drop all tables (`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`), then re-run schema.sql and migrations.

3. **Q**: Can I run multiple environments (dev/staging/prod)?
   **A**: Yes! Use separate databases for each environment with different connection strings.

4. **Q**: How do I migrate from one provider to another?
   **A**: Use `pg_dump` to export from old database, `psql` to import to new database.

---

**Last Updated**: October 21, 2025
**Schema Version**: 11 (migrations 001-011)

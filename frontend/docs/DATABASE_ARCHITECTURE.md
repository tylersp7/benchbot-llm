# Database Architecture: Metrics Tables

## Overview

The system uses two primary tables for storing advertising metrics data. This is an intentional design to support multiple data ingestion pathways while maintaining backwards compatibility.

## Tables

### `facts_daily` (Legacy/CSV Pipeline)

**Purpose**: Primary storage for CSV-uploaded advertising data.

**Schema** (wide format):

```sql
facts_daily (
  id,
  org_id,
  account_id,
  campaign_id,
  day,
  spend,
  impressions,
  clicks,
  leads,
  conversions,
  revenue,
  source,
  ...
)
```

**Data Flow**:

```
CSV Upload → staging_rows → merge_upload() → facts_daily + normalized_metrics_unified
```

**Used By**:

- `lib/ingest/orchestrator.ts` - Summary DTO generation
- `lib/ingest/accuracy.ts` - Forecast accuracy tracking
- `lib/server/transfer-learning.ts` - Cross-org learning
- `lib/server/analyst-notes-llm.ts` - AI analyst notes
- `pages/api/cron/industry-baselines.ts` - Industry benchmarks

### `normalized_metrics_unified` (New/OAuth Pipeline)

**Purpose**: Normalized storage for OAuth-connected data sources (Google Ads, Meta, etc.) and CSV uploads (via `merge_upload`).

**Schema** (narrow/EAV format):

```sql
normalized_metrics_unified (
  id,
  org_id,
  date,
  channel,
  metric_type,    -- 'spend', 'clicks', 'conversions', etc.
  metric_value,
  source_provider_id,
  geo,
  ...
)
```

**Data Flow**:

```
OAuth Connection → API Fetch → Normalization → normalized_metrics_unified
```

**Used By**:

- `lib/server/normalization.ts` - OAuth data persistence
- `pages/api/dashboard/simplified-data.ts` - Dashboard metrics
- `pages/api/dashboard/geo-performance.ts` - Geographic data
- `pages/api/generate-report-db.ts` - Report generation
- `lib/server/benchmarks.ts` - Benchmark calculations
- `lib/forecasting.ts` - Forecasting engine

## Query Pattern: Unified Access

When querying metrics data, use the **fallback pattern** to access both data sources:

```typescript
// 1. Try normalized_metrics_unified first (preferred)
const normalized = await client.query(
  `
  SELECT SUM(metric_value) AS value
  FROM normalized_metrics_unified
  WHERE org_id = $1
    AND metric_type = $2
    AND date BETWEEN $3 AND $4
  GROUP BY date
`,
  [orgId, metricKey, start, end]
);

if (normalized.rowCount > 0) {
  return normalized.rows;
}

// 2. Fallback to facts_daily for backwards compatibility
const legacy = await client.query(
  `
  SELECT SUM(${metricColumn}) AS value
  FROM facts_daily
  WHERE org_id = $1
    AND day BETWEEN $2 AND $3
  GROUP BY day
`,
  [orgId, start, end]
);

return legacy.rows;
```

**Reference Implementation**: `lib/ingest/forecast.ts:queryMetricSeries()`

## Why Two Tables?

1. **Different Data Sources**: CSV uploads vs. OAuth API connections
2. **Different Schemas**: Wide format (easier for CSV) vs. narrow format (better for diverse channels)
3. **Backwards Compatibility**: Existing CSV workflows continue to work
4. **Performance**: Each table optimized for its access patterns

## Migration Path

The long-term strategy is to:

1. **Dual-Write** (Current): `merge_upload()` writes to both `facts_daily` and `normalized_metrics_unified`
2. **Consistent Queries**: Use the fallback pattern in all queries
3. **Gradual Migration**: As OAuth connections replace CSV uploads, `facts_daily` usage naturally decreases

## Audit Notes (New Org + First Upload)

Findings from the onboarding + ingestion audit for a brand-new user/org:

**Confirmed Data Paths**

- Clerk webhooks create `orgs`, `user_profiles`, and `memberships` (`pages/api/webhooks/clerk.ts`).
- Onboarding APIs backfill minimal `orgs`/`user_profiles` to prevent webhook race conditions (`pages/api/onboarding/answers.ts`, `lib/server/identity.ts`).
- CSV uploads write `csv_uploads` + `csv_rows_staging` and call `merge_upload()` to populate `facts_daily` and `normalized_metrics_unified` (`pages/api/uploads/csv.ts`, `migrations/096_update_merge_upload_normalize.sql`).

**Gaps to Fix**

1. **Onboarding still assigns Pro in multiple places**:
   - `components/simplified/EssentialsOnboarding.tsx` sends `mode: "pro"` for advanced users.
   - `components/OnboardingForm.tsx` posts `mode` based on experience level.
   - `pages/api/dashboard/auto-generate.ts` maps `experience_level` → `pro`.
2. **Tier lookup bug**: `lib/server/tier-limits.ts` queries `orgs.id` but schema uses `orgs.org_id`, so tier gating can silently fail.

**Expected Target**

- New users default to Essentials unless billing tier is Pro/Enterprise.
- Tier gating should use `subscription_tier` consistently and match `orgs.org_id`.

## Adding New Queries

When writing new queries that need metrics data:

1. **Prefer `normalized_metrics_unified`** as the primary source
2. **Add fallback to `facts_daily`** for orgs that only use CSV uploads
3. **Document which table(s)** your code accesses

## Metric Type Mapping

| Wide Column (facts_daily) | Narrow Type (normalized_metrics_unified) |
| ------------------------- | ---------------------------------------- |
| `spend`                   | `'spend'`                                |
| `impressions`             | `'impressions'`                          |
| `clicks`                  | `'clicks'`                               |
| `leads`                   | `'leads'`                                |
| `conversions`             | `'conversions'`                          |
| `revenue`                 | `'revenue'`                              |

---

## Platform Forecasting Tables

Added in migrations `060_platform_forecasting.sql` and `061_platform_forecast_accuracy.sql`.

### `platform_forecast_runs`

**Purpose**: Stores per-platform forecast runs for cross-platform comparison and recommendation.

**Schema**:

```sql
platform_forecast_runs (
  id UUID PRIMARY KEY,
  org_id TEXT NOT NULL,
  platform TEXT NOT NULL,           -- 'google_ads', 'meta_ads', etc.
  metric TEXT NOT NULL,             -- 'spend', 'conversions', 'roas'
  horizon_days INTEGER NOT NULL,
  issued_at TIMESTAMPTZ,
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  model_used TEXT NOT NULL,
  confidence NUMERIC(5,4),
  forecast_json JSONB NOT NULL,     -- {p10: [], p50: [], p90: []}
  explainability_json JSONB,
  external_signals_applied BOOLEAN,
  signal_adjustment_factor NUMERIC(6,4)
)
```

**Used By**:

- `lib/server/platform-forecaster.ts` - Stores forecast results
- `pages/api/forecast/recommendations.ts` - Retrieves platform rankings

### `platform_rankings`

**Purpose**: Caches computed platform rankings for efficient retrieval.

**Schema**:

```sql
platform_rankings (
  id UUID PRIMARY KEY,
  org_id TEXT NOT NULL,
  metric TEXT NOT NULL,
  issued_at TIMESTAMPTZ,
  rankings_json JSONB NOT NULL,     -- Array of ranked platforms with scores
  methodology TEXT,
  data_window_days INTEGER
)
```

**Used By**:

- `lib/server/platform-comparator.ts` - Stores and retrieves rankings
- `pages/api/forecast/recommendations.ts` - Checks for cached rankings

### `industry_benchmarks_by_platform`

**Purpose**: Platform-specific industry benchmarks for comparison and delta calculation.

**Schema**:

```sql
industry_benchmarks_by_platform (
  id SERIAL PRIMARY KEY,
  industry TEXT NOT NULL,
  geo TEXT NOT NULL DEFAULT 'US',
  platform TEXT NOT NULL,
  metric_type TEXT NOT NULL,        -- 'cpa', 'roas', 'ctr', 'cvr'
  p25 DOUBLE PRECISION,
  p50 DOUBLE PRECISION,             -- Median benchmark
  p75 DOUBLE PRECISION,
  p90 DOUBLE PRECISION,
  sample_size INTEGER
)
```

**Used By**:

- `lib/server/platform-comparator.ts` - Calculates industry deltas
- `lib/server/suitability-advisor.ts` - Provides industry-based guidance

### `platform_forecast_accuracy_samples`

**Purpose**: Tracks forecast accuracy per platform for confidence calibration.

**Schema**:

```sql
platform_forecast_accuracy_samples (
  id UUID PRIMARY KEY,
  org_id TEXT NOT NULL,
  platform_forecast_run_id UUID REFERENCES platform_forecast_runs(id),
  platform TEXT NOT NULL,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL,
  target_start DATE NOT NULL,
  target_end DATE NOT NULL,
  status TEXT NOT NULL,             -- 'pending', 'partial', 'complete'
  mape NUMERIC(12,6),
  smape NUMERIC(12,6),
  crps NUMERIC(18,6),
  interval_coverage NUMERIC(6,4),
  actual_total NUMERIC(18,6),
  forecast_total_p50 NUMERIC(18,6)
)
```

**Data Flow**:

```
Platform Forecast → platform_forecast_runs → platform_forecast_accuracy_samples (pending)
                                                     ↓
Cron Job (daily) ← normalized_metrics_unified → Calculate Accuracy → Update status='complete'
```

**Used By**:

- `lib/server/platform-forecaster.ts` - Creates samples when forecasts are issued
- `lib/server/platform-forecast-accuracy.ts` - Processes pending samples
- `pages/api/cron/platform-forecast-accuracy.ts` - Scheduled processing

### `platform_accuracy_summary` (View)

**Purpose**: Aggregated accuracy metrics per platform for quick lookups.

**Used By**:

- `lib/server/platform-forecast-accuracy.ts` - Confidence calibration

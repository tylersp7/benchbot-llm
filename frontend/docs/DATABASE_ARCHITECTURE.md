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
CSV Upload → staging_rows → merge_upload() → facts_daily
```

**Used By**:
- `lib/ingest/orchestrator.ts` - Summary DTO generation
- `lib/ingest/accuracy.ts` - Forecast accuracy tracking
- `lib/server/transfer-learning.ts` - Cross-org learning
- `lib/server/analyst-notes-llm.ts` - AI analyst notes
- `pages/api/cron/industry-baselines.ts` - Industry benchmarks

### `normalized_metrics_unified` (New/OAuth Pipeline)

**Purpose**: Normalized storage for OAuth-connected data sources (Google Ads, Meta, etc.)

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
const normalized = await client.query(`
  SELECT SUM(metric_value) AS value
  FROM normalized_metrics_unified
  WHERE org_id = $1
    AND metric_type = $2
    AND date BETWEEN $3 AND $4
  GROUP BY date
`, [orgId, metricKey, start, end]);

if (normalized.rowCount > 0) {
  return normalized.rows;
}

// 2. Fallback to facts_daily for backwards compatibility
const legacy = await client.query(`
  SELECT SUM(${metricColumn}) AS value
  FROM facts_daily
  WHERE org_id = $1
    AND day BETWEEN $2 AND $3
  GROUP BY day
`, [orgId, start, end]);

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

1. **Dual-Write** (Future): Modify `merge_upload()` to also write to `normalized_metrics_unified`
2. **Consistent Queries**: Use the fallback pattern in all queries
3. **Gradual Migration**: As OAuth connections replace CSV uploads, `facts_daily` usage naturally decreases

## Adding New Queries

When writing new queries that need metrics data:

1. **Prefer `normalized_metrics_unified`** as the primary source
2. **Add fallback to `facts_daily`** for orgs that only use CSV uploads
3. **Document which table(s)** your code accesses

## Metric Type Mapping

| Wide Column (facts_daily) | Narrow Type (normalized_metrics_unified) |
|---------------------------|------------------------------------------|
| `spend`                   | `'spend'`                                |
| `impressions`             | `'impressions'`                          |
| `clicks`                  | `'clicks'`                               |
| `leads`                   | `'leads'`                                |
| `conversions`             | `'conversions'`                          |
| `revenue`                 | `'revenue'`                              |

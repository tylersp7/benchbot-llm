# BenchBot Observability Guide

This document describes the telemetry and observability infrastructure for BenchBot, enabling monitoring via log drains (Grafana, Datadog, etc.) and structured event analytics.

## Table of Contents

- [Telemetry Event Catalog](#telemetry-event-catalog)
- [Integration Points](#integration-points)
- [Log Drain Configuration](#log-drain-configuration)
- [Dashboard Queries](#dashboard-queries)
- [Alerting Recommendations](#alerting-recommendations)

## Telemetry Event Catalog

All telemetry events are emitted as single-line JSON objects with ISO 8601 timestamps.

### Event Types

| Event                 | Description                               | Key Fields                                               |
| --------------------- | ----------------------------------------- | -------------------------------------------------------- |
| `metric_suppressed`   | Metric hidden due to data quality         | `orgId`, `metric`, `reason`, `severity`                  |
| `readiness_warning`   | Data insufficient for metrics/forecasting | `orgId`, `metric`, `readinessState`, `reason`            |
| `confidence_adjusted` | Confidence score modified by accuracy     | `orgId`, `metric`, `baseScore`, `adjustedScore`, `delta` |
| `forecast_generated`  | Forecast computation completed            | `orgId`, `metric`, `model`, `horizon`, `confidence`      |
| `external_fetch`      | External signal fetch (success/error)     | `orgId`, `source`, `status`, `durationMs`                |
| `cron_run`            | Cron job completed                        | `jobName`, `status`, `durationMs`, `processed`           |
| `cron_error`          | Cron job failed                           | `jobName`, `error`, `durationMs`                         |

### Event Schemas

#### metric_suppressed

```json
{
  "evt": "metric_suppressed",
  "orgId": "org_123",
  "metric": "leads",
  "periodStart": "2025-01-01",
  "periodEnd": "2025-01-31",
  "reason": "low_sample_size",
  "severity": "block",
  "ts": "2025-01-07T12:34:56.789Z"
}
```

#### readiness_warning

```json
{
  "evt": "readiness_warning",
  "orgId": "org_123",
  "metric": "CPL",
  "readinessState": "gathering",
  "reason": "insufficient_leads",
  "currentValue": 2,
  "requiredValue": 5,
  "ts": "2025-01-07T12:34:56.789Z"
}
```

**Readiness States:**

- `gathering`: Critical data missing (no leads, no conversions)
- `limited`: Partial data available, limited reliability
- `ready`: Sufficient data for reliable metrics

#### confidence_adjusted

```json
{
  "evt": "confidence_adjusted",
  "orgId": "org_123",
  "metric": "leads",
  "baseScore": 85,
  "adjustedScore": 75,
  "delta": -10,
  "reasons": ["forecast_error", "interval_coverage"],
  "ts": "2025-01-07T12:34:56.789Z"
}
```

**Adjustment Reasons:**

- `forecast_error`: MAPE-based penalty applied
- `interval_coverage`: Prediction interval coverage penalty
- `reliability_cap`: Capped due to data quality warnings

#### forecast_generated

```json
{
  "evt": "forecast_generated",
  "orgId": "org_123",
  "metric": "leads",
  "model": "moving_average",
  "horizon": 30,
  "confidence": 0.85,
  "durationMs": 1250,
  "externalSignalsUsed": false,
  "ts": "2025-01-07T12:34:56.789Z"
}
```

#### external_fetch

```json
{
  "evt": "external_fetch",
  "orgId": "system",
  "source": "gtrends",
  "status": "success",
  "durationMs": 1250,
  "signalCount": 5,
  "ts": "2025-01-07T12:34:56.789Z"
}
```

**Sources:** `gtrends`, `semrush`, `moz`, `ahrefs`, `similarweb`, `wikipedia`, `fred`, `bls`, `census`

#### cron_run

```json
{
  "evt": "cron_run",
  "jobName": "forecast-accuracy",
  "status": "success",
  "durationMs": 3500,
  "processed": 12,
  "ts": "2025-01-07T12:34:56.789Z"
}
```

#### cron_error

```json
{
  "evt": "cron_error",
  "jobName": "forecast-accuracy",
  "error": "Database connection timeout",
  "durationMs": 5000,
  "status": "error",
  "ts": "2025-01-07T12:34:56.789Z"
}
```

## Integration Points

### Report Generation (`lib/server/reporting.ts`)

- `emitReadinessWarning()` - After calculating global readiness
- `emitMetricSuppressed()` - When metrics are hidden due to data quality
- `emitForecastGenerated()` - After forecast computation completes

### Accuracy Integration (`lib/accuracy-integration.ts`)

- `emitConfidenceAdjusted()` - When forecast confidence is adjusted

### External Signals (`lib/external/live-config.ts`)

- `emitExternalFetch()` - On external API fetch errors/fallbacks

### Cron Jobs (`lib/cron-middleware.ts`)

- `emitCronRun()` - On successful cron job completion
- `emitCronError()` - On cron job failure

## Log Drain Configuration

### Vercel Log Drain

Configure in Vercel project settings to forward logs to your observability platform.

### Grafana Loki

Filter by event type:

```
{job="benchbot"} | json | evt="forecast_generated"
```

### Datadog

Parse JSON logs and create facets for:

- `evt` (event type)
- `orgId` (organization)
- `metric` (metric name)
- `status` (success/error)

## Dashboard Queries

### Forecast Trust Score

Track average confidence over time by organization:

```sql
SELECT
  orgId,
  AVG(confidence) as avg_confidence,
  COUNT(*) as forecast_count
FROM telemetry
WHERE evt = 'forecast_generated'
  AND ts >= NOW() - INTERVAL '7 days'
GROUP BY orgId
```

### Data Quality Trends

Track readiness warnings by state:

```sql
SELECT
  readinessState,
  COUNT(*) as count
FROM telemetry
WHERE evt = 'readiness_warning'
  AND ts >= NOW() - INTERVAL '24 hours'
GROUP BY readinessState
```

### External Signal Reliability

Track external fetch success rates:

```sql
SELECT
  source,
  SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successes,
  SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as errors,
  AVG(durationMs) as avg_duration_ms
FROM telemetry
WHERE evt = 'external_fetch'
  AND ts >= NOW() - INTERVAL '24 hours'
GROUP BY source
```

### Cron Job Health

Monitor cron job reliability:

```sql
SELECT
  jobName,
  status,
  COUNT(*) as runs,
  AVG(durationMs) as avg_duration_ms
FROM telemetry
WHERE evt IN ('cron_run', 'cron_error')
  AND ts >= NOW() - INTERVAL '24 hours'
GROUP BY jobName, status
```

## Alerting Recommendations

### Critical Alerts

1. **Cron failures** - Alert when `cron_error` count > 0 in 5 minutes
2. **External signal outages** - Alert when `external_fetch` error rate > 50% for any source
3. **Data gathering state** - Alert when org in `gathering` state for > 48 hours

### Warning Alerts

1. **Low confidence forecasts** - Alert when avg confidence < 0.5 for any org
2. **High confidence adjustments** - Alert when `delta` < -20 in `confidence_adjusted`
3. **Slow cron jobs** - Alert when `durationMs` > 60000 for any cron job

### Informational

1. **Metric suppression trends** - Daily summary of suppressed metrics
2. **Forecast generation rate** - Track forecasts per org per day

## Usage Example

```typescript
import { emitForecastGenerated, emitReadinessWarning } from "@/lib/telemetry";

// Emit when forecast completes
emitForecastGenerated({
  orgId: "org_123",
  metric: "leads",
  model: "moving_average",
  horizon: 30,
  confidence: 0.85,
  durationMs: 1250,
});

// Emit when data is insufficient
emitReadinessWarning({
  orgId: "org_123",
  metric: "CPL",
  readinessState: "gathering",
  reason: "insufficient_leads",
  currentValue: 2,
  requiredValue: 5,
});
```

## Related Documentation

- [TESTING.md](./TESTING.md) - Testing guidelines including telemetry tests
- [TECHNICAL_DEBT_BACKLOG.md](./TECHNICAL_DEBT_BACKLOG.md) - Tech debt tracking
- [lib/telemetry.ts](../lib/telemetry.ts) - Telemetry module implementation

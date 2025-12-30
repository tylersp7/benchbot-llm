# BenchBot Log Queries

Structured log queries for various observability platforms.

## Log Format

BenchBot emits structured JSON logs to stdout:

```json
{
  "evt": "cron_run",
  "jobName": "external-advance",
  "status": "success",
  "durationMs": 1234,
  "processed": 10,
  "ts": "2025-01-01T00:00:00.000Z"
}
```

## Vercel Log Drains

### CloudWatch Logs Insights

```sql
-- Cron job summary (last 24h)
fields @timestamp, evt, jobName, status, durationMs
| filter evt = "cron_run"
| stats count() as total,
        count_if(status = "success") as success,
        count_if(status = "error") as errors,
        avg(durationMs) as avg_duration
  by jobName
| sort total desc

-- Failed cron jobs
fields @timestamp, jobName, error, durationMs
| filter evt = "cron_error"
| sort @timestamp desc
| limit 50

-- External fetch performance
fields @timestamp, source, status, durationMs, signalCount
| filter evt = "external_fetch"
| stats count() as fetches,
        avg(durationMs) as avg_latency,
        sum(signalCount) as total_signals
  by source
| sort avg_latency desc

-- Data quality issues
fields @timestamp, orgId, metric, severity, reason
| filter evt = "metric_suppressed" and severity = "block"
| sort @timestamp desc
| limit 100

-- Forecast generation metrics
fields @timestamp, orgId, metric, model, confidence, durationMs
| filter evt = "forecast_generated"
| stats avg(confidence) as avg_confidence,
        avg(durationMs) as avg_duration,
        count() as forecasts
  by model
| sort forecasts desc
```

### Datadog Log Search

```
# All cron events
evt:cron_run OR evt:cron_error

# Failed cron jobs
evt:cron_run status:error

# Slow cron jobs (>60s)
evt:cron_run @durationMs:>60000

# External fetch errors by source
evt:external_fetch status:error | group by @source

# Low confidence forecasts
evt:forecast_generated @confidence:<0.6

# Data quality blocks by org
evt:metric_suppressed severity:block | group by @orgId

# Confidence adjustments with large deltas
evt:confidence_adjusted @delta:<-10
```

### Grafana Loki LogQL

```logql
# Cron job errors
{app="benchbot"} |= "cron_error" | json | line_format "{{.jobName}}: {{.error}}"

# Cron duration histogram
sum by (jobName) (
  rate({app="benchbot"} |= "cron_run" | json | unwrap durationMs [5m])
)

# External fetch success rate
sum(rate({app="benchbot"} |= "external_fetch" | json | status="success" [1h]))
/
sum(rate({app="benchbot"} |= "external_fetch" | json [1h]))

# Forecast confidence over time
avg_over_time({app="benchbot"} |= "forecast_generated" | json | unwrap confidence [1h])
```

## Supabase/Postgres Audit Logs

For events that are written to the database:

```sql
-- Recent audit log entries
SELECT
  created_at,
  org_id,
  user_id,
  action,
  resource,
  meta
FROM audit_log
WHERE created_at >= NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC
LIMIT 100;

-- Actions by type
SELECT
  action,
  COUNT(*) as count,
  COUNT(DISTINCT org_id) as unique_orgs
FROM audit_log
WHERE created_at >= NOW() - INTERVAL '7 days'
GROUP BY action
ORDER BY count DESC;

-- User activity
SELECT
  user_id,
  COUNT(*) as actions,
  array_agg(DISTINCT action) as action_types
FROM audit_log
WHERE created_at >= NOW() - INTERVAL '24 hours'
GROUP BY user_id
ORDER BY actions DESC;
```

## Alert Conditions

### Critical Alerts

| Condition | Query | Threshold |
|-----------|-------|-----------|
| No cron activity | `count(evt:cron_run) in 12h` | < 1 |
| High error rate | `count(evt:cron_error) / count(evt:cron_run) in 1h` | > 20% |
| All external sources failing | `count(evt:external_fetch status:error) in 1h` | > 10 |

### Warning Alerts

| Condition | Query | Threshold |
|-----------|-------|-----------|
| Slow cron jobs | `avg(@durationMs where evt:cron_run) in 15m` | > 120000 |
| Low forecast confidence | `avg(@confidence where evt:forecast_generated) in 6h` | < 0.6 |
| Data quality blocks | `count(evt:metric_suppressed severity:block) in 24h` | > 10 |

## Dashboard Links

- **Grafana**: Import `grafana-dashboards.json`
- **Datadog**: Import monitors from `datadog-monitors.json`
- **CloudWatch**: Create Insights queries from examples above

## Metrics to Track

### SLIs (Service Level Indicators)

| SLI | Target | Measurement |
|-----|--------|-------------|
| Cron job success rate | > 99% | `success / total` |
| External fetch availability | > 95% | `success / total per source` |
| Forecast generation latency | < 5s p95 | `durationMs` |
| API response time | < 3s p95 | APM traces |

### SLOs (Service Level Objectives)

| SLO | Objective | Error Budget |
|-----|-----------|--------------|
| Cron reliability | 99.5% over 30 days | 3.6 hours downtime |
| Forecast accuracy | > 80% coverage | N/A |
| Data freshness | < 6h lag | N/A |

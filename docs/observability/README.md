# BenchBot Observability Setup

This directory contains dashboard configurations and setup guides for monitoring BenchBot.

## Contents

| File | Purpose |
|------|---------|
| `grafana-dashboards.json` | Grafana dashboard JSON (import into Grafana) |
| `datadog-monitors.json` | Datadog monitor definitions |
| `log-queries.md` | Log parsing queries for Vercel/CloudWatch |

## Quick Start

### Grafana Setup

1. **Data Source**: Add PostgreSQL data source pointing to your Supabase/Postgres instance
2. **Import Dashboard**: Import `grafana-dashboards.json` via Grafana UI
3. **Configure Variables**: Set `org_id` variable to filter by organization

### Datadog Setup

1. **Log Integration**: Configure Vercel log drain to Datadog
2. **Import Monitors**: Use Datadog API to create monitors from `datadog-monitors.json`
3. **APM**: Install `dd-trace` for Node.js tracing (optional)

### Log-Based Dashboards

BenchBot emits structured JSON logs with these event types:

| Event | Fields | Use Case |
|-------|--------|----------|
| `cron_run` | jobName, status, durationMs, processed | Cron job monitoring |
| `cron_error` | jobName, error, durationMs | Cron failure alerting |
| `external_fetch` | orgId, source, status, durationMs, signalCount | External API health |
| `forecast_generated` | orgId, metric, model, confidence, durationMs | Forecast performance |
| `metric_suppressed` | orgId, metric, reason, severity | Data quality tracking |
| `readiness_warning` | orgId, metric, readinessState, reason | Data readiness monitoring |
| `confidence_adjusted` | orgId, metric, baseScore, adjustedScore, delta | Confidence tracking |

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Vercel Logs   │───▶│  Log Aggregator  │───▶│ Grafana/Datadog │
│  (structured)   │    │ (CloudWatch/DD)  │    │   Dashboards    │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌──────────────────┐
                       │  Alert Rules     │
                       │  (PagerDuty/     │
                       │   Slack/Email)   │
                       └──────────────────┘
```

## Alert Thresholds

| Metric | Warning | Critical |
|--------|---------|----------|
| Cron job duration | > 60s | > 300s |
| Cron error rate | > 5% | > 20% |
| External fetch latency | > 5s | > 15s |
| Forecast confidence | < 70% | < 50% |
| Data quality blocks | > 2/day | > 10/day |

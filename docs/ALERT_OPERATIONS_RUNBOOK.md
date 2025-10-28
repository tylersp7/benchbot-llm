# Alert Management Operations Runbook

**Last Updated**: October 27, 2025
**Owner**: Operations Team
**Status**: Production-Ready

## Table of Contents

1. [Overview](#overview)
2. [Alert System Architecture](#alert-system-architecture)
3. [Day-to-Day Operations](#day-to-day-operations)
4. [Alert Configuration](#alert-configuration)
5. [Troubleshooting](#troubleshooting)
6. [Maintenance Tasks](#maintenance-tasks)
7. [Monitoring & Metrics](#monitoring--metrics)
8. [Escalation Procedures](#escalation-procedures)

---

## Overview

### Purpose

The BenchBot Alert Management System provides automated monitoring of forecast accuracy degradation across all organizations. This runbook guides operations teams through configuration, monitoring, troubleshooting, and maintenance tasks.

### Key Components

- **Telemetry Service**: Tracks forecast performance metrics
- **Alerting Service**: Detects degradation and sends notifications
- **Cron Jobs**: Automated accuracy checks and cleanup
- **Admin Dashboard**: UI for viewing alerts and configuration
- **Organization Settings**: Per-org customizable alert preferences

---

## Alert System Architecture

### Data Flow

```
1. Forecast runs complete → Metrics stored in forecast_metrics table
2. Cron job (/api/cron/check-accuracy-alerts) runs daily at 6:00 AM UTC
3. Telemetry service compares recent (7d) vs baseline (30-7d) MAE
4. If degradation > threshold: Alert created in forecast_accuracy_alerts
5. Alerting service sends notifications via configured channels
6. Alerts visible in Admin Dashboard → Alerts tab
```

### Database Tables

- `org_settings`: Alert configuration per organization
- `forecast_accuracy_alerts`: Active and historical alerts
- `forecast_metrics`: Forecast performance data (MAE, sMAPE, coverage)
- `job_ledger`: Cron job execution tracking

### Notification Channels

- **Email** (via Resend): Professional HTML templates (per-org configuration)
- **Slack**: Rich Block Kit messages with action buttons (per-org configuration)
- **Zenduty**: Platform-level incident management (global ZENDUTY_WEBHOOK_URL env var)
- **Generic Webhook**: Custom JSON payloads for other integrations (per-org configuration)

---

## Day-to-Day Operations

### Morning Checklist (Daily)

1. **Review Alert Dashboard**
   - Navigate to `/admin` → Alerts tab
   - Check for new critical alerts (red badges)
   - Review warning alerts (yellow badges) for trends

2. **Check Cron Job Status**
   - Navigate to `/admin` → Jobs tab
   - Verify `accuracy_alert_check` completed successfully
   - Review orgs checked, alerts triggered, notifications sent

3. **Review Notification Delivery**
   - Check email inbox for alert emails
   - Verify Slack channel received messages (if configured)
   - Confirm Zenduty incidents created (if configured)

### Weekly Tasks

1. **Alert Volume Analysis**
   - Run query to check alert trends:
     ```sql
     SELECT
       DATE_TRUNC('week', created_at) AS week,
       severity,
       COUNT(*) AS alert_count
     FROM forecast_accuracy_alerts
     WHERE created_at > NOW() - INTERVAL '30 days'
       AND archived_at IS NULL
     GROUP BY 1, 2
     ORDER BY 1 DESC, 2;
     ```

2. **Review Resolved Alerts**
   - Check which alerts auto-resolved (accuracy improved)
   - Identify patterns in resolution times

3. **Org Configuration Audit**
   - Verify all active orgs have alert email configured
   - Check for orgs with alerts disabled (investigate why)

### Monthly Tasks

1. **Cleanup Job Review**
   - Verify weekly cleanup job running successfully
   - Check archived alert counts and storage usage
   - Review hard-deleted alert counts

2. **Threshold Tuning**
   - Analyze false positive rate (alerts that resolved quickly)
   - Consider adjusting org-specific thresholds
   - Document threshold changes and rationale

---

## Alert Configuration

### Configure Organization Alert Settings

**Admin UI Method** (Recommended):

1. Navigate to `/admin` → Alerts tab
2. Scroll to "Alert Settings" card
3. Configure:
   - **Master Enable/Disable**: Toggle all alerts for the org
   - **Alert Threshold**: % degradation before alerting (default: 20%)
   - **Notification Preferences**: Warning vs critical alerts
   - **Email Address**: Primary notification email (per-org)
   - **Slack Webhook**: For Slack channel integration (per-org)
   - **Generic Webhook**: Custom integrations (per-org)

   **Note**: Zenduty is configured at the platform level via `ZENDUTY_WEBHOOK_URL` environment variable, not per-org.
4. Click "Save Settings"
5. Verify masked URLs displayed correctly

**API Method**:

```bash
# Get current settings
curl -X GET \
  https://benchbot.ai/api/admin/settings/alerts \
  -H "Authorization: Bearer <token>"

# Update settings
curl -X POST \
  https://benchbot.ai/api/admin/settings/alerts \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "alertEmail": "ops@example.com",
    "alertSlackWebhookUrl": "https://hooks.slack.com/services/...",
    "alertThresholdPercent": 25,
    "alertEnabled": true,
    "notifyOnWarning": true,
    "notifyOnCritical": true
  }'
```

### Configure Slack Integration

1. **Create Slack Incoming Webhook**:
   - Go to Slack Apps → Incoming Webhooks
   - Click "Add New Webhook to Workspace"
   - Select channel (e.g., `#benchbot-alerts`)
   - Copy webhook URL

2. **Add to BenchBot**:
   - Paste URL into "Slack Webhook URL" field in Admin Dashboard
   - Save settings
   - Trigger test alert to verify delivery

### Configure Zenduty Integration (Platform-Level)

**IMPORTANT**: Zenduty is configured at the platform level for BenchBot operations team, not per-organization.

1. **Get Webhook URL**:
   - Zenduty → Services → Your Service → Integrations
   - Add "Generic Integration"
   - Copy webhook URL (format: `https://events.zenduty.com/integration/{account_id}/generic/{integration-key}/`)

2. **Add to Vercel Environment Variables**:
   - Navigate to Vercel dashboard → Project → Settings → Environment Variables
   - Add new variable:
     - Name: `ZENDUTY_WEBHOOK_URL`
     - Value: `https://events.zenduty.com/integration/.../generic/...`
   - Deploy to apply changes

3. **Verify**:
   - Trigger a test alert from any organization
   - Check Zenduty dashboard for incident creation
   - All org alerts will now route to this centralized Zenduty service

---

## Troubleshooting

### Alert Not Sending

**Symptoms**: Degradation detected but no notification received

**Diagnosis**:

1. Check org settings:
   ```sql
   SELECT * FROM org_settings WHERE org_id = '<org_id>';
   ```

2. Verify `alert_enabled = true`
3. Check email/webhook URL configured
4. Review job ledger for errors:
   ```sql
   SELECT * FROM job_ledger
   WHERE job_type = 'accuracy_alert_check'
   ORDER BY created_at DESC
   LIMIT 5;
   ```

**Resolution**:

- If `alert_enabled = false`: Enable in Admin Dashboard
- If email/webhook missing: Configure in settings
- If job failed: Check error message in `error_message` column

### False Positive Alerts

**Symptoms**: Alerts triggered but no actual degradation

**Diagnosis**:

1. Review forecast metrics:
   ```sql
   SELECT
     forecast_timestamp,
     mae,
     smape,
     coverage
   FROM forecast_metrics
   WHERE org_id = '<org_id>'
     AND metric_name = '<metric>'
   ORDER BY forecast_timestamp DESC
   LIMIT 30;
   ```

2. Check for data quality issues or anomalies

**Resolution**:

- Increase threshold for specific org (e.g., 20% → 30%)
- Investigate and fix data quality issues at source
- Document decision in alert resolution notes

### Cron Job Not Running

**Symptoms**: No alerts generated, job ledger has no recent entries

**Diagnosis**:

1. Check Vercel cron configuration:
   - Verify `vercel.json` includes cron entry
   - Check Vercel dashboard → Deployments → Cron Jobs

2. Test cron endpoint manually:
   ```bash
   curl -X GET \
     https://benchbot.ai/api/cron/check-accuracy-alerts \
     -H "X-Cron-Token: <token>"
   ```

**Resolution**:

- If not in `vercel.json`: Add cron entry and redeploy
- If unauthorized: Verify `X_CRON_TOKEN` env var set
- If failing: Check error logs in Sentry/Vercel

### Cleanup Job Deleting Too Much

**Symptoms**: Important alerts disappearing, retention period too short

**Diagnosis**:

1. Check cleanup job configuration:
   ```sql
   SELECT * FROM job_ledger
   WHERE job_type = 'alert_cleanup'
   ORDER BY created_at DESC
   LIMIT 1;
   ```

2. Review retention period in job params

**Resolution**:

- Default retention: 90 days (configurable)
- Increase retention: Pass `?retention=180` query param
- Restore from backups if critical alerts deleted

---

## Maintenance Tasks

### Enable Cron Jobs

**Accuracy Check Cron** (Production-Ready, Not Yet Registered):

1. Edit `vercel.json`:
   ```json
   {
     "crons": [{
       "path": "/api/cron/check-accuracy-alerts",
       "schedule": "0 6 * * *"
     }]
   }
   ```

2. Deploy to Vercel:
   ```bash
   git add vercel.json
   git commit -m "Enable accuracy alert cron job"
   git push
   ```

3. Verify in Vercel dashboard → Cron Jobs

**Cleanup Cron** (Optional):

```json
{
  "crons": [{
    "path": "/api/cron/cleanup-alerts",
    "schedule": "0 3 * * 0"
  }]
}
```

### Database Migrations

**Run Alert Archiving Migration**:

```bash
psql $BENCHBOT_PG_CONNECTION_STRING < postgres/migrations/017_alert_archiving.sql
```

**Verify Migration**:

```sql
-- Check archived_at column exists
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'forecast_accuracy_alerts'
  AND column_name = 'archived_at';

-- Check indexes created
SELECT indexname FROM pg_indexes
WHERE tablename = 'forecast_accuracy_alerts'
  AND indexname LIKE '%archive%';
```

### Manual Alert Resolution

**Resolve Single Alert**:

```bash
curl -X POST \
  https://benchbot.ai/api/alerts/<alert_id>/resolve \
  -H "Authorization: Bearer <admin_token>"
```

**Bulk Resolution** (SQL):

```sql
-- Resolve all warning alerts older than 7 days
UPDATE forecast_accuracy_alerts
SET resolved_at = NOW()
WHERE severity = 'warning'
  AND created_at < NOW() - INTERVAL '7 days'
  AND resolved_at IS NULL;
```

### Manual Cleanup

**Archive Old Resolved Alerts**:

```sql
-- Archive alerts resolved >90 days ago
UPDATE forecast_accuracy_alerts
SET archived_at = NOW()
WHERE resolved_at IS NOT NULL
  AND resolved_at < NOW() - INTERVAL '90 days'
  AND archived_at IS NULL;
```

**Hard Delete Old Archived Alerts**:

```sql
-- Delete archived alerts >365 days old
DELETE FROM forecast_accuracy_alerts
WHERE archived_at IS NOT NULL
  AND archived_at < NOW() - INTERVAL '365 days';
```

---

## Monitoring & Metrics

### Key Performance Indicators

1. **Alert Volume**
   - Total alerts per day/week
   - Critical vs warning ratio
   - Alert resolution time

2. **Notification Delivery**
   - Email delivery rate
   - Slack message success rate
   - Zenduty incident creation rate

3. **System Performance**
   - Cron job execution time
   - Alert detection latency
   - Database query performance

### Useful Queries

**Alert Summary Dashboard**:

```sql
-- Alert counts by severity and status
SELECT
  severity,
  CASE
    WHEN resolved_at IS NOT NULL THEN 'Resolved'
    WHEN archived_at IS NOT NULL THEN 'Archived'
    ELSE 'Active'
  END AS status,
  COUNT(*) AS count
FROM forecast_accuracy_alerts
WHERE created_at > NOW() - INTERVAL '30 days'
GROUP BY 1, 2
ORDER BY 1, 2;
```

**Top Alerting Organizations**:

```sql
-- Organizations with most alerts in last 30 days
SELECT
  o.org_name,
  COUNT(*) AS alert_count,
  SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical_count
FROM forecast_accuracy_alerts a
JOIN orgs o ON a.org_id = o.org_id
WHERE a.created_at > NOW() - INTERVAL '30 days'
  AND a.archived_at IS NULL
GROUP BY o.org_name
ORDER BY alert_count DESC
LIMIT 10;
```

**Alert Resolution Time**:

```sql
-- Average time to resolution
SELECT
  severity,
  AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) AS avg_hours_to_resolve
FROM forecast_accuracy_alerts
WHERE resolved_at IS NOT NULL
  AND created_at > NOW() - INTERVAL '30 days'
GROUP BY severity;
```

---

## Escalation Procedures

### Severity Levels

**Critical Alert (>40% degradation)**:
1. **Immediate**: Notify on-call engineer via Zenduty
2. **Within 1 hour**: Investigate root cause
3. **Within 4 hours**: Implement fix or mitigation
4. **Within 24 hours**: Post-mortem and prevention plan

**Warning Alert (20-40% degradation)**:
1. **Within 4 hours**: Review alert details
2. **Within 24 hours**: Investigate if pattern persists
3. **Within 3 days**: Implement fix or escalate to critical

### Escalation Contacts

- **L1 Support**: Operations team (Slack: `#benchbot-ops`)
- **L2 Engineering**: Platform team (Slack: `#benchbot-eng`)
- **L3 On-Call**: See Zenduty rotation schedule

### Communication Templates

**Slack Template**:

```
:alert: Forecast Accuracy Alert

**Org**: <org_name>
**Metric**: <metric>
**Severity**: <warning|critical>
**Degradation**: +<X>%
**Current MAE**: <value>
**Baseline MAE**: <value>

**Actions Taken**:
- [ ] Reviewed forecast data
- [ ] Investigated data quality
- [ ] Contacted customer

**Link**: https://benchbot.ai/admin?tab=alerts
```

---

## Appendix

### Configuration Reference

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `alert_enabled` | boolean | `true` | Master switch for all alerts |
| `alert_threshold_percent` | integer | `20` | % degradation threshold (1-100) |
| `notify_on_warning` | boolean | `true` | Send warning alerts (20-40%) |
| `notify_on_critical` | boolean | `true` | Send critical alerts (>40%) |
| `alert_email` | string | `null` | Email for notifications (per-org) |
| `alert_slack_webhook_url` | string | `null` | Slack incoming webhook (per-org) |
| `alert_webhook_url` | string | `null` | Generic webhook URL (per-org) |

**Note**: Zenduty is now platform-level via `ZENDUTY_WEBHOOK_URL` environment variable. The `alert_zenduty_webhook_url` database column exists for backward compatibility but is no longer used.

### Retention Policy

| Alert Type | Retention | Action |
|------------|-----------|--------|
| Unresolved | Indefinite | Keep until resolved |
| Resolved | 90 days | Archive (soft delete) |
| Archived | 365 days | Hard delete |

### API Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/api/admin/settings/alerts` | GET | ADMIN+ | Retrieve alert settings |
| `/api/admin/settings/alerts` | POST | ADMIN+ | Update alert settings |
| `/api/alerts/:id/resolve` | POST | ADMIN+ | Resolve single alert |
| `/api/cron/check-accuracy-alerts` | GET | Cron Token | Run accuracy check |
| `/api/cron/cleanup-alerts` | GET | Cron Token | Run cleanup job |

### Troubleshooting Quick Reference

| Issue | Quick Fix |
|-------|-----------|
| No alerts sending | Check `alert_enabled` in `org_settings` |
| Email not received | Verify `alert_email` configured, check spam |
| Slack not posting | Test webhook URL manually with `curl` |
| Zenduty not creating incidents | Verify `ZENDUTY_WEBHOOK_URL` env var set in Vercel |
| Too many false positives | Increase `alert_threshold_percent` for org |
| Cron job failing | Check `X_CRON_TOKEN` env var and authorization |
| Alerts disappearing | Check cleanup job retention period |

---

**Document Version**: 1.0
**Last Review**: October 27, 2025
**Next Review**: January 27, 2026

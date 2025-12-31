# A/B Testing Operations Runbook

**Last Updated**: December 30, 2025
**Owner**: Engineering Team
**Status**: Production-Ready

## Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [Day-to-Day Operations](#day-to-day-operations)
4. [Experiment Lifecycle](#experiment-lifecycle)
5. [Monitoring & Alerting](#monitoring--alerting)
6. [Troubleshooting](#troubleshooting)
7. [Maintenance Tasks](#maintenance-tasks)
8. [Emergency Procedures](#emergency-procedures)

---

## Overview

### Purpose

This runbook covers operational procedures for the FunnelLift A/B Testing infrastructure, specifically the Zero-Lead Guidance experiment. It guides teams through monitoring, troubleshooting, and maintenance tasks.

### Key Components

| Component | Location | Purpose |
|-----------|----------|---------|
| Experiment Config | `lib/guidance-experiment.ts` | Variant weights, messaging, tracking types |
| Variant Assignment | `assignGuidanceVariant()` | Deterministic org-to-variant mapping |
| Observation Queue | `lib/server/observation-queue.ts` | Resilient recording with retry |
| Enhanced Guidance API | `/api/guidance/enhanced` | Main endpoint with A/B integration |
| Results API | `/api/experiments/guidance-ab` | Statistical analysis endpoint |
| Database Tables | `ab_experiments`, `ab_experiment_observations` | Experiment data storage |

### Environment Variables

```bash
# Required for experiment activation
GUIDANCE_EXPERIMENT_ACTIVE=true|false  # Enable/disable experiment

# Database (required)
BENCHBOT_PG_CONNECTION_STRING=postgresql://...

# Optional monitoring
SENTRY_DSN=https://...  # Error tracking
```

---

## System Architecture

### Data Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. USER REQUEST                                                         │
│    GET /api/guidance/enhanced?metric=leads                              │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. VARIANT ASSIGNMENT                                                   │
│    assignGuidanceVariant(orgId) → hash(orgId + experimentKey) % 100     │
│    ├── 0-33:  control (34%)                                             │
│    ├── 34-66: actionable (33%)                                          │
│    └── 67-99: educational (33%)                                         │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. GUIDANCE GENERATION                                                  │
│    buildEnhancedGuidance({ kpis, variant, accuracyContext })            │
│    → Returns variant-specific messaging                                 │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 4. OBSERVATION RECORDING (Non-blocking)                                 │
│    queueObservation(orgId, experimentKey, { variant, visitors: 1 })     │
│    ├── Attempt 1: Try immediately                                       │
│    ├── Attempt 2: Wait 100ms, retry                                     │
│    ├── Attempt 3: Wait 200ms, retry                                     │
│    └── On failure: Add to dead-letter queue                             │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 5. DATABASE STORAGE                                                     │
│    ab_experiment_observations (experiment_id, date, variant, visitors)  │
│    └── ON CONFLICT: Accumulate visitors/conversions                     │
└─────────────────────────────────────────────────────────────────────────┘
```

### Database Schema

```sql
-- Experiment registry
SELECT * FROM ab_experiments WHERE id = 'zero-lead-guidance-v1';

-- Daily observations
SELECT * FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
ORDER BY date DESC LIMIT 10;
```

---

## Day-to-Day Operations

### Morning Checklist

1. **Check Experiment Status**
   ```bash
   # Via API
   curl -H "Authorization: Bearer $API_KEY" \
     https://app.funnellift.com/api/experiments/guidance-ab
   ```

2. **Review Observation Queue Health**
   ```typescript
   // In-app monitoring
   import { getQueueHealth } from '@/lib/server/observation-queue';
   const health = getQueueHealth();
   // { healthy: true, successRate: 99.5, deadLetterCount: 0 }
   ```

3. **Check Dead Letter Queue**
   ```typescript
   import { getDeadLetterLog } from '@/lib/server/observation-queue';
   const failures = getDeadLetterLog(10);
   // Review failed observations for patterns
   ```

### Key Metrics to Monitor

| Metric | Good | Warning | Critical |
|--------|------|---------|----------|
| Queue Success Rate | > 99% | 95-99% | < 95% |
| Dead Letter Count | 0 | 1-10 | > 10 |
| Daily Observations | Consistent | -20% day-over-day | -50% day-over-day |
| Variant Distribution | 33/33/34 | 30-36 each | < 25 or > 40 |

### Daily SQL Queries

```sql
-- 1. Today's observations by variant
SELECT
  variant,
  additional_metrics->>'variantIndex' AS variant_detail,
  SUM(visitors) AS visitors,
  SUM(conversions) AS conversions
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
  AND date = CURRENT_DATE
GROUP BY variant, additional_metrics->>'variantIndex';

-- 2. 7-day trend
SELECT
  date,
  SUM(visitors) AS total_visitors,
  SUM(conversions) AS total_conversions,
  ROUND(SUM(conversions)::numeric / NULLIF(SUM(visitors), 0) * 100, 2) AS cvr
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
  AND date >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY date
ORDER BY date DESC;

-- 3. Variant performance comparison
SELECT
  variant,
  SUM(visitors) AS visitors,
  SUM(conversions) AS conversions,
  ROUND(SUM(conversions)::numeric / NULLIF(SUM(visitors), 0) * 100, 2) AS cvr
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;
```

---

## Experiment Lifecycle

### 1. Pre-Launch Checklist

- [ ] Experiment seeded in `ab_experiments` table
- [ ] `GUIDANCE_EXPERIMENT_ACTIVE=false` (start disabled)
- [ ] Variant messaging reviewed and approved
- [ ] Tracking events verified in staging
- [ ] Dead letter queue is empty
- [ ] Baseline metrics documented

### 2. Launch Procedure

```bash
# 1. Enable experiment
GUIDANCE_EXPERIMENT_ACTIVE=true

# 2. Deploy configuration change
vercel deploy --prod

# 3. Verify observations are recording
curl https://app.funnellift.com/api/experiments/guidance-ab | jq '.observations'

# 4. Monitor for 1 hour
# - Check error rates in Sentry
# - Verify variant distribution
# - Confirm dead letter queue stays empty
```

### 3. Monitoring During Experiment

```sql
-- Check if we have statistical significance
-- Need ~385 observations per variant for 95% confidence, 5% MDE
SELECT
  variant,
  SUM(visitors) AS n,
  CASE WHEN SUM(visitors) >= 385 THEN 'SUFFICIENT' ELSE 'COLLECTING' END AS status
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;
```

### 4. Conclusion Procedure

```sql
-- 1. Mark experiment as completed
UPDATE ab_experiments
SET status = 'completed', ended_at = NOW()
WHERE id = 'zero-lead-guidance-v1';

-- 2. Document results
-- Export final statistics from /api/experiments/guidance-ab

-- 3. Disable experiment
-- Set GUIDANCE_EXPERIMENT_ACTIVE=false

-- 4. Roll out winner (if applicable)
-- Update default variant in guidance-experiment.ts
```

---

## Monitoring & Alerting

### Sentry Alerts to Configure

```javascript
// Alert 1: High observation failure rate
{
  name: "A/B Observation Failures",
  query: "error.type:observation_dead_letter",
  threshold: 5,  // per hour
  action: "PagerDuty"
}

// Alert 2: Variant assignment errors
{
  name: "Variant Assignment Errors",
  query: "message:*assignGuidanceVariant* level:error",
  threshold: 1,
  action: "Slack"
}
```

### Datadog Monitors (if applicable)

```yaml
# Monitor queue health
- name: "A/B Testing Queue Health"
  query: "avg(last_5m):avg:ab_testing.queue.success_rate < 95"
  message: "A/B observation queue success rate below 95%"

# Monitor observation volume
- name: "A/B Testing Observation Volume"
  query: "sum(last_1h):sum:ab_testing.observations.count < 10"
  message: "Unusually low A/B observation volume"
```

### Log Queries

```bash
# Find dead letter entries
grep "observation_dead_letter" /var/log/app.log | tail -20

# Find retry warnings
grep "observation_retry" /var/log/app.log | tail -20

# Count observations by outcome
grep -E "observation_(success|retry|dead_letter)" /var/log/app.log | \
  cut -d'"' -f4 | sort | uniq -c
```

---

## Troubleshooting

### Problem: Observations Not Recording

**Symptoms**: Zero new observations in database

**Diagnosis**:
```sql
-- Check recent observations
SELECT MAX(date), COUNT(*) FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1';
```

**Common Causes & Fixes**:

| Cause | Diagnosis | Fix |
|-------|-----------|-----|
| Experiment disabled | `GUIDANCE_EXPERIMENT_ACTIVE != true` | Set env var to `true` |
| Database connection | Check pool stats | Restart app / check DB |
| Guidance not shown | `guidance === null` in response | Check KPI thresholds |
| All in dead letter | `getDeadLetterLog()` has entries | Fix DB issue, replay |

### Problem: Uneven Variant Distribution

**Symptoms**: One variant has significantly more observations

**Diagnosis**:
```sql
SELECT variant, COUNT(*) * 100.0 / SUM(COUNT(*)) OVER () AS pct
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;
```

**Common Causes & Fixes**:

| Cause | Diagnosis | Fix |
|-------|-----------|-----|
| Hash collision | Large orgs dominate | Increase experiment key randomness |
| Weight misconfiguration | Check `GUIDANCE_EXPERIMENT_CONFIG` | Fix weights (should sum to 100) |
| Org concentration | Few orgs = few samples | Wait for more orgs |

### Problem: High Dead Letter Count

**Symptoms**: `getQueueHealth().deadLetterCount > 10`

**Diagnosis**:
```typescript
const failures = getDeadLetterLog(50);
const errorCounts = failures.reduce((acc, f) => {
  acc[f.lastError] = (acc[f.lastError] || 0) + 1;
  return acc;
}, {});
console.log(errorCounts);
```

**Common Causes & Fixes**:

| Error Pattern | Cause | Fix |
|---------------|-------|-----|
| "Connection timeout" | DB overloaded | Scale DB / add connection pooling |
| "Unique constraint" | Race condition | Already fixed with accumulation |
| "Permission denied" | RLS policy | Check org_id in policy |

### Problem: Statistical Significance Not Reached

**Symptoms**: P-value > 0.05 after weeks of data

**Analysis**:
```sql
-- Check if effect size is too small
SELECT
  variant,
  SUM(conversions)::float / NULLIF(SUM(visitors), 0) AS cvr
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;
-- If CVRs are within 1-2%, need 1000s of observations
```

**Options**:
1. Continue collecting (more observations = smaller detectable effect)
2. Increase traffic to experiment
3. Accept practical equivalence (no meaningful difference)
4. Try bolder messaging differences

---

## Maintenance Tasks

### Weekly: Dead Letter Review

```typescript
// 1. Export dead letters
const failures = getDeadLetterLog(100);
console.log(JSON.stringify(failures, null, 2));

// 2. Analyze patterns
// - Same org failing repeatedly?
// - Time-based pattern (peak hours)?
// - Specific error messages?

// 3. Manual replay if needed (after fixing root cause)
for (const f of failures) {
  await addObservation(f.orgId, f.experimentId, f.params);
}

// 4. Clear dead letter queue
clearDeadLetterLog();
```

### Monthly: Data Integrity Check

```sql
-- 1. Verify observation counts match expectations
SELECT
  DATE_TRUNC('month', date) AS month,
  SUM(visitors) AS total_visitors,
  COUNT(DISTINCT date) AS days_with_data
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY 1
ORDER BY 1 DESC;

-- 2. Check for anomalies
SELECT date, variant, visitors, conversions
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
  AND (visitors > 1000 OR conversions > visitors)  -- Suspicious values
ORDER BY date DESC;

-- 3. Verify variant distribution is stable
SELECT
  DATE_TRUNC('week', date) AS week,
  variant,
  SUM(visitors) AS visitors
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY 1, 2
ORDER BY 1 DESC, 2;
```

### Quarterly: Experiment Cleanup

```sql
-- Archive old completed experiments
UPDATE ab_experiments
SET archived_at = NOW()
WHERE status = 'completed'
  AND ended_at < NOW() - INTERVAL '90 days'
  AND archived_at IS NULL;

-- Optional: Archive old observations (keep summary)
-- CREATE TABLE ab_experiment_observations_archive AS
-- SELECT * FROM ab_experiment_observations
-- WHERE date < NOW() - INTERVAL '180 days';
```

---

## Emergency Procedures

### Procedure: Disable Experiment Immediately

**When to use**: Experiment causing errors, bad user experience, or data integrity issues

```bash
# 1. Disable via environment variable
# In Vercel dashboard or .env:
GUIDANCE_EXPERIMENT_ACTIVE=false

# 2. Redeploy
vercel deploy --prod

# 3. Verify experiment is disabled
curl https://app.funnellift.com/api/experiments/guidance-ab | jq '.metadata.experimentActive'
# Should return: false

# 4. Clear any problematic dead letters
# In app console:
# clearDeadLetterLog()
```

### Procedure: Force Specific Variant for Org

**When to use**: VIP customer, debugging, or testing

```typescript
// In guidance-experiment.ts, add override:
const VARIANT_OVERRIDES: Record<string, GuidanceVariant> = {
  'org_vip_123': 'control',
  'org_debug_456': 'actionable',
};

export function assignGuidanceVariant(orgId: string): GuidanceVariant {
  if (VARIANT_OVERRIDES[orgId]) {
    return VARIANT_OVERRIDES[orgId];
  }
  // ... normal hash-based assignment
}
```

### Procedure: Replay Failed Observations

**When to use**: After fixing a database or connection issue

```typescript
import { getDeadLetterLog, clearDeadLetterLog } from '@/lib/server/observation-queue';
import { addObservation } from '@/lib/server/ab-testing';

async function replayDeadLetters() {
  const failures = getDeadLetterLog(100);
  console.log(`Replaying ${failures.length} failed observations...`);

  let success = 0, failed = 0;
  for (const f of failures) {
    try {
      await addObservation(f.orgId, f.experimentId, f.params);
      success++;
    } catch (err) {
      console.error(`Failed to replay ${f.orgId}:`, err);
      failed++;
    }
  }

  console.log(`Replay complete: ${success} success, ${failed} failed`);

  if (failed === 0) {
    const cleared = clearDeadLetterLog();
    console.log(`Cleared ${cleared} dead letter entries`);
  }
}
```

---

## Quick Reference

### Important Files

| File | Purpose |
|------|---------|
| `lib/guidance-experiment.ts` | Experiment configuration |
| `lib/server/observation-queue.ts` | Retry queue implementation |
| `lib/server/ab-testing.ts` | Core A/B framework |
| `pages/api/guidance/enhanced.ts` | Main API endpoint |
| `pages/api/experiments/guidance-ab.ts` | Results endpoint |

### Key Functions

| Function | Location | Purpose |
|----------|----------|---------|
| `assignGuidanceVariant(orgId)` | guidance-experiment.ts | Get variant for org |
| `isExperimentActive()` | guidance-experiment.ts | Check if experiment enabled |
| `queueObservation(...)` | observation-queue.ts | Record observation (async) |
| `getQueueHealth()` | observation-queue.ts | Check queue status |
| `getDeadLetterLog(n)` | observation-queue.ts | Get failed observations |

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GUIDANCE_EXPERIMENT_ACTIVE` | Yes | Enable/disable experiment |
| `BENCHBOT_PG_CONNECTION_STRING` | Yes | Database connection |
| `SENTRY_DSN` | No | Error tracking |

---

*For architecture details, see [ADR-006](../adr/ADR-006-ab-testing-guidance-experiment.md)*

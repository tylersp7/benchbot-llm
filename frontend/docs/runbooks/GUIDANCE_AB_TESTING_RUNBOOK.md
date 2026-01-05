# Guidance & A/B Testing Operational Runbook

## Overview

This runbook covers monitoring, troubleshooting, and operational procedures for:

- **Enhanced Guidance API** (`/api/guidance/enhanced`)
- **A/B Experiment API** (`/api/experiments/guidance-ab`)
- **Observation Queue** (background job for A/B data collection)

---

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Frontend       │────▶│  Enhanced        │────▶│  PostgreSQL     │
│  Dashboard      │     │  Guidance API    │     │  (experiments,  │
└─────────────────┘     └──────────────────┘     │   observations) │
                               │                 └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐     ┌─────────────────┐
                        │  Observation     │────▶│  Dead Letter    │
                        │  Queue           │     │  Log            │
                        │  (3x retry)      │     └─────────────────┘
                        └──────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │  Redis Cache     │
                        │  (KPIs, accuracy)│
                        └──────────────────┘
```

---

## Key Files

| Component          | File                                   | Purpose                         |
| ------------------ | -------------------------------------- | ------------------------------- |
| Enhanced API       | `pages/api/guidance/enhanced.ts`       | Main guidance endpoint          |
| Experiment API     | `pages/api/experiments/guidance-ab.ts` | A/B results dashboard           |
| Observation Queue  | `lib/server/observation-queue.ts`      | Retry logic for observations    |
| A/B Testing Core   | `lib/server/ab-testing.ts`             | CRUD + statistics               |
| Guidance Logic     | `lib/zero-lead-guidance.ts`            | Business logic                  |
| Variant Assignment | `lib/guidance-experiment.ts`           | Deterministic variant selection |

---

## Monitoring

### Health Check Endpoints

```bash
# Check guidance API health
curl -H "Authorization: Bearer $TOKEN" \
  "https://app.funnellift.ai/api/guidance/enhanced?metric=leads"

# Check A/B experiment status
curl -H "Authorization: Bearer $TOKEN" \
  "https://app.funnellift.ai/api/experiments/guidance-ab"
```

### Key Metrics to Monitor

| Metric                   | Source | Alert Threshold |
| ------------------------ | ------ | --------------- |
| Guidance API P99 latency | APM    | > 600ms         |
| Observation success rate | Logs   | < 95%           |
| Dead letter queue size   | Logs   | > 10 entries    |
| Cache hit rate           | Redis  | < 80%           |
| DB query time            | APM    | > 200ms         |

### Log Queries

**Failed observations (Datadog/CloudWatch):**

```
"observation_dead_letter" OR "observation_retry"
```

**Guidance API errors:**

```
"Enhanced guidance error" level:error
```

**Slow queries:**

```
"fetchAccuracyMetrics" duration:>200ms
```

---

## Common Issues & Resolution

### Issue 1: High Observation Failure Rate

**Symptoms:**

- `observation_dead_letter` events in logs
- A/B test data gaps
- Success rate < 95%

**Diagnosis:**

```sql
-- Check recent observation counts
SELECT
  date,
  variant,
  SUM(visitors) as visitors,
  SUM(conversions) as conversions
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
  AND date >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY date, variant
ORDER BY date DESC;
```

**Resolution:**

1. Check database connectivity
2. Verify `ab_experiment_observations` table exists
3. Check for unique constraint violations
4. Review dead letter log entries:
   ```typescript
   import { getDeadLetterLog } from "@/lib/server/observation-queue";
   console.log(getDeadLetterLog(20));
   ```

### Issue 2: Guidance API Slow Response (> 500ms)

**Symptoms:**

- P95 latency spikes
- Timeout errors in frontend

**Diagnosis:**

```sql
-- Check index usage
EXPLAIN ANALYZE
SELECT fas.*, fr.metric, fr.org_id
FROM forecast_accuracy_samples fas
JOIN forecast_runs fr ON fr.id = fas.run_id
WHERE fr.metric = 'leads'
  AND fr.org_id = 'your-org-id'
  AND fas.status = 'complete'
  AND fas.computed_at >= NOW() - INTERVAL '30 days';
```

**Resolution:**

1. Verify indexes exist:
   ```sql
   SELECT indexname FROM pg_indexes
   WHERE tablename IN ('forecast_runs', 'forecast_accuracy_samples');
   ```
2. If missing, run migration `076_forecast_accuracy_indexes.sql`
3. Check Redis cache connectivity
4. Consider increasing cache TTL if hit rate is low

### Issue 3: Variant Assignment Imbalance

**Symptoms:**

- One variant has significantly more traffic
- Statistical power not being reached

**Diagnosis:**

```sql
-- Check variant distribution
SELECT
  variant,
  SUM(visitors) as total_visitors,
  ROUND(SUM(visitors) * 100.0 / SUM(SUM(visitors)) OVER (), 2) as percentage
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;
```

**Resolution:**

1. Variant assignment is deterministic based on org ID hash
2. Check `assignGuidanceVariant()` in `lib/guidance-experiment.ts`
3. Imbalance is expected with small sample sizes
4. Wait for more orgs to onboard

### Issue 4: Experiment Not Recording Observations

**Symptoms:**

- Zero observations despite traffic
- `isExperimentActive()` returning false

**Diagnosis:**

```typescript
import {
  isExperimentActive,
  GUIDANCE_EXPERIMENT_KEY,
} from "@/lib/guidance-experiment";
console.log("Active:", isExperimentActive());
console.log("Key:", GUIDANCE_EXPERIMENT_KEY);
```

**Resolution:**

1. Check experiment status in database:
   ```sql
   SELECT status, start_date, end_date
   FROM ab_experiments
   WHERE id = 'zero-lead-guidance-v1';
   ```
2. Ensure experiment is in `running` status
3. Verify `GUIDANCE_EXPERIMENT_ENABLED` env var if applicable

---

## Operational Procedures

### Starting a New Experiment

```sql
-- 1. Create experiment
INSERT INTO ab_experiments (
  id, org_id, name, description,
  primary_metric, status, confidence_level
) VALUES (
  'new-experiment-id',
  'system',
  'New Guidance Experiment',
  'Testing new messaging approach',
  'conversion_rate',
  'draft',
  0.95
);

-- 2. Start experiment
UPDATE ab_experiments
SET status = 'running', start_date = NOW()
WHERE id = 'new-experiment-id';
```

### Stopping an Experiment

```sql
-- Mark as completed with winner
UPDATE ab_experiments
SET
  status = 'completed',
  end_date = NOW(),
  winner = 'variant'  -- or 'control' or 'inconclusive'
WHERE id = 'zero-lead-guidance-v1';
```

### Clearing Dead Letter Queue

```typescript
import {
  clearDeadLetterLog,
  getDeadLetterLog,
} from "@/lib/server/observation-queue";

// Review entries first
const entries = getDeadLetterLog(100);
console.log("Dead letter entries:", entries);

// Clear after review
const cleared = clearDeadLetterLog();
console.log(`Cleared ${cleared} entries`);
```

### Manual Observation Recovery

If observations were lost, you can manually insert them:

```sql
INSERT INTO ab_experiment_observations (
  experiment_id, org_id, date, variant,
  visitors, conversions, revenue, additional_metrics
) VALUES (
  'zero-lead-guidance-v1',
  'org-id-here',
  '2025-12-30',
  'control',
  100,
  10,
  0,
  '{"variantIndex": 0}'::jsonb
)
ON CONFLICT (experiment_id, date, variant) DO UPDATE SET
  visitors = ab_experiment_observations.visitors + EXCLUDED.visitors,
  conversions = ab_experiment_observations.conversions + EXCLUDED.conversions;
```

---

## Performance Tuning

### Redis Cache Configuration

Current TTLs (in `lib/redis/cache.ts`):

- KPIs: 60 seconds
- Reliability warnings: 120 seconds
- Accuracy metrics: 300 seconds

To adjust, modify the `cacheGetOrCompute` calls in `enhanced.ts`.

### Database Index Maintenance

Run periodically to ensure optimal performance:

```sql
-- Reindex if needed
REINDEX INDEX CONCURRENTLY idx_forecast_runs_org_metric;
REINDEX INDEX CONCURRENTLY idx_fas_status_computed;

-- Analyze tables for query planner
ANALYZE forecast_runs;
ANALYZE forecast_accuracy_samples;
ANALYZE ab_experiment_observations;
```

---

## Rollback Procedures

### Disable Guidance Experiment

Set environment variable:

```bash
GUIDANCE_EXPERIMENT_ENABLED=false
```

Or modify `lib/guidance-experiment.ts`:

```typescript
export function isExperimentActive(): boolean {
  return false; // Disable experiment
}
```

### Revert to Simple Guidance

If `buildEnhancedGuidance` has issues, the legacy `buildZeroLeadGuidance` function is still available as a fallback.

---

## Contacts

| Role                | Contact             |
| ------------------- | ------------------- |
| On-call Engineering | #engineering-oncall |
| Data Team           | #data-team          |
| Product             | #product-guidance   |

---

## Revision History

| Date       | Author | Changes                  |
| ---------- | ------ | ------------------------ |
| 2025-12-31 | Claude | Initial runbook creation |

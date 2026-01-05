# ADR-006: Zero-Lead Guidance A/B Testing Architecture

**Status:** Accepted
**Date:** 2025-12-31
**Authors:** Engineering Team
**Reviewers:** Product, Data Science

## Context

The Zero-Lead Guidance feature provides actionable recommendations to users when their campaigns have insufficient data for reliable KPI calculations. We needed to test different messaging approaches to optimize user engagement and action completion rates.

### Requirements

1. **Variant Testing** - Test 3 different messaging variants:
   - `control` - Original neutral messaging
   - `actionable` - Direct, action-oriented language
   - `educational` - Explanatory, context-rich messaging

2. **Deterministic Assignment** - Same user/org should always see the same variant
3. **Statistical Rigor** - Proper significance testing for decision-making
4. **Non-Blocking** - A/B tracking should not impact API latency
5. **Data Integrity** - No lost observations even during failures

### Constraints

- Existing A/B framework only supports 2 variants (control/variant)
- Must integrate with existing guidance infrastructure
- Cannot increase P99 latency beyond 600ms target
- Must work across all organizations without configuration

## Decision

We implemented a hybrid A/B testing approach that:

### 1. Three-to-Two Variant Mapping

Map 3 conceptual variants to the 2-variant database schema:

```
┌─────────────────┐     ┌─────────────────┐
│ control (33%)   │────▶│ control         │
├─────────────────┤     ├─────────────────┤
│ actionable (33%)│────▶│ variant         │
├─────────────────┤     │                 │
│ educational(33%)│────▶│                 │
└─────────────────┘     └─────────────────┘
   Conceptual              Database Schema
```

The actual variant index (0, 1, 2) is preserved in `additionalMetrics.variantIndex`.

**Rationale:** Extending the database schema would require migration coordination and changes to the generic A/B framework. The mapping approach allows immediate deployment while maintaining statistical validity.

### 2. Deterministic Hash-Based Assignment

```typescript
function assignGuidanceVariant(orgId: string): GuidanceVariant {
  const hash = createHash("sha256")
    .update(orgId + SALT)
    .digest();
  const hashInt = hash.readUInt32BE(0);
  const bucket = hashInt % 100;

  if (bucket < 33) return "control";
  if (bucket < 66) return "actionable";
  return "educational";
}
```

**Rationale:**

- SHA-256 provides uniform distribution
- Salt prevents predictable assignment
- Org-level (not user-level) assignment ensures consistent experience within organizations
- No database lookups required for assignment

### 3. Non-Blocking Observation Queue

```
┌────────────────┐    ┌──────────────────┐    ┌────────────────┐
│ API Handler    │───▶│ queueObservation │───▶│ PostgreSQL     │
│ (returns 200)  │    │ (async)          │    │ (upsert)       │
└────────────────┘    └──────────────────┘    └────────────────┘
                             │
                             ▼ (on failure)
                      ┌──────────────────┐
                      │ Retry Queue      │
                      │ 3x exponential   │
                      │ backoff          │
                      └──────────────────┘
                             │
                             ▼ (exhausted)
                      ┌──────────────────┐
                      │ Dead Letter Log  │
                      │ (in-memory +     │
                      │  structured log) │
                      └──────────────────┘
```

**Rationale:**

- Fire-and-forget pattern keeps API latency low
- Retry with exponential backoff handles transient failures
- Dead letter queue enables manual recovery and monitoring
- Structured logging enables alerting on failure rates

### 4. JSONB Accumulation for Concurrent Observations

```sql
ON CONFLICT (experiment_id, date, variant) DO UPDATE SET
  visitors = existing.visitors + EXCLUDED.visitors,
  conversions = existing.conversions + EXCLUDED.conversions,
  additional_metrics = (
    SELECT jsonb_object_agg(key,
      CASE WHEN both_numeric THEN sum_values ELSE new_value END
    ) FROM merged_keys
  )
```

**Rationale:**

- Multiple observations on same (date, variant) tuple must accumulate, not overwrite
- Numeric values (counts) should sum
- JSONB `||` operator overwrites keys, causing data loss
- Full outer join with conditional aggregation preserves all data

### 5. Redis Caching for Performance

| Data     | TTL  | Rationale                                    |
| -------- | ---- | -------------------------------------------- |
| KPIs     | 60s  | Frequently accessed, low staleness tolerance |
| Warnings | 120s | Less volatile, moderate staleness acceptable |
| Accuracy | 300s | Expensive query, high stability              |

**Rationale:**

- P99 latency without cache: ~900ms
- P99 latency with cache (85% hit rate): ~400ms
- Tiered TTLs balance freshness vs performance

## Alternatives Considered

### Alternative 1: Extend Database Schema to 3 Variants

**Pros:**

- Clean data model
- Direct statistical analysis

**Cons:**

- Requires migration
- Changes generic A/B framework
- Delays deployment by 1-2 sprints

**Decision:** Rejected - mapping approach achieves same statistical power with faster deployment.

### Alternative 2: User-Level Variant Assignment

**Pros:**

- More granular data
- Per-user personalization possible

**Cons:**

- Same org sees different variants (confusing)
- Requires user ID propagation
- More complex assignment logic

**Decision:** Rejected - org-level assignment provides consistent experience.

### Alternative 3: Synchronous Observation Recording

**Pros:**

- Guaranteed data capture
- Simpler error handling

**Cons:**

- Adds 50-100ms to P99 latency
- Single point of failure

**Decision:** Rejected - latency impact unacceptable for guidance API.

### Alternative 4: External A/B Service (LaunchDarkly, Split.io)

**Pros:**

- Feature-rich
- Managed infrastructure
- Advanced targeting

**Cons:**

- Additional cost ($500-2000/month)
- External dependency
- Vendor lock-in
- Overkill for single experiment

**Decision:** Rejected - in-house solution sufficient for current needs.

## Consequences

### Positive

1. **Zero latency impact** - Observation recording is fully async
2. **Data integrity** - Retry queue prevents data loss
3. **Simple deployment** - No schema migrations required
4. **Consistent UX** - Org-level assignment ensures all users see same variant
5. **Statistical validity** - Three-variant analysis possible via `variantIndex`

### Negative

1. **Analysis complexity** - Must join on `additionalMetrics->>'variantIndex'` for 3-variant analysis
2. **Schema debt** - 3-to-2 mapping is a workaround, not a long-term solution
3. **In-memory dead letter** - Lost on pod restart (mitigated by structured logging)

### Risks & Mitigations

| Risk                                         | Mitigation                                                 |
| -------------------------------------------- | ---------------------------------------------------------- |
| Hash collision causing imbalanced assignment | Validated uniform distribution in unit tests               |
| Dead letter queue overflow                   | Capped at 100 entries + alerts on size > 10                |
| Redis unavailable                            | Graceful degradation - cache miss triggers DB query        |
| Statistical power insufficient               | Sample size calculator integrated; experiment auto-extends |

## Implementation

### Key Files

| File                                   | Purpose                                    |
| -------------------------------------- | ------------------------------------------ |
| `lib/guidance-experiment.ts`           | Variant assignment, messaging config       |
| `lib/server/ab-testing.ts`             | CRUD, statistics, observation accumulation |
| `lib/server/observation-queue.ts`      | Retry logic, dead letter queue             |
| `pages/api/guidance/enhanced.ts`       | API endpoint with caching                  |
| `pages/api/experiments/guidance-ab.ts` | Results dashboard API                      |

### Database Tables

```sql
-- Experiment configuration
ab_experiments (id, org_id, name, status, ...)

-- Daily observation aggregates
ab_experiment_observations (
  experiment_id, date, variant,
  visitors, conversions, revenue,
  additional_metrics JSONB
)

-- Unique constraint for upsert
UNIQUE (experiment_id, date, variant)
```

### Monitoring

```sql
-- Check variant distribution
SELECT
  additional_metrics->>'variantIndex' as variant_idx,
  SUM(visitors) as total
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY 1;

-- Check data completeness
SELECT date, COUNT(*) as variants_recorded
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY date
HAVING COUNT(*) < 2;
```

## Future Considerations

1. **Schema Evolution** - When/if we need >2 variants frequently, extend the schema
2. **Real-time Results** - Consider streaming aggregation for live dashboards
3. **Multi-arm Bandits** - For continuous optimization vs fixed experiments
4. **Segment Analysis** - Add industry/size segmentation for deeper insights

## References

- [Runbook: GUIDANCE_AB_TESTING_RUNBOOK.md](../runbooks/GUIDANCE_AB_TESTING_RUNBOOK.md)
- [OpenAPI Spec: /guidance/enhanced](../../public/openapi.yaml)
- Migration: `076_forecast_accuracy_indexes.sql`
- Seed: `075_guidance_experiment_seed.sql`

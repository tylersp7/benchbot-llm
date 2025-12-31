# ADR-006: A/B Testing Infrastructure for Zero-Lead Guidance

**Status**: Accepted
**Date**: 2025-12-30
**Decision Makers**: Tyler Sparks, Claude (AI Assistant)

## Context

FunnelLift's Zero-Lead Guidance system provides actionable recommendations when campaigns have insufficient data for full metric display. The guidance messaging needed optimization to improve user engagement and action rates.

Key questions requiring experimentation:
1. **Messaging tone**: Do users prefer direct CTAs, educational explanations, or neutral descriptions?
2. **Action presentation**: Do numbered steps outperform bullet points?
3. **Headline framing**: Does framing as "learning phase" vs "gathering data" affect user behavior?

Without A/B testing, we would be guessing at messaging effectiveness. The existing codebase already had an A/B testing framework (`lib/server/ab-testing.ts`) from migration 067, making integration straightforward.

### Constraints

1. **Deterministic Assignment**: Same org must always see same variant (no flickering)
2. **Statistical Validity**: Need 100+ observations per variant for significance
3. **Non-Blocking**: Observation recording cannot slow down API responses
4. **Data Integrity**: Must not lose observations due to transient failures
5. **2-Variant Schema**: Existing DB schema only supports "control" vs "variant"

## Decision

**Implement a 3-variant guidance experiment using the existing A/B testing framework with a mapping layer.**

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     Client (ZeroLeadGuidance.tsx)               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ track()     │  │ Variant UI  │  │ Feedback Survey         │  │
│  │ guidance_*  │  │ Rendering   │  │ (thumbs up/down)        │  │
│  └──────┬──────┘  └──────┬──────┘  └───────────┬─────────────┘  │
└─────────┼────────────────┼─────────────────────┼────────────────┘
          │                │                     │
          ▼                ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                   API (/api/guidance/enhanced)                  │
│  ┌──────────────┐  ┌──────────────────┐  ┌──────────────────┐   │
│  │ Variant      │  │ buildEnhanced    │  │ queueObservation │   │
│  │ Assignment   │  │ Guidance()       │  │ (retry queue)    │   │
│  │ (hash-based) │  │ (w/ variant msg) │  │                  │   │
│  └──────┬───────┘  └────────┬─────────┘  └────────┬─────────┘   │
└─────────┼──────────────────┼──────────────────────┼─────────────┘
          │                  │                      │
          ▼                  ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Database (PostgreSQL)                        │
│  ┌──────────────────────────┐  ┌──────────────────────────────┐ │
│  │ ab_experiments           │  │ ab_experiment_observations   │ │
│  │ (experiment registry)    │  │ (daily aggregated data)      │ │
│  └──────────────────────────┘  └──────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### Variant Assignment (Deterministic)

```typescript
// lib/guidance-experiment.ts
export function assignGuidanceVariant(orgId: string): GuidanceVariant {
  const hash = hashCode(orgId + GUIDANCE_EXPERIMENT_KEY);
  const bucket = Math.abs(hash) % 100;

  if (bucket < 34) return "control";      // 34%
  if (bucket < 67) return "actionable";   // 33%
  return "educational";                    // 33%
}
```

Uses djb2 hash algorithm for fast, well-distributed assignment. Same org always gets same variant.

### 3-Variant to 2-Variant Mapping

The existing A/B schema only supports "control" vs "variant". We map:

```typescript
// Stored in DB
const abVariant = experimentVariant === "control" ? "control" : "variant";

// Additional detail preserved in additionalMetrics
const variantIndex = { control: 0, actionable: 1, educational: 2 }[experimentVariant];
```

This allows:
- Basic A/B analysis (control vs all variants combined)
- Detailed breakdown via `variantIndex` in additionalMetrics
- Future migration to N-variant schema without data loss

### Observation Recording (Resilient)

```typescript
// lib/server/observation-queue.ts
queueObservation(orgId, GUIDANCE_EXPERIMENT_KEY, {
  date: new Date().toISOString().split("T")[0],
  variant: abVariant,
  visitors: 1,
  conversions: 0,
  additionalMetrics: { variantIndex, actionsCount, hasGuidance },
});
```

Features:
- **Non-blocking**: Returns immediately, processes async
- **Retry with backoff**: 3 attempts, 100ms → 200ms → 400ms
- **Dead-letter queue**: Failed observations logged for recovery
- **Metrics tracking**: Success/failure rates for monitoring

### Variant-Specific Messaging

| Variant | Headline Style | Action Prefix | Bullet Style |
|---------|---------------|---------------|--------------|
| control | "Gathering data..." | (none) | Default bullets |
| actionable | "Complete these steps to unlock..." | "→ " | Numbered list |
| educational | "Learning phase: Here's what's happening..." | " " | Contextual |

### Tracking Events

| Event | Trigger | Key Properties |
|-------|---------|----------------|
| `guidance_viewed` | Component mounts | variant, experimentVariant, bulletsCount, actionsCount |
| `guidance_action_clicked` | User clicks action | actionText, actionIndex |
| `guidance_dismissed` | Component unmounts | timeVisibleMs |
| `guidance_feedback_submitted` | Thumbs up/down | helpful (boolean) |

## Consequences

### Positive

1. **Data-Driven Decisions**:
   - Statistical comparison of messaging effectiveness
   - 95% confidence intervals on conversion rates
   - P-value calculation for significance testing

2. **Zero User Experience Impact**:
   - Deterministic assignment (no flickering)
   - Non-blocking observation recording
   - Graceful degradation on failures

3. **Leverages Existing Infrastructure**:
   - Reuses ab-testing.ts framework (z-test, confidence intervals)
   - Reuses migration 067 schema
   - Reuses analytics.ts track() function

4. **Production-Ready Resilience**:
   - Retry queue prevents data loss
   - Dead-letter logging for debugging
   - Health monitoring endpoint

5. **Future-Proof Design**:
   - variantIndex preserves 3-variant detail
   - Can migrate to N-variant schema later
   - Experiment activation via env var

### Negative

1. **Schema Mismatch**:
   - 3 variants mapped to 2-variant schema
   - Cannot directly compare actionable vs educational in DB
   - Workaround: Use variantIndex for detailed analysis

2. **Delayed Results**:
   - Need 100+ observations per variant (weeks of data)
   - Cannot make decisions quickly
   - Mitigation: Start experiment early, analyze incrementally

3. **Client-Side Tracking Dependency**:
   - Conversion tracking requires client JS execution
   - Ad blockers may prevent some events
   - Mitigation: Server-side observation recording as fallback

4. **Observation Accumulation**:
   - Multiple pageviews from same org on same day accumulate
   - Fixed with `DO UPDATE SET visitors = visitors + EXCLUDED.visitors`

## Alternatives Considered

### Alternative 1: Feature Flags Only (No A/B Testing)
**Pros**: Simpler, no statistical analysis needed
**Cons**: No data on which variant performs better, guessing
**Rejected**: We need data-driven decisions for messaging optimization

### Alternative 2: Third-Party A/B Tool (LaunchDarkly, Optimizely)
**Pros**: Full-featured, mature tooling, real-time results
**Cons**: $100-500/month cost, external dependency, data leaves system
**Rejected**: Cost prohibitive; we have existing framework

### Alternative 3: Extend Schema to N-Variant
**Pros**: Native support for 3+ variants, cleaner analysis
**Cons**: Schema migration, more complex queries, breaking changes
**Rejected**: Current mapping approach works; can migrate later

### Alternative 4: Session-Based Assignment
**Pros**: More randomization, larger sample per variant
**Cons**: User sees different variants on different sessions (confusing)
**Rejected**: Deterministic org-based assignment is better UX

## Implementation Notes

### Files Created/Modified

| File | Purpose |
|------|---------|
| `lib/guidance-experiment.ts` | Variant assignment, messaging config, tracking types |
| `lib/server/observation-queue.ts` | Resilient observation recording with retry |
| `lib/zero-lead-guidance.ts` | `buildEnhancedGuidance()` with variant messaging |
| `pages/api/guidance/enhanced.ts` | API endpoint with variant assignment |
| `pages/api/experiments/guidance-ab.ts` | Results endpoint |
| `components/ZeroLeadGuidance.tsx` | Client tracking events |
| `postgres/migrations/075_guidance_experiment_seed.sql` | Experiment seed data |
| `postgres/migrations/076_guidance_ab_indexes.sql` | Performance indexes |

### Database Schema

```sql
-- Experiment registration (migration 075)
INSERT INTO ab_experiments (id, name, description, status, ...)
VALUES ('zero-lead-guidance-v1', 'Zero Lead Guidance Messaging', ...);

-- Observations table (migration 067)
CREATE TABLE ab_experiment_observations (
  experiment_id TEXT,
  date DATE,
  variant TEXT,  -- 'control' or 'variant'
  visitors INT,
  conversions INT,
  additional_metrics JSONB,  -- { variantIndex, actionsCount, hasGuidance }
  PRIMARY KEY (experiment_id, date, variant)
);

-- Performance indexes (migration 076)
CREATE INDEX idx_ab_obs_exp_date ON ab_experiment_observations(experiment_id, date);
```

### Activation

```bash
# Enable experiment
GUIDANCE_EXPERIMENT_ACTIVE=true

# Monitor health
GET /api/experiments/guidance-ab
GET /api/health/observation-queue
```

### Analysis Query

```sql
-- Basic A/B comparison
SELECT
  variant,
  SUM(visitors) AS total_visitors,
  SUM(conversions) AS total_conversions,
  ROUND(SUM(conversions)::numeric / NULLIF(SUM(visitors), 0) * 100, 2) AS cvr
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY variant;

-- Detailed 3-variant breakdown
SELECT
  additional_metrics->>'variantIndex' AS variant_index,
  SUM(visitors) AS visitors,
  SUM(conversions) AS conversions
FROM ab_experiment_observations
WHERE experiment_id = 'zero-lead-guidance-v1'
GROUP BY additional_metrics->>'variantIndex';
```

## Test Coverage

| Test File | Tests | Coverage |
|-----------|-------|----------|
| `guidance-experiment.test.ts` | 20 | Variant assignment, messaging |
| `guidance-enhanced-integration.test.ts` | 14 | API integration |
| `guidance-enhanced-security.test.ts` | 9 | SQL injection, input validation |
| `experiments-guidance-ab.test.ts` | 23 | Results endpoint |
| `ZeroLeadGuidance.test.tsx` | 29 | Component tracking |
| `observation-queue.test.ts` | 17 | Retry logic, dead-letter |
| **Total** | **112** | |

## Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Primary: Action CTR | +15% vs control | (conversions / visitors) * 100 |
| Secondary: Dismiss Rate | -10% vs control | guidance_dismissed events |
| Secondary: Feedback Score | +20% helpful | thumbs up / total feedback |
| Statistical Significance | p < 0.05 | z-test calculation |

## References

- Existing A/B Framework: `lib/server/ab-testing.ts`
- Analytics Integration: `lib/analytics.ts`
- Migration 067: A/B Testing Tables
- Migration 075: Experiment Seed
- Migration 076: Performance Indexes
- Code Review: `docs/CODE_REVIEW_AB_TESTING.md`

---

**Last Reviewed**: December 30, 2025

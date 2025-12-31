# A/B Testing Developer Guide

**Last Updated**: 2025-12-30
**Feature**: Zero-Lead Guidance A/B Testing Infrastructure

---

## Overview

The A/B testing infrastructure enables controlled experiments on the Zero-Lead Guidance system to measure which messaging variants drive better user outcomes. This guide covers how to work with the system as a developer.

### Architecture Summary

```
┌─────────────────────────────────────────────────────────────────┐
│                     Client Request                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  /api/guidance/enhanced                                         │
│  ├─ Rate Limit Check (30 req/min)                              │
│  ├─ Variant Assignment (deterministic hash)                     │
│  ├─ Redis Cache Lookup (KPIs, Warnings, Accuracy)              │
│  ├─ Build Enhanced Guidance (6-tier priority)                  │
│  └─ Queue Observation (async with retry)                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  PostgreSQL                                                     │
│  ├─ ab_experiments (experiment config)                         │
│  ├─ ab_experiment_observations (daily variant metrics)         │
│  └─ forecast_accuracy_samples (accuracy context)               │
└─────────────────────────────────────────────────────────────────┘
```

---

## Quick Start

### 1. Check Experiment Status

```typescript
import { isExperimentActive, GUIDANCE_EXPERIMENT_KEY } from '@/lib/guidance-experiment';

// Returns true if experiment is running
const active = isExperimentActive();
```

### 2. Get User's Variant

```typescript
import { assignGuidanceVariant } from '@/lib/guidance-experiment';

// Deterministic: same org always gets same variant
const variant = assignGuidanceVariant(orgId); // 'control' | 'actionable' | 'educational'
```

### 3. Call the Enhanced Guidance API

```typescript
const response = await fetch('/api/guidance/enhanced?metric=leads&includeAccuracy=true');
const data = await response.json();

// Response includes:
// - guidance: ZeroLeadGuidance | null (legacy format)
// - actions: PriorityAction[] (new 6-tier format)
// - experimentVariant: 'control' | 'actionable' | 'educational'
// - accuracyContext: AccuracyContext
// - metadata: { generatedAt, confidenceAdjusted, experimentActive }
```

### 4. View Experiment Results

```typescript
const results = await fetch('/api/experiments/guidance-ab');
const data = await results.json();

// Returns statistical analysis:
// - variants: per-variant visitor/conversion counts
// - analysis: z-score, p-value, significance, relative lift
```

---

## Key Files

| File | Purpose |
|------|---------|
| `lib/guidance-experiment.ts` | Experiment config, variant assignment |
| `lib/zero-lead-guidance.ts` | `buildEnhancedGuidance()` function |
| `lib/server/observation-queue.ts` | Resilient observation recording |
| `lib/server/ab-testing.ts` | Core A/B framework (CRUD + stats) |
| `lib/priority-types.ts` | 6-tier priority definitions |
| `lib/accuracy-context.ts` | Confidence level computation |
| `lib/accuracy-gating.ts` | Priority adjustment based on confidence |
| `pages/api/guidance/enhanced.ts` | Main API endpoint |
| `pages/api/experiments/guidance-ab.ts` | Results endpoint |

---

## Variant Assignment

Variants are assigned deterministically using a hash of the organization ID:

```typescript
function assignGuidanceVariant(orgId: string): GuidanceVariant {
  const hash = hashCode(orgId);
  const bucket = Math.abs(hash) % 100;

  if (bucket < 34) return 'control';      // 0-33: control (34%)
  if (bucket < 67) return 'actionable';   // 34-66: actionable (33%)
  return 'educational';                    // 67-99: educational (33%)
}
```

**Key properties:**
- Same org ID always gets the same variant
- Distribution is approximately 34/33/33
- No database lookup required (pure function)

---

## Priority Tier System

Actions are categorized into 6 tiers:

| Tier | Use Case | Example |
|------|----------|---------|
| CRITICAL | System health issues | Tracking failures |
| URGENT | Immediate action needed | Zero leads with traffic |
| HIGH | Important optimizations | Low click volume |
| MEDIUM | Maintenance tasks | Continue data collection |
| LOW | Nice-to-have improvements | Monitor performance |
| INFORMATIONAL | Context only | General status updates |

### Accuracy Gating

When forecast confidence is low, actions may be demoted:

```typescript
import { applyAccuracyGating } from '@/lib/accuracy-gating';

const gatedAction = applyAccuracyGating(action, accuracyContext);
// If confidence is low, MEDIUM -> LOW, HIGH -> MEDIUM, etc.
// CRITICAL and URGENT are never demoted (exempt)
```

---

## Observation Recording

Observations are recorded asynchronously with retry protection:

```typescript
import { queueObservation } from '@/lib/server/observation-queue';

// Non-blocking with automatic retries
queueObservation(orgId, GUIDANCE_EXPERIMENT_KEY, {
  date: '2025-12-30',
  variant: 'variant', // 'control' or 'variant' (3-variant mapped to 2-variant)
  visitors: 1,
  conversions: 0,
  additionalMetrics: {
    variantIndex: 1, // 0=control, 1=actionable, 2=educational
    actionsCount: 3,
    hasGuidance: 1,
  },
});
```

### Queue Features

- **Exponential backoff**: 3 attempts, 100ms base delay, 2x multiplier
- **Dead-letter logging**: Failed observations stored for debugging
- **Metrics tracking**: Success/failure rates available via `getQueueMetrics()`

---

## Redis Caching

The guidance API uses three cached fetch functions:

| Data | Cache Key Pattern | TTL |
|------|------------------|-----|
| KPIs | `benchbot:{env}:{orgId}:guidance:v1:kpis` | 60s |
| Warnings | `benchbot:{env}:{orgId}:guidance:v1:warnings` | 120s |
| Accuracy | `benchbot:{env}:{orgId}:guidance:v1:accuracy:{metric}:{days}` | 300s |

### Cache Behavior

```typescript
import { cacheGetOrCompute } from '@/lib/redis/cache';

const result = await cacheGetOrCompute<T>(
  orgId,
  'guidance',
  { type: 'kpis' },
  () => fetchKpis(orgId),
  { ttl: 60 }
);

// result.data: T
// result.cached: boolean
// result.cacheKey: string
```

---

## Rate Limiting

The guidance API is rate limited at 30 requests per minute per user:

```typescript
import { withRateLimit } from '@/lib/redis/rate-limit';
import { getAuth } from '@clerk/nextjs/server';

export default withRateLimit({
  endpoint: 'api/guidance',
  getUserId: (req) => getAuth(req).userId,
})(handler);
```

### Response Headers

| Header | Description |
|--------|-------------|
| `X-RateLimit-Limit` | Max requests per window |
| `X-RateLimit-Remaining` | Remaining requests |
| `X-RateLimit-Reset` | Unix timestamp when limit resets |
| `Retry-After` | Seconds until limit resets (on 429) |

---

## Testing

### Unit Tests

```bash
# Run all A/B testing tests
npm test -- --testPathPattern="guidance|ab-testing|observation"

# Specific test files
npm test -- __tests__/unit/lib/guidance-experiment.test.ts
npm test -- __tests__/unit/lib/observation-queue.test.ts
npm test -- __tests__/unit/api/guidance-enhanced-caching.test.ts
```

### Integration Tests

```bash
npm test -- __tests__/integration/api/guidance-enhanced.test.ts
npm test -- __tests__/integration/api/guidance-ab.test.ts
```

### Test Coverage Summary

| Category | Count |
|----------|-------|
| Unit tests | 20+ |
| Integration tests | 22 |
| API tests | 23 |
| Security tests | 13 |
| Component tests | 29 |
| **Total** | **99+** |

---

## Common Tasks

### Add a New Variant

1. Update `GuidanceVariant` type in `lib/guidance-experiment.ts`
2. Adjust bucket ranges in `assignGuidanceVariant()`
3. Add variant-specific messaging in `buildEnhancedGuidance()`
4. Update tests and OpenAPI spec

### Modify Priority Actions

1. Edit action creation in `buildEnhancedGuidance()` at `lib/zero-lead-guidance.ts`
2. Update priority tier logic if needed
3. Add/update tests in `__tests__/unit/lib/zero-lead-guidance.test.ts`

### Change Cache TTLs

1. Update `REDIS_CONFIG.namespaces.guidance.ttl` in `lib/redis/config.ts`
2. Or pass custom TTL in `cacheGetOrCompute()` options

### Check Observation Health

```typescript
import { getQueueMetrics, getQueueHealth } from '@/lib/server/observation-queue';

const metrics = getQueueMetrics();
// { queued, succeeded, failed, retried, deadLettered }

const health = getQueueHealth();
// { successRate, deadLetterCount, isHealthy }
```

---

## Troubleshooting

### Variant Not Changing

**Expected behavior**: Same org ID always gets the same variant. This is by design for experiment integrity.

### Observations Not Recording

1. Check `isExperimentActive()` returns `true`
2. Verify guidance is not `null` (observations only record when guidance shown)
3. Check queue health: `getQueueHealth().isHealthy`
4. Review dead letter log for failed observations

### Rate Limit Exceeded

- Check `X-RateLimit-Remaining` header
- Implement client-side throttling
- Contact admin to adjust limits if needed

### Accuracy Context Missing

1. Ensure `includeAccuracy=true` in request
2. Verify forecast accuracy samples exist for the org
3. Check `windowDays` parameter is within 7-365 range

---

## Related Documentation

- [ADR-006: A/B Testing Guidance Experiment](../adr/ADR-006-ab-testing-guidance-experiment.md)
- [Operations Runbook](../runbooks/AB_TESTING_OPERATIONS.md)
- [Code Review](../CODE_REVIEW_AB_TESTING.md)
- [OpenAPI Specification](../../frontend/public/openapi.yaml) - `/guidance/enhanced` and `/experiments/guidance-ab`

---

## API Reference

### GET /api/guidance/enhanced

**Parameters:**
- `metric` (query): `leads` | `conversions` | `revenue` (default: `leads`)
- `includeAccuracy` (query): boolean (default: `true`)
- `windowDays` (query): 7-365 (default: `30`)

**Response:**
```typescript
interface EnhancedGuidanceResponse {
  guidance: ZeroLeadGuidance | null;
  actions: PriorityAction[];
  accuracyContext: AccuracyContext;
  experimentVariant: 'control' | 'actionable' | 'educational';
  metadata: {
    generatedAt: string;
    confidenceAdjusted: boolean;
    metric: 'leads' | 'conversions' | 'revenue';
    windowDays: number;
    experimentActive: boolean;
  };
}
```

### GET /api/experiments/guidance-ab

**Response:**
```typescript
interface ExperimentResults {
  experimentKey: string;
  status: 'draft' | 'running' | 'paused' | 'completed';
  variants: Array<{
    variant: 'control' | 'variant';
    visitors: number;
    conversions: number;
    conversionRate: number;
    confidenceInterval: { lower: number; upper: number };
  }>;
  analysis: {
    zScore: number;
    pValue: number;
    significantAtAlpha: number;
    isSignificant: boolean;
    relativeLift: number;
  };
  createdAt: string;
  updatedAt: string;
}
```

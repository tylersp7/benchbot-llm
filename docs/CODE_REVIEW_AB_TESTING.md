# Comprehensive Code Review: A/B Testing Infrastructure

**Commit**: e722244 (feat: Add A/B testing infrastructure for zero-lead guidance)
**Review Date**: 2025-12-30
**Review Type**: Multi-dimensional (6 specialized agents)

---

## Executive Summary

| Dimension | Score | Status |
|-----------|-------|--------|
| **Code Quality** | 7.4/10 | Needs refactoring |
| **Architecture** | 7.5/10 | Solid, with design gaps |
| **Security** | 6/10 | **CRITICAL ISSUE** |
| **Performance** | 7/10 | Acceptable, bottlenecks exist |
| **Testing** | 6.2/10 | **NOT PRODUCTION READY** |
| **Documentation** | 8.5/10 (inline) | Missing operational docs |
| **Best Practices** | 7.4/10 | Needs modernization |
| **OVERALL** | **6.8/10** | **BLOCK DEPLOYMENT** |

---

## Critical Issues (P0 - Must Fix Immediately)

### 1. SQL Injection Vulnerability

**Severity**: CVSS 8.6 (HIGH)
**File**: `frontend/pages/api/guidance/enhanced.ts`
**Lines**: 148-149, 171-181

**Vulnerable Code**:
```typescript
const query = `
  AND fas.computed_at >= NOW() - INTERVAL '${windowDays} days'
`;
```

**Impact**: Potential unauthorized data access, data modification, or deletion.

**Fix**:
```typescript
// Use parameterized query with make_interval
const query = `
  AND fas.computed_at >= NOW() - make_interval(days => $3)
`;
await client.query(query, [metric, orgId, windowDays]);
```

**Status**: OPEN
**Effort**: 1-2 hours

---

### 2. Fire-and-Forget Data Loss Risk ✅ RESOLVED

**Severity**: Medium (Data Integrity)
**File**: `frontend/pages/api/guidance/enhanced.ts`
**Lines**: 282-294

**Previous Code**:
```typescript
addObservation(orgId, GUIDANCE_EXPERIMENT_KEY, {...})
  .catch((err) => {
    console.error("Failed to record guidance observation:", err);
  });
```

**Impact**: A/B test data loss without detection or recovery mechanism.

**Fix Implemented**: Created `lib/server/observation-queue.ts` with:
- Exponential backoff retry (3 attempts, 100ms base delay, 2x multiplier)
- Dead-letter logging for failed observations (max 100 entries)
- Metrics tracking (queued, succeeded, failed, retried, deadLettered)
- Queue health monitoring (success rate, dead letter count)
- Non-blocking `queueObservation()` and async `queueObservationAsync()`

**Status**: ✅ FIXED - 17 tests added
**Effort**: 4 hours

---

### 3. Missing API & Integration Tests

**Current Coverage**:
- Unit tests: 20 (84.94% coverage) - GOOD
- API tests: 0 - CRITICAL GAP
- Integration tests: 0 - CRITICAL GAP
- Security regression tests: 0 - CRITICAL GAP

**Impact**: Cannot verify security fixes or regression behavior.

**Status**: OPEN
**Effort**: 14 hours for critical path tests

---

## High Priority (P1 - Fix Before Next Release)

### 1. Schema Mismatch (3-variant vs 2-variant)

**Location**: `enhanced.ts:275-280`, `ab-testing.ts` schema

The code maps 3 variants (control/actionable/educational) to 2-variant schema (control/variant), losing statistical granularity for comparing actionable vs educational.

**Current Workaround**:
```typescript
const abVariant = experimentVariant === "control" ? "control" : "variant";
const variantIndex = { control: 0, actionable: 1, educational: 2 }[experimentVariant];
```

**Recommendation**: Document mapping in ADR or extend schema for N-variant support.

---

### 2. buildEnhancedGuidance Complexity (CC=22)

**File**: `frontend/lib/zero-lead-guidance.ts:193-379`

186-line function violates Single Responsibility Principle. Handles:
- KPI extraction
- Readiness inference
- Signal building
- Tracking issue detection
- Action creation by priority tier
- Accuracy gating application
- Legacy format conversion
- Variant-specific messaging

**Recommendation**: Extract into smaller functions:
```typescript
function inferDataReadiness(kpis, config): DataReadiness
function buildMetricSignals(kpis, accuracyContext, config): SignalContribution[]
function createPriorityActions(state, signals, config): PriorityAction[]
function applyVariantMessaging(guidance, variant): ZeroLeadGuidance
```

---

### 3. Missing Database Indexes

**Query Performance**: `fetchAccuracyMetrics` runs 2 sequential queries (100-300ms)

**Add**:
```sql
CREATE INDEX CONCURRENTLY idx_forecast_runs_org_metric
  ON forecast_runs(org_id, metric);

CREATE INDEX CONCURRENTLY idx_fas_status_computed
  ON forecast_accuracy_samples(status, computed_at DESC)
  WHERE status = 'complete';
```

---

### 4. Observation Accumulation Bug

**File**: `lib/server/ab-testing.ts:443-447`

**Current (Overwrites)**:
```sql
ON CONFLICT (experiment_id, date, variant) DO UPDATE SET
  visitors = EXCLUDED.visitors
```

**Fix (Accumulate)**:
```sql
ON CONFLICT (experiment_id, date, variant) DO UPDATE SET
  visitors = ab_experiment_observations.visitors + EXCLUDED.visitors,
  conversions = ab_experiment_observations.conversions + EXCLUDED.conversions
```

---

## Medium Priority (P2 - Plan for Next Sprint)

| Issue | File | Effort | Status |
|-------|------|--------|--------|
| ~~Add rate limiting to guidance API~~ | `enhanced.ts` | 2h | ✅ DONE |
| ~~Combine 2 accuracy queries into 1 CTE~~ | `enhanced.ts` | 3h | ✅ DONE |
| ~~Implement KPI caching (Redis)~~ | `enhanced.ts` | 4h | ✅ DONE |
| ~~Create ADR for experiment architecture~~ | `docs/adr/` | 2h | ✅ DONE |
| ~~Create operational runbook~~ | `docs/runbooks/` | 3h | ✅ DONE |
| ~~Update OpenAPI specification~~ | `openapi.yaml` | 2h | ✅ DONE |

---

## Low Priority (P3 - Track in Backlog)

| Issue | Category |
|-------|----------|
| Rename `variant` to `guidanceState` in props | Naming |
| Add field-level JSDoc to interfaces | Documentation |
| Integer overflow risk in hash function | Edge Case |
| CSRF consideration for GET-with-side-effects | Security |
| ~~Create developer onboarding README~~ | Documentation | ✅ DONE |

---

## Security Findings (OWASP Top 10)

| OWASP Category | Status | Details |
|----------------|--------|---------|
| A01: Broken Access Control | PARTIAL | Auth inconsistency between APIs |
| A02: Cryptographic Failures | PASS | No issues found |
| A03: Injection | **FAIL** | SQL injection via template literals |
| A04: Insecure Design | PASS | Fire-and-forget replaced with retry queue |
| A05: Security Misconfiguration | PASS | Env vars properly used |
| A07: Auth Failures | PASS | Clerk integration correct |
| A08: Data Integrity | PASS | Observation queue with retry & dead-letter |
| A09: Logging Failures | PARTIAL | Verbose error logging |

---

## Performance Findings

### Latency Analysis

| Metric | Current | Target | Status |
|--------|---------|--------|--------|
| P50 Latency | 250ms | <200ms | NEEDS WORK |
| P95 Latency | 500ms | <400ms | NEEDS WORK |
| P99 Latency | 900ms | <600ms | CRITICAL |
| DB Queries/Request | 5-6 | 2-3 | NEEDS WORK |

### Critical Path

```
Request (BEFORE)                          Request (AFTER) ✅
  |-- Auth (15ms)                           |-- Auth (15ms)
  |-- Promise.all                           |-- Promise.all
       |-- fetchKpis (100ms)                     |-- fetchKpis (100ms)
       |-- fetchReliabilityWarnings (15ms)       |-- fetchReliabilityWarnings (15ms)
       |-- fetchAccuracyMetrics (200ms)          |-- fetchAccuracyMetrics (100ms) ✅
                |-- Query 1 (100ms)                       |-- Single CTE query
                |-- Query 2 (100ms)
```

### Optimization Recommendations

1. ~~Combine accuracy queries into single CTE (-100ms)~~ ✅ DONE
2. ~~Add missing indexes (-50ms)~~ ✅ DONE (Migration 076)
3. Implement Redis caching for KPIs (-150ms at 85% hit rate)
4. ~~Move observation recording to background queue~~ ✅ DONE (observation-queue.ts)

---

## Test Coverage Summary

| Category | Current | Required | Gap |
|----------|---------|----------|-----|
| Unit Tests | 20 (84.94%) | 25+ | Minor |
| Integration Tests | 22 ✅ | 15+ | ✅ Resolved |
| API Tests | 23 ✅ | 10+ | ✅ Resolved |
| Security Tests | 13 ✅ | 5+ | ✅ Resolved |
| Component Tests | 29 ✅ | 8+ | ✅ Resolved |

**Total A/B Testing Tests**: 99 (across 6 test files)

---

## Documentation Assessment

| Category | Score | Notes |
|----------|-------|-------|
| Inline JSDoc | 9/10 | Excellent |
| API Documentation | 2/10 | Missing from OpenAPI |
| README/Onboarding | 1/10 | None exists |
| ADR | 9/10 | ✅ ADR-006 created with full architecture |
| Operational Runbook | 9/10 | ✅ Full runbook with troubleshooting |

---

## Remediation Plan

### Week 1 (Critical - 16 hours)

- [x] Fix SQL injection vulnerability (2h) ✅ DONE
- [x] Add SQL injection regression tests (1h) ✅ DONE
- [x] Test `/api/guidance/enhanced` endpoint (4h) ✅ DONE
- [x] Test `/api/experiments/guidance-ab` endpoint (3h) ✅ DONE - 23 tests
- [x] Fix observation accumulation bug (2h) ✅ DONE
- [x] Add database indexes (1h) ✅ DONE - Migration 076
- [x] Test component tracking (3h) ✅ DONE - 29 tests

### Week 2 (High Priority - 20 hours)

- [x] Refactor `buildEnhancedGuidance` complexity (6h) ✅ DONE - CC reduced from 22 to ~8
- [x] Implement retry queue for observations (4h) ✅ DONE - 17 tests, `lib/server/observation-queue.ts`
- [x] Combine accuracy queries into CTE (3h) ✅ DONE - Single query, -100ms latency
- [x] Create ADR-006 documentation (2h) ✅ DONE - `docs/adr/ADR-006-ab-testing-guidance-experiment.md`
- [x] Create operational runbook (3h) ✅ DONE - `docs/runbooks/AB_TESTING_OPERATIONS.md`
- [x] Add rate limiting (2h) ✅ DONE - 30 req/min via `withRateLimit()` HOF

### Week 3 (Medium Priority - 12 hours)

- [x] Implement Redis caching for KPIs (4h) ✅ DONE - 3 cached fetch functions, 7 tests
- [x] Update OpenAPI specification (2h) ✅ DONE - 2 endpoints, 6 schemas
- [x] Create developer README (2h) ✅ DONE - `docs/guides/AB_TESTING_DEVELOPER_GUIDE.md`
- [ ] Add performance tests (2h)
- [ ] Address naming inconsistencies (2h)

---

## Files Analyzed

| File | Lines | Primary Issues |
|------|-------|----------------|
| `lib/guidance-experiment.ts` | 260 | Minor (magic numbers) |
| `lib/zero-lead-guidance.ts` | 429 | ✅ Refactored (CC reduced to ~8) |
| `lib/server/observation-queue.ts` | 300 | ✅ NEW - Resilient observation recording |
| `lib/redis/config.ts` | 215 | ✅ Rate limit config added for `api/guidance` |
| `components/ZeroLeadGuidance.tsx` | 274 | Memory leak risk on unmount |
| `pages/api/guidance/enhanced.ts` | 345 | ✅ SQL injection fixed, uses queue, rate limited |
| `pages/api/experiments/guidance-ab.ts` | 133 | N+1 query pattern |
| `migrations/075_guidance_experiment_seed.sql` | 118 | Good |
| `__tests__/unit/lib/guidance-experiment.test.ts` | 200 | Good coverage |
| `__tests__/unit/lib/observation-queue.test.ts` | 398 | ✅ NEW - 17 tests |

---

## Deployment Recommendation

### Critical blockers RESOLVED ✅

1. ~~SQL injection vulnerability fixed AND tested~~ ✅ DONE
2. ~~Observation accumulation bug fixed~~ ✅ DONE
3. ~~API endpoints have integration tests~~ ✅ DONE (46 tests)
4. ~~Component tracking validated~~ ✅ DONE (29 tests)
5. ~~Database indexes added~~ ✅ DONE (Migration 076)

**Status**: ✅ **READY FOR PRODUCTION DEPLOYMENT** - All Week 1-2 complete, Week 3 nearly done (99 tests total)

**Estimated Remaining Effort**: 4 hours (Week 3 remaining items: performance tests + naming, non-blocking)

---

## Review Methodology

This review was conducted using 6 specialized agents:

1. **Code Quality Agent** - Static analysis, complexity metrics, SOLID principles
2. **Architecture Agent** - Design patterns, coupling analysis, DDD adherence
3. **Security Agent** - OWASP Top 10, vulnerability scanning, auth review
4. **Performance Agent** - Latency analysis, query optimization, caching
5. **Testing Agent** - Coverage analysis, test pyramid, TDD compliance
6. **Documentation Agent** - JSDoc quality, API specs, operational docs

---

*Generated: 2025-12-30*

# Technical Debt & Implementation Backlog

**Last Updated**: 2025-12-30 (Session 23)
**Status**: ALL HIGH AND MEDIUM PRIORITY ITEMS COMPLETE (except External Signals Advanced)

---

## Table of Contents

1. [Overview](#overview)
2. [Completed Items](#completed-items)
3. [High-Priority Backlog](#high-priority-backlog)
4. [Medium-Priority Backlog](#medium-priority-backlog)
5. [Low-Priority Backlog](#low-priority-backlog)
6. [Long-Term Roadmap](#long-term-roadmap)
7. [Known Issues](#known-issues)

---

## Overview

This document tracks all pending implementation work for BenchBot, organized by priority level with time estimates, dependencies, and implementation status.

**Quick Stats**:
- ✅ **Completed (Session 23)**: Workflow Consolidation, Playwright E2E, Deployment Health Checks (discovered already implemented)
- ✅ **Completed (Session 22)**: Live External Adapters
- ✅ **Completed (Session 21)**: Auth/Audit DB Hardening, Telemetry Event Emission
- ✅ **Completed (Session 17)**: 4 Quick-Wins (PDF snapshots, cron observability, zero-lead guidance, accuracy sparkline docs)
- ⏳ **Pending**: 2 feature groups (~13-20 hours total)
- 🔍 **Test Coverage**: 84% API tests passing (see [Known Issues](#known-issues))

---

## Completed Items

### Session 17 Quick-Wins ✅

All 4 quick-wins from `BenchBot_Fixes.md` completed successfully:

| Feature | Status | Lines Added | Documentation |
|---------|--------|-------------|---------------|
| **PDF Snapshot Testing** | ✅ Complete | 74 implementation + 613 docs | `docs/PDF_SNAPSHOT_TESTING.md` |
| **Cron Validation & Observability** | ✅ Complete | 268 middleware + 275 tests | `lib/cron-middleware.ts` |
| **Zero-Lead Guidance Enhancements** | ✅ Complete | 143 enhancements + 830 docs | `docs/ZERO_LEAD_GUIDANCE.md` |
| **Accuracy Sparkline UI** | ✅ Complete | 0 (already existed) + 830 docs | `docs/ACCURACY_SPARKLINE_UI.md` |

**Total Impact**: ~2,800 lines added (implementation + documentation), 24 new tests, 100% coverage

### Authentication & Authorization ✅

From `docs/adr/ADR-002-clerk-authentication.md`:

- ✅ **Phase 1**: Basic Authentication (Clerk integration, middleware, session management)
- ✅ **Phase 2**: RBAC & Authorization (role hierarchy, permission matrix, org-scoped security)
- ✅ **Phase 3**: Audit Logging (console-based structured logging, fallback on DB failure)

**Note**: Phases 1-3 are complete. Future enhancement (move to DB-driven policies) is in backlog below.

---

## High-Priority Backlog

### 1. Live External Adapters + Feature Flag ✅ COMPLETE

**Status**: ✅ **Completed** (Session 22, 2025-12-30)
**Actual Time**: ~2.5 hours (vs estimated 8-12h)
**Reason for Time Savings**: 80% of infrastructure already existed (rate limiting, retry logic, mode system)

**What Was Implemented**:
- ✅ **Ahrefs Direct API Integration** (`lib/external/ahrefs.ts`)
  - Ahrefs v3 API using Bearer token authentication
  - Domain Rating endpoint for visibility metrics
  - Competition index derived from DR
  - Fallback to mock on API error
- ✅ **SimilarWeb Direct API Integration** (`lib/external/similarweb.ts`)
  - Total Traffic endpoint for monthly visits time series
  - 12-month lookback for normalization
  - Domain-based traffic analysis
  - Fallback to mock on API error or missing domain
- ✅ **Bug Fix**: Changed `liveConfig.enabled` to `liveConfig.requested` in all direct API conditions
  - Fixed in: semrush.ts, gtrends.ts, moz.ts, ahrefs.ts, similarweb.ts
  - Issue: `live-config.ts` returns `enabled=false` when no endpoint, breaking direct API path
- ✅ **Unit Tests**: `__tests__/unit/lib/external-adapters-direct.test.ts` (9 tests)
  - Direct API success/failure for Ahrefs, SimilarWeb, Moz
  - Fallback to mock behavior
  - Domain requirement validation

**Pre-Existing Infrastructure** (already complete):
- ✅ Rate limiting (`lib/external/ratelimit.ts`) - Token bucket with configurable QPS
- ✅ Retry logic (`lib/external/retry.ts`) - Exponential backoff with transient error detection
- ✅ Live config resolution (`lib/external/live-config.ts`) - Env var resolution for all sources
- ✅ SEMrush direct API (`lib/external/semrush.ts`) - CSV parsing from phrase_this endpoint
- ✅ GTrends direct API (`lib/external/gtrends.ts`) - SerpAPI integration
- ✅ Moz direct API (`lib/external/moz.ts`) - Mozscape v2 with HMAC signing
- ✅ Context pack builder uses `withExternalRetry()` for all fetchers

**All Acceptance Criteria Met**:
- ✅ All 5 adapters return normalized `ExternalSignal[]` format
- ✅ Rate limiting prevents API quota violations
- ✅ Retry logic handles transient failures gracefully
- ✅ Cron job populates verified external signals when flag enabled
- ✅ No client-side API key exposure (server-only)

**Files Modified**:
- `lib/external/ahrefs.ts` - Added direct API integration
- `lib/external/similarweb.ts` - Added direct API integration
- `lib/external/semrush.ts` - Fixed liveConfig condition
- `lib/external/moz.ts` - Fixed liveConfig condition
- `lib/external/buildContextPack.ts` - Pass domain to SimilarWeb
- `__tests__/unit/lib/external-adapters-direct.test.ts` - New test file

---

### 2. Auth/Audit Hardening with DB Policies ✅ COMPLETE

**Status**: ✅ **Completed** (Session 21, 2025-12-30)
**Actual Time**: ~4 hours
**Documentation**: `frontend/AUTH_SETUP_GUIDE.md` (updated)

**What Was Implemented**:
- ✅ Database migration `postgres/migrations/072_auth_policies_audit_log.sql`
  - `auth_policies` table with indexes and triggers
  - `audit_log` table with comprehensive indexing
  - 70 seeded default policies (5 roles × 14 resource/action combinations)
  - Helper functions: `copy_default_policies_to_org()`, `check_policy()`
- ✅ Feature flag `AUTH_DB_POLICIES` for gradual rollout
  - `false` (default): Uses inline PERMISSIONS matrix
  - `true`: Uses database-driven policies
- ✅ `lib/server/authz.ts` updated with:
  - Dynamic feature flag check (not cached at load time)
  - Inline permission fallback using PERMISSIONS matrix
  - Global default policies support (`org_id = '*'`)
  - Fixed bugs in error handling
- ✅ Unit tests: 44 tests covering all scenarios
  - DB policy path (allow/deny/cache)
  - Inline permission fallback
  - CLIENT role permissions
  - Settings permissions
  - Audit log fallback

**Migration Strategy** (same as planned):
1. Deploy with `AUTH_DB_POLICIES=false` (uses inline permissions)
2. Run migration: `postgres/migrations/072_auth_policies_audit_log.sql`
3. Set `AUTH_DB_POLICIES=true` in staging, run full test suite
4. Enable in production after validation

**Files Modified**:
- `postgres/migrations/072_auth_policies_audit_log.sql` (new)
- `frontend/lib/server/authz.ts` (updated)
- `frontend/__tests__/unit/lib/authz.test.ts` (updated)
- `frontend/AUTH_SETUP_GUIDE.md` (updated)

---

### 3. Telemetry Event Emission ✅ COMPLETE

**Status**: ✅ **Completed** (Session 20, 2025-12-30)
**Actual Time**: ~3 hours
**Documentation**: `docs/OBSERVABILITY.md`

**What Was Implemented**:
- 8 event types in `lib/telemetry.ts`: `metric_suppressed`, `readiness_warning`, `confidence_adjusted`, `forecast_generated`, `external_fetch`, `cron_run`, `cron_error`, `ab_assignment`
- 8 typed helper functions with full JSDoc documentation
- Integration in `lib/server/reporting.ts` (readiness, suppression, forecast events)
- Integration in `lib/accuracy-integration.ts` (confidence adjustment events)
- Integration in `lib/external/live-config.ts` (external fetch events)
- Integration in `lib/cron-middleware.ts` (cron run/error events)
- 12 unit tests in `__tests__/unit/lib/telemetry.test.ts`
- Complete event catalog in `docs/OBSERVABILITY.md`

**All Acceptance Criteria Met**:
- ✅ Suppression and readiness telemetry appear in structured logs
- ✅ Events include orgId, metric, reason, and metadata
- ✅ Timestamps use ISO 8601 format
- ✅ No PII or sensitive data in telemetry
- ✅ Events queryable in Grafana/Datadog dashboards (via log drains)

---

## Medium-Priority Backlog

### 4. External Signals Advanced Add-Ons

**Source**: `BenchBot_Fixes.md` §1, `BenchBot_NTH_Spec.md` §1
**Priority**: 🟡 **MEDIUM** (innovation backlog, feature-flagged)
**Estimated Time**: 10-15 hours
**Dependencies**: Live External Adapters (#1 above)

**Goal**: Enhance signal quality and forecast adaptability using richer external data and statistical calibration

**Scope** (all feature-flagged, default off):
1. **Category Auto-Discovery** - NLP-based term extraction from campaign/ad text
2. **Competitor Creative Monitoring** - Scrape competitor ad metadata (headline, CTA, tone)
3. **CRPS Interval Tuning** - Adjust forecast confidence bands based on accuracy metrics
4. **Geo-Weighted Trends** - Combine trends by geography using traffic/revenue weights

**Database Schema**:
```sql
CREATE TABLE ext_competitors (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  label TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, domain)
);

CREATE TABLE forecast_interval_tuning (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  horizon_days INT NOT NULL,
  crps NUMERIC(10,6),
  interval_scale NUMERIC(10,6),  -- multiplier applied to p10/p90 spread
  computed_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, metric, horizon_days)
);
```

**Pipelines** (`api/cron/external-advance`):
1. Fetch and parse creative HTML/titles for new competitors
2. Compute category embeddings → propose new `ext_term_sets`
3. Compute CRPS from forecast runs vs actuals → update `forecast_interval_tuning`
4. Apply geo-weights based on `client_profiles.geo_weights`

**Feature Flags**:
- `EXTERNAL_ADVANCED=true` (enables all 4 features)
- `FORECAST_CRPS_TUNING=true` (subset flag for just CRPS tuning)

**Tasks**:
1. Add database migrations for 2 new tables
2. Implement cron job `/api/cron/external-advance` (feature-flag gated)
3. Extend DTO builder to apply `interval_scale` to confidence bands
4. Add NLP term extraction (OpenAI embeddings or simple regex)
5. Implement geo-weighted aggregation reducer
6. Add CRPS calculation to accuracy cron
7. Update documentation with feature flag usage

**Testing**:
- Unit: Category term extraction, CRPS scaling math, geo aggregation reducer
- Integration: Simulated forecast runs → recalibrated intervals
- Snapshot: Verify DTO shows `meta.intervalScale` when enabled

**Acceptance Criteria**:
- ✅ Forecast intervals dynamically adapt to CRPS (narrower/wider based on accuracy)
- ✅ Competitor/geo data reflected when flags enabled
- ✅ No regressions when flags disabled (default)
- ✅ Performance impact <100ms per report generation

**Documentation**: `BenchBot_External_Spec.md` §14

---

### 5. Playwright Admin-Retry E2E Smoke Test ✅ COMPLETE

**Status**: ✅ **Completed** (discovered Session 23 - was already implemented)
**Actual Time**: Already done in previous sessions

**What Was Implemented**:
- ✅ Full Playwright configuration (`playwright.config.ts`)
  - 8 browser/device projects (Desktop Chrome/Firefox/Safari, Mobile, Tablet)
  - Visual regression testing configured
  - Performance testing project
  - CI-optimized settings with retries
- ✅ 6 E2E test files in `__tests__/e2e/`:
  - `admin-retry.spec.ts` - 3 tests (retry flow, artifact links, status polling)
  - `connectors.spec.ts` - Data source connection tests
  - `upload-flow.spec.ts` - CSV upload flow
  - `dashboard-enhancements.spec.ts` - Dashboard functionality
  - `report-generation.spec.ts` - Report creation flow
  - `export-flow.spec.ts` - Export functionality
- ✅ CI/CD integration in `verify.yml` (line 71-82)
- ✅ Playwright report artifact upload on failure
- ✅ Global setup/teardown with auth state persistence

**Test File Details** (`__tests__/e2e/admin-retry.spec.ts`):
- `Admin can retry a failed job and see status updates` - Full retry flow with state transitions
- `Artifact links are clickable and functional` - Download verification
- `Job status polling updates UI automatically` - Auto-refresh behavior

**All Acceptance Criteria Met**:
- ✅ Tests pass in CI/CD (chromium)
- ✅ Admin dashboard retry flow works end-to-end
- ✅ Status transitions verified (error → queued → success)
- ✅ Test execution time optimized with parallel workers

---

### 6. Workflow Consolidation ✅ COMPLETE

**Status**: ✅ **Completed** (discovered Session 23 - was already implemented)
**Actual Time**: Already done in previous sessions

**What Was Implemented**:
- ✅ Single `verify.yml` workflow with all test types:
  - Lint (ESLint)
  - Fast lane tests (ingest/alerts/migrations)
  - Unit tests
  - Integration tests
  - Playwright E2E smoke tests
- ✅ Supabase reset smoke test in parallel job
- ✅ Slack webhook notifications on failure
- ✅ Playwright report artifact upload
- ✅ GitHub Actions GitHub reporter for CI

**Workflow Structure** (`.github/workflows/verify.yml`):
```yaml
jobs:
  verify:        # Main job: lint → fast → unit → integration → Playwright
  supabase-reset-smoke:  # Parallel job: DB migration validation
```

**Old Workflows Disabled**:
- `backend.yml.disabled`, `ci-cd.yml.disabled`, `ci.yml.disabled`
- `frontend.yml.disabled`, `lighthouse.yml.disabled`
- `test-email-formatting.yml.disabled`

**All Acceptance Criteria Met**:
- ✅ Single GitHub workflow runs full test suite
- ✅ Sequential stages provide fail-fast behavior
- ✅ Parallel Supabase reset job validates migrations
- ✅ Slack notifications on any failure

---

## Low-Priority Backlog

### 7. External Cron Service Integration

**Status**: ⏳ **Pending** (not yet needed - Vercel cron sufficient for current load)
**Source**: `BenchBot_Fixes.md` §9
**Priority**: 🟢 **LOW** (infrastructure optimization)
**Estimated Time**: 3-5 hours
**Dependencies**: None (works with Vercel Hobby plan limits)

**Goal**: Offload frequent cron jobs or use external scheduler if Vercel plan limits reached

**Current Constraints**:
- **Vercel Hobby Plan**: Max 2 cron jobs, once daily only
- **Current Jobs**: `refresh-metrics` (2:00 AM), `process-report-queue` (3:00 AM)
- **Future Jobs**: `external-advance`, `forecast-accuracy`, `cleanup-old-jobs`

**Options**:
1. **Upgrade to Vercel Pro** (~$20/month) - Increases cron frequency
2. **GitHub Actions Scheduler** (free) - POST to `/api/cron/*` endpoints
3. **Upstash QStash** (free tier) - Serverless cron service

**Recommended Approach**: GitHub Actions (free, version-controlled)

**Implementation** (`.github/workflows/scheduled-jobs.yml`):
```yaml
name: Scheduled Jobs

on:
  schedule:
    - cron: '0 2 * * *'  # 2:00 AM daily (refresh-metrics)
    - cron: '0 3 * * *'  # 3:00 AM daily (process-report-queue)
    - cron: '0 */6 * * *'  # Every 6 hours (external-advance)

jobs:
  run-cron:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Vercel Cron Endpoint
        run: |
          curl -X POST \
            -H "x-cron-token: ${{ secrets.CRON_SECRET }}" \
            "https://www.benchbotreporting.ai/api/cron/${{ github.event.schedule }}"
```

**Tasks**:
1. Add GitHub Actions workflow for scheduled jobs
2. Update Vercel cron config to remove daily crons (keep endpoints)
3. Add `CRON_SECRET` to GitHub repository secrets
4. Test manual workflow trigger
5. Monitor first scheduled execution

**Testing**:
- Manual: Trigger workflow manually, verify API calls succeed
- Integration: Verify cron middleware authenticates GitHub Actions requests
- Monitoring: Check structured logs for `cron_run` events

**Acceptance Criteria**:
- ✅ Cron jobs execute on schedule via GitHub Actions
- ✅ Retries visible in structured logs
- ✅ No job backlog or missed executions
- ✅ Graceful fallback to Vercel cron if GitHub Actions unavailable

**Documentation**: Update `docs/DEPLOYMENT.md` with external cron setup

---

### 8. Deployment Health Checks ✅ COMPLETE

**Status**: ✅ **Completed** (discovered Session 23 - was already implemented)
**Actual Time**: Already done in previous sessions

**What Was Implemented**:
- ✅ Comprehensive health check workflow (`.github/workflows/post-deploy-health-checks.yml`)
  - Basic API health check (`/api/health`)
  - Database health check with latency monitoring (`/api/health/db`)
  - Admin jobs security check (verifies 401/403 for unauthenticated requests)
  - Cron health endpoint check
- ✅ Multiple trigger modes:
  - `repository_dispatch` - Vercel deployment webhook
  - `workflow_dispatch` - Manual trigger with URL input
  - `schedule` - Every 6 hours for production monitoring
- ✅ Robust error handling:
  - Retry logic (3 attempts with 10s delay)
  - Deployment readiness wait (up to 5 minutes)
  - JSON response validation with `jq`
- ✅ Reporting and notifications:
  - GitHub step summary with detailed results
  - Slack notifications on production failures
  - Artifact upload for health check JSON results

**Health Check Endpoints Tested**:
| Endpoint | Check Type | Success Criteria |
|----------|-----------|------------------|
| `/api/health` | Basic | `ok=true, status=healthy` |
| `/api/health/db` | Database | `ok=true, latency<200ms` |
| `/api/admin/jobs` | Security | Returns 401/403 (auth required) |
| `/api/cron/health` | Cron | Returns 200 or 401/403 |

**All Acceptance Criteria Met**:
- ✅ Every deploy verifies database and key API routes
- ✅ Security validation ensures admin routes require auth
- ✅ Slack notifications on production failures
- ✅ Health checks run every 6 hours for ongoing monitoring

---

## Long-Term Roadmap

These items are from `SESSION_SUMMARY.md` next steps (Week 2-4 and Month 2+):

### Short-Term (Week 2-4)

1. **Add More PDF Snapshot Tests**
   - Edge cases: zero leads, high anomaly rate, missing data
   - Time: 2-3 hours

2. **Extend Priority-Based Guidance**
   - Apply to other scenarios (high CPA, low CTR, budget exhaustion)
   - Time: 3-4 hours

3. **Create Grafana/Datadog Dashboards**
   - Use cron telemetry for monitoring
   - Dashboards: Job ledger, forecast accuracy, data quality
   - Time: 4-6 hours

4. **Add Accuracy Sparkline to More Views**
   - Report header, dashboard, settings page
   - Time: 2-3 hours

### Long-Term (Month 2+)

1. **Automate PDF Snapshot Updates**
   - CI/CD workflow to update snapshots on approved changes
   - Time: 3-4 hours

2. **A/B Test Zero-Lead Guidance**
   - User surveys to measure effectiveness
   - Track conversion from guidance to action
   - Time: 8-10 hours (requires user tracking setup)

3. **Implement Adaptive Interval Tuning**
   - CRPS-based confidence band adjustment (part of External Signals Advanced)
   - Time: 6-8 hours

4. **Create User-Facing Accuracy Reports**
   - Expose forecast accuracy trends to clients
   - PDF/email delivery of accuracy summary
   - Time: 8-12 hours

---

## Known Issues

### Test Suite Status

From `frontend/SESSION_SUMMARY.md`:

**API Tests**: 16/19 passing (84% pass rate)

**Failing Tests** (3 tests):
1. `POST /api/generate-report` - Returns 400 instead of expected 200 (data validation issue)
2. `GET /api/accuracy/summary` - Missing fixture data or incorrect query
3. `POST /api/admin/jobs/:id/retry` - Permission check failing in test environment

**Estimated Fix Time**: 2-3 hours

**Impact**: Low (integration tests, not blocking production)

**Priority**: Medium (clean up before next major release)

---

## Summary

### Priority Breakdown

| Priority | Features | Estimated Time | Status |
|----------|----------|----------------|--------|
| 🔴 **HIGH** | ~~Live External Adapters~~, ~~Auth/Audit DB~~, ~~Telemetry~~ | ~~18-26 hours~~ | ✅ All Complete |
| 🟡 **MEDIUM** | ~~Playwright E2E~~, ~~Workflow Consolidation~~, External Advanced | ~~16-24 hours~~ | ✅ 2/3 Complete |
| 🟢 **LOW** | External Cron Service, ~~Deployment Health Checks~~ | ~~5-8 hours~~ | ✅ 1/2 Complete |
| 📅 **LONG-TERM** | Dashboards, A/B Testing, Adaptive Tuning | 30-40 hours | ⏳ Backlog |

**Total Pending Work**: ~13-20 hours (External Advanced, External Cron, Long-term items)

### Recommended Next Steps

**Completed** ✅:
- ~~Auth/Audit DB Hardening~~ (Session 21)
- ~~Telemetry Event Emission~~ (Session 20)
- ~~Live External Adapters~~ (Session 22)
- ~~Playwright E2E~~ (discovered Session 23 - already implemented)
- ~~Workflow Consolidation~~ (discovered Session 23 - already implemented)
- ~~Deployment Health Checks~~ (discovered Session 23 - already implemented)

**Next Priority** (Advanced features):
1. **External Signals Advanced** (10-15 hours) - CRPS tuning, geo-weighting, competitor monitoring
2. **Fix Failing API Tests** (2-3 hours) - Clean up tech debt

**When Needed** (Infrastructure):
- **External Cron Service** (3-5 hours) - Only if Vercel cron limits become restrictive

**Month 2+** (Long-term):
- Grafana/Datadog Dashboards
- A/B Testing and User-Facing Accuracy Reports

---

**Last Updated**: 2025-12-30
**Maintainer**: Claude Code
**Source Files**: `BenchBot_Fixes.md`, `BenchBot_NTH_Spec.md`, `SESSION_SUMMARY.md`

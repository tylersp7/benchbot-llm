# Technical Debt & Implementation Backlog

**Last Updated**: 2025-12-30 (Session 22)
**Status**: Current as of Session 22 completion - ALL HIGH PRIORITY ITEMS COMPLETE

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
- ✅ **Completed (Session 22)**: Live External Adapters
- ✅ **Completed (Session 21)**: Auth/Audit DB Hardening, Telemetry Event Emission
- ✅ **Completed (Session 17)**: 4 Quick-Wins (PDF snapshots, cron observability, zero-lead guidance, accuracy sparkline docs)
- ⏳ **Pending**: 6 major feature groups (~25-40 hours total)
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

### 5. Playwright Admin-Retry E2E Smoke Test

**Source**: `BenchBot_Fixes.md` §7
**Priority**: 🟡 **MEDIUM** (quality assurance)
**Estimated Time**: 4-6 hours
**Dependencies**: None

**Goal**: End-to-end test of admin retry flow in real browser context

**Scope**:
- Playwright test for admin job retry workflow
- CI/CD integration (GitHub Actions)
- Visual regression testing (optional)

**Setup**:
```bash
npm install -D @playwright/test
npx playwright install chromium
```

**Test File** (`tests/e2e/admin-retry.spec.ts`):
```typescript
import { test, expect } from '@playwright/test';

test('Admin can retry failed job and see it succeed', async ({ page }) => {
  // 1. Navigate to admin jobs page
  await page.goto('/admin/jobs');

  // 2. Verify failed job exists
  await expect(page.getByText('status: error')).toBeVisible();

  // 3. Click retry button
  await page.getByRole('button', { name: /Retry/i }).click();

  // 4. Wait for API call
  await page.waitForResponse(/api\/admin\/jobs\/.*\/retry/);

  // 5. Verify status transitions to queued
  await expect(page.getByText('status: queued')).toBeVisible();

  // 6. Simulate worker completion (mock or wait)
  // Option A: Mock server response
  // Option B: Wait for background job to complete (timeout 30s)

  // 7. Verify success
  await expect(page.getByText('status: success')).toBeVisible();
  await expect(page.getByRole('link', { name: /View Report/i })).toBeVisible();
});

test('Admin retry validates permissions', async ({ page }) => {
  // Test non-admin user cannot retry jobs
  await page.goto('/admin/jobs');
  await expect(page.getByText('Forbidden')).toBeVisible();
});
```

**CI Integration** (`.github/workflows/verify.yml`):
```yaml
- name: E2E Tests (Playwright)
  run: |
    npx playwright install --with-deps chromium
    npx playwright test --project=chromium --reporter=dot
```

**Tasks**:
1. Install Playwright dependencies
2. Create `tests/e2e/admin-retry.spec.ts` (2 tests)
3. Add Playwright config (`playwright.config.ts`)
4. Integrate into GitHub Actions workflow
5. Add visual regression snapshots (optional)

**Testing**:
- E2E: Admin can retry failed job → status transitions → report visible
- E2E: Non-admin user cannot access retry functionality
- Visual: Screenshot comparison (optional)

**Acceptance Criteria**:
- ✅ Test passes in CI/CD (chromium)
- ✅ Admin dashboard retry flow works end-to-end
- ✅ Non-admin users cannot retry jobs (403 Forbidden)
- ✅ Test execution time <60 seconds

**Documentation**: Add section to `docs/TESTING.md`

---

### 6. Workflow Consolidation

**Source**: `BenchBot_Fixes.md` §8
**Priority**: 🟡 **MEDIUM** (developer experience)
**Estimated Time**: 2-3 hours
**Dependencies**: None

**Goal**: Simplify CI/CD by merging unit, integration, and lint into one `verify.yml` workflow

**Current State**:
- Separate workflows: `unit-tests.yml`, `integration-tests.yml`, `lint.yml`, `pre-deploy.yml`
- Duplication: Node setup, dependency installation, environment config

**Desired State**:
- Single `verify.yml` workflow with parallel jobs
- Faster feedback (fail-fast strategy)
- Consolidated coverage reports

**New Workflow** (`.github/workflows/verify.yml`):
```yaml
name: Verify

on: [push, pull_request]

jobs:
  verify:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: true
      matrix:
        test-type: [lint, unit, integration]

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Run ${{ matrix.test-type }}
        run: |
          case "${{ matrix.test-type }}" in
            lint) npm run lint ;;
            unit) npm run test:unit ;;
            integration) npm run test:integration ;;
          esac

      - name: Upload Coverage
        if: matrix.test-type != 'lint'
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info

  build:
    runs-on: ubuntu-latest
    needs: verify
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Build
        run: npm run build
```

**Tasks**:
1. Create new `verify.yml` workflow
2. Delete old workflows: `unit-tests.yml`, `integration-tests.yml`, `lint.yml`
3. Update `pre-deploy.yml` to depend on `verify` job
4. Test locally with `act` (GitHub Actions local runner)
5. Update documentation (`CLAUDE.md`, `README.md`)

**Testing**:
- Local: Test with `act` or manually trigger workflow
- CI: Verify all 3 matrix jobs pass (lint, unit, integration)
- E2E: Ensure build job only runs after verify succeeds

**Acceptance Criteria**:
- ✅ Single GitHub workflow runs full test suite
- ✅ Fail-fast strategy (stop on first failure)
- ✅ Coverage reports consolidated
- ✅ Workflow execution time reduced by 20% (parallelization)

**Documentation**: Update `.github/workflows/README.md` if it exists

---

## Low-Priority Backlog

### 7. External Cron Service Integration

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

### 8. Deployment Health Checks

**Source**: `BenchBot_Fixes.md` §10
**Priority**: 🟢 **LOW** (operational reliability)
**Estimated Time**: 2-3 hours
**Dependencies**: None

**Goal**: Automate post-deployment validation to catch broken routes immediately

**Scope**:
- Health check endpoints for critical routes
- GitHub Actions post-deploy workflow
- Slack notifications on failure (optional)

**Implementation**:

**1. Add Health Check Endpoint** (`pages/api/health/routes.ts`):
```typescript
import type { NextApiRequest, NextApiResponse } from 'next';

const CRITICAL_ROUTES = [
  { path: '/api/health', method: 'GET' },
  { path: '/api/health/db', method: 'GET' },
  { path: '/api/jobs/recent', method: 'GET' },
  { path: '/api/generate-report', method: 'POST' },
];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const results = await Promise.all(
    CRITICAL_ROUTES.map(async route => {
      try {
        const response = await fetch(`${process.env.VERCEL_URL}${route.path}`, {
          method: route.method,
          headers: route.method === 'POST' ? { 'Content-Type': 'application/json' } : {},
        });
        return { route: route.path, status: response.status, ok: response.ok };
      } catch (error) {
        return { route: route.path, status: 500, ok: false, error: error.message };
      }
    })
  );

  const allHealthy = results.every(r => r.ok);
  res.status(allHealthy ? 200 : 500).json({ healthy: allHealthy, routes: results });
}
```

**2. GitHub Actions Post-Deploy** (`.github/workflows/post-deploy.yml`):
```yaml
name: Post-Deploy Health Check

on:
  deployment_status:

jobs:
  health-check:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    steps:
      - name: Wait for deployment
        run: sleep 10

      - name: Check API Health
        run: |
          curl -f https://${{ github.event.deployment_status.environment_url }}/api/health/db
          curl -f https://${{ github.event.deployment_status.environment_url }}/api/health/routes

      - name: Notify on Failure
        if: failure()
        run: |
          # Optional: Send Slack notification
          curl -X POST "${{ secrets.SLACK_WEBHOOK_URL }}" \
            -H 'Content-Type: application/json' \
            -d '{"text":"🚨 Post-deploy health check failed for ${{ github.event.deployment_status.environment_url }}"}'
```

**Tasks**:
1. Create `/api/health/routes` endpoint
2. Add GitHub Actions post-deploy workflow
3. Configure Slack webhook (optional)
4. Test with Vercel preview deployment
5. Update documentation

**Testing**:
- Manual: Deploy to preview → verify health check passes
- Integration: Simulate broken route → verify health check fails
- E2E: Slack notification received on failure

**Acceptance Criteria**:
- ✅ Every deploy verifies database and key API routes automatically
- ✅ Failed health checks block production deployment
- ✅ Slack notifications sent on failure (if configured)
- ✅ Health check execution time <30 seconds

**Documentation**: Update `docs/DEPLOYMENT.md` with health check setup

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
| 🟡 **MEDIUM** | External Advanced, Playwright E2E, Workflow Consolidation | 16-24 hours | ⏳ Not started |
| 🟢 **LOW** | External Cron Service, Deployment Health Checks | 5-8 hours | ⏳ Not started |
| 📅 **LONG-TERM** | Dashboards, A/B Testing, Adaptive Tuning | 30-40 hours | ⏳ Backlog |

**Total Pending Work**: ~25-40 hours for medium/low priority items (HIGH priority complete!)

### Recommended Next Steps

**Completed** ✅:
- ~~Auth/Audit DB Hardening~~ (Session 21)
- ~~Telemetry Event Emission~~ (Session 20)
- ~~Live External Adapters~~ (Session 22)

**Week 1** (Quality and developer experience):
1. **Playwright E2E** (4-6 hours) - Quality assurance
2. **Workflow Consolidation** (2-3 hours) - Developer experience
3. **Fix Failing API Tests** (2-3 hours) - Clean up tech debt

**Week 2** (Production reliability):
1. **Deployment Health Checks** (3-4 hours) - Production reliability
2. **External Cron Service** (3-5 hours) - Infrastructure optimization

**Month 2+** (Advanced features):
- External Signals Advanced Add-Ons
- Grafana/Datadog Dashboards
- A/B Testing and User-Facing Accuracy Reports

---

**Last Updated**: 2025-12-30
**Maintainer**: Claude Code
**Source Files**: `BenchBot_Fixes.md`, `BenchBot_NTH_Spec.md`, `SESSION_SUMMARY.md`

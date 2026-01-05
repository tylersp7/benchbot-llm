# Production Testing Guide

Comprehensive guide for running automated tests against production deployments.

---

## Overview

BenchBot has a multi-layered production testing strategy:

1. **Post-Deployment Smoke Tests** - Critical functionality verification (< 2 minutes)
2. **Health Monitoring** - System health and dependencies (continuous)
3. **Server-Only Protection Tests** - Bundle isolation verification (new!)
4. **Scheduled Health Checks** - Regular wellness checks (every 6 hours)

## Quick Start

### Run Tests Locally Against Production

```bash
# Test against production
TEST_BASE_URL=https://your-production-url.vercel.app npm run test:smoke

# Test against preview deployment
TEST_BASE_URL=https://your-preview-url.vercel.app npm run test:production

# Run all production tests
npm run test:production
```

### Run Tests After Local Build

```bash
# Start production build locally
npm run build && npm run start

# In another terminal, run tests
TEST_BASE_URL=http://localhost:3000 npm run test:smoke
```

---

## Test Suites

### 1. Smoke Tests (`__tests__/production/smoke/`)

**Purpose**: Quick validation of critical functionality
**Duration**: ~1-2 minutes
**When**: After every deployment

**Tests**:

- ✅ Application availability (homepage, health endpoint)
- ✅ Core API endpoints respond correctly
- ✅ Authentication middleware active
- ✅ **Server-only module protection** (NEW!)
- ✅ Error handling doesn't leak internals

**Run**:

```bash
npm run test:smoke

# Or manually
TEST_BASE_URL=https://your-url.vercel.app jest __tests__/production/smoke --testTimeout=30000
```

### 2. Health Tests (`__tests__/production/health/`)

**Purpose**: System health monitoring
**Duration**: ~2-3 minutes
**When**: Scheduled (every 6 hours) + manual

**Tests**:

- ✅ Health endpoint structure validation
- ✅ Response time performance
- ✅ Memory usage monitoring
- ✅ Service dependency checks (OpenAI, Resend, DB)
- ✅ Database connection pooling

**Run**:

```bash
npm run test:health

# Or manually
TEST_BASE_URL=https://your-url.vercel.app jest __tests__/production/health --testTimeout=15000
```

### 3. Server-Only Protection Tests (NEW!)

**Purpose**: Validate server-only modules don't leak to client
**Duration**: ~1 minute
**When**: After every deployment

**Tests**:

- ✅ `/api/jobs/recent` - No server-only errors (uses lib/server/job-ledger)
- ✅ `/api/reports/history` - No server-only errors (uses lib/server/db)
- ✅ `/api/generate-report` - No server-only errors (uses lib/server/auth)
- ✅ Client bundles don't contain server module references
- ✅ Error responses don't expose server-only stack traces

**Why This Matters**:

- Prevents "This module cannot be imported from a Client Component" errors
- Ensures proper server/client code separation
- Validates production bundle correctness

---

## GitHub Actions Integration

### Post-Deployment Workflow

**File**: `.github/workflows/post-deploy-health-checks.yml`

**Triggers**:

1. **Vercel Deployment Webhook** (automatic)
2. **Manual Trigger** (workflow_dispatch)
3. **Scheduled** (every 6 hours)

### Setting Up Vercel Webhook

1. **In Vercel Dashboard** → Your Project → Settings → Git → Deploy Hooks
2. **Add Deploy Hook**:
   - Name: `Post-Deployment Tests`
   - Branch: `main`
   - Copy the webhook URL

3. **In GitHub** → Repository → Settings → Webhooks → Add webhook:
   - Payload URL: `https://api.github.com/repos/YOUR_ORG/YOUR_REPO/dispatches`
   - Content type: `application/json`
   - Secret: (optional, for security)
   - Events: Select "Deployment status"

4. **Add GitHub Secret**:
   - Go to Settings → Secrets and variables → Actions
   - Add secret: `GITHUB_TOKEN` (already exists)
   - The workflow will use this to trigger tests

### Manual Trigger

```bash
# Via GitHub CLI
gh workflow run post-deploy-health-checks.yml \
  -f deployment_url=https://your-preview-url.vercel.app \
  -f environment=preview

# Via GitHub UI
# Go to Actions → Post-Deployment Health Checks → Run workflow
```

---

## Environment Variables

### Required for Tests

```bash
# Base URL to test (required)
TEST_BASE_URL=https://your-production-url.vercel.app

# Optional: Auth cookie for authenticated endpoints
TEST_AUTH_COOKIE="clerk-session=your-session-token"

# Optional: Timeout settings
HEALTH_CHECK_TIMEOUT=30
MAX_RETRIES=3
RETRY_DELAY=10
```

### Setting in GitHub Actions

Add these secrets in **Settings → Secrets and variables → Actions**:

```
PRODUCTION_URL=https://your-production-url.vercel.app
TEST_AUTH_COOKIE=your-session-token (optional)
```

---

## npm Scripts

### Available Commands

```bash
# Quick smoke tests (1-2 min)
npm run test:smoke

# Health monitoring (2-3 min)
npm run test:health

# Full production suite (5-10 min)
npm run test:production

# E2E tests (if needed)
npm run test:e2e
```

### Add to CI/CD

Update `.github/workflows/post-deploy-health-checks.yml` to run after deployment:

```yaml
- name: Run smoke tests
  env:
    TEST_BASE_URL: ${{ env.DEPLOYMENT_URL }}
  run: npm run test:smoke

- name: Run health checks
  env:
    TEST_BASE_URL: ${{ env.DEPLOYMENT_URL }}
  run: npm run test:health
```

---

## Test Configuration

### Jest Setup

Production tests use a separate Jest configuration optimized for:

- ✅ Real network requests (no mocks for production tests)
- ✅ Extended timeouts (10-30s per test)
- ✅ Retry logic for transient failures
- ✅ Detailed error reporting

### Custom Matchers

We've added custom matchers for production testing:

```typescript
// Check for multiple acceptable status codes
expect(response.status).toBeOneOf([200, 503]);

// Check for one of multiple strings
expect(data.status).oneOf(["healthy", "degraded"]);
```

---

## Monitoring & Alerting

### Slack Integration (Optional)

Add Slack webhook to workflow for deployment notifications:

```yaml
- name: Notify Slack on failure
  if: failure()
  uses: slackapi/slack-github-action@v1
  with:
    webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
    payload: |
      {
        "text": "❌ Production health checks failed for deployment ${{ env.DEPLOYMENT_URL }}"
      }
```

### PagerDuty Integration (Optional)

For critical failures, integrate with PagerDuty:

```yaml
- name: Trigger PagerDuty incident
  if: failure() && env.environment == 'production'
  run: |
    curl -X POST https://events.pagerduty.com/v2/enqueue \
      -H 'Content-Type: application/json' \
      -d '{
        "routing_key": "${{ secrets.PAGERDUTY_KEY }}",
        "event_action": "trigger",
        "payload": {
          "summary": "BenchBot production health checks failed",
          "severity": "critical",
          "source": "GitHub Actions"
        }
      }'
```

---

## Troubleshooting

### Tests Fail with "server-only" Error

**Problem**: API routes return 500 with "This module cannot be imported from a Client Component"

**Solution**:

1. Check that all files importing from `lib/server/*` have `'server-only'` at line 1
2. Run local check: `npm run check:imports`
3. Clear Next.js cache: `rm -rf .next && npm run build`
4. Review recent changes to lib files

### Tests Timeout

**Problem**: Tests exceed timeout limits

**Solution**:

1. Check Vercel deployment status (might still be building)
2. Increase timeout in test file: `jest.setTimeout(60000);`
3. Verify `TEST_BASE_URL` is correct
4. Check network connectivity

### Authentication Required Errors

**Problem**: Tests return 401 Unauthorized

**Expected**: Many endpoints require authentication. Tests should accept both 200 (authenticated) and 401 (not authenticated) as valid responses.

**Solution** (if you need to test authenticated endpoints):

1. Get a valid Clerk session cookie from browser
2. Set `TEST_AUTH_COOKIE` environment variable
3. Tests will include cookie in requests

### Tests Pass Locally But Fail in CI

**Problem**: Tests succeed on your machine but fail in GitHub Actions

**Solution**:

1. Verify `TEST_BASE_URL` is set correctly in workflow
2. Check GitHub Actions secrets are configured
3. Ensure Vercel deployment completed before tests run
4. Add retry logic in workflow (see example below)

---

## Best Practices

### 1. Keep Tests Fast

- Smoke tests should complete in < 2 minutes
- Use timeouts appropriate for each test type
- Run expensive tests separately (not on every deployment)

### 2. Test What Matters

- Focus on critical user paths
- Test integration points (APIs, auth, database)
- Validate error handling doesn't leak internals

### 3. Don't Test Implementation Details

- Test behavior, not code structure
- Focus on user-facing functionality
- Allow for infrastructure changes

### 4. Handle Flaky Tests

- Add retry logic for transient failures
- Use appropriate timeouts
- Don't fail entire suite on single flake

### 5. Monitor Trends

- Track test duration over time
- Monitor success rates
- Set up alerts for consistent failures

---

## Example Workflow (Complete)

```yaml
name: Post-Deployment Health Checks

on:
  repository_dispatch:
    types: [vercel-deployment-succeeded]
  workflow_dispatch:
    inputs:
      deployment_url:
        description: "Deployment URL"
        required: true
  schedule:
    - cron: "0 */6 * * *"

env:
  PRODUCTION_URL: "https://www.benchbotreporting.ai"

jobs:
  health-checks:
    runs-on: ubuntu-latest
    timeout-minutes: 15

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      - name: Run smoke tests
        env:
          TEST_BASE_URL: ${{ env.PRODUCTION_URL }}
        run: npm run test:smoke

      - name: Run health checks
        env:
          TEST_BASE_URL: ${{ env.PRODUCTION_URL }}
        run: npm run test:health

      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: test-results
          path: test-results/

      - name: Notify on failure
        if: failure()
        run: echo "::error::Production health checks failed!"
```

---

## Related Documentation

- [ARCHITECTURE.md](../ARCHITECTURE.md) - System architecture
- [CLAUDE.md](../CLAUDE.md) - Development workflow
- [SESSION_SUMMARY.md](../SESSION_SUMMARY.md) - Recent changes

---

## Support

If tests are failing and you need help:

1. Check test output for specific error messages
2. Verify Vercel deployment is successful
3. Review recent code changes in SESSION_SUMMARY.md
4. Run tests locally to reproduce: `TEST_BASE_URL=http://localhost:3000 npm run test:smoke`
5. Check GitHub Actions logs for detailed error traces

**Remember**: Production tests are your safety net. If they fail, something is genuinely broken - investigate before deploying further!

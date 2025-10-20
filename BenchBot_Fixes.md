Perfect — here’s a comprehensive BenchBot “Next-Phase” Implementation Spec Pack combining all the new roadmap items you listed, structured by feature group with goals, scope, design, concrete tasks, tests, and acceptance criteria.

Each of these specs can be executed independently or merged into a milestone branch.


---

1. External Signals Advanced Add-Ons

(Category auto-discovery, competitor creatives, CRPS tuning, geo weighting)

Goal

Enhance signal quality and forecast adaptability using richer external data and statistical calibration.

Scope

Category auto-discovery from campaign/ad text.

Competitor creative scraping metadata.

CRPS-based interval calibration (narrower/wider forecast bands).

Geo-weighted trend aggregation.


Design

DB Tables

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
  interval_scale NUMERIC(10,6),
  computed_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, metric, horizon_days)
);

Pipelines

cron/external-advance:

Fetch and parse creative HTML/titles for new competitors.

Compute category embeddings → propose new ext_term_sets.

Compute CRPS from forecast runs vs actuals → update forecast_interval_tuning.

Apply geo-weights based on client_profiles.geo_weights.



Tasks

1. Create new DB tables.


2. Implement cron job /api/cron/external-advance.


3. Extend DTO builder to apply interval_scale to confidence bands.


4. Add feature flag: EXTERNAL_ADVANCED=1.



Tests

Unit: category term extraction, CRPS scaling math, geo aggregation reducer.

Integration: simulated forecast runs → recalibrated intervals.


Acceptance

Forecast intervals dynamically adapt to CRPS; competitor/geo data reflected when flags on.


---

2. Forecast Accuracy Sparkline API + Component

Goal

Expose visual telemetry of recent forecast accuracy in dashboards and client PDFs.

API

Route: /api/accuracy/summary?metric=leads&window=8
Response:

{
  "metric": "leads",
  "points": [
    { "date": "2025-10-01", "smape": 0.21, "coverage": 0.89 },
    ...
  ],
  "trend": "improving"
}

Implementation

Query forecast_accuracy joined to forecast_runs.

Compute moving averages and “trend” tag.


Component

File: components/analytics/AccuracySparkline.tsx

SVG polyline sparkline.

Tooltip for each point (sMAPE + coverage).

Badge: “Excellent / Fair / Poor” from thresholds.


Tests

Unit: API returns ordered time-series.

Snapshot: component stable SVG.

Integration: /api/accuracy/summary returns ≤8 points with trend.


Acceptance

Admins see forecast accuracy trends visually; optional embed in report footer.


---

3. Auth/Audit Hardening with DB Policies & Audit Log

Goal

Move from inline Clerk role checks to DB-driven access control and persistent auditing.

DB

CREATE TABLE auth_policies (
  org_id TEXT NOT NULL REFERENCES orgs(org_id),
  role TEXT NOT NULL,
  resource TEXT NOT NULL,
  action TEXT NOT NULL,
  allowed BOOLEAN NOT NULL,
  PRIMARY KEY (org_id, role, resource, action)
);

CREATE TABLE audit_log (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  resource TEXT,
  ref_id TEXT,
  meta JSONB,
  at TIMESTAMPTZ DEFAULT now()
);

Lib

// lib/authz.ts
export async function requireAccess({ orgId, userId, role }, resource, action) {
  const allowed = await prisma.authPolicies.findFirst({
    where: { org_id: orgId, role, resource, action, allowed: true },
  });
  if (!allowed) throw new Error('Forbidden');
}
export async function logAudit({ orgId, userId, action, resource, refId, meta }) {
  await prisma.auditLog.create({ data: { org_id: orgId, user_id: userId, action, resource, ref_id: refId, meta } });
}

Tasks

Add migrations.

Replace Clerk-only guards in /api/admin/*, /api/jobs/*.

Log sensitive actions (retry, download, delete).


Tests

Unit: policy allow/deny logic.

Integration: retry job writes audit entry.


Acceptance

All admin routes authorized via DB; audit entries visible in ops dashboard.


---

4. Live External Adapters + Feature Flag

Goal

Replace stubs with real SEMrush, Google Trends, Moz, Ahrefs, and Similarweb fetchers.

Design

Adapters:
lib/external/semrush.ts, gtrends.ts, moz.ts, ahrefs.ts, similarweb.ts
→ all export standardized:

export async function fetchSignals({ term, start, end }): Promise<ExternalSignal[]> {}

Feature flag:
EXTERNAL_LIVE_FETCH=true (default off).

Security:

API keys via env.

Retry + rate limiting (Upstash/Redis token bucket).


Cron:

api/cron/fetch-externals checks flag → invokes live adapters.


Tests

Unit: adapter normalizes vendor output.

Integration: mock HTTP, simulate 429/backoff.

Smoke: flag on → signals persisted.


Acceptance

When flag enabled, cron populates verified external signals; no client-side secrets.


---

5. Telemetry Event Emission (Suppressions, Readiness, Confidence)

Goal

Emit consistent structured events for data quality and forecast trust analytics.

Design

Events:

metric_suppressed

readiness_warning

confidence_adjusted


Emitter Utility

// lib/telemetry.ts
export function emit(event: string, payload: Record<string, any>) {
  console.log(JSON.stringify({ evt: event, ...payload, ts: new Date().toISOString() }));
}

Integration points

apply_dq_rules() → emit metric_suppressed, readiness_warning

computeConfidence() → emit confidence_adjusted


Tests

Unit: emitted payloads contain orgId, metric, reasons.

Integration: captured logs include event JSON.


Acceptance

Suppression and readiness telemetry appear in log drains and analytics dashboards.


---

6. Cron Route Validation & Observability

Goal

Guarantee safe, visible cron executions and proper token validation.

Scope

Routes:

/api/cron/refresh-metrics

/api/cron/forecast-accuracy

/api/cron/process-report-queue

/api/cron/external-advance


Design

Middleware:

// lib/middleware/cronAuth.ts
export function validateCron(req, res, next) {
  if (req.headers['x-cron-token'] !== process.env.CRON_SECRET) return res.status(401).json({ error: 'unauthorized' });
  next();
}

Each route wraps main logic with:

const started = Date.now();
try {
  const processed = await runTask();
  const ms = Date.now() - started;
  console.log(JSON.stringify({ evt: 'cron_run', kind: 'forecast-accuracy', processed, ms }));
  res.json({ ok: true, processed, ms });
} catch(e) {
  console.error(JSON.stringify({ evt: 'cron_error', kind, err: e.message }));
  res.status(500).json({ ok: false, error: e.message });
}

Tests

Unit: token required.

Integration: returns {ok:true} JSON and logs metrics.


Acceptance

All cron routes visible in logs with success/error and processing time.


---

7. Playwright Admin-Retry E2E Smoke

Goal

End-to-end test of the admin retry flow in a real browser context.

Setup

File: tests/e2e/admin-retry.spec.ts Dependencies: Playwright (@playwright/test)

Test Steps

import { test, expect } from '@playwright/test';

test('Admin can retry failed job and see it succeed', async ({ page }) => {
  await page.goto('/admin/jobs');
  await expect(page.getByText('status: error')).toBeVisible();
  await page.getByRole('button', { name: /Retry/i }).click();
  await page.waitForResponse(/api\/admin\/jobs\/.*\/retry/);
  await expect(page.getByText('status: queued')).toBeVisible();
  // simulate worker finish (mock server or fake response)
  await expect(page.getByText('status: success')).toBeVisible();
});

CI Integration

Add Playwright job to workflow:


- name: E2E (Playwright)
  run: npx playwright test --project=chromium --reporter=dot

Acceptance

Admin dashboard can retry a job → status transitions → PDF visible, test passes in preview.


---

8. Workflow Consolidation

Goal

Simplify CI/CD: merge unit, integration, and lint into one verify.yml.

Actions

1. Combine test:unit, test:integration, and lint into single job.


2. Parallelize coverage upload with build.



Example:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run lint && npm run test:unit && npm run test:integration
      - run: npx playwright test --project=chromium

Acceptance

Single GitHub workflow runs full suite and fails fast.


---

9. External Cron Service Integration

Goal

Offload frequent cron jobs or use external scheduler if Vercel plan limits reached.

Options

Switch to Vercel Pro to increase cron frequency.

Or use GitHub Actions / Upstash QStash to POST to /api/cron/* endpoints.


Acceptance

Cron jobs execute on schedule; retries visible in logs; no job backlog.


---

10. Deployment Health Checks

Goal

Automate post-deployment validation to catch broken routes immediately.

Implementation

Add a GitHub Action or Vercel post-deploy script:

- name: Post-Deploy Health
  run: |
    curl -f https://$DEPLOYMENT_URL/api/health/db
    curl -f https://$DEPLOYMENT_URL/api/jobs/test-id || true

Optionally send Slack notification if any fail.

Acceptance

Every deploy verifies DB and key API routes automatically.


---

High-Priority Quick-Wins

Priority	Feature	Why	Time	Impact

1	PDF Snapshot Test	Catch layout drift automatically	~1 hr	Prevents production PDF bugs
2	Cron Validation & Observability	Safer recurring jobs	~45 min	Better monitoring and idempotency
3	Zero-Lead Guidance Enhancements	Already partially done	~1.5 hr	Clearer UX when leads=0
4	Accuracy Sparkline UI	Visual forecast accuracy	~2 hr	Adds exec-visible insight


Option D: Implement all 4 in order (~5–6 hours total).


---

If you’d like, I can generate PR checklists and directory mappings (e.g., frontend/pages/api/*, src/server/cron/*, components/analytics/*, tests/e2e/*) for this batch so Codex or your collaborator can start coding immediately. Would you like me to prepare that next?


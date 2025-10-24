Technical Debt Remediation Pla: each item includes goals, scope, concrete tasks, code/DDL stubs, tests, and acceptance criteria. Copy/paste as PR checklists.


---

Observability & Security

1) Telemetry Event Emission (4–6h)

Goal

Emit structured, queryable events for data-quality suppressions, readiness warnings, and confidence adjustments—so ops/analytics can chart them.

Scope

Server-side emitter util (console JSON for log drain; optional webhook).

Calls from apply_dq_rules() and computeConfidence().

Minimal dashboard fields: evt, orgId, metric, period, reasons, adjusted, delta.


Tasks

Add util:


// lib/telemetry.ts
export type TelemetryEvent =
  | 'metric_suppressed'
  | 'readiness_warning'
  | 'confidence_adjusted'
  | 'external_fetch'
  | 'cron_run'
  | 'cron_error';

export function emit(evt: TelemetryEvent, payload: Record<string, any>) {
  // Log-drain friendly: one line JSON
  console.log(JSON.stringify({ evt, ...payload, ts: new Date().toISOString() }));
}

Wire into rules & confidence:


// after inserting a DQ flag
emit('metric_suppressed', { orgId, metric, periodStart, periodEnd, reason });

// in confidence
emit('confidence_adjusted', { orgId, metric: 'leads', base, adjusted, reasons });

Emit external fetch + cron metrics where available.


Tests

Unit: spy console.log, assert JSON shape & required fields.

Integration: run a report with low clicks ⇒ expect metric_suppressed + confidence_adjusted.


Acceptance

You can filter logs by evt and chart weekly suppressions and confidence adjustments; no PII leakage.


---

2) Auth/Audit DB Hardening (6–8h)

Goal

Move from inline Clerk role checks to DB-driven authorization; persist audit for sensitive actions.

DDL

CREATE TABLE IF NOT EXISTS auth_policies (
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  role TEXT NOT NULL,             -- OWNER|ADMIN|ANALYST|VIEWER
  resource TEXT NOT NULL,         -- 'job','report','template','forecast'
  action TEXT NOT NULL,           -- 'read','write','retry','download'
  allowed BOOLEAN NOT NULL,
  PRIMARY KEY (org_id, role, resource, action)
);

CREATE TABLE IF NOT EXISTS audit_log (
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
import { prisma } from '@/lib/prisma';
export async function requireAccess(ctx:{orgId:string,userId:string,role:string}, resource:string, action:string) {
  const row = await prisma.authPolicies.findFirst({ where:{ org_id:ctx.orgId, role:ctx.role, resource, action, allowed:true }});
  if (!row) throw new Error('Forbidden');
}
export async function logAudit({ orgId, userId, action, resource, refId, meta }:{
  orgId:string,userId?:string,action:string,resource?:string,refId?:string,meta?:any
}) {
  await prisma.auditLog.create({ data:{ org_id:orgId, user_id:userId, action, resource, ref_id:refId, meta }});
}

Refactors

Replace guards in:

GET /api/admin/jobs, POST /api/admin/jobs/[id]/retry

Any download/export routes


After sensitive ops, call logAudit(...).


Tests

Unit: allow/deny matrix (mock prisma).

Integration: retry route writes an audit_log row.


Acceptance

Unauthorized calls 403/401; audit entries exist for retries/downloads.


---

External Signals & Quality

1) Live External Adapters (8–12h)

Goal

Enable real vendor fetchers behind a flag, with normalized outputs and safe rate limiting.

Scope

Adapters: lib/external/{gtrends,moz,ahrefs,similarweb,semrush}.ts

Config: resolveLiveConfig(orgId) loads keys/limits.

Feature flag: EXTERNAL_MODE=live (else cheap/stub).


Tasks

Adapter contract:


export type ExternalResult = {
  series?: { ts: string; value: number }[];
  signals: { metric:string; label:string; value:number|null; changeWk?:number|null; reliability?:'high'|'medium'|'low'; raw?:any }[];
  annotations?: string[];
};

Token-bucket limiter:


// lib/external/ratelimit.ts
export async function throttle(bucket:string, qps=3) { /* simple leaky bucket, as spec’d earlier */ }

Error handling: backoff on 429, map vendor errors → friendly messages.

Cron: in /api/cron/fetch-externals, branch by EXTERNAL_MODE.


Tests

Unit: fixture responses → normalized signals in [0,1].

Integration: mocked HTTP 429 → retries; persisted in ext_signals.


Acceptance

Flip to live in staging, signals populate, costs bounded by limiter and env budgets.


---

2) Playwright E2E (4–6h)

Goal

Prove admin retry flow, job status polling, and artifact links in a real browser.

Tasks

Install Playwright + config.

E2E spec:


// tests/e2e/admin-retry.spec.ts
import { test, expect } from '@playwright/test';
test('admin retries failed job', async ({ page }) => {
  await page.goto('/admin/jobs');
  await expect(page.getByText(/status:\s*error/i)).toBeVisible();
  await page.getByRole('button', { name: /Retry/i }).click();
  await page.waitForResponse(/\/api\/admin\/jobs\/.*\/retry/);
  await expect(page.getByText(/status:\s*(queued|running|success)/i)).toBeVisible();
});

CI step:


- run: npx playwright install --with-deps
- run: npx playwright test --project=chromium

Acceptance

Green on CI; screenshots on failure; works in preview/staging.


---

3) Workflow Consolidation (2–3h)

Goal

Single GH workflow runs lint, unit, integration, E2E (+ PDF snapshot when you add it).

Tasks

Create .github/workflows/verify.yml:


name: Verify
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run lint
      - run: npm run test:unit
      - run: npm run test:integration
      - run: npx playwright install --with-deps
      - run: npx playwright test --project=chromium

Optional matrix for Node 18/20.


Acceptance

One pipeline gives red/green for the whole repo; fewer flaky builds.


---

 Advanced Features

A) External Signals Advanced Add-Ons

What

Category auto-discovery (embeddings + proposals).

Competitor creative scraping & metadata.

CRPS interval tuning (true CRPS, not heuristic).

Geo-weighted aggregation.


Skeleton DDL (if not already applied)

CREATE TABLE IF NOT EXISTS category_embeddings (id BIGSERIAL PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(org_id), source TEXT NOT NULL, text TEXT NOT NULL, embedding vector(1536), created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS ext_category_proposals (id BIGSERIAL PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(org_id), terms TEXT[] NOT NULL, geo TEXT DEFAULT 'US', label TEXT, confidence NUMERIC(6,4) NOT NULL, adopted BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS ext_competitor_creatives (id BIGSERIAL PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(org_id), domain TEXT NOT NULL, url TEXT NOT NULL, title TEXT, meta JSONB, fetched_at TIMESTAMPTZ, status TEXT, error_message TEXT);
CREATE TABLE IF NOT EXISTS forecast_interval_tuning (id BIGSERIAL PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(org_id), metric TEXT NOT NULL, horizon_days INT NOT NULL, crps NUMERIC(10,6), interval_scale NUMERIC(10,6), computed_at TIMESTAMPTZ DEFAULT now(), UNIQUE(org_id, metric, horizon_days));
CREATE TABLE IF NOT EXISTS geo_weights (org_id TEXT NOT NULL REFERENCES orgs(org_id), metric TEXT NOT NULL, geo_code TEXT NOT NULL, weight NUMERIC(8,6) NOT NULL, PRIMARY KEY(org_id, metric, geo_code));

Acceptance

Flags on → richer signals; flags off → current behavior.


---

B) Deployment Health Checks

Goal

Fail fast if critical endpoints break post-deploy.

Tasks

Add job after deploy (or GitHub Action that hits preview URL):


curl -fsS $URL/api/health/db
curl -fsS $URL/api/admin/jobs --head | grep -E "HTTP/1.1 401|403|200" || exit 1
curl -fsS $URL/api/jobs/test-id || true

Optional Slack notification on failure.


Acceptance

Bad deploys alert immediately; rollbacks are quick.


---

C) Dashboards & Analytics

Goal

Executive dashboards for: upload→report funnel, suppressions, confidence trend, cron throughput.

Tasks

Use your analytics vendor to chart:

csv_upload_*, ingest_committed, report_snapshot_*

metric_suppressed, confidence_adjusted

cron_run (processed/ms) by kind


Add a small internal /admin/analytics page rendering selected KPIs.


Acceptance

Leaders can review health at a glance; actionable alerts configured.


---

D) A/B Testing (prompts, confidence rules, layouts)

Goal

Safely compare improvements.

Tasks

Table feature_flags (if not present) or experiments.

llm_prompt_versions already exists; route users/orgs to A/B via flag.

Emit evt:'ab_assignment' when assigning; track goal events per cohort.


Acceptance

You can answer “did v2 improve outcomes?” with data.


---

Quick PR Checklists

Week 1

[x] Add lib/telemetry.ts, wire to DQ + confidence.

[x] Add auth_policies, audit_log migrations.

[x] Replace guards with requireAccess; add logAudit.

[x] Unit + integration tests pass.



[x] Implement live adapters + limiter; feature flag EXTERNAL_MODE.

[x] E2E Playwright test added and green.

[x] verify.yml consolidated workflow running full suite.



[x] Advanced externals migrations & cron.

[ ] Health check step after deploy.

[ ] Analytics dashboards & optional A/B scaffolding.


If you want, I can turn Week 1 into a PR plan with exact file paths matching your repo (Pages vs App Router) and include the specific test files and fixtures to drop in.

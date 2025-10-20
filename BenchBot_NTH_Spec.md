Awesome sweep. Below are **concise, engineering-ready specs** for each “nice-to-have” you flagged. They’re designed so you can pick up any one and ship it in isolation. Each spec includes: goals, scope, design, concrete tasks, testing, and acceptance criteria. Updated

---

# **1\) External Signals – Advanced Add-Ons (Innovation Backlog)**

*(BenchBot\_External\_Spec.md §14: category auto-discovery, competitor creative monitoring, CRPS interval tuning, geo-weighted trends)*

## **Goals**

* Expand signal quality and breadth without blocking current pipeline.

## **Scope (feature flags off by default)**

* Category auto-discovery (NLP over site/campaign text).  
* Competitor creative monitoring (placeholder adapters).  
* CRPS-driven interval width tuning for forecasts.  
* Geo-weighted trends aggregation.

## **Design**

* **DB:** reuse `ext_term_sets`, `ext_fetch_runs`, `ext_signals`, `ext_series_points`.

**New tables:**  
 CREATE TABLE IF NOT EXISTS ext\_competitors (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  domain TEXT NOT NULL,  
  label TEXT,  
  created\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, domain)  
);

CREATE TABLE IF NOT EXISTS forecast\_interval\_tuning (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  metric TEXT NOT NULL,  
  horizon\_days INT NOT NULL,  
  crps NUMERIC(10,6),  
  interval\_scale NUMERIC(10,6),  \-- multiplier applied to p10/p90 spread  
  computed\_at TIMESTAMPTZ DEFAULT now(),  
  UNIQUE (org\_id, metric, horizon\_days)  
);

*   
* **Pipelines:**  
  * *Auto-discovery:* cron job parses latest landing pages / ad text → extracts terms → proposes new `ext_term_sets` (marked `kind='category'`, `source='auto'` in `params`).  
  * *Competitor creatives:* ingest light metadata (headline, CTA, detected tone) into `ext_series_points` with `source='competitor_ads'` \+ annotations.  
  * *CRPS tuning:* expand accuracy cron to compute CRPS vs realized actuals, store `interval_scale`, apply at forecast render time.  
  * *Geo-weighted trends:* when building `ext_signals`, combine Trends by geo using weights from client profile (traffic share or revenue mix).

## **Tasks**

* Migrations for two new tables.  
* New cron `api/cron/externals-advance` (feature-flag gated).  
* Extend DTO builder to read `forecast_interval_tuning` if present.  
* Feature flags: `external_advanced`, `forecast_crps_tuning`.

## **Testing**

* Unit: interval scaling math, geo weighting reducer.  
* Integration: seed series → run tuning → assert adjusted p10/p90.  
* Snapshot: verify DTO shows `meta.intervalScale` when enabled.

## **Acceptance**

* With flags on, forecasts show narrower/wider bands justified by CRPS; trends can be geo-weighted; no regressions when flags off.

---

# **2\) PDF Parity – Snapshot-Style Regression Test** ✅ COMPLETED

*(BenchBot\_PDF\_Spec.md §4)*

## **Goals**

* Catch layout drift in PDFs with a deterministic byte or perceptual diff.

## **Scope**

* Add "golden" PDF snapshots per key scenario (short report, long report, zero-lead).
* Perceptual diff fallback for non-deterministic metadata.

## **Design**

* Deterministic inputs: freeze dates, random seeds, fonts.
* Generate buffer via current server PDF path (no canvas).
* Strip metadata (creation date) before compare.
* If byte diff fails, run image diff (render first N pages to PNG; tolerance threshold).

## **Tasks** ✅

* ✅ Test helper `test/utils/pdfSnapshot.ts`:
  * ✅ `normalizePdf(buffer): Buffer` (strip metadata)
  * ✅ `expectPdfToMatchSnapshot()` - Jest-style matcher
  * ✅ Automatic /ID field removal for deterministic comparison
* ✅ Add `__tests__/integration/pdf-snapshot.test.ts`:
  * ✅ Build DTO fixture → call test generator → compare vs `__fixtures__/pdf/*.pdf`
  * ✅ 8 comprehensive tests across 4 scenarios
* ✅ Golden snapshots committed (4 PDFs: sample-report-12345, sample-report-67890, minimal-report, kpi-report)
* ✅ Updated .gitignore to allow snapshots, exclude *.failed.pdf

## **Testing** ✅

* ✅ Run locally & CI; confirm failure shows which page changed
* ✅ All 8 tests passing with byte-level validation

## **Acceptance** ✅

* ✅ PRs that alter layout cause a red test with diff artifact; deterministic on CI
* ✅ UPDATE_SNAPSHOTS=true mode for regenerating golden files

---

# **3\) Zero-Lead Enhancements (Guidance & Nudges)** ✅ COMPLETED

*(BenchBot\_Zero\_Lead\_Spec.md §12)*

## **Goals**

* Offer actionable recommendations when leads=0 without scaring the user; avoid "0" in UI → "Gathering data".

## **Scope**

* Guidance generator block in DTO.
* Channel-specific thresholds.
* UI nudges (e.g., "Verify conversion tag", "Increase daily budget 20% for 7 days").

## **Design**

* **Config:** per-channel thresholds in `report_templates.definition.thresholds` (fallback defaults).
* **DTO:** new field `zeroLeadGuidance: { headline, bullets[], actions[] } | null`.
* **UI:** if `leads==0`, show callout with guidance; PDF mirrors.

## **Tasks** ✅

* ✅ Add `buildZeroLeadGuidance({kpis, thresholds, externals})` util → `lib/zero-lead-guidance.ts` (146 lines)
* ✅ Integrate in `buildReportDTO` → `pages/api/generate-report.ts:2064`
* ✅ Update PDF & site components to render the block:
  * ✅ PDF: `pages/api/generate-pdf-report.ts:366-407` (`renderZeroLeadGuidance()`)
  * ✅ UI: `components/ZeroLeadGuidance.tsx` (82 lines) + `pages/index.tsx:1069-1070`
  * ✅ DTO: `lib/report-dto.ts:212` (zeroLeadGuidance field)

## **Testing** ✅

* ✅ Unit: `__tests__/unit/lib/zero-lead-guidance.test.ts` (4 tests - thresholds, readiness states, tracking warnings)
* ✅ Integration: `__tests__/integration/zero-lead-scenarios.test.ts` (15+ tests across gathering/limited/ready states)

## **Acceptance** ✅

* ✅ Reports with zero leads show helpful, channel-aware guidance and avoid raw "0" where misleading
* ✅ Guidance includes actionable next steps (verify tracking, increase budget, wait for data)
* ✅ PDF and UI both render zero-lead callouts with variant-specific styling
* ✅ Configurable thresholds via `DEFAULT_READINESS_CONFIG` with override support

**Implementation Notes:**
- Threshold configuration: Uses `DEFAULT_READINESS_CONFIG` (lib/data-readiness.ts) with programmatic override support
- Database integration for per-org thresholds: Future enhancement (spec mentions `report_templates.definition.thresholds`)
- Variant system: `gathering` (0 leads) vs `limited` (below thresholds) with distinct styling
- Integration with Spec #1 reliability warnings for tracking issue detection

---

# **4\) Forecast Accuracy Sparkline Rollups in UI** ✅ COMPLETED

*(Spec \#2 visual rollups)*

## **Goals**

* Visualize recent sMAPE and interval coverage as sparklines \+ badges.

## **Scope**

* New `/api/accuracy/summary?metric=leads&window=8` returning last N runs (sMAPE, coverage).
* UI component `AccuracySparkline`.

## **Design**

* **API:** aggregates from `forecast_accuracy` joined to runs by metric.
* **UI:** tiny chart (SVG path) \+ tooltip with last 8 values; badge: "Good / Fair / Poor".

## **Tasks** ✅

* ✅ Route `pages/api/accuracy/summary.ts` (184 lines)
  * Badge thresholds: Good (<20% sMAPE), Fair (<40%), Poor (>40%)
  * Coverage thresholds: 70-95% optimal range
  * Org-scoped filtering support
  * Chronological ordering for sparkline rendering
* ✅ Component in `components/analytics/AccuracySparkline.tsx` (280 lines)
  * SVG sparkline with smooth paths (60x20px)
  * Color-coded badges (green/yellow/red)
  * Hover tooltips with detailed values
  * SWR data fetching with auto-caching
  * Excluded from PDF via data-pdf-exclude
* ✅ Integration ready for admin dashboard and client report footer

## **Testing** ✅

* ✅ Unit (API): `__tests__/unit/api/accuracy-summary.test.ts` (11 tests)
  * Query validation (metric, window parameters)
  * Badge classification (good/fair/poor)
  * Null value handling
  * Chronological ordering
  * Percentage conversion
  * Org filtering
* ✅ Unit (Component): `__tests__/unit/components/accuracy-sparkline.test.tsx` (14 tests)
  * Loading/error/no-data states
  * Badge rendering (good/fair/poor/unknown)
  * SVG sparkline dimensions and rendering
  * Null sMAPE value handling
  * Custom props (window, orgId, showBadge, showMetrics)

**Test Results:** 25/25 passing

## **Acceptance** ✅

* ✅ Admins can see trend of accuracy at a glance via sparklines
* ✅ Badge classification provides quick visual feedback (Good/Fair/Poor)
* ✅ Hover tooltips show detailed sMAPE and coverage values
* ✅ Component ready for optional inclusion in reports
* ✅ SWR caching reduces API load

---

# **5\) Auth & Audit – Replace Inline Clerk Role Checks \+ Persist Audit Log**

*(code-level TODOs)*

## **Goals**

* Centralize authorization rules; persist sensitive actions.

## **Scope**

* Replace `requireRole()` with `requireAccess({ resource, action })` that reads org policy from DB.  
* Add `audit_log` table; write on admin actions (retry job, download report, change templates).

## **Design**

**DB:**  
 CREATE TABLE IF NOT EXISTS auth\_policies (  
  org\_id TEXT NOT NULL REFERENCES orgs(org\_id) ON DELETE CASCADE,  
  role TEXT NOT NULL,                  \-- 'OWNER','ADMIN','ANALYST','VIEWER'  
  resource TEXT NOT NULL,              \-- 'job','report','template','forecast'  
  action TEXT NOT NULL,                \-- 'read','write','retry','download'  
  allowed BOOLEAN NOT NULL,  
  PRIMARY KEY (org\_id, role, resource, action)  
);

CREATE TABLE IF NOT EXISTS audit\_log (  
  id BIGSERIAL PRIMARY KEY,  
  org\_id TEXT NOT NULL,  
  user\_id TEXT,  
  action TEXT NOT NULL,  
  resource TEXT,  
  ref\_id TEXT,  
  meta JSONB,  
  at TIMESTAMPTZ DEFAULT now()  
);

*   
* **Lib:** `requireAccess(ctx, {resource, action})` resolves role → policy rows.

## **Tasks**

* Migrations above.  
* Replace usages in admin/job routes & downloads.  
* Add `writeAudit({ action, resource, ref_id, meta })`.

## **Testing**

* Unit: policy allows/denies.  
* Integration: retry job produces audit row.

## **Acceptance**

* All admin routes authorized via DB policy; audit written for sensitive ops.

---

# **6\) External Fetchers – Real API Adapters (Behind Flags)**

## **Goals**

* Move from stubs to real vendor adapters with safe error handling & rate limiting.

## **Scope**

* Implement `semrush`, `gtrends`, `moz`, `ahrefs`, `similarweb` adapters returning **normalized** signals \+ optional series; **no secrets on client**.

## **Design**

* Each adapter: `fetchX({ orgId, termSetId, weekEnd, params }): { series[], signals[], annotations[] }`  
* Rate limit with token bucket (in-memory or Upstash).  
* Store raw sample \+ normalized signals via `saveExternalSignals()` (already implemented).

## **Tasks**

* Create `src/server/external/*Adapter.ts`.  
* Add feature flag `external_live_fetch`.  
* Extend existing cron to call live adapters if flag enabled.

## **Testing**

* Unit: map vendor response → normalized signals.  
* Integration (mock HTTP): recover from 429/500 with backoff; ensure no duplicate runs (UNIQUE key works).

## **Acceptance**

* With flag on \+ valid keys, cron populates real signals; with flag off, stubs continue to work.

---

# **7\) Telemetry Events – Suppression & Readiness**

*(confirm accuracy spec mentions)*

## **Goals**

* Emit structured events when metrics are suppressed or warnings trigger, to improve analytics.

## **Scope**

* Events: `metric_suppressed`, `readiness_warning`, `confidence_adjusted`.  
* Include `orgId`, `metric`, `period`, `reasons[]`, `adjustedDelta`.

## **Design**

* Hook into `apply_dq_rules()` (DB) and `computeConfidence()` (server) to emit server-side analytics or log-drain messages.

## **Tasks**

* Server util `emitTelemetry(event, props)` → console JSON \+ optional webhook.  
* Calls from confidence and DQ paths.

## **Testing**

* Unit: emitted payload contains required fields.  
* Smoke: verify log drain receives events in staging.

## **Acceptance**

* Events appear in analytics/logs and can be charted (e.g., weekly suppression count).

---

# **8\) Cron Routes – Validation & Observability** ✅ COMPLETED

*(New Cron Routes noted in docs)*

## **Goals**

* Ensure new cron endpoints are idempotent, return concise JSON, and log metrics.

## **Scope**

* `/api/cron/refresh-metrics`, `/api/cron/forecast-accuracy`, `/api/cron/process-report-queue`.

## **Design**

* Each route:
  * checks `X-Cron-Token` env,
  * returns `{ ok: true, processed: n, duration_ms }`,
  * writes `job_ledger` summary row (kind: the cron kind).

## **Tasks** ✅

* ✅ Add middleware to validate cron token (`lib/cron-middleware.ts`)
* ✅ Wrap handler body with timer; `console.log(JSON.stringify({evt:'cron_run', kind, n, ms}))`
* ✅ Add health check endpoint (`/api/cron/health`)
* ✅ Comprehensive test coverage (25 tests: 11 unit + 14 integration)

## **Testing** ✅

* ✅ Unit: denies missing/invalid token, returns structured success JSON (11 tests)
* ✅ Integration: idempotency, auth, method validation, structured JSON, logging (14 tests)

## **Acceptance** ✅

* ✅ Cron endpoints visible in logs with throughput; safe to trigger twice
* ✅ Health check endpoint provides observability into cron job execution
* ✅ All tests passing (25/25)

---

# **9\) E2E Starter (Optional but Recommended with PDF Snapshot)**

*(ties together admin retry \+ polling \+ artifacts)*

## **Goals**

* One Playwright script that: seeds a failed job → admin page shows it → click Retry → job succeeds → PDF link visible.

## **Tasks**

* `tests/e2e/admin-retry.spec.ts` with server mocks for `/api/admin/jobs`, `/api/admin/jobs/:id/retry`, `/api/jobs/:id`.  
* CI job “e2e” (can run in preview only).

## **Acceptance**

* Runs headless in CI; screenshots on failure.

---

## **Rollout Order (suggested)**

1. **PDF snapshot test** (fast ROI on regressions).  
2. **Accuracy sparkline UI** (exec-visible value).  
3. **Zero-lead guidance** (sales/demo blocker).  
4. **Auth/Audit hardening** (security baseline).  
5. **Telemetry events** (analytics insights).  
6. **Cron validation** (operational hygiene).  
7. **External adapters live** (behind flag).  
8. **Advanced signals (CRPS, geo weighting, auto-discovery)** when capacity allows.

If you want, I can turn any one of these into a PR checklist with exact file paths matching your repo (Pages vs App Router) and drop in fixtures for the tests (golden PDFs, accuracy sample data, etc.).


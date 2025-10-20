# External Signal Operations Runbook

Processes for enabling live vendor adapters and scheduling the `external-advance` cron.

---

## 1. Live Adapter Enablement (`EXTERNAL_LIVE_FETCH`)

### 1.1 Configure Environment Variables
Set the following secrets in your deployment platform (Vercel example shown):

| Source/Provider | Endpoint Variable            | API Key Variable        |
|-----------------|------------------------------|-------------------------|
| Browserless (scraping) | `BROWSERLESS_ENDPOINT`        | `BROWSERLESS_API_KEY`   |
| SEMrush             | `SEMRUSH_LIVE_ENDPOINT`        | `SEMRUSH_API_KEY`       |
| Google Trends       | `GTRENDS_LIVE_ENDPOINT`       | `GTRENDS_API_KEY`       |
| Moz                 | `MOZ_LIVE_ENDPOINT`          | `MOZ_API_KEY`           |
| Ahrefs              | `AHREFS_LIVE_ENDPOINT`       | `AHREFS_API_KEY`        |
| Similarweb          | `SIMILARWEB_LIVE_ENDPOINT`   | `SIMILARWEB_API_KEY`    |

Keep any missing vendors disabled; adapters fall back to deterministic mocks if the endpoint or fetch implementation is absent.

### 1.1a Cheap Mode (free proxies)

To rely on free/open data sources instead of paid vendors, configure:

```
EXTERNAL_MODE=cheap
CHEAP_SOURCES=gtrends,wikipedia,calendar,internal
```

- `EXTERNAL_MODE` accepts `stub` (default seeds), `cheap`, or `live`.
- Adjust `CHEAP_SOURCES` (comma separated) to include any subset of `gtrends`, `wikipedia`, `gdelt`, `calendar`, `internal`.
- Cheap mode still respects `EXTERNAL_ADVANCED` for CRPS/geo tuning.
- Browserless credentials (`BROWSERLESS_ENDPOINT`, `BROWSERLESS_API_KEY`) are used when the scraper pipeline runs (competitor creatives); supply them even in cheap mode if you plan to trigger scraping.

### 1.2 Toggle Live Fetch
Add to `.env.local` (already documented) and enable in the target environment:

```
EXTERNAL_LIVE_FETCH=1
```

### 1.3 Smoke Tests
Run the unit suite that exercises live-mode injection (uses mocked fetch):

```bash
cd frontend
npx jest --runInBand --collectCoverage=false __tests__/unit/external/live-fetch.test.ts
```

### 1.4 Runtime Verification
1. Trigger a report via `/api/generate-report` (or the UI).
2. Inspect logs for messages like:
   ```
   [ExternalSignals][live-fallback] {"source":"semrush","reason":"missing-endpoint",...}
   ```
   Absence of warnings indicates live data was used.
3. Check `ext_fetch_runs` for new rows with `status = 'success'` and source `semrush`, `gtrends`, etc.

### 1.5 Rollback
Set `EXTERNAL_LIVE_FETCH=0` and redeploy; adapters revert to cached/mocked behaviour. No additional code changes required.

---

## 2. Cron Scheduling (`/api/cron/external-advance`)

### 2.1 Purpose
Recomputes `forecast_interval_tuning` (CRPS-based interval scaling) and seeds missing competitor rows based on `ext_term_sets`.

### 2.2 Environment Requirements
- `EXTERNAL_ADVANCED=1`
- `CRON_SECRET` defined (same value used in the cron trigger request).
- Optional: populate `org_geo_weights` for org/metric geo scaling (see `postgres/migrations/010_geo_weights.sql`).

### 2.3 Vercel Scheduler Example
Create a scheduled job (daily at 02:00 UTC):

```json
{
  "endpoint": "/api/cron/external-advance",
  "schedule": "0 2 * * *",
  "requestConfig": {
    "method": "GET",
    "headers": {
      "X-Cron-Token": "@cron-secret"
    }
  }
}
```

Where `@cron-secret` references the encrypted `CRON_SECRET` value in Vercel.

### 2.4 Manual Trigger

```bash
curl -H "X-Cron-Token: $CRON_SECRET" https://<deploy-domain>/api/cron/external-advance
```

### 2.5 Success Criteria
- HTTP `200` response:
  ```json
  {
    "ok": true,
    "processed": 4,
    "competitors": 2,
    "durationMs": 120
  }
  ```
- Logs contain `{"evt":"cron_run","kind":"external-advance",...}` entries.
- Database updates visible:
  ```sql
  SELECT COUNT(*) FROM forecast_interval_tuning WHERE computed_at > now() - interval '1 hour';
  SELECT COUNT(*) FROM ext_competitors;
  ```

### 2.6 Failure Handling
- `401 Unauthorized` → ensure header name/value matches `CRON_SECRET`.
- `500` errors → check server logs; cron will fall back gracefully and can be re-run manually. Investigate Postgres connectivity if repeated.
- Rolling back simply means disabling the scheduler or setting `EXTERNAL_ADVANCED=0`.

---

## 3. Related Checks
- Run the focused unit suites after changes:
  ```bash
  npx jest --runInBand --collectCoverage=false \
    __tests__/unit/api/cron/external-advance.test.ts \
    __tests__/unit/lib/forecasting-tuning.test.ts
  ```
- Use `scripts/post-deploy-health.sh` after rollout to verify `/api/health` and `/api/cron/health`.

---

Keep this runbook in sync with future vendor integrations or cron expansions. PRs that alter external adapters or cron behaviour should update this document alongside test coverage.

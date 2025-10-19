# Ops/Admin Smoke Checklist

Use this checklist on staging or a Vercel preview after changes to the job pipeline, worker, or analytics.

## Admin Jobs Console
1. Seed a failing `job_ledger` row (status `error`, kind `report_export`).
2. Visit `/admin` with an admin account – the job should appear with the error copy.
3. Click **Retry** – verify the row transitions to `queued` → `success` and the error clears.

## Report Generation Flow
1. Upload a CSV via `/` → Upload section.
2. Confirm analytics events (`csv_upload_*`, `ingest_committed`) in the logs or Segment.
3. Poll `/api/jobs/{id}` until the job returns `success`; confirm `artifacts.pdfPath`/`artifacts.xlsxPath` populated.
4. Download PDF/XLSX – files should open without error.

## Cron Jobs (Vercel)
1. Trigger `/api/cron/refresh-metrics` and `/api/cron/process-report-queue` from the Vercel dashboard (or curl with `x-vercel-cron: 1`).
2. Check logs – each endpoint should log `{ analytics: { event: ... } }` with `ok: true` response.
3. Run `/api/cron/forecast-accuracy` – verify the job ledger records a success entry.

## Failure Handling
1. Force `saveReportSnapshot` to throw (temporary code or feature flag) and run a report export.
2. Ensure the job ledger records `status: error`, `report_snapshot_failed` analytics event fires, and the log drain captures `[report export job failed]`.

Document outcomes in the release notes so the team can trace the verification.

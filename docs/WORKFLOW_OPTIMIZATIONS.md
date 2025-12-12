# Workflow Optimizations (Supabase + CI/Webhooks)

## Webhooks / Alerts
- **CI failure → Slack/webhook**: Add a step in `.github/workflows/verify.yml` (and any migration-specific jobs) to POST to a webhook when migrations/tests fail. Keep secrets in GitHub Actions secrets (e.g., `SLACK_WEBHOOK_URL`).
- **Supabase start/reset failures**: If you add a `supabase db reset` smoke job, surface failures via the same webhook.
- **Data-quality/alert signals**: Optional: forward `data_quality_flags`/`alerts` events to a small worker or Slack to catch ingestion regressions early.

## Fast-Lane Test Script
- Add an npm script for quick validation before PR/deploy:
  ```json
  {
    "scripts": {
      "test:fast": "npm run test:unit -- --runTestsByPath __tests__/unit/ingest-orchestrator.test.ts __tests__/unit/api/alerts-dismiss.test.ts __tests__/unit/migrations-rls-casts.test.ts"
    }
  }
  ```
- Wire into a git hook (optional): `npm run test:fast` before commit, or into CI as a lightweight job.

## Supabase Local Workflow
- **Start**: `supabase start --debug` (Docker required).
- **Migrations**: `schema_paths = ["../postgres/migrations"]` (already set); seeds disabled by default.
- **Reset smoke**: `supabase db reset` against a clean volume in CI to detect migration drift.
- **Push to remote**: `supabase db push --linked` after verifying local start/reset to ensure new migrations (e.g., widget positions/indexes) land remotely.

## Ownership & Next Steps
- Add webhook step to `.github/workflows/verify.yml` with secret `SLACK_WEBHOOK_URL`.
- Add `test:fast` script to `frontend/package.json`; consider a git hook or CI job that runs it.
- (Optional) Add a small worker to forward `data_quality_flags`/`alerts` to Slack for faster ingest regression signals.
- (Optional) Local git hook: add to `.githooks/pre-commit` and set `git config core.hooksPath .githooks`:
  ```bash
  #!/usr/bin/env bash
  set -e
  npm run test:fast
  ```

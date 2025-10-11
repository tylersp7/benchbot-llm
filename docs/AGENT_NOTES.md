# BenchBot Knowledge Notes

## Core References
- `README.md` — End-to-end setup across backend FastAPI and Next.js frontend, plus deployment hints for Fly.io and Vercel.
- `ARCHITECTURE.md` — System blueprints covering CSV ingest → AI insights → PDF export, along with module maps for both archived backend and active frontend layers.
- `PROJECT_STATE.md` — Current capability matrix, performance metrics, known issues (pydantic settings, chart memory leak, PDF emoji gaps), and future roadmap.
- `SESSION_SUMMARY.md` — Latest UX consolidation work (landing + upload), updated tests, and redirect safeguards.
- `QUICK_REFERENCE.md`, `TROUBLESHOOTING.md` — Handy command lookups and fix-first checklists for common issues.

## Operational Guides & Reports
- `AUTOMATION_WORKFLOW.md` + `CI_CD_SETUP_GUIDE.md` — GitHub Actions topology (quality gates, full test matrix, production health checks) and secrets/branch protections.
- `TESTING_GUIDE.md`, `TESTING.md`, `frontend/TESTING.md` — Comprehensive strategy documents detailing suite layout (`__tests__/`), coverage expectations (>95%), and command matrix for Jest-based tiers.
- `LOGGING.md`, `frontend/LOGGING.md`, `frontend/MONITORING.md` — JSON-structured logging conventions, diagnostics endpoints, and alert pipelines.
- `SECURITY_AUDIT_REPORT.md`, `SECURITY_AUDIT_REPORT_FULL.md`, `frontend/SECURITY_AUDIT_REPORT.md`, `frontend/SECURITY_FIXES.md` — Vulnerability findings, mitigation status, audit cadence.
- `PERFORMANCE_OPTIMIZATION_REPORT.md`, `frontend/PERFORMANCE_REPORT.md` — Benchmarks, bottlenecks, and size-budget tooling (size-limit, Lighthouse).
- `DEPLOY_INSTRUCTIONS.md`, `DEPLOYMENT_SUMMARY.md`, `deploy.md` — Deployment playbooks (Vercel frontend, Fly.io backend) plus environment prerequisites.
- `DATABASE_INTEGRATION_ANALYSIS.md`, `MARKETING_STRATEGY_IMPLEMENTATION.md`, `HISTORY_ANALYSIS.md` — Strategic context, historical changes, and in-flight initiatives.

## Frontend Developer Resources
- `frontend/DEV_QUICKSTART.md`, `frontend/DEVELOPMENT.md`, `frontend/SESSION_SUMMARY.md` — Local workflows (`make` wrappers, scripts/dev-workflow.sh), VS Code configuration, and recent sprint notes.
- Key directories: `frontend/components/`, `frontend/lib/`, `frontend/pages/`, `frontend/styles/`, `frontend/scripts/` (quality, security, and setup runners).
- PDF generation pipeline lives in `frontend/lib/report-dto.ts` (shared DTO adapters) and `frontend/lib/pdf-layout.ts` (jsPDF layout helpers). The parity blueprint sits in `BenchBot_PDF_Spec.md`.
- Unit coverage for the export flow: `__tests__/unit/report-dto.test.ts`, `__tests__/unit/pdf-layout.test.ts`, `__tests__/unit/api/generate-pdf-report.test.ts`, alongside the long-standing `__tests__/unit/components/pdf-generator.test.tsx`.
- Jest configs (`jest.config*.js`) handle layered suites; Playwright config reserved for browser automation if re-enabled.
- Tailwind + Prettier enforced via `.prettierrc.json` (2 spaces, double quotes, Tailwind plugin) and ESLint rules in `.eslintrc.json`.
- `frontend/package.json` scripts include `quality:check`, `workflow:*`, `perf:*`, `security:*`, and setup automation hooks.

## Historical & Archive Material
- `backend_archive_20250826/` — Legacy FastAPI implementation with its own architecture, changelog, decision log, and testing guide for reference; treat as read-only.
- `BACKEND_LOGIC_BACKUP.md`, `backend_performance_recommendations.md`, `DATABASE_INTEGRATION_ANALYSIS.md` — Deep dives into prior backend logic and optimization experiments.

## JSON & Config Highlights
- Root-level `package-lock.json`, `frontend/package-lock.json` — Lock states for reproducible installs.
- `frontend/.audit-ci.json` — Security severity thresholds (fail on moderate+).
- `frontend/tailwind.config.js`, `postcss.config.js`, `next.config.js` — Styling, PostCSS, and Next.js runtime settings (bundle analysis flags, performance budgets).
- `frontend/playwright.config.ts`, `frontent/tsconfig.json`, `.size-limit.json` — Browser tests placeholder, strict TypeScript configuration, and bundle budgets.
- `.github/pull_request_template.md`, issue templates — Contribution metadata gates.

## PDF & Data Artifacts
- PDF reports (`Benchbot Ad Analytics Confidence Spec.pdf`, `BenchBot Calculations.pdf`, `BenchBot Forecasting Update.pdf`, `website_report.pdf`, etc.) — Design, analytics, and stakeholder presentations; treat as read-only references (content extraction not available in CLI environment).
- CSV fixtures (`test_data.csv`, `test_forecasting_data_fixed.csv`, `frontend/test_forecasting_data.csv`) — Sample datasets for testing flows.
- JSON samples (`test_response.json`, `frontend/test-results.json`) — Reference outputs from automated suites.

## Scripts & Automation
- Root `scripts/test-runner.sh`, `health-monitor.sh`, `validate-environment.sh` — CI mirrors, production checks, and env validation.
- `frontend/scripts/` — `dev-workflow.sh` orchestrates setup/quality/commit flows; additional helpers cover cleanups, security scans, and PDF verification.
- `.githooks/` (frontend) — Optional hooks wired by `npm run prepare` to enforce quality gates locally.

## Key Observations
- Coverage and quality gates enforce >95% test coverage with multi-tiered Jest suites and CI gating.
- Known hotspots: Pydantic settings regression, charting memory leak, PDF emoji support, large file timeouts (see `PROJECT_STATE.md`, `HISTORY_ANALYSIS.md`).
- Automation emphasizes documentation updates, security audits (`npm run security:*`), and performance budgets (size-limit, Lighthouse).
- High-level metrics pipeline applies winsorization, Bayesian CVR smoothing, and publishes confidence summaries—see `frontend/pages/api/generate-report.ts` and the UI panel in `frontend/components/MetricTable.tsx`.
- Primary active surface is the Next.js frontend; backend code in archive serves as design history rather than production runtime.

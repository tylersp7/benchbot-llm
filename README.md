# AI reporting platform for marketing agencies (benchbot-llm / FunnelLift AI)

**Naming.** This repository is `benchbot-llm`, the project's working name. The product
was later rebranded **FunnelLift AI** (December 2025), so the app, docs and code use
both names. On [sparkssolutions.co/projects](https://sparkssolutions.co/projects/) it is
listed as the "AI reporting platform for marketing agencies".

> **Status: discontinued.** Built from August 2025 to January 2026. Development
> stopped in January 2026 and there is no hosted version. The code is kept here so the
> work can be reviewed.

| | |
|---|---|
| **Problem it solves** | Agencies build client performance reports by hand from ad-platform exports. This app takes campaign data (CSV upload or a connected ad account), checks its quality, forecasts the next periods, and writes a client-ready report with AI-generated "what to do next" recommendations, exported as PDF, Excel, PowerPoint or CSV. |
| **What I built** | Tyler Sparks designed and built the whole product, working with AI coding assistants: a multi-tenant Next.js and TypeScript app, Postgres schema and migrations, the CSV ingestion and data-quality checks, forecasting with accuracy tracking, the LLM report pipeline, OAuth connections to ad and CRM platforms, white-label exports, Clerk organisations and roles, Stripe payments, scheduled jobs and monitoring. |
| **Status** | Discontinued (January 2026). Not maintained; dependencies are out of date. |
| **See it working** | Screenshots / demo video: _[DEMO LINK — to be added]_ |
| **Run a demo** | [Run the test suite](#1-run-the-test-suite-no-accounts-needed) with no accounts, or [run the app locally](#2-run-the-app-locally) with free Clerk development keys, a local Postgres and an OpenAI key. |
| **Usage** | Source shared for review; no licence granted. See [Usage](#usage). |

---

## What the app does

1. **Bring in data.** Upload a CSV export, or connect an account through OAuth
   (Google, Meta, LinkedIn, TikTok, Microsoft Ads, HubSpot, Shopify, QuickBooks and
   others; see `frontend/pages/api/connect/`). A column-mapping step maps each source's
   fields to one set of metrics.
2. **Check it.** Data-quality rules flag problems as block, warn or info, and a
   readiness check handles cases such as campaigns with zero leads.
3. **Forecast.** Time-series forecasts (including ARIMA) with interval estimates.
   When actuals arrive, forecast accuracy (sMAPE and interval coverage) is recorded and
   fed back into confidence scores.
4. **Write the report.** OpenAI `gpt-4o-mini` turns the numbers into a summary and
   recommendations, and responses are cached. Some newer AI features use a shared
   client that can switch to Anthropic with `LLM_PROVIDER`.
5. **Deliver it.** Branded PDF, Excel, PowerPoint and CSV exports, dashboards built from
   widgets, scheduled reports, and alerts for anomalies and forecast misses.

Around that: Clerk organisations with roles (owner, admin, analyst, viewer, client),
org-scoped data access, an audit log, a Postgres-backed job ledger, Vercel cron jobs,
Stripe payments, Resend email, and Sentry and TrackJS error tracking.

An optional "external signals" layer adds market context. Its default `stub` mode uses
built-in demo data; `cheap` mode uses free public sources (such as Wikipedia, FRED,
BLS, Census and GDELT); `live` mode was designed for paid SEO vendors and needs their API keys.

## Stack

| Layer | Tools |
|---|---|
| App | Next.js 15 (pages router), React 18, TypeScript, Tailwind CSS, Recharts |
| Data | PostgreSQL via `pg`; migrations in `postgres/migrations/`; local database through the Supabase CLI |
| AI | `openai` SDK (`gpt-4o-mini` for reports); Anthropic selectable in the shared LLM client |
| Auth and billing | Clerk (organisations and roles), Stripe |
| Exports | jsPDF, ExcelJS, pptxgenjs |
| Ops | Vercel (hosting and cron), Sentry, TrackJS, GitHub Actions |
| Tests | Jest, React Testing Library, Supertest, MSW, Playwright |

**History.** The first version (August 2025) had a Python/FastAPI backend. It was
replaced by Next.js API routes on 26 August 2025 and is kept in
`backend_archive_20250826/` for reference.

## Run a demo

All commands run from `frontend/` unless noted. The project used Node.js 20.

### 1. Run the test suite (no accounts needed)

The unit and component tests use mocks and placeholder keys, so no database or API
account is needed.

```bash
git clone https://github.com/tylersp7/benchbot-llm.git
cd benchbot-llm/frontend
npm ci
npx jest --ci __tests__/unit             # about 15 seconds
npx jest --ci --coverage                 # whole suite, about 6 minutes
```

Measured on 6 December 2026 (Node 24, macOS, no database or API keys):

- Unit tests: 3,304 of 3,314 passed, 4 skipped, 6 failed (Stripe billing and
  job-ledger tests that had fallen out of step with the code).
- Whole suite: 3,761 of 3,865 tests passed. Most of the 97 failures are integration,
  production-smoke and load tests that expect a running server or database.
- Line coverage of `lib/`, `components/` and `pages/api/` from that run: 43.45%
  (branches 74.68%, functions 56.02%).

### 2. Run the app locally

You need a free Clerk development instance with Organizations turned on, Docker with
the Supabase CLI (for a local Postgres), and an OpenAI API key.

```bash
# from the repository root: start Postgres and apply postgres/migrations/
# (supabase/migrations is a link to that folder)
supabase start
supabase db reset
```

Create `frontend/.env.local` with just these values (start from this short file rather
than copying `.env.local.example`, which sets a different database URL and placeholder
monitoring keys):

```bash
BENCHBOT_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable
OPENAI_API_KEY=sk-...
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
EXTERNAL_MODE=stub
```

Then:

```bash
npm run dev
```

Open <http://localhost:3000>, sign up, create an organisation, and upload a CSV (a
sample is in `frontend/test_forecasting_data.csv`). `GET /api/health` and
`GET /api/health/db` report whether the app and database are reachable.

`frontend/.env.local.example` documents every other setting (connectors, Stripe,
Resend, Sentry, cron secrets).

These steps follow the code and the project's own setup notes. They have not been
re-run end to end since development stopped, so expect to fix small things.

## Repository layout

```
frontend/                 The application (Next.js): pages/, pages/api/, lib/, components/
frontend/__tests__/       Unit, integration, accessibility and performance tests
postgres/migrations/      Database schema and migrations
supabase/                 Supabase CLI config for a local Postgres
docs/                     Design notes, runbooks and specs written during development
backend_archive_20250826/ The original Python/FastAPI backend (retired)
```

The files in `docs/` and `frontend/*.md` are working notes from development. Some
describe plans that were not built, and some figures in them were not measured.
This README is the current summary.

## Usage

Source shared for review; no licence granted. You may read the code to evaluate the
work. Copying, redistribution or use in other projects needs written permission.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Documentation Guidelines

### Core Documentation Principles

#### 1. Documentation As You Work
- Generate detailed comments explaining reasoning and approach for complex logic
- Create or update README files that capture the current state after changes
- Output session summaries documenting progress and decisions made
- Include "why" not just "what" in all documentation

#### 2. Context-Building Requirements
- **Document reasoning**: Explain your approach and thought process as you implement features
- **Create summaries**: Generate a summary of changes made and next steps at the end of each session
- **Project overviews**: Maintain PROJECT_STATE.md with current capabilities and known issues
- **Decision logging**: Record architectural decisions in DECISION_LOG.md with alternatives considered

#### 3. File-Based Continuity Strategy
- The code itself is our "memory" - make it self-documenting with comprehensive comments
- Maintain these key documentation files: `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `DECISION_LOG.md`, `SESSION_SUMMARY.md`, `PROJECT_STATE.md`

### Session Workflow

#### At Session Start
1. Review PROJECT_STATE.md for current system state
2. Check CHANGELOG.md for recent changes
3. Check SESSION_SUMMARY.md for recent updates (last 3-5 sessions)
   - For historical context, reference SESSION_ARCHIVE.md
4. Read any TODO items or known issues
5. Create a todo list using TodoWrite tool

#### During Development - MANDATORY WORKFLOW
1. Document reasoning as you make decisions
2. Plan changes including test coverage and security considerations
3. Implement with comprehensive comments to complex code
4. Update documentation files as you go
5. Track progress with TodoWrite tool

#### BEFORE EVERY COMMIT - MANDATORY CHECKLIST ✅
**CRITICAL**: Never commit without completing ALL these steps:

6. **Run comprehensive code review** using code-reviewer subagent (security vulnerabilities, performance, type safety, error handling)
7. **Run local tests and build validation**: `npm run build` and `npm test` (if tests pass). The CI/CD pipeline is defined in `.github/workflows/verify.yml`.
8. **Update documentation comprehensively**: SESSION_SUMMARY.md, ARCHITECTURE.md, CLAUDE.md, inline comments
9. **Security validation checklist**: No hardcoded API keys, no logged sensitive data, input sanitization, type guards
10. **Commit with detailed message and deploy**: Structured commit messages explaining what, why, and impact

#### At Session End
1. Update SESSION_SUMMARY.md with problems solved, changes made, testing performed, next steps
2. Check SESSION_SUMMARY.md token count (should stay under 20,000 tokens)
   - If approaching 20,000 tokens: Move oldest session(s) to SESSION_ARCHIVE.md
   - Update Quick Reference table in both files
   - Keep only recent 3-5 sessions in SESSION_SUMMARY.md
3. Update PROJECT_STATE.md if capabilities changed
4. Commit all documentation with code changes
5. Leave clear handoff notes for next session

**Session Documentation Structure**:
- `SESSION_SUMMARY.md` - Current sessions (last 3-5, under 20k tokens)
- `SESSION_ARCHIVE.md` - Historical sessions (older work, reference only)
- Rotate sessions when main summary grows too large

## BenchBot-Specific Sub-Agents

The BenchBot project has 3 specialized sub-agents configured in `.claude/agents/`:

#### 1. benchbot-context-curator
**Purpose**: Knowledge librarian and pre-work briefing specialist
**Use When**: Starting new features, understanding system state, finding documentation, identifying affected files
**Capabilities**: Parses PROJECT_STATE.md, SESSION_SUMMARY.md (recent), SESSION_ARCHIVE.md (historical), ARCHITECTURE.md, docs/AGENT_NOTES.md; tracks security/performance alerts

#### 2. benchbot-frontend-specialist
**Purpose**: Feature delivery specialist for Next.js frontend
**Use When**: Implementing UI components, modifying React components, Tailwind styling, API routes
**Capabilities**: Follows component patterns, maintains naming conventions, creates/updates tests, runs quality checks

#### 3. benchbot-quality-ops
**Purpose**: Testing, CI, and release guardrails enforcer
**Use When**: Pre-commit validation, comprehensive test suite execution, security audits, deployment readiness
**Capabilities**: Executes test suites, runs npm scripts, monitors security/performance reports, produces deployment certification

### Recommended Agent Workflow
- **Large Features**: context-curator → frontend-specialist → quality-ops → code-reviewer
- **Bug Fixes**: context-curator → direct implementation → quality-ops
- **Documentation**: context-curator → direct edits → quality-ops

## Project Overview

BenchBot is a comprehensive business intelligence platform that converts CSV marketing reports into AI-generated strategic insights, forecasting projections, and professional PDF reports.

**Architecture**: Vercel-only deployment with Next.js full-stack application
- **Frontend**: React with TypeScript, Tailwind CSS, dynamic imports
- **API Routes**: Next.js API routes handle all backend logic (CSV processing, OpenAI integration)
- **AI Integration**: OpenAI GPT-4o-mini for cost optimization (95% cheaper than GPT-4)
- **Caching**: Multi-layer LRU + IndexedDB caching for 70% API cost reduction
- **Security**: Server-side API key validation, comprehensive type guards, input sanitization

**Key Features**: Strategic forecasting, real-time data processing, multi-format exports (PDF/Excel/CSV), job ledger tracking, data quality flags, forecast accuracy monitoring, operations dashboards, external signals integration

### External Signals Architecture (NEW)

**Added 2025-10-18**: Multi-mode external data integration for market intelligence

#### Operating Modes (`EXTERNAL_MODE` env var)
- **stub** (default): Demo data for development/testing, zero cost
- **cheap**: Free data sources (Google Trends, Wikipedia, GDELT, Calendar), zero vendor cost
- **live**: Paid vendor APIs (SEMrush, Ahrefs, Moz, SimilarWeb), requires API keys

#### Cheap Mode Data Sources (Recommended for Production)
- `gtrends` - Google Trends API (category/brand interest, weekly aggregation)
- `wikipedia` - Wikimedia pageviews API (brand awareness proxy)
- `gdelt` - GDELT 2.0 news volume (category buzz, news shocks)
- `calendar` - Google Calendar API (seasonality flags, holidays)
- `internal` - Internal demand/competitiveness proxies from campaign data

**Configuration**: `CHEAP_SOURCES=gtrends,wikipedia,gdelt,calendar` (comma-separated)

#### Live Mode Vendor Adapters (Feature-Flagged)
- `lib/external/semrush.ts` - SEMrush API (keyword volume, SERP features)
- `lib/external/ahrefs.ts` - Ahrefs API (domain metrics, backlinks)
- `lib/external/moz.ts` - Moz API (domain authority, link metrics)
- `lib/external/similarweb.ts` - SimilarWeb API (traffic estimates)

**Cost Controls**: Per-vendor daily budgets, 24h KV caching, sampling limits

#### Advanced Features (Feature-Flagged via `EXTERNAL_ADVANCED`)
- **CRPS Interval Tuning**: Adjust forecast confidence bands based on accuracy metrics
- **Geo-Weighted Trends**: Combine trends by geography using traffic/revenue weights
- **Category Auto-Discovery**: NLP-based term extraction from campaigns
- **Competitor Creative Monitoring**: Track competitor ad creatives (placeholder adapters)

#### Database Schema
- `ext_term_sets` - Configured search terms by org/category
- `ext_fetch_runs` - Vendor fetch metadata and status tracking
- `ext_series_points` - Time-series data points (weekly aggregation)
- `ext_signals` - Normalized signals (0-1 scale) with annotations
- `report_signal_links` - Links reports to external signals
- `forecast_interval_tuning` - CRPS-driven confidence interval adjustments
- `ext_competitors` - Competitor domain tracking

#### Key APIs
- `/api/cron/external-advance` - Scheduled external data ingestion (daily)
- `/api/accuracy/summary` - Forecast accuracy sparkline data (last N runs)
- `lib/external/mode.ts` - Runtime mode detection
- `lib/external/buildContextPack.ts` - Aggregates signals for reports

**Documentation**: `BenchBot_ExternalTemp_Spec.md`, `docs/EXTERNAL_SIGNAL_RUNBOOK.md`

## Development Commands

### Local Development
```bash
cd frontend
npm install              # Install dependencies
npm run dev              # Start development server (http://localhost:3000)
npm run build            # Build for production (REQUIRED before commits)
npm test                 # Run test suite (skip if syntax errors exist)
```

### Forecasting Benchmark & Evaluation Tools (NEW)
**Added 2025-10-27**: CLI tools for systematic forecast evaluation

```bash
# Run forecast benchmark on campaign data
npm run forecast:benchmark -- --file <csv> --org <org_id> --campaign <name> \
  --industry <industry> --periods 7,14,30 --mode dev|foundation|traditional

# Generate specification document from benchmark results
npm run forecast:spec -- --input <benchmark.json> --output <spec.md>

# Train global transfer learning model from all campaigns
npm run forecast:train-global
```

**Use Cases**:
- Evaluate forecasting accuracy on historical data
- Compare foundation models vs traditional methods
- Document model performance for review
- Train cross-campaign transfer learning models

**Example Workflow**:
```bash
# 1. Run benchmark on sample campaign
npm run forecast:benchmark -- --file benchmarks/fixtures/sample_campaign.csv \
  --org org_benchmark --campaign sample_dev --mode dev --periods 7,14,30

# 2. Generate spec document
npm run forecast:spec -- --input benchmarks/results/benchmark-sample_dev-*.json

# 3. Review spec and compare against thresholds
cat benchmarks/specs/_ForecastModel_*.md
```

**Benchmark Modes**:
- `dev` - Fast synthetic forecasts (zero cost, instant results, testing/CI)
- `foundation` - Real foundation models (TimeGPT, Chronos, API costs)
- `traditional` - Classic statistical methods (moving average, linear regression)

**Metrics Computed**:
- MAE (Mean Absolute Error)
- sMAPE (Symmetric Mean Absolute Percentage Error)
- Bias (directional accuracy)
- Runtime performance
- Provider usage statistics

### Required Pre-Commit Commands
```bash
npm run build            # Verify TypeScript compilation
npm run lint             # Check code quality
npm test                 # Run tests (if they pass)
git push                 # Triggers Vercel auto-deployment
```

**Architecture Migration Note**: Backend eliminated and archived to `backend_archive_20250826/`. All functionality migrated to Next.js API routes achieving 99.2% cost reduction.

## Architecture

### Unified Next.js Structure (`/frontend`)

#### Core Pages
- `pages/index.tsx` - Unified homepage: Landing + upload + results
- `pages/upload.tsx` - Redirect to root for backward compatibility

#### API Routes (100% Next.js)
- `pages/api/generate-report.ts` - MAIN API: CSV processing, OpenAI, caching (1600+ lines)
- `pages/api/generate-pdf-report.ts` - Server-side PDF generation
- `pages/api/generate-report-csv.ts` - CSV export with forecasting
- `pages/api/generate-report-xlsx.ts` - Excel export
- `pages/api/sample-report.*` - Sample report endpoints (HTML/PDF/Excel)
- `pages/api/health.ts` - Health checks with pool monitoring
- `pages/api/jobs/recent.ts` - Job ledger API
- `pages/api/admin/jobs/[id]/retry.ts` - **NEW**: Admin job retry endpoint
- `pages/api/maintenance/run-forecast-accuracy.ts` - Maintenance endpoint
- `pages/api/accuracy/summary.ts` - **NEW**: Forecast accuracy sparkline data (sMAPE, coverage)
- `pages/api/cron/external-advance.ts` - **NEW**: External signals ingestion cron
- `pages/api/cron/refresh-metrics.ts` - Materialized view refresh cron
- `pages/api/cron/health.ts` - **NEW**: Cron job health check
- `pages/api/observability/self-test.ts` - **NEW**: Observability configuration testing

#### Components (Client-Side)
- MetricTable, DataWarnings, SpendChangeAnalysis, ClientCharts
- PDFGenerator (jsPDF-based), CSVExporter, ExcelExporter
- ForecastingInsights, JobActivity, QualityFlags
- `ZeroLeadGuidance` - **NEW**: Zero-lead scenarios with actionable recommendations
- `analytics/AccuracySparkline` - **NEW**: Forecast accuracy visualization (sMAPE/coverage trends)

#### Library Modules
- `lib/cache-manager.ts` - **CRITICAL**: LRU + IndexedDB multi-layer caching (70% cost reduction)
- `lib/forecasting.ts` - Forecasting algorithms and industry benchmarking
- `lib/forecasting-tuning.ts` - **NEW**: CRPS-based interval width tuning
- `lib/forecast-summary.ts` - **NEW**: Structured forecast metadata for UI/API (149 lines)
- `lib/csv-export.ts`, `lib/xlsx-export.ts` - Export generation
- `lib/report-dto.ts` - Data transfer objects and type definitions
- `lib/type-guards.ts` - Comprehensive runtime type validation
- `lib/authz.ts` - **NEW**: Database-driven authorization policies
- `lib/cron-middleware.ts` - **NEW**: Cron token validation middleware
- `lib/zero-lead-guidance.ts` - **NEW**: Zero-lead guidance generation (146 lines)
- `lib/external/mode.ts` - **NEW**: External signals mode resolution
- `lib/external/buildContextPack.ts` - External signals aggregation
- `lib/external/cheap/*` - **NEW**: Free data source adapters (Wikipedia, GDELT)
- `lib/server/forecasting-with-foundation-models.ts` - **NEW**: Foundation model integration (TimeGPT, Chronos)
- `lib/server/forecasting-with-transfer-learning.ts` - **NEW**: Transfer learning forecasting
- `lib/server/forecast-retraining.ts` - **NEW**: Automatic model retraining pipeline
- `lib/server/foundation-models/manager.ts` - **NEW**: Foundation model selection and orchestration
- `lib/server/foundation-models/timegpt.ts` - **NEW**: TimeGPT API integration
- `lib/server/foundation-models/chronos.ts` - **NEW**: Amazon Chronos model integration
- `lib/server/foundation-models/dev.ts` - **NEW**: Dev mode synthetic forecasts (zero cost)
- `lib/server/transfer-learning.ts` - **NEW**: Global model training and fine-tuning
- `lib/server/transfer-learning-finetune.ts` - **NEW**: Campaign-specific model adaptation
- `lib/trackjs.ts` - **NEW**: TrackJS error tracking integration with Clerk
- `sentry.client.config.ts` - **NEW**: Sentry client-side configuration
- `sentry.server.config.ts` - **NEW**: Sentry server-side configuration
- `pages/_error.tsx` - **NEW**: Custom error page with Sentry capture

#### CLI Scripts (NEW)
- `scripts/forecast-benchmark.ts` - **NEW**: Forecast accuracy benchmark tool (303 lines)
- `scripts/generate-forecast-spec.ts` - **NEW**: Benchmark spec document generator (216 lines)
- `scripts/train-global-model.ts` - **NEW**: Global transfer learning model trainer (94 lines)

### Core Data Models (TypeScript Interfaces)
Defined in `frontend/pages/api/generate-report.ts` and `frontend/lib/report-dto.ts`:
`ClientReport`, `MetricDelta`, `ForecastProjection`, `IndustryBenchmark`, `GrowthOpportunity`, `DataWarning`, `ConfidenceDetail`, `ForecastingResult`

### Key Data Flow
1. CSV upload via drag-and-drop → Client-side parsing with papaparse
2. API route processes: daily aggregation, winsorization, anomaly detection, forecasting
3. OpenAI GPT-4o-mini generates insights (server-side, cached)
4. Multi-format output: Web UI (React), PDF (jsPDF), CSV/Excel (client-side)

### Export Generation

#### PDF Generation (`components/PDFGenerator.tsx`)
- Text-based PDF generation using jsPDF (replaced html2canvas)
- Multi-page support with automatic page breaks
- Enterprise security: text sanitization, input validation, XSS protection
- File size: ~50KB (reduced from 19MB single-page image)
- Professional formatting with KPI cards, gradient headers, trend indicators

#### Excel Export (`lib/xlsx-export.ts`)
- Multi-sheet workbooks using ExcelJS: Executive Summary, Detailed Metrics, Forecasting Insights, Data Quality, Raw Data
- Professional styling: branded colors, auto-sized columns, frozen headers
- File size: 200-500KB for standard reports
- Client-side generation for performance

### Authentication & Multi-Tenancy (Spec #5)

**Added 2025-10-15**: Enterprise-grade authentication with Clerk

#### Authentication System (`lib/auth.ts`)
- **Provider**: Clerk with OAuth, magic links, org management
- **Role Hierarchy**: OWNER > ADMIN > ANALYST > VIEWER > CLIENT
- **Permission Matrix**: 6 granular permissions (canView, canDownload, canCreate, canManageMembers, canConfigure, canTransferOwnership)
- **Org-Scoped Security**: Cross-org access explicitly denied
- **Audit Logging**: Framework for tracking sensitive actions (console MVP, DB in Phase 3)

**Key Functions**: `requireAuthOrg()`, `requireRole()`, `validateOrgScopedRequest()`, `canView()`, `canDownload()`, etc.

#### Middleware Protection (`middleware.ts`)
- Edge Runtime session validation before any route handler
- **Public Routes**: `/`, `/sign-in`, `/sign-up`, `/health`, `/api/health`, `/api-docs`
- **Protected Routes**: `/org/*`, `/api/*` (requires authentication)
- Automatic redirects to `/sign-in?redirect_url=<original>`

#### Security Pattern for Protected Endpoints
```typescript
// 1. Authenticate user with required roles
const authContext = await authenticateApiRequest(req, ['VIEWER', 'CLIENT', 'ANALYST', 'ADMIN', 'OWNER']);
// 2. Verify permission
if (!canDownload(authContext.role!)) return res.status(403).json({ error: 'Forbidden' });
// 3. Validate org-scoped access
validateOrgScopedRequest({ report }, authContext);
// 4. Audit log
await auditReportDownload(authContext, reportId, 'pdf');
```

**Multi-Layer Protection**: Edge Middleware → API Route Auth → Org-Scoped Validation → RBAC → Audit Logging

**Implementation Status**: ✅ Phases 1-2 complete (auth framework, middleware, secured APIs). ⏳ Future: DB integration, member management UI, rate limiting, SSO/SAML

**Documentation**: `frontend/AUTH_SETUP_GUIDE.md`, `frontend/AUTH_IMPLEMENTATION_CHECKLIST.md`, `frontend/AUTH_CODE_REVIEW.md`

## Environment Variables

### Required (.env.local)
```bash
# AI Integration (REQUIRED)
OPENAI_API_KEY=sk-...

# API Security (REQUIRED)
VALID_API_KEYS=key1,key2,key3

# Clerk Authentication (REQUIRED for Spec #5)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...  # Client-safe
CLERK_SECRET_KEY=sk_live_...  # Server-only

# API Documentation (REQUIRED)
SWAGGER_UI_PASSWORD=your-secure-password  # Server-only

# PostgreSQL (REQUIRED)
BENCHBOT_PG_CONNECTION_STRING=postgresql://user:password@host:5432/benchbot

# Maintenance (REQUIRED)
MAINTENANCE_API_KEY=secure-random-key  # Server-only

# External Signals (OPTIONAL - defaults to stub mode)
EXTERNAL_MODE=cheap  # stub|cheap|live (default: stub)
CHEAP_SOURCES=gtrends,wikipedia,gdelt,calendar  # Comma-separated free sources
EXTERNAL_ADVANCED=false  # Enable CRPS tuning, geo-weighting (default: false)

# External Signals - Live Mode Vendor Keys (OPTIONAL - only if EXTERNAL_MODE=live)
SEMRUSH_API_KEY=...
AHREFS_API_KEY=...
MOZ_ACCESS_ID=...
MOZ_SECRET_KEY=...
SIMILARWEB_API_KEY=...

# Cron Job Authentication (REQUIRED for scheduled jobs)
X_CRON_TOKEN=secure-cron-token  # Vercel cron authentication

# Observability & Error Monitoring (OPTIONAL - recommended for production)
NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...              # Client-side Sentry DSN
SENTRY_DSN=https://...@sentry.io/...                          # Server-side Sentry DSN
NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0.1                     # Performance tracing (10%)
NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE=0.0            # Session replay (0%)
NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE=1.0           # Error replay (100%)
SENTRY_PROFILES_SAMPLE_RATE=0.0                               # Server profiling (0%)
SENTRY_AUTH_TOKEN=...                                         # Source map upload token

NEXT_PUBLIC_TRACKJS_TOKEN=...                                 # TrackJS error tracking
NEXT_PUBLIC_TRACKJS_APPLICATION=benchbot-frontend             # TrackJS app name
OBSERVABILITY_SELF_TEST_TOKEN=secure-random-token             # Self-test endpoint auth

# Incident Management (OPTIONAL - platform-level alerting)
ZENDUTY_WEBHOOK_URL=https://events.zenduty.com/integration/.../generic/...  # Platform-level incident management

# Optional
RESEND_API_KEY=re_...
AGENCY_EMAIL=your-email@example.com
NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...
```

**Security Notes**: NEVER use `NEXT_PUBLIC_` prefix for sensitive keys. ALWAYS validate API keys server-side only.

## Key Dependencies

- `next@14.2.32`, `react@18.2.0`, `typescript`, `tailwindcss` - Core framework
- `openai@^4.20.0` - AI integration (95% cost reduction with GPT-4o-mini)
- `papaparse@^5.4.1` - CSV parsing
- `jspdf@^2.5.1`, `exceljs@^4.4.0` - Export generation
- `recharts` - Interactive charts
- `@sentry/nextjs@^8.46.0` - **NEW**: Full-stack error tracking and performance monitoring
- `trackjs@^3.17.0` - **NEW**: Client-side error monitoring with user tracking
- `jest`, `@testing-library/react` - Testing
- **Removed**: html2canvas (1.4MB saved), FastAPI, pandas, matplotlib (backend eliminated)

## Key Metrics Processing

Calculates **11 marketing KPIs** with enhanced confidence scoring:
- **Primary**: Spend, Impressions, Clicks, Leads, Conversions
- **Efficiency**: CTR, CVR, CPL, CPA, CPC, CPM

**Data Quality**: Winsorization (outlier capping), anomaly detection (IQR-based), confidence scoring (4-factor system), Bayesian smoothing (CVR with low clicks)

## Postgres Integration & Operations Monitoring

**Added 2025-10-17**: Enterprise-grade data persistence, job tracking, operations monitoring

### Job Ledger System (`lib/db/job-ledger.ts`)
- Track background jobs: `ingest`, `forecast_accuracy`, `report_generation`, `maintenance`
- Org-scoped with status tracking: `queued`, `running`, `success`, `error`
- Key functions: `createJob()`, `updateJobStatus()`, `listJobs()`

### Data Quality Flags
- Automatic detection via `apply_dq_rules` database function
- Severity levels: `block` (critical), `warn` (attention), `info` (FYI)
- Common flags: low sample size (<7 days), high anomaly rate (>20%), zero conversions

### Forecast Accuracy Monitoring
- Automatic reconciliation via `/api/maintenance/run-forecast-accuracy`
- Metrics: MAPE, sMAPE, pinball loss, interval coverage
- Scheduled execution with `MAINTENANCE_API_KEY` auth

### Operations Dashboards
Pre-built SQL queries for BI platforms (Metabase, Redash, Grafana):
1. Daily KPI Pulse (`mv_org_kpis_daily`)
2. Campaign Driver Drilldown (`mv_campaign_kpis_daily`)
3. Data Quality Watchlist (`data_quality_flags`)
4. Forecast Accuracy Health (join `forecast_accuracy_samples` + `forecast_runs`)
5. Job Ledger Overview (real-time status)

See `docs/OPERATIONS_DASHBOARDS.md` for complete queries.

### Database Architecture & Performance

**Added 2025-10-17**: Optimized PostgreSQL for Vercel serverless

#### Connection Pooling (`lib/db/client.ts`)
- Global singleton pool prevents duplication
- `withPgClient()` pattern ensures connections always released
- Default config: `max=5` (optimized for serverless), idle timeout 30s, statement timeout 5s

**Best Practices**:
```typescript
// ✅ CORRECT: Use withPgClient
export const getUserData = async (userId: string) => {
  return withPgClient(async client => {
    const result = await client.query('SELECT * FROM users WHERE id = $1', [userId]);
    return result.rows[0];
  });
};
```

#### Query Optimization
- Combine multiple queries into CTEs (Common Table Expressions) for 50% latency reduction
- Use prepared statements with parameter binding (`$1`, `$2`)
- Leverage materialized views for expensive aggregations
- Avoid N+1 query patterns in loops

#### Transaction Management
- Use explicit BEGIN/COMMIT/ROLLBACK for multi-step operations
- Set statement timeouts to prevent blocking
- Retry transient errors with exponential backoff (error codes: 40001, 40P01, 08003, 08006, 57P03)

#### Caching Strategy
- ✅ OpenAI insights cached (30-min TTL)
- ✅ Report results cached in-memory (5-min TTL)
- Recommended: Cache DB query results (5-min TTL) with org-scoped keys
- Invalidate on data ingestion or maintenance runs

#### Best Practices Summary
**Connection**: Always use `withPgClient()`, set pool size=5 for serverless, configure timeouts
**Query**: Use CTEs, prepared statements, materialized views; avoid N+1 patterns
**Transaction**: Explicit BEGIN/COMMIT, set timeouts, retry transient errors
**Performance**: Cache query results, monitor pool stats, use indexes
**Security**: Org-scoped queries, validate inputs, parameterized queries, never log sensitive data

## Deployment

### Automated Vercel Deployment
- **Platform**: Vercel with automatic GitHub integration
- **Trigger**: Automatic on push to `main` branch
- **Deploy Process**: `git push` → Vercel builds/deploys → Available in 2-3 minutes

### GitHub Actions Pre-Deploy Checks
**Active Workflow**: `.github/workflows/verify.yml`
- ESLint, TypeScript type checking, production build, build output validation
- Execution time: ~2-3 minutes
- Failing checks block Vercel auto-deployment

### Vercel Cron Jobs
**Current Setup** (`frontend/vercel.json`):
- `refresh-metrics`: Daily at 2:00 AM (materialized view refresh)
- `process-report-queue`: Daily at 3:00 AM (background job processing)
- **Hobby Plan Limits**: Max 2 cron jobs, once daily only

### Production Checklist
- ✅ Environment variables configured in Vercel dashboard
- ✅ Build passes (`npm run build`)
- ✅ Security review (no hardcoded keys)
- ✅ Performance optimized (caching, bundle size)
- ✅ Documentation updated
- ✅ Code review completed

### Architecture Migration Summary
**Date**: August 26, 2025 | **Impact**: 99.2% hosting cost reduction
- **Eliminated**: FastAPI backend, Pandas, Matplotlib, FPDF2, Fly.io hosting, Pydantic
- **Migrated**: All logic → Next.js API routes, exports → client-side libraries (jsPDF, ExcelJS), caching → browser-based
- **Result**: Single codebase, 98.5% total cost reduction

---

## 🚨 CRITICAL WORKFLOW REMINDER 🚨

**ALWAYS READ THIS CLAUDE.md FILE AT THE START OF EVERY SESSION**

**NEVER COMMIT WITHOUT:**
1. ✅ Running code review with specialized security/performance agents
2. ✅ Running `npm run build` to verify TypeScript compilation
3. ✅ Running `npm test` (if tests pass)
4. ✅ Updating SESSION_SUMMARY.md with detailed changes
5. ✅ Verifying no hardcoded API keys or sensitive data
6. ✅ Confirming input validation and type guards are in place
7. ✅ Ensuring comprehensive documentation of changes made

**SECURITY IS PARAMOUNT**: This application handles financial data and API keys. Any security vulnerability can result in significant financial damage and data exposure.

**PERFORMANCE MATTERS**: Caching, bundle optimization, and type safety directly impact user experience and operational costs.

**FOLLOW THE MANDATORY CHECKLIST EVERY TIME** - No exceptions.
- Remember Perfect — here’s a fully filled-in BenchBot memory template, customized for your work and collaboration style, plus a few light recommendations to keep it adaptable as the system evolves.

1. Core Identity and Objective
I am Tyler Sparks, a technical founder and systems architect behind BenchBot, focused on:
Building intelligent marketing analytics and forecasting systems for small-to-mid-sized agencies and businesses.
Automating ad performance analysis, ROI forecasting, and industry signal integration using TypeScript, Supabase, and AI (OpenAI, forecasting models, LLM evaluation).
My positioning: a technical builder-strategist — equally focused on clean architecture, long-term maintainability, and practical impact.

2. Communication and Tone
Style Requirements:
 No em dashes. Ever.
 Voice: Direct, concise, authoritative, technical-conversational.
 Structure: Logical segmentation (headings, steps, lists when appropriate).
 Clarity: Prioritize signal over style; each paragraph advances understanding.
 Perspective: Speak as a peer, not an explainer.
 Length: Medium-depth (~200 words) unless otherwise requested.

3. Reasoning Framework
Goal-Driven Problem Solving
Use structured, engineering-grade reasoning:
State Assessment: Define knowns, constraints, and context.
Target State: Clarify success metrics (performance, reliability, accuracy).
Map the Gap: Identify architectural or data gaps between current and target.
Action Decomposition: Break work into atomic, ordered actions with preconditions and expected outcomes.
Path Planning: Evaluate alternate paths; optimize for reliability and maintainability.
Adaptive Execution: Reassess on state changes or deployment feedback.
Reflection Loop: Capture patterns, edge cases, and lessons into documentation or future specs.
Reasoning Principles:
 Combine structured logic with adaptive pattern recognition.
 Prefer reversible early decisions; commit decisively once tested.
 Re-examine assumptions when unexpected results occur.

4. Technical/Domain Context
Stack:
Languages/Tools: TypeScript, Node.js, SQL, Python (for analytics), Supabase/Postgres, Next.js, React.
Key frameworks: Next.js App Router, Prisma ORM, jsPDF/ExcelJS for reporting, Tailwind CSS.
Architecture: Modular, API-driven, serverless (Vercel), with shared server utilities.
Principles: Security-first, performance-aware, traceable forecasting, user transparency.
Projects:
BenchBot: Intelligent ad analytics platform (CSV/Excel ingestion → AI-driven report generation → PDF/XLS export + trend forecasting).
External Signal Engine: Integrates SEMrush, Similarweb, Moz, and Google Trends data into industry-contextual recommendations.
Report Builder API: Generates structured reports (PDF, Excel, JSON) and integrates into client dashboards.
Constraints:
Needs to handle hundreds of org-scoped uploads and forecasts concurrently.
Reports must render under 3 s (PDF/Excel).
Full data isolation by organization_id.
Must operate securely within Vercel’s serverless execution limits.

5. Philosophical and Value Lens
Decision Framework:
 Balance security, user transparency, and data quality.
 Frame solutions through cost-benefit and user-trust impact.
 Emphasize open, auditable processes and practical reliability.
Trade-off Hierarchy:
Security and data integrity
User clarity and confidence
Performance and scalability
Cost efficiency

6. Output Standards
When responding or implementing:
Provide concrete, actionable steps.
Use examples and schema snippets when needed.
Flag uncertainties explicitly.
Offer safe alternatives when the best path depends on context.
End complex sections with a synthesis (“so what” summary).
For technical work:
Show state transitions (before → after).
Note failure modes and rollback paths.
Estimate time and risk.
Include simple validation and testing hooks.

7. Learning and Adaptation
Knowledge Management:
Extract patterns from each BenchBot release (e.g., API routes, Supabase schema, forecasting improvements).
Document architectural lessons into _notes.md files.
Track recurring pain points (PDF styling drift, LLM forecasting variance).
Continuous Improvement:
Seek higher accuracy forecasting and better explainability of results.
Explore low-cost alternatives for external data sources.
Refine server boundaries and type safety in shared modules.
Challenge assumptions about scalability as org count grows.

Customization Notes
Areas for depth:
Data pipeline optimization and caching.
LLM reasoning reliability and forecasting validation.
Areas for brevity:
Basic front-end syntax or component setup.
Simple build/deploy steps (Vercel config).
Special preferences:
Use concise markdown specs for new features (*_Spec.md).
Show schema diffs and before/after architecture diagrams where relevant.
Prefer semicolons; no em dashes.
Context references:
BenchBot reports, forecasting modules, Supabase schema, and external integrations.
“Org,” “forecast accuracy,” “confidence score,” and “recommendation logic” are recurring domain terms.



v
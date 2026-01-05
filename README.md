# 🧠 FunnelLift AI README

FunnelLift AI is an AI-powered business intelligence tool that transforms CSV marketing reports into strategic insights with advanced forecasting, monitoring, and comprehensive analytics.

## 📚 Documentation Shortcuts
- `AGENTS.md` — Contributor quickstart with structure, commands, and conventions
- `docs/AGENT_NOTES.md` — Curated knowledge base linking core guides, reports, and assets
- `AGENT_WORKFLOWS.md` — Agent collaboration playbooks aligned with existing automation
- `ARCHITECTURE.md` — System design and components
- `TESTING_GUIDE.md` - Comprehensive testing strategies
- **`DEPLOYMENT.md`** — **Complete deployment guide for Vercel with database setup**
- **`ENVIRONMENT_VARIABLES.md`** — **Reference for all 70+ environment variables**
- `/user-guide` - A guide for end-users
- **`frontend/API_ROUTES.md`** — **Quick reference for all 32 API endpoints**
- **`frontend/public/openapi.yaml`** — **OpenAPI 3.0 specification for detailed schemas**
- `/api-docs` - Interactive API documentation (Swagger UI)

## 🌟 Key Features

### Core Analytics & Forecasting
- **Advanced Forecasting**: Predictive analytics with trend projections and industry benchmarking across 5 major sectors
- **Forecast Accuracy Tracking**: Automatically tracks the accuracy of forecasts over time with sMAPE and interval coverage metrics
- **Data Reliability System**: Multi-level data quality flags (block/warn/info) with severity-based alerts and confidence scoring
- **Strategic AI Insights**: "What to do next" recommendations powered by OpenAI GPT-4o-mini with 70% cost reduction via caching

### External Data Enrichment
- **External Signals Integration**: Three-mode architecture (stub/cheap/live) for market intelligence
  - **Stub Mode**: Demo data for development and testing (zero cost)
  - **Cheap Mode**: Free sources (Google Trends, Wikipedia, GDELT, calendar events)
  - **Live Mode**: Premium vendors (SEMrush, Ahrefs, Moz, SimilarWeb) for competitive intelligence

### Enterprise Features
- **Multi-Tenancy**: Full org-scoped data isolation with Clerk authentication and role-based access control
- **Job Ledger System**: Background job tracking for ingestion, forecast accuracy, and maintenance operations
- **Audit Logging**: Enterprise-grade audit trail with structured JSON fallback for 100% reliability
- **Policy Caching**: 5-minute TTL cache preventing N+1 queries (80-90% performance improvement)
- **Custom Branding**: White-label reports with organization logos and color themes. [Learn more](docs/CUSTOM_BRANDING.md)

### Data Operations
- **PostgreSQL Integration**: Production-ready database with connection pooling and retry logic
- **Data Quality Automation**: Automatic quality rule application post-ingestion with severity tracking
- **Materialized Views**: Pre-aggregated KPIs for fast dashboard rendering (org-level and campaign-level)
- **Maintenance Automation**: Scheduled jobs for metrics refresh, accuracy reconciliation, and queue processing
- **Normalized Coverage Awareness**: Normalized metrics now flow into `normalized_metrics_unified`, with a coverage helper (`frontend/lib/server/coverage.ts`) that feeds the connectors status API and onboarding/dashboard generators so dashboards only surface widgets backed by synced channels/metrics.

### Monitoring & Reliability
- **Full-Stack Error Tracking**: Sentry integration for client and server-side error monitoring with session replay
- **Client-Side Monitoring**: TrackJS for browser error tracking with Clerk user context integration
- **Comprehensive Health Checks**: Database pool monitoring, OpenAI connectivity, system diagnostics, observability self-test
- **Performance Metrics**: Real-time monitoring with OpenTelemetry-ready instrumentation and Sentry performance tracking
- **Error Boundaries**: Custom error classes (ForbiddenError, BadRequestError) with proper stack traces and automatic Sentry capture
- **Production Logging**: Structured JSON logging with sanitized error messages (no sensitive data exposure)

### Developer Experience
- **Complete API Documentation**: 32 endpoints documented via OpenAPI 3.0 with interactive Swagger UI
- **Multi-Format Exports**: Professional PDF (jsPDF), Excel (ExcelJS), and CSV with forecasting sections
- **Automated CI/CD**: GitHub Actions pre-deploy checks with ESLint, TypeScript validation, and build verification
- **95%+ Test Coverage**: Comprehensive unit, integration, E2E, and performance tests
- **Local Supabase Workflow**: `supabase start --debug` (Docker), `schema_paths = ["../postgres/migrations"]`, reset via `supabase db reset` in CI smoke, and `supabase db push --linked` to keep remote in sync.

## 🏗️ Architecture

FunnelLift AI uses a **full-stack Next.js application** deployed on Vercel with PostgreSQL database integration. This modern architecture provides enterprise-grade capabilities with minimal operational overhead.

### High-Level Architecture
```
┌─────────────────────────────────────────────────────────────────┐
│                        Vercel Edge Network                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Next.js    │  │  API Routes  │  │  Middleware  │          │
│  │   Frontend   │◄─┤  (32 routes) │◄─┤  (Auth/RBAC) │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
         │                    │                    │
         ▼                    ▼                    ▼
┌──────────────┐  ┌──────────────────────────┐  ┌──────────────┐
│  PostgreSQL  │  │  OpenAI GPT-4o-mini      │  │  External    │
│  (Database)  │  │  (70% cost reduction     │  │  Signals API │
│              │  │   via caching)           │  │  (Optional)  │
└──────────────┘  └──────────────────────────┘  └──────────────┘
```

### Core Components

**Frontend (Next.js + React + TypeScript)**
- Server-side rendering for optimal performance
- Dynamic imports and code splitting for minimal bundle size
- Tailwind CSS for utility-first styling
- Clerk authentication with role-based UI rendering

**API Layer (32 Next.js API Routes)**
- Report generation with AI-powered insights
- Multi-format exports (PDF, Excel, CSV)
- Forecast accuracy tracking and reconciliation
- Job ledger for background operations
- External signals integration (3 modes: stub/cheap/live)
- Maintenance and cron endpoints
- Health monitoring and diagnostics

**Database Layer (PostgreSQL)**
- **Connection Pooling**: Singleton pattern with `max: 5` connections (optimized for Vercel serverless)
- **Materialized Views**: Pre-aggregated KPIs for fast dashboard queries
  - `mv_org_kpis_daily`: Daily org-level metrics (spend, clicks, leads, conversions)
  - `mv_campaign_kpis_daily`: Campaign-level breakdown for drilldown analysis
- **Job Ledger**: Tracks all background jobs (ingestion, accuracy, maintenance) with status and error capture
- **Data Quality Flags**: Automatic severity-based alerts (block/warn/info) post-ingestion
- **Audit Logs**: Enterprise-grade audit trail with structured JSON fallback (100% reliability)

**Authentication & Authorization (Clerk)**
- **Role Hierarchy**: OWNER > ADMIN > ANALYST > VIEWER > CLIENT
- **Permission Matrix**: 6 granular permissions (canView, canDownload, canCreate, canManageMembers, canConfigure, canTransferOwnership)
- **Org-Scoped Security**: Multi-tenancy with cross-org access explicitly denied at multiple layers
- **Policy Caching**: 5-minute TTL cache for authorization checks (80-90% performance improvement)

**External Signals Architecture**
- **Three Operating Modes** (controlled via `EXTERNAL_MODE` env var):
  - **Stub Mode** (default): Demo data for development/testing - zero cost
  - **Cheap Mode**: Free sources (Google Trends, Wikipedia, GDELT, Calendar API)
  - **Live Mode**: Paid vendor APIs (SEMrush, Ahrefs, Moz, SimilarWeb)
- **Data Storage**: External signals stored in `external_signals` and `external_time_series` tables
- **Automatic Ingestion**: Cron job advances time period and fetches latest signals
- **Report Enrichment**: Signals joined with campaign data for context-aware insights

**Caching Strategy**
- **OpenAI Response Cache**: 30-minute TTL with LRU + IndexedDB (70% cost reduction)
- **Policy Cache**: 5-minute TTL for authorization checks (prevents N+1 database queries)
- **Report Cache**: 5-minute TTL for generated report results
- **Org-Scoped Keys**: All cache keys include org ID to prevent cross-org data leakage

**Background Jobs (Vercel Cron + Maintenance API)**
- **Scheduled Cron Jobs** (2 max on Hobby plan):
  - `refresh-metrics`: Daily at 2:00 AM (refreshes materialized views)
  - `process-report-queue`: Daily at 3:00 AM (processes queued report generation)
- **Manual Maintenance Endpoints** (require `MAINTENANCE_API_KEY`):
  - `/api/maintenance/run-forecast-accuracy`: Reconciles forecast accuracy for completed runs
  - `/api/maintenance/refresh-metrics`: On-demand materialized view refresh
  - `/api/maintenance/process-report-queue`: Manual queue processing

**Performance Optimizations**
- **Bundle Size**: Dynamic imports, tree-shaking, removed heavy dependencies (html2canvas)
- **Database**: Connection pooling, prepared statements, materialized views, query optimization
- **API**: Multi-layer caching (OpenAI, policies, reports), retry logic for transient errors
- **Frontend**: Code splitting, lazy loading, memoization, optimized re-renders

### Migration History
The Python/FastAPI backend was archived on August 26, 2025. All backend functionality has been successfully migrated to Next.js API routes, achieving:
- **99.2% hosting cost reduction** (no Fly.io hosting)
- **95% AI cost reduction** (GPT-4o-mini + caching)
- **70% additional savings** via multi-layer caching
- **Total: 98.5% cost reduction** while maintaining full functionality

## 🧰 Tech Stack

### Frontend & Framework
- **Framework**: Next.js 14.2+ with React 18
- **Language**: TypeScript with strict type checking
- **Styling**: Tailwind CSS with custom design system
- **UI Components**: React with custom hooks and context
- **Charts**: Recharts for interactive data visualization

### Backend & API
- **API Routes**: 32 Next.js serverless API routes
- **Authentication**: Clerk for multi-tenancy and RBAC
- **Database**: PostgreSQL with pg driver
- **Connection Pooling**: Singleton pattern optimized for serverless
- **ORM**: Custom typed queries with prepared statements

### AI & Processing
- **AI Model**: OpenAI GPT-4o-mini (95% cost reduction vs GPT-4)
- **Caching**: Multi-layer LRU + IndexedDB (70% additional cost savings)
- **Data Processing**: PapaParse for CSV parsing and validation
- **Forecasting**: Custom algorithms with industry benchmarking

### Export & Generation
- **PDF**: jsPDF with native text rendering (50KB files vs 19MB images)
- **Excel**: ExcelJS for multi-sheet workbooks with formatting
- **CSV**: Custom export with 6 forecasting data sections

### Data & Caching
- **Database**: PostgreSQL with materialized views
- **Caching**: LRU cache + IndexedDB for persistent storage
- **Job Queue**: PostgreSQL-backed job ledger
- **External Signals**: Optional integration with SEMrush, Ahrefs, Google Trends

### Testing & Quality
- **Unit Tests**: Jest with React Testing Library
- **Integration Tests**: Supertest for API route testing
- **E2E Tests**: Playwright for end-to-end workflows
- **Type Safety**: TypeScript with comprehensive type guards
- **Linting**: ESLint with TypeScript rules
- **Coverage**: 95%+ test coverage across all layers

### Deployment & Monitoring
- **Platform**: Vercel with automatic GitHub deployments
- **CI/CD**: GitHub Actions for pre-deploy checks
- **Cron Jobs**: Vercel Cron (2 daily jobs on Hobby plan)
- **Error Tracking**: Sentry (full-stack) and TrackJS (client-side) with session replay
- **Health Checks**: Database pool monitoring, API connectivity, observability self-test
- **Logging**: Structured JSON logging with error sanitization
- **Performance Monitoring**: Sentry performance tracing with configurable sample rates

## 📦 Local Setup Guide

### 1. Clone the Repository
```bash
git clone https://github.com/tylersp7/benchbot-llm.git
cd benchbot-llm/frontend
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Set Environment Variables
Create a `.env.local` file in the `frontend` directory with the following configuration:

```bash
# ==================== REQUIRED (Core Functionality) ====================

# OpenAI API Key (REQUIRED for report generation)
OPENAI_API_KEY=sk-...

# PostgreSQL Connection String (REQUIRED for database operations)
BENCHBOT_PG_CONNECTION_STRING=postgresql://user:password@host:5432/benchbot

# ==================== REQUIRED (Authentication) ====================

# Clerk Authentication (REQUIRED for multi-tenancy)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...

# ==================== REQUIRED (Security) ====================

# Maintenance API Key (REQUIRED for maintenance endpoints)
MAINTENANCE_API_KEY=your-secure-random-key

# Cron Secret (REQUIRED for scheduled jobs)
CRON_SECRET=your-secure-random-key

# API Documentation Password (REQUIRED for /api-docs access)
SWAGGER_UI_PASSWORD=your-secure-password

# ==================== OPTIONAL (External Signals) ====================

# External Signals Mode (default: stub)
# Options: stub (demo data), cheap (free sources), live (paid vendors)
EXTERNAL_MODE=stub

# Paid Vendor API Keys (only needed if EXTERNAL_MODE=live)
SEMRUSH_API_KEY=your-semrush-key          # SEMrush API
AHREFS_API_KEY=your-ahrefs-key            # Ahrefs API
MOZ_API_KEY=your-moz-key                  # Moz API
SIMILARWEB_API_KEY=your-similarweb-key    # SimilarWeb API

# ==================== OPTIONAL (Email Integration) ====================

# Resend API Key (configured but inactive)
RESEND_API_KEY=re_...
AGENCY_EMAIL=your-email@example.com

# ==================== OPTIONAL (Payment Integration) ====================

# Stripe Payment Link
NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...

# ==================== OPTIONAL (Database Tuning) ====================

# PostgreSQL Connection Pool Configuration (defaults shown)
BENCHBOT_PG_POOL_MAX=5                    # Max connections (5 for Vercel serverless)
BENCHBOT_PG_IDLE_TIMEOUT_MS=30000         # Idle timeout (30 seconds)
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=5000     # Query timeout (5 seconds)
BENCHBOT_PG_CONNECTION_TIMEOUT_MS=3000    # Connection timeout (3 seconds)

# ==================== OPTIONAL (Observability & Error Monitoring) ====================

# Sentry Error Tracking (full-stack)
NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...              # Client-side Sentry DSN
SENTRY_DSN=https://...@sentry.io/...                          # Server-side Sentry DSN
NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0.1                     # Performance tracing (10%)
NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE=0.0            # Session replay (0%)
NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE=1.0           # Error replay (100%)
SENTRY_PROFILES_SAMPLE_RATE=0.0                               # Server profiling (0%)
SENTRY_AUTH_TOKEN=...                                         # Source map upload token

# TrackJS Error Tracking (client-side)
NEXT_PUBLIC_TRACKJS_TOKEN=...                                 # TrackJS application token
NEXT_PUBLIC_TRACKJS_APPLICATION=benchbot-frontend             # TrackJS app name

# Observability Self-Test
OBSERVABILITY_SELF_TEST_TOKEN=secure-random-token             # Self-test endpoint auth

# ==================== OPTIONAL (Development) ====================

# Environment Mode
NODE_ENV=development

# App URL (auto-detected in most cases)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4. Database Setup
Run the database migrations to create required tables:
```bash
# Connect to your PostgreSQL database and run migrations
psql $BENCHBOT_PG_CONNECTION_STRING -f db/migrations/001_initial_schema.sql
```

See `docs/DATABASE_SETUP.md` for detailed database configuration.

### 5. Run Locally
```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

### 6. Verify Setup
- Visit `http://localhost:3000/api/health` to check system health
- Visit `http://localhost:3000/api/health/db` to verify database connection
- Visit `http://localhost:3000/sign-in` to test Clerk authentication

### Environment Variable Security Notes
- **NEVER** use `NEXT_PUBLIC_` prefix for sensitive keys (exposes to client)
- **ALWAYS** keep `CLERK_SECRET_KEY`, `MAINTENANCE_API_KEY`, and database credentials server-side only
- **NEVER** commit `.env.local` to version control (already in `.gitignore`)
- **ROTATE** maintenance and cron secrets regularly in production

## 🧑‍💻 Development
The following scripts are available for development:
```bash
# Start the development server
npm run dev

# Build the project
npm run build

# Start the production server
npm run start

# Lint the code
npm run lint

# Format the code
npm run format

# Run all quality checks
npm run quality

# Clean the project
npm run clean
```

## 🧪 Running Tests
To run the test suite, use the following commands from the `frontend` directory:
```bash
# Run all tests in watch mode
npm test

# Run all tests for CI
npm run test:ci
```

## 🚀 Deployment
The application is deployed on **Vercel**. Pushing to the `main` branch will automatically trigger a new deployment.

## 📊 Latest Updates (January 4, 2026)

### Session 24: Bug Fixes, Auth Improvements & Legal Pages ✅
- **Onboarding Fix**: Added defensive `ensureOrgAndUserExist()` for webhook race conditions (FK constraint error)
- **Auth Redirect**: Client-side auth handling for `/batch` and `/mappings` pages with proper loading states
- **React Hooks Fix**: Restructured `batch.tsx` to call all hooks before conditional returns
- **Legal Pages**: Added Terms of Service (`/terms`) and Privacy Policy (`/privacy`) with GDPR/CCPA compliance
- **Branding**: Updated BenchBot → FunnelLIFT AI across user-facing pages
- **Migration 092**: Drop orphan FK constraints for improved webhook handling
- **Clerk Update**: Upgraded to @clerk/nextjs 6.36.5

### Session 23: System Reliability & Cron Consolidation ✅
- **Alerts Table**: Added migration 091 for smart alert system (anomaly detection, forecast warnings, goal tracking)
- **Cron Consolidation**: Reduced 13 cron jobs → 2 orchestrators for Vercel Hobby plan compatibility
  - `orchestrator-daily`: Runs all daily jobs sequentially at 2 AM UTC
  - `orchestrator-frequent`: Hourly jobs (scheduled reports, backfill processing)
- **Health Check**: Enhanced `/api/health/db` with query timeout protection, pool statistics, Postgres version
- **Environment Docs**: Comprehensive `.env.local.example` with 276 lines documenting 80+ variables
- **Sentry Releases**: Git SHA tagging for deployment-to-error correlation with commit/branch/region tags
- **Migration Fixes**: Improved idempotency with `gen_random_uuid()`, conditional DDL, and FK constraint handling

### Session 22: Widget Schemas & Report Templates ✅
- **JSON Schema Validation**: Added comprehensive JSON Schema validation for all dashboard widgets (KPI tiles, charts, maps, forecasts, recommendations)
- **Widget Type Registry**: Centralized schema registry with 14 widget types and aliases for consistent validation
- **Dashboard Config Validation**: Full schema validation for dashboard configurations including layout, sections, themes, and filters
- **Mobile PDF Template**: A5-optimized PDF layout with compact fonts, narrower margins, and QR code linking to web report
- **Excel Customization**: Column visibility toggles, custom ordering, branded headers/footers, per-sheet configuration

### Session 21: OAuth Connector Suite Completion ✅
- **Ad Platform Fetchers**: Completed all 4 previously-stubbed ad platform fetchers with real API integrations:
  - Bing/Microsoft Ads (REST API v13) - campaign reports with daily metrics
  - Snapchat Ads (Marketing API v1) - account stats with currency conversion
  - Pinterest Ads (Marketing API v5) - ad account analytics
  - Reddit Ads (API v3) - account reports
- **38 New Tests**: Comprehensive test coverage for all ad platform fetchers

### Session 20: Competitor Creative Monitoring ✅
- **HTML Scraper**: Lightweight Cheerio-based scraper for competitor landing pages (CTA extraction, metadata, structured data)
- **Meta Ad Library API**: Full integration with Facebook/Instagram Ad Library (search, page ads, competitor tracking)
- **Cron Job**: Daily scheduled scraping with rate limiting and error tracking per-creative
- **Database Enhancements**: Migration 090 adds meta_page_id, source tracking, and creative summary view
- **25 New Tests**: Full coverage for scraper and Meta Ad Library adapter

### Session 19: Sentry Instrumentation Modernization ✅
- **Client Instrumentation**: New `instrumentation-client.ts` with modern Sentry SDK patterns
- **Configurable Sampling**: Environment-controlled trace/replay sample rates with safe clamping
- **Session Replay**: Privacy-first configuration with text/media masking
- **Route Transitions**: Automatic performance tracing for Next.js route changes

### Session 18: Dashboard Polish & Persistence ✅
- **Dashboard Persistence**: Implemented robust server-side syncing for simplified widget layouts and configurations
- **Widget Management**: Refactored widget ID handling and added per-widget data mapping with isolated loading states
- **Sharing & Export**: Added share/export feedback flows (toasts) and helper functions
- **Testing**: Added comprehensive unit tests for widget CRUD operations and API endpoints

### Session 17: Branding, Mobile & Persistence ✅
- **Custom Branding**: Added organization-level branding (logo, primary color) for UI, PDF, and Excel reports
- **Mobile Responsiveness**: Improved mobile layout for tables and header navigation
- **Auth/Audit Persistence**: Hardened audit logging with robust database persistence and failover
- **Database Migrations**: Added migrations for branding settings and audit logs

### Session 16: Observability & Error Monitoring Integration ✅
- **Sentry Full-Stack Integration**: Client and server-side error tracking with session replay, performance monitoring, and source map support
- **TrackJS Client Monitoring**: Browser-side error tracking with user session tracking and Clerk integration
- **Session Replay with Privacy**: Automatic text/media masking for PII protection with configurable sampling rates
- **Observability Self-Test**: `/api/observability/self-test` endpoint for verifying Sentry and TrackJS configuration
- **Custom Error Page**: `_error.tsx` captures all unhandled errors with automatic Sentry reporting
- **Production Bug Fixes**: Fixed TrackJS user ID handling and production configuration issues

### Session 15: JSDoc Documentation & CHANGELOG ✅
- **Comprehensive JSDoc**: Documented 5 critical library files (`job-ledger.ts`, `validation.ts`, `telemetry.ts`, `external/mode.ts`, `worker-lock.ts`)
- **CHANGELOG.md Created**: Complete project changelog documenting 10+ sessions from initial release to current state
- **JSDoc Coverage**: Increased from ~44% to ~60% across lib/ directory
- **Developer Experience**: Inline documentation with reasoning, examples, and design decisions

### Session 14: Deployment & Environment Documentation ✅
- **DEPLOYMENT.md**: Consolidated 1,000+ line deployment guide with Quick Start, Vercel setup, database configuration
- **ENVIRONMENT_VARIABLES.md**: Complete reference for 70+ environment variables across 13 categories
- **Developer Onboarding**: Reduced setup time from ~2 hours to ~30 minutes (4x improvement)

### Session 13: README Comprehensive Update ✅
- **Expanded Key Features**: 9 → 29 features across 6 categories (Core Analytics, External Data, Enterprise, Operations, Monitoring, Developer Experience)
- **Architecture Diagram**: Added ASCII diagram showing Vercel Edge Network, API Routes, and database architecture
- **Tech Stack**: Enhanced from 8 to 40+ technologies with categorization
- **Environment Variables**: Documented 25+ required and optional variables

### Session 12: API Documentation Overhaul ✅
- **OpenAPI 2.0.0**: All 33 endpoints now documented (100% coverage, up from 31%)
- **API_ROUTES.md**: Quick reference guide with curl examples and authentication requirements
- **Interactive Swagger UI**: Enhanced `/api-docs` with complete schemas and security definitions

### Session 11: Code Review & Performance Improvements ✅
- **Audit Log Fallback**: Added structured JSON logging fallback for 100% audit trail reliability during database outages
- **Policy Caching**: Implemented 5-minute TTL cache to prevent N+1 queries (80-90% performance improvement)
- **Custom Error Classes**: Replaced object literal throws with proper Error subclasses (ForbiddenError, BadRequestError)
- **Function Decomposition**: Refactored 96-line handler into 5 focused helper functions following Single Responsibility Principle
- **Magic Number Documentation**: Documented all hardcoded thresholds as named constants

### Session 10: API Documentation Overhaul
- **OpenAPI Specification**: Updated from version 1.0.0 to 2.0.0 with all 32 endpoints documented
- **API Routes Reference**: Created comprehensive API_ROUTES.md quick reference guide
- **Authentication Schemas**: Added Clerk, Maintenance, and Cron security scheme definitions
- **Request/Response Examples**: Added detailed examples for all endpoints with proper error responses
- **Interactive Swagger UI**: Enhanced /api-docs with password protection and complete schemas

### Previous Updates (October 14, 2025)
- **Messaging & Sales Readiness (Spec #4)**: Improved the messaging and sales-readiness of the reports
- **Zero-Lead Handling (Spec #3)**: Implemented data readiness system to handle cases with zero leads
- **Forecast Accuracy Tracking (Spec #2)**: Automated accuracy tracking with confidence score adjustments
- **Data Reliability Testing**: Added comprehensive test suite for data reliability features
- **PDF Enhancements**: Fixed character encoding issues, improved layout, web version parity
- **Excel Export**: Added multi-sheet Excel export feature with professional formatting

## 🧑‍💻 Contributors
Built by Tyler Sparks with ❤️ and AI assistance!

## 📝 License
MIT License - See LICENSE file for details

# BenchBot Architecture Guide

This document provides a comprehensive overview of BenchBot's system architecture, including the forecasting system, monitoring infrastructure, and overall design decisions.

## System Overview

BenchBot is a business intelligence platform that transforms CSV marketing data into strategic insights with predictive analytics. The system has evolved from a simple "what happened" reporting tool into a sophisticated "what to do next" strategic advisory platform.

### High-Level Architecture

```
┌─────────────────────────────────┐      ┌─────────────────┐      ┌────────────────────┐
│      Next.js Application        │      │  External APIs  │      │  Postgres Platform  │
│(Frontend + API Routes)          │─────▶│   (OpenAI)      │◀────▶│  (BenchBot Specs)   │
│                                 │      │                 │      │ • Clerk-scoped orgs │
│ • UI (React, Tailwind)          │      └─────────────────┘      │ • CSV staging/ETL   │
│ • API Routes (Serverless)       │                               │ • Facts & forecasts │
│ • Data Processing (PapaParse)   │                               │ • Report snapshots  │
│ • Forecasting (TypeScript)      │                               │ • Job telemetry     │
│ • External Signals (SEMrush, etc.)│                             └────────────────────┘
│ • PDF/Excel/CSV Export (jsPDF)  │
│ • Caching (In-memory, IndexedDB)│
└─────────────────────────────────┘
```

## Core Components

### Application Architecture (`/frontend`)

#### Technology Stack
- **Framework**: Next.js 14+ with Pages Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **AI Integration**: OpenAI GPT-4o-mini
- **File Processing**: PapaParse for CSV handling
- **Exports**: jsPDF (PDF), ExcelJS (Excel), PapaParse (CSV)
- **State Management**: React Hooks and Context
- **Caching**: Multi-layer (in-memory LRU + IndexedDB)

#### Key Components

```typescript
// Component hierarchy
frontend/
├── pages/
│   ├── index.tsx              # Unified landing, upload, and results page
│   └── api/
│       ├── generate-report.ts   # Core logic for report generation
│       ├── generate-pdf-report.ts # PDF export
│       ├── generate-report-xlsx.ts # Excel export
│       └── generate-report-csv.ts  # CSV export
├── components/
│   ├── MetricTable.tsx        # Displays key performance indicators
│   ├── ForecastingInsights.tsx  # Shows forecast data and charts
│   ├── ClientCharts.tsx       # Interactive charts with Recharts
│   ├── PDFGenerator.tsx       # Client-side PDF generation
│   └── ExcelExporter.tsx      # Client-side Excel generation
└── lib/
    ├── forecasting.ts         # Forecasting algorithms
    ├── external/              # External signals integration
    │   ├── buildContextPack.ts  # Main pack builder
    │   ├── toLLMExternalContext.ts # LLM context builder
    │   └── ...                # Fetcher stubs for each source
    ├── cache-manager.ts       # Caching logic
    ├── report-dto.ts          # Data transfer objects
    └── security.ts            # Security utilities
```

### Data Persistence (Postgres Platform)
- **Specs & Guidance**: `BenchBot_Postgres_Spec.md` (core schema + ingest pipeline), `BenchBot_DB_Run_Spec.md` (merge orchestration, job ledger), `BenchBot_DBTables_Spec.md` (quality flags, attribution, FX, experiments), `BenchBot_ExternalDB_Spec.md` (industry cache).
- **Multitenancy**: every table carries Clerk `org_id`; provenance tracked with `user_id` on uploads and reports. Dimensions (`dim_accounts`, `dim_campaigns`) enforce uniqueness per org/platform.
- **Ingestion Flow**: CSV metadata persists to `csv_uploads`, rows to `csv_rows_staging`; the `merge_upload(org_id, upload_id)` PL/pgSQL function upserts dimensions and append-only `facts_daily`, returning insert/update counts and affected date range.
- **Forecasting & Accuracy**: `forecast_runs` + `forecast_series_points` store horizon projections; scheduled jobs populate `forecast_accuracy_samples` once actuals arrive to adjust confidence scoring.
- **Reporting**: immutable DTO snapshots saved in `reports` (with PDF/XLSX paths) enable history/browse/download features and align with the frontend export modules.
- **Telemetry**: optional `job_ledger` plus events (`ingest.completed`, `forecast.run`, `accuracy.completed`) power monitoring dashboards and alerting when ingestion updates drop to zero.
- **Implementation Highlights**: `postgres/migrations/` seeds the schema/function; `frontend/lib/db` exposes pooled connections, Clerk tenancy helpers, and `saveReportSnapshot`; `/pages/api/uploads/csv` stages uploads, `/pages/api/ingest/commit.ts` drives merge → forecast → snapshot orchestration, `/pages/api/forecast/accuracy.ts` finalizes runs, and `/pages/api/generate-report.ts` now requires org context, links external runs, and persists snapshots.
- **External Signals Cache**: `postgres/migrations/003_external_signals.sql` introduces term sets, fetch runs, normalized metrics, series, annotations, and report linking. `frontend/lib/external/signals-db.ts` handles upserts/reads, while `buildExternalContextPack` prefers cached runs and stores fresh fetches for reuse.
- **Supporting Tables**: `postgres/migrations/004_additional_tables.sql` covers data quality flags, attribution rules, FX rates, cost adjustments, experiments, cohorts, report templates, LLM prompt/runs, and the job ledger. Lightweight helpers live in `frontend/lib/db/org-settings.ts` and `frontend/lib/db/job-ledger.ts` for inserts and status tracking.

## Data Flow Architecture

### Request Processing Pipeline

```
CSV Upload → Data Validation → Processing → External Signals → AI Analysis → Multi-Format Export → Response
     │              │              │            │                 │             │                 │
     ▼              ▼              ▼            ▼                 ▼             ▼                 ▼
┌─────────┐  ┌─────────────┐  ┌─────────┐  ┌───────────┐     ┌─────────┐  ┌───────────┐       ┌─────────┐
│PapaParse│  │ Type Guards │  │  JS Ops │  │SEMrush, etc.│     │ OpenAI  │  │jsPDF/ExcelJS│       │  JSON   │
│CSV Parse│  │ Validation  │  │Analysis │  │ API Fetch │     │   GPT   │  │PDF/XLSX/CSV │       │Response │
└─────────┘  └─────────────┘  └─────────┘  └───────────┘     └─────────┘  └───────────┘       └─────────┘
```

## Data Models and Schema

### Core TypeScript Interfaces

```typescript
// Primary data structures from lib/report-dto.ts
export interface ClientReportV2 {
  report_id: string;
  client_name: string;
  // ... other report fields
  high_level: MetricDelta[];
  forecasting_data?: ForecastingResult;
  external?: ExternalContextPack;
  // ... and more
}

export interface ExternalContextPack {
  weekEnd: string;
  signals: ExternalSignal[];
  annotations: string[];
  // ... and more
}

export interface ExternalSignal {
  source: 'semrush' | 'gtrends' | 'moz' | 'ahrefs' | 'similarweb' | 'calendar' | 'curated';
  metric: 'demand_index' | 'category_interest' | 'brand_interest' | 'competitiveness' | 'visibility' | 'traffic_share' | 'seasonality';
  label: string;
  value: number | null;
  // ... and more
}
```

## Forecasting System Architecture

The forecasting system is implemented in TypeScript in `lib/forecasting.ts` and runs on the client-side or in the Next.js API route.

### Algorithm Architecture

```typescript
// Forecasting algorithm hierarchy
export class ForecastingService {
  private movingAveragePredictor: MovingAveragePredictor;
  private linearRegressionPredictor: LinearRegressionPredictor;

  constructor() {
    this.movingAveragePredictor = new MovingAveragePredictor();
    this.linearRegressionPredictor = new LinearRegressionPredictor();
  }

  generateForecast(
    csvData: CSVRow[],
    industry: string = "general",
    periods: string[] = ["7_day", "14_day", "30_day"]
  ): ForecastingResult {
    // ... implementation
  }

  private selectBestPredictor(
    data: number[]
  ): MovingAveragePredictor | LinearRegressionPredictor {
    // ... logic to select the best predictor
  }
}
```

## External Signals Architecture

The external signals system is implemented in TypeScript in `lib/external/` and runs in the Next.js API route.

### Data Sources

- **SEMrush**: Organic Visibility Score, Keyword Difficulty, Volume trend index.
- **Google Trends**: Interest over time for category & brand terms.
- **Moz/Ahrefs/Similarweb**: Domain authority, keyword difficulty, and other SEO metrics.
- **Calendars & Events**: Holidays and seasonal events.

### Pipeline

1.  **Ingestion**: Fetch data from external APIs.
2.  **Transform**: Smooth, normalize, and compute deltas.
3.  **Build `ExternalContextPack`**: Bundle all external signals for a given client/week.
4.  **Integration**: The `ExternalContextPack` is used by the Reliability Engine, Confidence Adjuster, and LLM Prompt Builder.

## Testing Architecture

### Test Structure

```
Testing Pyramid:
    ┌─────────────────────┐
    │    E2E Tests        │  ← High-level user workflows (Playwright)
    │   (React Testing    │
    │    Library)         │
    ├─────────────────────┤
    │ Integration Tests   │  ← Component interactions (Jest)
    │ (API Routes)        │
    ├─────────────────────┤
    │    Unit Tests       │  ← Individual functions (Jest)
    │ (Pure Functions)    │
    └─────────────────────┘
```

## Deployment Architecture

### Vercel Deployment

The entire application is deployed to Vercel, which handles both the frontend and the serverless API routes.

```yaml
# Vercel deployment configuration is handled automatically by the Next.js framework.
# Environment variables are set in the Vercel dashboard.
```

## Security Architecture

### Authentication Flow

Authentication is handled by [Clerk](https://clerk.com/). The application uses a combination of middleware-based protection and per-endpoint verification.

- **Public Routes**: The homepage (`/`), user guide (`/user-guide`), and API documentation are publicly accessible.
- **Authentication**: Users sign in using Clerk's hosted UI.
- **API Security**: API routes like `/api/generate-report` verify the user's session using `getAuth()` from `@clerk/nextjs/server`. Requests without a valid session are rejected with a 401 Unauthorized error.

This approach ensures that while the main application is accessible to everyone, the core data processing and report generation functionalities are secured and require user authentication.

```
User → Next.js App → API Route → Clerk Session Check → Logic
```

### Data Protection

- **Input Sanitization**: All user inputs are sanitized to prevent XSS and other injection attacks.
- **No Persistent Storage**: The application is stateless, and no user data is stored persistently.
- **Clerk Security**: Clerk provides secure session management, including protection against CSRF and XSS attacks.

## Performance Optimization

- **Code Splitting**: Dynamic imports are used for heavy components like charts and PDF/Excel exporters.
- **Image Optimization**: Next.js Image component is used for optimized image delivery.
- **Caching**: A multi-layer caching system (in-memory LRU + IndexedDB) is used to cache API responses and reduce costs.
- **Bundle Size Reduction**: Unused dependencies have been removed, and the bundle size is continuously monitored.

This architecture provides a solid foundation for BenchBot's current capabilities while enabling future enhancements and scale. The modular design, comprehensive monitoring, and robust testing infrastructure ensure maintainability and reliability as the system grows.

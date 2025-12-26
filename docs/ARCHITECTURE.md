# FunnelLift AI Architecture Guide

This document provides a comprehensive overview of FunnelLift AI's system architecture, including the data integration pipeline, forecasting system, monitoring infrastructure, and overall design decisions.

## System Overview

FunnelLift AI is a business intelligence platform that connects to multiple data sources to provide unified reporting, forecasting, and recommendations. The system is designed to help SMBs and marketing agencies make data-driven decisions by consolidating data from various platforms like Google Ads, Meta Ads, Shopify, and more.

The application is structured into different tiers: **Essentials**, **Pro**, and **Enterprise**, each offering a different set of features and capabilities.

### High-Level Architecture

```
                                          ┌───────────────────────┐
                                          │                       │
                                          │                       │
                                          │      FunnelLift AI      │
                                          │ (Next.js Application) │
                                          │                       │
                                          │                       │
┌────────────────┐      ┌───────────────┐ └───────────┬───────────┘      ┌───────────────────┐
│                │      │               │             │             ┌────▶│   External APIs   │
│   Providers    │◀─────┤ Sync Workers  ├─────────────┘             │     │ (Google, OpenAI)  │
│ (Google, etc.) │      │(OAuth, API Key)│                           │     └───────────────────┘
│                │      │               │                           │
└────────────────┘      └───────────────┘                           │
                                                                    │
                                                                    │     ┌───────────────────┐
                                          ┌───────────────────────┐ │     │                   │
                                          │                       │ │     │     Supabase      │
                                          │                       ├─┼────▶│    (Postgres)     │
                                          │    Normalization      │ │     │                   │
                                          │       Pipeline        │ │     └───────────────────┘
                                          │                       ├─┘
                                          │                       │
                                          └───────────────────────┘
```

## Core Components

### Application Architecture (`/frontend`)

#### Technology Stack
- **Framework**: Next.js 14+ with Pages Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Database**: Supabase (PostgreSQL)
- **AI Integration**: OpenAI GPT-4o-mini, ML models for anomaly detection
- **Deployment**: Vercel

#### Key Components
- **Onboarding**: A multi-step flow for business identification, goals selection, and data source connection.
- **Dashboard**: A dynamically generated dashboard based on connected data sources and onboarding inputs.
- **Sync Workers**: Serverless functions responsible for fetching data from external providers.
- **Normalization Pipeline**: A series of transformations to unify data from different sources.
- **Forecasting Engine**: A set of algorithms that use the normalized data to generate forecasts, now enhanced with external signals (Google Trends, FRED).
- **AI-Powered Anomaly Detection**: A service using 4 ML algorithms (Z-Score, IQR, Moving Average, Isolation Forest) to detect anomalies in key metrics.
- **Billing and Subscription Management**: Integration with Stripe for managing customer subscriptions and billing.
- **Team Management**: UI and backend for managing team members and their roles, integrated with Clerk.
- **Custom Seasonality**: A feature that allows users to configure custom seasonal events and holidays to improve forecast accuracy.
- **Recommendations Engine**: AI-powered recommendations with full explainability, priority scoring, and persistence.
- **GPT Tone Configuration**: Per-org AI tone customization with preset configurations (executive, friendly, detailed, minimal).

#### Pro-Specific Components
- **ProSidebar**: Multi-org management with quick stats (spend, ROI, trend) and organization switching.
- **ModelingSandbox**: Scenario planning interface with parameter sliders for budget/CPC/traffic/CVR modeling.
- **ReportBuilder**: Drag-and-drop custom report builder with white-label export (PDF, Excel, JSON).
- **ExecutiveOverview**: High-level dashboard summary widget for executive users.
- **ExternalSignalsDashboard**: Market signals display showing Google Trends, FRED, and competitive data.

#### Essentials-Specific Components
- **TurboRecommendation**: Prominent hero card showing #1 priority action with "Why this?" explainability.
- **WeeklyTipsBanner**: 2-3 quick wins with category emojis and actionable links.
- **SimplifiedDashboard**: Streamlined 3-7 widget dashboard with plain language insights.

### Data Persistence (Supabase)
- **Providers**: A registry of all supported data sources (`providers` table).
- **Connections**: Secure storage for OAuth tokens and API keys (`org_provider_connections` table).
- **Sync Logs**: A log of all sync operations for observability (`provider_sync_logs` table).
- **Raw Metrics**: A staging area for raw data fetched from providers (`raw_imported_metrics` table).
- **Normalized Metrics**: A unified data model for all metrics, used for forecasting and reporting (`normalized_metrics_unified` and `facts_daily` tables).
- **Anomalies**: Stores detected anomalies in metrics (`anomalies` table).
- **Billing**: Stores billing and subscription information (`subscriptions`, `invoices` tables).
- **Seasonality**: Stores custom seasonality configurations (`seasonality_events` table).
- **Recommendations**: Stores AI-generated recommendations with explainability (`recommendations` table).
- **External Signals**: Stores external market data (`ext_signals` table) from Google Trends, FRED, etc.
- **Forecast Accuracy**: Tracks forecast accuracy samples (`forecast_accuracy_samples`, `forecast_runs` tables).
- **GPT Tone Config**: Stores per-org AI tone preferences (`org_tone_config` table).

## Data Flow Architecture

### Sync & Normalization Pipeline
1.  **Fetch**: Sync workers fetch raw data from connected sources using OAuth or API keys.
2.  **Store Raw**: The raw data is stored in the `raw_imported_metrics` table.
3.  **Normalize**: A normalization process transforms the raw data into a unified schema and stores it in the `normalized_metrics_unified` table. For CSV uploads, the data is stored in the `facts_daily` table.
4.  **Derive Metrics**: Secondary metrics like CPA, ROAS, and CVR are derived from the normalized data.
5.  **Aggregate**: Data is aggregated by day, channel, product, and region.
6.  **Forecast**: The aggregated data is fed into the forecasting engine.
7.  **Report**: The results are pushed to the dashboard and reports.

## Data Models and Schema

### Core TypeScript Interfaces
```typescript
// From types/db.ts (or equivalent)
export interface Provider {
  id: string;
  name: string;
  type: 'ads' | 'analytics' | 'ecommerce' | 'crm' | 'email' | 'payments' | 'public';
  auth_type: 'oauth' | 'api_key' | 'public';
}

export interface OrgProviderConnection {
  id: string;
  org_id: string;
  provider_id: string;
  auth_payload: any; // Encrypted
  status: 'active' | 'error' | 'disconnected';
  last_sync_at: string;
}

export interface NormalizedMetric {
  org_id: string;
  date: string;
  metric_type: 'spend' | 'clicks' | 'conversions' | 'revenue' | 'cpc' | 'cpm';
  channel: 'meta' | 'google_ads' | 'shopify' | 'crm' | 'email';
  value: number;
}
```

## Forecasting System Architecture

The forecasting system is implemented in TypeScript and runs as a serverless function on Vercel.

### Algorithm Architecture
The forecasting engine takes the `normalized_metrics_unified` data as input and uses a combination of models to generate forecasts. The choice of model is based on the volume and characteristics of the available data for each metric. The system can also be adjusted for custom seasonality events.

## Application Tiers

### Essentials
The **Essentials** tier is designed for solopreneurs, small business owners, and non-technical users who want clarity, trust, and actionable insights with plain language.

**Key Features**:
- Simplified dashboard (3-7 widgets max, card-based layout)
- TurboRecommendation: #1 priority action hero card with "Why this?" explainability
- WeeklyTipsBanner: 2-3 quick wins with actionable links
- Basic forecasting with confidence indicators (traffic light status)
- "Ask the Analyst" for natural language questions
- Mobile-first responsive design
- Plain language AI insights (no jargon)

**Mode Flag**: `user_mode = 'essentials'`

### Pro
The **Pro** tier is designed for marketing agencies, data-savvy users, and teams who need high information density, multi-client management, and advanced analytics.

**Key Features** (includes all Essentials features, plus):
- **ProSidebar**: Multi-org management with quick stats (spend, ROI, trend)
- **ModelingSandbox**: Scenario planning with budget/CPC/traffic/CVR sliders
- **ReportBuilder**: Drag-and-drop custom reports with white-label export
- **ExecutiveOverview**: High-level dashboard summary widget
- **ExternalSignalsDashboard**: Google Trends, FRED, and competitive data
- Full metric visibility with unlimited widgets
- Confidence intervals and volatility tags
- Custom seasonality/holiday configuration
- Billing dashboard with Stripe integration
- Team management with Clerk

**Mode Flag**: `user_mode = 'pro'`

### Enterprise
The **Enterprise** tier includes all Pro features with additional customization and support options.

**Key Features** (includes all Pro features, plus):
- **GPT Tone Toggles**: Per-org AI tone customization
  - Preset configurations: executive, friendly, detailed, minimal
  - Custom tone length, emoji usage, and action formatting
- Higher API rate limits
- ML anomaly detection with 4 algorithms (Z-Score, IQR, Moving Average, Isolation Forest)
- Advanced external signals with forecast adjustment (capped at ±15%)
- Priority support and dedicated success manager

**Mode Flag**: `user_mode = 'enterprise'`

## Data Source Integration

### Onboarding Workflow
1.  **Business Identification**: The user provides information about their business, including name, website, industry, and goals.
2.  **Connect Data Sources**: The user is presented with a list of available data sources and can connect them using OAuth or API keys.
3.  **Dashboard Auto-Generation**: Based on the connected data sources, a custom dashboard is automatically generated with relevant widgets.

### Authentication
- **OAuth**: The preferred method for connecting data sources. The platform handles the OAuth 2.0 flow and securely stores the tokens.
- **API Key**: For sources that don't support OAuth, the user can provide an API key, which is encrypted and stored securely.

### Sync Workers
- **Asynchronous**: Sync operations run asynchronously in the background as serverless functions.
- **Scheduled**: Syncs are scheduled to run periodically to keep the data up-to-date.
- **On-Demand**: Users can also trigger a manual sync.

## ML and Analytics Architecture

### Anomaly Detection System
The platform includes an ML-powered anomaly detection system with 4 algorithms:

1. **Z-Score**: Statistical outlier detection using standard deviation thresholds
2. **IQR (Interquartile Range)**: Robust detection using quartile-based boundaries
3. **Moving Average**: Trend deviation detection comparing values to rolling averages
4. **Isolation Forest**: ML pattern isolation for complex anomaly patterns

**Execution**: Daily via `/api/cron/detect-anomalies` (6 AM UTC)

### External Signals Integration
External market signals are integrated into the forecasting engine:

- **Google Trends**: demand_index, category_interest, seasonality indicators
- **FRED Economic Data**: Consumer sentiment and macroeconomic indicators
- **Signal Adjustment**: Forecast values adjusted by up to ±15% based on signal strength
- **Confidence Boost**: Forecasts with external signal support receive higher confidence scores

### Recommendations Engine
AI-powered recommendations with full explainability:

- **Priority Scoring**: Recommendations ranked by potential impact
- **Explainability**: Each recommendation includes rationale ("Why this?")
- **Persistence**: Recommendations stored in database for tracking and historical analysis
- **Turbo Mode**: Essentials tier surfaces #1 priority recommendation prominently

### Multi-LLM Orchestration System

The platform uses a cost-controlled multi-LLM architecture for AI-powered personalization:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         User Action (e.g., Onboarding)                  │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          LLM Orchestrator                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────┐ │
│  │  Call Counter   │  │  Cache Layer    │  │  Fallback Templates    │ │
│  │  (max 2/action) │  │  (Stable Hash)  │  │  (Deterministic)       │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────────────┘ │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │
           ┌──────────────────┼──────────────────┐
           ▼                  ▼                  ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ Call A: Strategy│  │ Call C: Narrative│  │ Call D: Layout  │
│ (Onboarding)    │  │ (Forecasts)      │  │ (Dashboard)     │
└─────────────────┘  └─────────────────┘  └─────────────────┘
```

**Key Components** (`lib/llm/`):
- **orchestrator.ts**: Central coordinator with call counting, caching, and fallback logic
- **client.ts**: OpenAI/Anthropic wrapper with retry, timeout, and model selection
- **cache.ts**: Content-based hashing for response deduplication
- **contracts.ts**: Zod schemas for type-safe request/response validation
- **prompts/index.ts**: Tier-aware prompt templates (plain for Essentials, technical for Pro)

**API Endpoints** (`pages/api/llm/`):
| Endpoint | Purpose | Max Calls |
|----------|---------|-----------|
| `/api/llm/onboarding-strategy` | Personalized widget/KPI selection | 1 per onboarding |
| `/api/llm/data-priority` | Rank data sources by impact | 1 per connection change |
| `/api/llm/forecast-narrative` | AI-enhanced forecast explanation | 1 per dashboard load |
| `/api/llm/dashboard-layout` | Finalize widget arrangement | 1 per layout update |

**Cost Controls**:
- Maximum 2 LLM calls per user action (enforced by orchestrator)
- Stable hashing ensures identical requests hit cache
- GPT-4o-mini model selection (95% cheaper than GPT-4)
- Graceful fallback to deterministic templates on timeout/error

### Goal-Based Widget Mapping

Intelligent widget selection based on user goals and connected data sources:

**Goal → Widget Mapping** (`lib/server/goal-widget-mapping.ts`):
| Goal | Primary Widgets |
|------|-----------------|
| `lead_generation` | Leads forecast, conversion funnel, form analytics |
| `ecommerce_sales` | Revenue trend, ROAS, cart funnel, product performance |
| `brand_awareness` | Impressions, reach, social engagement, search volume |
| `cost_efficiency` | CPC trend, CPM analysis, waste detection |
| `pipeline_growth` | Lead stages, qualified rate, sales velocity |

**Selection Priority**:
1. Goal-based widgets (from onboarding)
2. Industry preset widgets (home services, ecommerce, professional services)
3. Data source-specific widgets (Shopify → cart funnel, GA4 → traffic sources)
4. Default widgets (fallback)

### Forecast-Aware Recommendations

Recommendations are enhanced with forecast trend analysis (`lib/server/forecast-aware-recommendations.ts`):

- **Action Types**: `scale`, `maintain`, `optimize`, `test`, `monitor`, `reduce`
- **Confidence Gating**: Actions only recommended when confidence threshold met
- **Trend Integration**: Declining forecasts trigger optimization actions, increasing forecasts enable scaling
- **Platform Comparison**: Cross-platform performance influences budget allocation recommendations

### Goal Progress Tracking

Track user progress toward stated goals from onboarding (`lib/server/goal-progress.ts`):

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Goal Progress System                              │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
    ┌─────────────────────────────┼─────────────────────────────┐
    ▼                             ▼                             ▼
┌─────────────┐           ┌─────────────┐           ┌─────────────────────┐
│ Current     │           │ Previous    │           │ User Target         │
│ Period      │           │ Period      │           │ (or default)        │
│ Metrics     │           │ Metrics     │           │                     │
└──────┬──────┘           └──────┬──────┘           └──────────┬──────────┘
       │                         │                             │
       └─────────────────────────┼─────────────────────────────┘
                                 │
                                 ▼
                    ┌────────────────────────┐
                    │  Progress Calculation  │
                    │  • changePercent       │
                    │  • progressPercent     │
                    │  • trend detection     │
                    │  • status assignment   │
                    └────────────┬───────────┘
                                 │
    ┌────────────────────────────┼────────────────────────────┐
    ▼                            ▼                            ▼
┌─────────────┐          ┌─────────────┐          ┌─────────────┐
│ Status      │          │ Milestones  │          │ Status      │
│ (achieved,  │          │ (25%, 50%,  │          │ Message     │
│ on_track,   │          │ 75%, 100%)  │          │ (human-     │
│ at_risk,    │          │             │          │ readable)   │
│ off_track)  │          │             │          │             │
└─────────────┘          └─────────────┘          └─────────────┘
```

**Goal Types**:
| Goal | Primary Metric | Direction | Default Target |
|------|----------------|-----------|----------------|
| leads | conversions | up | 100 |
| sales | revenue | up | $10,000 |
| revenue | revenue | up | $25,000 |
| roas | roas | up | 3.0x |
| awareness | impressions | up | 100,000 |
| cost_optimization | cpa | down | $25 |

**API Endpoint**: `GET /api/dashboard/goal-progress`

### Smart Alert System

Proactive notifications based on forecasts, goals, and external signals (`lib/server/smart-alerts.ts`):

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Alert Sources                                   │
├──────────────────┬───────────────────┬──────────────────────────────────┤
│  Forecast Data   │  Goal Progress    │  External Signals                │
│  (declining,     │  (behind target,  │  (demand changes,                │
│  increasing)     │  achieved)        │  economic indicators)            │
└────────┬─────────┴─────────┬─────────┴─────────────┬────────────────────┘
         │                   │                       │
         └───────────────────┼───────────────────────┘
                             │
                             ▼
                ┌────────────────────────┐
                │   Alert Aggregation    │
                │   • De-duplication     │
                │   • Severity sorting   │
                │   • Category grouping  │
                └────────────┬───────────┘
                             │
    ┌────────────────────────┼────────────────────────┐
    ▼                        ▼                        ▼
┌─────────────┐      ┌─────────────┐      ┌─────────────┐
│ Critical    │      │ Warning     │      │ Positive    │
│ (immediate  │      │ (attention  │      │ (opportunity│
│ action)     │      │ needed)     │      │ detected)   │
└─────────────┘      └─────────────┘      └─────────────┘
```

**Alert Configuration**:
```typescript
const AlertConfig = {
  minForecastConfidence: 0.6,     // Skip low-confidence forecasts
  minForecastChangePercent: 10,   // Minimum change to trigger alert
  goalWarningThreshold: 50,       // Goal % for warning
  goalCriticalThreshold: 25,      // Goal % for critical
};
```

**API Endpoint**: `GET /api/dashboard/smart-alerts`

### Cohort Benchmarking

Anonymized peer comparison for industry context (`lib/server/cohort-benchmarking.ts`):

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      User Metrics Input                                  │
│  { ctr: 2.5%, cvr: 3.0%, cpc: $0.75, cpa: $30, roas: 4.2x }            │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Industry Benchmark Data                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Ecommerce  │  │Home Services│  │  Healthcare │  │    SaaS     │    │
│  │  p25/50/75  │  │  p25/50/75  │  │  p25/50/75  │  │  p25/50/75  │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
                    ┌────────────────────────┐
                    │  Percentile Calculation│
                    │  • Per-metric ranking  │
                    │  • Direction-aware     │
                    │  • Delta % vs median   │
                    └────────────┬───────────┘
                                 │
    ┌────────────────────────────┼────────────────────────────┐
    ▼                            ▼                            ▼
┌─────────────┐          ┌─────────────┐          ┌─────────────┐
│ Strengths   │          │ Overall     │          │Opportunities│
│ (top        │          │ Performance │          │ (below      │
│ metrics)    │          │ Score       │          │ average)    │
└─────────────┘          └─────────────┘          └─────────────┘
```

**Supported Industries** (11):
`ecommerce`, `home_services`, `professional_services`, `healthcare`, `education`, `real_estate`, `saas`, `retail`, `hospitality`, `automotive`, `general`

**Benchmarked Metrics**:
| Metric | Format | Direction | Notes |
|--------|--------|-----------|-------|
| CTR | Percent | Higher is better | Click-Through Rate |
| CVR | Percent | Higher is better | Conversion Rate |
| CPC | Currency | Lower is better | Cost Per Click |
| CPA | Currency | Lower is better | Cost Per Acquisition |
| ROAS | Ratio | Higher is better | Return on Ad Spend |
| CPM | Currency | Lower is better | Cost Per Mille |

**Performance Labels**:
- 🏆 Top Performer (≥80 score)
- 👍 Above Average (60-79)
- ➖ Average (40-59)
- ⚠️ Below Average (20-39)
- 🔻 Needs Improvement (<20)

**API Endpoint**: `GET /api/dashboard/cohort-benchmarks`

## Testing Architecture

The testing strategy follows the testing pyramid, with a focus on unit and integration tests.
- **Unit Tests**: Test individual functions, such as the normalization logic and forecasting algorithms.
- **Integration Tests**: Test the interaction between different components, such as the sync workers and the database.
- **E2E Tests**: High-level tests that simulate user workflows, such as the onboarding process and dashboard interaction.
- **Anomaly Detection Tests**: Validate ML algorithm accuracy and edge cases.

## Deployment Architecture

The entire application is deployed to Vercel, which handles both the frontend and the serverless API routes. The database is hosted on Supabase.

## Security Architecture

- **Authentication**: User authentication is handled by a third-party service like Clerk or Supabase Auth.
- **Data Encryption**: Sensitive data, such as API keys and OAuth tokens, is encrypted at rest.
- **Row-Level Security (RLS)**: RLS is used in Supabase to ensure that users can only access data for their own organization.

This architecture provides a scalable and maintainable foundation for FunnelLift AI, enabling the platform to support a wide range of data sources and provide valuable insights to users.

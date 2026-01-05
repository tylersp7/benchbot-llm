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
- Maintain these key documentation files: `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `DECISION_LOG.md`, `PROJECT_STATE.md`

### Session Workflow

#### At Session Start
1. Review PROJECT_STATE.md for current system state
2. Check CHANGELOG.md for recent changes
3. Read any TODO items or known issues
4. Create a todo list using TodoWrite tool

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
8. **Update documentation comprehensively**: ARCHITECTURE.md, CLAUDE.md, inline comments
9. **Security validation checklist**: No hardcoded API keys, no logged sensitive data, input sanitization, type guards
10. **Commit with detailed message and deploy**: Structured commit messages explaining what, why, and impact

#### At Session End
1. Update PROJECT_STATE.md if capabilities changed
2. Commit all documentation with code changes
3. Leave clear handoff notes for next session

## FunnelLift AI Sub-Agents

The FunnelLift AI project has 3 specialized sub-agents:

#### 1. funnellift-context-curator
**Purpose**: Knowledge librarian and pre-work briefing specialist
**Use When**: Starting new features, understanding system state, finding documentation, identifying affected files
**Capabilities**: Parses PROJECT_STATE.md, ARCHITECTURE.md, docs/AGENT_NOTES.md; tracks security/performance alerts; understands both Essentials and Pro tier requirements

#### 2. funnellift-frontend-specialist
**Purpose**: Feature delivery specialist for Next.js frontend
**Use When**: Implementing UI components, modifying React components, Tailwind styling, API routes, dashboard widgets
**Capabilities**: Follows component patterns, maintains naming conventions, creates/updates tests, runs quality checks, understands Essentials vs Pro UI differences

#### 3. funnellift-quality-ops
**Purpose**: Testing, CI, and release guardrails enforcer
**Use When**: Pre-commit validation, comprehensive test suite execution, security audits, deployment readiness
**Capabilities**: Executes test suites, runs npm scripts, monitors security/performance reports, produces deployment certification

### Recommended Agent Workflow
- **Large Features**: context-curator → frontend-specialist → quality-ops → code-reviewer
- **Bug Fixes**: context-curator → direct implementation → quality-ops
- **Documentation**: context-curator → direct edits → quality-ops

## Project Overview

**FunnelLift AI** (formerly BenchBot) is a comprehensive business intelligence platform that transforms marketing data from multiple sources into AI-generated strategic insights, forecasting projections, and professional reports.

### Product Tiers

FunnelLift AI supports two product tiers with shared backend infrastructure:

#### FunnelLift Essentials (Simplified)
- **Target Users**: Solopreneurs, small business owners, non-technical users
- **Focus**: Clarity, trust, actionable insights with plain language
- **UI**: Card-based dashboard, 3-7 widgets max, no jargon
- **Features**:
  - Traffic light status indicators, simplified forecasts
  - TurboRecommendation: #1 priority action hero card with "Why this?" explainability
  - WeeklyTipsBanner: 2-3 quick wins with category emojis and actionable links
  - "Ask the Analyst" (prominently placed) for natural language questions
  - Mobile-first responsive design
- **Mode Flag**: `user_mode = 'essentials'`

#### FunnelLift Pro
- **Target Users**: Marketing agencies, data-savvy users, teams
- **Focus**: High information density, multi-client management, advanced analytics
- **UI**: Full metric visibility, complex charting, unlimited widgets
- **Features**:
  - ProSidebar: Multi-org management with quick stats (spend, ROI, trend)
  - ModelingSandbox: Scenario planning with budget/CPC/traffic/CVR sliders
  - ReportBuilder: Drag-and-drop custom reports with white-label export
  - ExecutiveOverview: High-level dashboard summary widget
  - ExternalSignalsDashboard: Google Trends, FRED, and competitive data
  - Confidence intervals and volatility tags
  - Custom seasonality/holiday configuration
  - Billing dashboard with Stripe integration
  - Team management with Clerk
- **Mode Flag**: `user_mode = 'pro'`

#### FunnelLift Enterprise
- **Target Users**: Large agencies, enterprise teams with custom requirements
- **Focus**: Full customization, advanced ML features, dedicated support
- **Features** (includes all Pro features, plus):
  - GPT Tone Toggles: Per-org AI tone customization (executive, friendly, detailed, minimal)
  - ML anomaly detection with 4 algorithms (Z-Score, IQR, Moving Average, Isolation Forest)
  - Advanced external signals with forecast adjustment (capped at ±15%)
  - Higher API rate limits
  - Priority support
- **Mode Flag**: `user_mode = 'enterprise'`

### Architecture Overview
**Architecture**: Vercel-only deployment with Next.js full-stack application
- **Frontend**: React with TypeScript, Tailwind CSS, dynamic imports
- **API Routes**: Next.js API routes handle all backend logic (data processing, OpenAI integration)
- **AI Integration**: OpenAI GPT-4o-mini for cost optimization (95% cheaper than GPT-4)
- **Caching**: Multi-layer LRU + IndexedDB caching for 70% API cost reduction
- **Security**: Clerk authentication, org-scoped RLS, comprehensive type guards, input sanitization
- **Database**: PostgreSQL with Supabase, normalized metrics tables, materialized views

**Key Features**:
- Multi-source data integration (Google Ads, Meta, GA4, Shopify, CRMs, email platforms, Amazon Ads)
- Strategic forecasting with V2 engine (auto model selection, explainability, external signal adjustments)
- Dashboard auto-generation based on onboarding (Phase 3)
- Geographic map widgets with drill-down
- AI Analyst Notes system with GPT tone customization
- Multi-format exports (PDF/Excel/CSV) with white-label support
- Job ledger tracking and data quality flags
- External signals integration (Google Trends, FRED, competitive data)
- ML anomaly detection (Z-Score, IQR, Moving Average, Isolation Forest)
- Recommendations engine with full explainability (TurboRecommendation, WeeklyTips)
- Pro features: ModelingSandbox, ReportBuilder, ProSidebar, ExternalSignalsDashboard
- Billing and subscription management (Stripe integration)
- Team management (Clerk integration)

### Data Source Integration Architecture

FunnelLift AI supports multi-source data integration via OAuth and API key connections.

#### Supported Data Sources
**Advertising Platforms**: Google Ads, Meta Ads, LinkedIn Ads, TikTok Ads, Snapchat Ads, Pinterest Ads, Reddit Ads, Microsoft/Bing Ads, Amazon Ads
**Website & Analytics**: Google Analytics (GA4), Google Search Console, Google Business Profile Insights
**Ecommerce/Sales**: Shopify, WooCommerce, BigCommerce, Amazon Seller Central, Square/Clover POS
**CRM Systems**: HubSpot, Salesforce, Zoho CRM, Pipedrive, ActiveCampaign
**Email Marketing**: Mailchimp, Constant Contact, SendinBlue
**Financial/Payments**: QuickBooks Online, Xero, Stripe, PayPal
**Public Data**: Google Trends, BLS, Census, FRED (zero cost)

#### Data Flow Pipeline
1. OAuth/API key connection via `/api/integrations/connect`
2. Raw data stored in `raw_imported_metrics` table
3. Normalization into `normalized_metrics_unified` schema
4. Derived metrics calculated (CPA, ROAS, CVR)
5. Forecasting engine processes unified data
6. Dashboard and reports consume normalized metrics

#### Database Tables
- `providers` - Registry of all integration providers
- `org_provider_connections` - OAuth tokens and connection status per org
- `provider_sync_logs` - Sync event logging for observability
- `raw_imported_metrics` - Provider-native metrics staging
- `normalized_metrics_unified` - Canonical metrics for forecasting/dashboards
- `public_data_categories` / `public_data_points` - Public data storage

### External Signals Architecture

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

#### Key APIs
- `/api/cron/external-advance` - Scheduled external data ingestion (daily)
- `/api/accuracy/summary` - Forecast accuracy sparkline data (last N runs)
- `lib/external/mode.ts` - Runtime mode detection
- `lib/external/buildContextPack.ts` - Aggregates signals for reports

**Documentation**: `BenchBot_ExternalTemp_Spec.md`, `docs/EXTERNAL_SIGNAL_RUNBOOK.md`

### Onboarding Flow System

The onboarding system captures user context and auto-generates personalized dashboards.

#### Onboarding Steps
1. **Business Identification**: Name, website, industry, geography (local/regional/national/global)
2. **Goals Selection**: Leads, revenue, ROAS, lower costs, channel optimization (1-3 selections)
3. **Experience Level**: Beginner → Essentials mode, Intermediate/Advanced → Pro mode
4. **Data Source Connections**: OAuth/API key connections for available integrations
5. **Dashboard Auto-Generation**: Triggers `/api/dashboard/autogenerate` to create personalized config

#### Database Tables
- `user_onboarding_answers` - Stores user responses (industry, geography, goals, experience_level)
- `dashboard_configs` - Generated dashboard configuration JSON per org

#### Key APIs
- `POST /api/onboarding/create-config` - Save onboarding answers and trigger dashboard generation
- `POST /api/dashboard/regenerate` - Refresh dashboard config based on data source changes

### Dashboard Auto-Generation Engine

Automatically creates personalized dashboards based on onboarding inputs and connected data sources.

#### Widget Selection Rules
- **Essentials**: 3-7 widgets maximum, simplified visualizations
- **Pro**: Unlimited widgets, full metric depth
- **Industry Presets**:
  - Home Services → calls, leads, geo map
  - Ecommerce → ROAS, revenue trend, cart funnel
  - Professional Services → leads forecasting, cost curve

#### Chart Type Auto-Selection
- Time series → line or area chart
- Category metrics → bar chart
- Geographic → map widget
- Forecasts → dual line (actual + projected) with CI shading

#### Data Quality Validation
Widgets hidden when:
- Too few rows (< 7 days of data)
- Too many missing values
- Insufficient conversion activity

### Forecasting V2 Engine

Upgraded forecasting system with auto model selection, explainability, and external signal integration.

#### Forecasting Workflow
1. Pull unified metrics from `normalized_metrics_unified`
2. Determine model suitability per metric
3. Apply failover strategies when data is weak
4. **Load external signals** from `ext_signals` table (Google Trends, FRED)
5. **Compute signal-based adjustments** (capped at ±15%)
6. Calculate forecasts: 7-day, 30-day, 90-day horizons
7. Store in `forecast_series` table
8. Generate natural-language explanation with external signal context
9. **Boost confidence score** when external signals available

#### External Signal Integration
- `computeExternalSignalAdjustment()` processes external signals
- Google Trends: demand_index, category_interest, seasonality
- FRED: consumer sentiment and economic indicators
- Adjustment factors capped at ±15% to prevent over-correction
- Graceful fallback when signals unavailable

#### Model Selection
**Primary Models**:
- Holt-Winters Exponential Smoothing (seasonality, non-linear trends)
- ARIMA-auto (stable, non-seasonal series)
- Regression + Time Features (short histories)
- Prophet-lite (Pro mode only)

**Low-Data Fallback** (Essentials):
- SES (Simple Exponential Smoothing)
- Naive last-value baseline
- Moving-average smoothing

#### Confidence Score Calculation
```
confidence = w1*history_score + w2*volatility_penalty + w3*rmse_score
```
- 80%+ → High confidence
- 60-79% → Medium
- < 60% → Low ("insufficient data: interpret with caution")

#### Explainability Output
Each forecast includes:
- Data window analyzed
- Seasonality/trend detected
- Fallback model used (if applicable)
- Confidence rationale
- Plain-language summary (2-3 sentences for Essentials, detailed for Pro)

### AI Analyst Notes System

AI-powered analysis providing summaries, anomaly detection, and recommendations.

#### Auto-Generated Notes
Triggered after each report/data sync:
- Performance summary ("CPC dropped 12% week-over-week")
- Trend explanations
- Forecast interpretation
- Benchmark comparisons (industry/region)
- Risk alerts ("Data volume too low for reliable CVR modeling")

#### "Ask the Analyst" Feature
User prompts like "Explain why conversions dipped yesterday" trigger:
- Context injection from unified metrics, forecasts, public data
- Explanation with supporting chart callouts
- Recommended next steps

#### Formatting by Tier
**Pro Mode**: Technical metrics, CI bands, volatility tags, external signal references
**Essentials Mode**: Friendly tone, no statistical terms, "Here's what happened and why it matters"

#### Database
- `analyst_notes (org_id, report_id, content, ai_model_version, created_at)`

### Multi-LLM Orchestration System

**Added 2025-12-25**: AI-powered personalization with cost-controlled LLM calls.

#### Design Principles
- **Max 2 LLM calls per user action** - strict cost control
- **Deterministic fallbacks** - template-based defaults when LLM fails or times out
- **Stable caching** - content-based hashing for response deduplication
- **Tier-aware prompts** - Essentials gets plain language, Pro gets technical depth

#### LLM Calls (per Multi-LLM Spec)
| Call | Purpose | Trigger | Fallback |
|------|---------|---------|----------|
| **A: Onboarding Strategy** | Widget/KPI selection based on goals | Onboarding completion | Industry template presets |
| **B: Data Prioritization** | Rank data sources by impact | Connection changes | Default priority rules |
| **C: Forecast Narrative** | Natural language forecast explanation | Dashboard load | Deterministic explanation |
| **D: Dashboard Layout** | Finalize widget arrangement | Post-onboarding | Auto-generated layout |

#### Core Architecture (`lib/llm/`)
- `orchestrator.ts` - Central coordinator with call counter and fallback logic
- `client.ts` - OpenAI/Anthropic wrapper with retry and timeout handling
- `cache.ts` - Stable hashing + KV cache for response deduplication
- `contracts.ts` - Zod schemas for all request/response validation
- `prompts/index.ts` - System/user prompts organized by call type
- `schema-map.ts` - Payload sanitization for cache key generation

#### API Endpoints (`pages/api/llm/`)
- `POST /api/llm/onboarding-strategy` - Call A: Get personalized dashboard strategy
- `POST /api/llm/data-priority` - Call B: Prioritize connected data sources
- `POST /api/llm/forecast-narrative` - Call C: Generate AI-enhanced forecast explanation
- `POST /api/llm/dashboard-layout` - Call D: Finalize dashboard layout
- `POST /api/llm/accuracy-summary` - Generate accuracy metric summaries

#### Integration Points
- **EssentialsOnboarding** - Calls onboarding-strategy API after form completion
- **SimplifiedDashboard** - Displays LLM-generated next steps from config
- **simplified-data API** - Generates LLM narrative for forecast explanation
- **update-llm-strategy API** - Saves LLM recommendations to dashboard config

#### Cost Control Features
- Call counter resets per user action (max 2 calls enforced)
- Response caching with content-based hashing
- Timeout handling with graceful fallback to templates
- Model selection: GPT-4o-mini for cost optimization

### Goal-Based Widget Mapping

**Added 2025-12-25**: Intelligent widget selection based on user goals.

#### Goal Categories
- `lead_generation` → Leads forecast, conversion funnel, form analytics
- `ecommerce_sales` → Revenue trend, ROAS, cart funnel, product performance
- `brand_awareness` → Impressions, reach, social engagement, search volume
- `cost_efficiency` → CPC trend, CPM analysis, waste detection
- `pipeline_growth` → Lead stages, qualified rate, sales velocity

#### Widget Selection Logic
```typescript
pickGoalWidgets(goals, maxWidgets, tier) → WidgetConfig[]
pickMultiGoalWidgets(goals, limit, tier) → WidgetConfig[]
mergeWidgetSources(goalWidgets, industryWidgets, sourceWidgets, limit) → string[]
```

#### Priority Order
1. Goal-based widgets (highest priority)
2. Industry preset widgets
3. Data source-specific widgets
4. Default widgets (fallback)

### Geo-Enriched Insights

**Added 2025-12-26**: Geographic performance data enriched with economic signals.

#### Core Components
- `lib/server/geo-signal-enrichment.ts` - Economic signal enrichment engine
- `pages/api/dashboard/geo-insights.ts` - API endpoint
- `components/simplified/GeoInsightsCard.tsx` - Geographic insights widget

#### Enrichment Sources
| Source | Metrics | Update Frequency |
|--------|---------|------------------|
| BLS | Unemployment rate | Monthly |
| Census | Retail sales | Monthly |
| FRED | Consumer confidence | Monthly |
| Internal | Campaign performance | Daily |

#### Insight Types
- `opportunity` - Strong economy with room for scaling
- `risk` - Economic headwinds detected
- `divergence` - Performance diverging from economic indicators

#### Key Functions
```typescript
enrichGeoMetrics(geoMetrics, externalSignals, level) -> EnrichedGeoMetric[]
getEnrichmentSummary(enrichedMetrics) -> { regionsWithSignals, totalRegions, dominantTrend, keyInsight }
generateTopInsights(enrichedMetrics) -> GeoInsight[]
```

#### Economic Context Levels
- `strong` - Positive indicators across signals
- `moderate` - Mixed signals
- `weak` - Declining indicators
- `unknown` - Insufficient signal data

### Predictive Insights

**Added 2025-12-26**: Forward-looking recommendations based on market signals.

#### Core Components
- `lib/server/predictive-recommendations.ts` - Recommendation generation engine
- `pages/api/dashboard/predictive-insights.ts` - API endpoint
- `components/simplified/PredictiveInsightsCard.tsx` - Predictive insights widget

#### Signal Sources
- Google Trends - Demand and category interest trends
- FRED - Economic indicators and consumer sentiment
- Calendar - Seasonal patterns and holidays
- Internal - Historical performance and forecast trajectories

#### Recommendation Types
| Type | Description | Example |
|------|-------------|---------|
| `opportunity` | Positive market signal | "Category interest rising 15%" |
| `risk` | Negative market trend | "Consumer confidence declining" |
| `preparation` | Upcoming seasonal event | "Peak season in 30 days" |

#### Time Horizons
- `7d` - Immediate action needed
- `30d` - Short-term planning
- `90d` - Strategic preparation

#### Key Functions
```typescript
analyzeTrendsSignals(signals) -> PredictiveRecommendation[]
analyzeEconomicSignals(signals) -> PredictiveRecommendation[]
analyzeForecastTrajectories(forecasts) -> PredictiveRecommendation[]
detectSeasonalPatterns(date, industry?) -> SeasonalPattern[]
generatePredictiveRecommendations(signals, forecasts, options) -> PredictiveRecommendation[]
generatePredictiveOutlookSummary(recommendations) -> string
```

#### Signal Strength Levels
- `strong` - High confidence (≥0.8)
- `moderate` - Medium confidence (0.6-0.79)
- `weak` - Lower confidence (<0.6)

### Goal Progress Tracking

**Added 2025-12-25**: Track progress toward user-stated goals from onboarding.

#### Core Components
- `lib/server/goal-progress.ts` - Progress calculation engine
- `pages/api/dashboard/goal-progress.ts` - API endpoint
- `components/simplified/GoalProgressCard.tsx` - Visual progress widget

#### Status Types
- `achieved` - Goal target reached (100%+)
- `on_track` - Progress ≥75% or improving trend
- `at_risk` - Progress 50-75% with stable/declining trend
- `off_track` - Progress <50% with declining trend
- `no_target` - No target set for goal

#### Key Functions
```typescript
calculateGoalProgress(input: GoalProgressInput) → GoalProgress
calculateMultiGoalProgress(goals, currentMetrics, previousMetrics, targets) → GoalProgress[]
getOverallProgressSummary(progressItems) → { overallStatus, achieved, onTrack, atRisk, offTrack }
```

#### Milestone Tracking
Automatic milestones at 25%, 50%, 75%, 100% of target with achievement timestamps.

### Smart Alert System

**Added 2025-12-25**: Proactive notification system for actionable insights.

#### Core Components
- `lib/server/smart-alerts.ts` - Alert generation logic
- `pages/api/dashboard/smart-alerts.ts` - API endpoint
- `components/simplified/SmartAlertsCard.tsx` - Alert display widget

#### Alert Categories
| Category | Source | Example |
|----------|--------|---------|
| `forecast` | Forecast predictions | "Google Ads conversions dropping 25%" |
| `goal_progress` | Goal tracking | "Lead generation significantly behind target" |
| `external_signal` | Market data | "Consumer confidence declining" |
| `opportunity` | Positive signals | "Peak season approaching" |
| `anomaly` | Anomaly detection | "Unusual spend pattern detected" |

#### Severity Levels
- `critical` - Immediate action required (decline ≥20%)
- `warning` - Attention needed (decline 10-20%)
- `positive` - Opportunity detected (growth ≥15%)
- `info` - Informational update

#### Configuration
```typescript
const AlertConfig = {
  minForecastConfidence: 0.6,     // Skip low-confidence forecasts
  minForecastChangePercent: 10,   // Minimum change to trigger alert
  goalWarningThreshold: 50,       // Goal % for warning
  goalCriticalThreshold: 25,      // Goal % for critical
  externalSignalChangeThreshold: 10
};
```

### Cohort Benchmarking

**Added 2025-12-25**: Anonymized peer comparison for industry context.

#### Core Components
- `lib/server/cohort-benchmarking.ts` - Percentile calculation engine
- `pages/api/dashboard/cohort-benchmarks.ts` - API endpoint
- `components/simplified/CohortBenchmarkCard.tsx` - Benchmark visualization

#### Supported Industries (11)
`ecommerce`, `home_services`, `professional_services`, `healthcare`, `education`, `real_estate`, `saas`, `retail`, `hospitality`, `automotive`, `general`

#### Benchmarked Metrics
| Metric | Format | Direction |
|--------|--------|-----------|
| CTR | Percent | Higher is better |
| CVR | Percent | Higher is better |
| CPC | Currency | Lower is better |
| CPA | Currency | Lower is better |
| ROAS | Ratio | Higher is better |
| CPM | Currency | Lower is better |

#### Performance Labels
- `Top Performer` - Score ≥80
- `Above Average` - Score 60-79
- `Average` - Score 40-59
- `Below Average` - Score 20-39
- `Needs Improvement` - Score <20

#### Key Functions
```typescript
calculateCohortBenchmarks(userMetrics, industry) → CohortBenchmark
mapIndustryToCategory(industryString) → IndustryCategory
getPercentileBadge(percentile) → { label, color, icon }
```

### Geographic Map Widget

Interactive maps with drill-down insights and public data overlays.

#### Map Types
- **Local Map**: ZIP or county-level shading
- **State Map**: All counties within one state
- **National Map**: All US states
- **Global Map**: Country-level

#### Supported Metrics
- Spend, Clicks, Conversions, Revenue
- Derived: Conversion rate
- Public overlays: Income, density, economic growth

#### Interactions
- Click region → sidebar metrics panel
- Hover → tooltip with key metrics
- Toggle metrics dropdown
- Drill-down: National → State → County → ZIP

#### Data Tables
- `geo_metrics` - Combined performance by region (org_id, geo_level, geo_code, date, metric_type, value)
- `public_data_points` - Public baseline overlays

#### Tier Differences
**Essentials**: Single region view, limited metrics, simplified recommendations
**Pro**: Full drill-down, multi-layer overlays, split-view comparisons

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
- `pages/index.tsx` - Landing page
- `pages/dashboard.tsx` - Main dashboard (Essentials/Pro mode-aware)
- `pages/onboarding.tsx` - Onboarding flow
- `pages/simplified-report.tsx` - Simplified report view for Essentials users
- `pages/batch.tsx` - Batch report processing
- `pages/admin/index.tsx` - Admin panel

**Pro Pages**:
- `pages/pro/sandbox.tsx` - ModelingSandbox for scenario planning
- `pages/pro/reports.tsx` - Custom report builder with white-label export

**Settings Pages**:
- `pages/org/[orgId]/settings/billing.tsx` - Billing management
- `pages/org/[orgId]/settings/seasonality.tsx` - Custom seasonality configuration
- `pages/org/[orgId]/settings/team.tsx` - Team member management

#### API Routes (100% Next.js)
**Report Generation**:
- `pages/api/generate-report.ts` - MAIN API: Data processing, OpenAI, caching (1600+ lines)
- `pages/api/generate-pdf-report.ts` - Server-side PDF generation
- `pages/api/generate-report-csv.ts` - CSV export with forecasting
- `pages/api/generate-report-xlsx.ts` - Excel export
- `pages/api/sample-report.*` - Sample report endpoints (HTML/PDF/Excel)

**Dashboard & Onboarding**:
- `pages/api/dashboard/autogenerate.ts` - Auto-generate dashboard config from onboarding
- `pages/api/dashboard/regenerate.ts` - Refresh dashboard on data source changes
- `pages/api/onboarding/create-config.ts` - Save onboarding answers

**Data Integrations**:
- `pages/api/integrations/providers.ts` - List available providers
- `pages/api/integrations/connect.ts` - Start OAuth flow
- `pages/api/integrations/callback/[provider].ts` - OAuth callback handler
- `pages/api/connect/shopify.ts` - Shopify OAuth integration

**Forecasting & Analytics**:
- `pages/api/accuracy/summary.ts` - Forecast accuracy sparkline data (sMAPE, coverage)
- `pages/api/maintenance/run-forecast-accuracy.ts` - Maintenance endpoint
- `pages/api/analytics/anomalies.ts` - ML-powered anomaly detection (GET/POST)
- `pages/api/dashboard/executive-overview.ts` - Executive summary widget data
- `pages/api/dashboard/external-signals.ts` - External signals dashboard data

**Settings & Billing**:
- `pages/api/billing/index.ts` - Subscription management with Stripe integration
- `pages/api/org/[orgId]/settings/seasonality.ts` - Custom seasonality/holiday config
- `pages/api/org/[orgId]/settings/tone.ts` - GPT tone preferences (Enterprise)

**OAuth Connectors**:
- `pages/api/connect/amazon-ads/authorize.ts` - Amazon Ads OAuth initiation
- `pages/api/connect/amazon-ads/callback.ts` - Amazon Ads OAuth callback

**Operations**:
- `pages/api/health.ts` - Health checks with pool monitoring
- `pages/api/jobs/recent.ts` - Job ledger API
- `pages/api/admin/jobs/[id]/retry.ts` - Admin job retry endpoint
- `pages/api/cron/external-advance.ts` - External signals ingestion cron
- `pages/api/cron/refresh-metrics.ts` - Materialized view refresh cron
- `pages/api/cron/health.ts` - Cron job health check
- `pages/api/cron/detect-anomalies.ts` - ML anomaly detection (daily at 6 AM UTC)
- `pages/api/observability/self-test.ts` - Observability configuration testing
- `pages/api/monitoring.ts` - Sentry monitoring tunnel

#### Components (Client-Side)
**Dashboard Widgets**:
- `components/widgets/*` - Modular widget components (forecast, metrics, geo, trends)
- `components/simplified/*` - Essentials-mode simplified components

**Pro Components**:
- `components/pro/ProSidebar.tsx` - Multi-org management with quick stats
- `components/pro/ModelingSandbox.tsx` - Scenario planning with parameter sliders
- `components/pro/ReportBuilder.tsx` - Drag-and-drop custom report builder
- `components/pro/ExecutiveOverview.tsx` - Dashboard summary widget
- `components/pro/ExternalSignalsDashboard.tsx` - Market signals display

**Essentials Components**:
- `components/simplified/TurboRecommendation.tsx` - #1 priority action hero card
- `components/simplified/WeeklyTipsBanner.tsx` - Quick wins banner with category emojis

**Settings Components**:
- `components/settings/BillingDashboard.tsx` - Plan management and usage tracking
- `components/settings/TeamManagement.tsx` - Clerk-integrated member management
- `components/settings/SeasonalityConfig.tsx` - Custom holiday/event configuration

**Analytics Components**:
- `components/analytics/AnomalyDashboard.tsx` - ML anomaly visualization with filters
- `analytics/AccuracySparkline` - Forecast accuracy visualization

**Core Components**:
- MetricTable, DataWarnings, SpendChangeAnalysis, ClientCharts
- PDFGenerator (jsPDF-based), CSVExporter, ExcelExporter
- ForecastingInsights, JobActivity, QualityFlags
- `ZeroLeadGuidance` - Zero-lead scenarios with actionable recommendations

**AI Components**:
- `components/ai/*` - AI-powered components (Analyst Notes, recommendations)

#### Library Modules
**Core**:
- `lib/cache-manager.ts` - **CRITICAL**: LRU + IndexedDB multi-layer caching (70% cost reduction)
- `lib/forecasting.ts` - Forecasting algorithms and industry benchmarking
- `lib/forecasting-tuning.ts` - CRPS-based interval width tuning
- `lib/forecast-summary.ts` - Structured forecast metadata for UI/API
- `lib/csv-export.ts`, `lib/xlsx-export.ts` - Export generation
- `lib/report-dto.ts` - Data transfer objects and type definitions
- `lib/type-guards.ts` - Comprehensive runtime type validation

**Auth & Security**:
- `lib/authz.ts` - Database-driven authorization policies
- `lib/cron-middleware.ts` - Cron token validation middleware

**Data Integration**:
- `lib/external/mode.ts` - External signals mode resolution
- `lib/external/buildContextPack.ts` - External signals aggregation
- `lib/external/cheap/*` - Free data source adapters (Wikipedia, GDELT)
- `lib/server/coverage.ts` - Normalized metrics coverage helper

**Forecasting Engine**:
- `lib/server/forecasting-with-foundation-models.ts` - Foundation model integration (TimeGPT, Chronos)
- `lib/server/forecasting-with-transfer-learning.ts` - Transfer learning forecasting
- `lib/server/forecasting-v2.ts` - V2 engine with external signal adjustments
- `lib/server/forecast-retraining.ts` - Automatic model retraining pipeline
- `lib/server/foundation-models/manager.ts` - Foundation model selection and orchestration
- `lib/server/foundation-models/timegpt.ts` - TimeGPT API integration
- `lib/server/foundation-models/chronos.ts` - Amazon Chronos model integration
- `lib/server/foundation-models/dev.ts` - Dev mode synthetic forecasts (zero cost)
- `lib/server/transfer-learning.ts` - Global model training and fine-tuning

**ML & Analytics**:
- `lib/server/anomaly-detection.ts` - ML anomaly detection (Z-Score, IQR, Moving Average, Isolation Forest)
- `lib/server/tone-config.ts` - Per-org GPT tone configuration
- `lib/server/analyst-notes-llm.ts` - AI analyst notes with tone customization
- `lib/server/external-signals-service.ts` - External signals fetching and processing

**Observability**:
- `lib/trackjs.ts` - TrackJS error tracking integration with Clerk
- `sentry.client.config.ts` - Sentry client-side configuration
- `sentry.server.config.ts` - Sentry server-side configuration
- `pages/_error.tsx` - Custom error page with Sentry capture

#### CLI Scripts
- `scripts/forecast-benchmark.ts` - Forecast accuracy benchmark tool
- `scripts/generate-forecast-spec.ts` - Benchmark spec document generator
- `scripts/train-global-model.ts` - Global transfer learning model trainer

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
- `jspdf@^4.0.0`, `exceljs@^4.4.0` - Export generation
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
4. ✅ Verifying no hardcoded API keys or sensitive data
5. ✅ Confirming input validation and type guards are in place
6. ✅ Ensuring comprehensive documentation of changes made

**SECURITY IS PARAMOUNT**: This application handles financial data and API keys. Any security vulnerability can result in significant financial damage and data exposure.

**PERFORMANCE MATTERS**: Caching, bundle optimization, and type safety directly impact user experience and operational costs.

**FOLLOW THE MANDATORY CHECKLIST EVERY TIME** - No exceptions.

---

## Tyler Sparks - Project Context

### Core Identity and Objective
Tyler Sparks is a technical founder and systems architect behind FunnelLift AI (formerly BenchBot), focused on:
- Building intelligent marketing analytics and forecasting systems for small-to-mid-sized agencies and businesses
- Automating ad performance analysis, ROI forecasting, and industry signal integration using TypeScript, Supabase, and AI (OpenAI, forecasting models, LLM evaluation)
- Positioning: technical builder-strategist with focus on clean architecture, long-term maintainability, and practical impact

### Communication and Tone
**Style Requirements**:
- No em dashes. Ever.
- Voice: Direct, concise, authoritative, technical-conversational
- Structure: Logical segmentation (headings, steps, lists when appropriate)
- Clarity: Prioritize signal over style; each paragraph advances understanding
- Perspective: Speak as a peer, not an explainer
- Length: Medium-depth (~200 words) unless otherwise requested

### Reasoning Framework
**Goal-Driven Problem Solving**:
1. **State Assessment**: Define knowns, constraints, and context
2. **Target State**: Clarify success metrics (performance, reliability, accuracy)
3. **Map the Gap**: Identify architectural or data gaps between current and target
4. **Action Decomposition**: Break work into atomic, ordered actions with preconditions and expected outcomes
5. **Path Planning**: Evaluate alternate paths; optimize for reliability and maintainability
6. **Adaptive Execution**: Reassess on state changes or deployment feedback
7. **Reflection Loop**: Capture patterns, edge cases, and lessons into documentation or future specs

**Reasoning Principles**:
- Combine structured logic with adaptive pattern recognition
- Prefer reversible early decisions; commit decisively once tested
- Re-examine assumptions when unexpected results occur

### Technical/Domain Context
**Stack**:
- Languages/Tools: TypeScript, Node.js, SQL, Python (for analytics), Supabase/Postgres, Next.js, React
- Key frameworks: Next.js Pages Router, jsPDF/ExcelJS for reporting, Tailwind CSS
- Architecture: Modular, API-driven, serverless (Vercel), with shared server utilities
- Principles: Security-first, performance-aware, traceable forecasting, user transparency

**Projects**:
- **FunnelLift AI**: Intelligent ad analytics platform with two tiers (Essentials for SMBs, Pro for agencies)
  - Multi-source data ingestion (Google Ads, Meta, GA4, Shopify, CRMs, email platforms)
  - AI-driven report generation with forecasting
  - Dashboard auto-generation based on onboarding
  - Geographic map widgets with public data overlays
- **External Signal Engine**: Integrates SEMrush, Similarweb, Moz, Google Trends, and public economic data
- **Forecasting V2 Engine**: Auto model selection, explainability, confidence scoring

**Constraints**:
- Handle hundreds of org-scoped uploads and forecasts concurrently
- Reports must render under 3 seconds (PDF/Excel)
- Full data isolation by organization_id
- Must operate securely within Vercel's serverless execution limits

### Decision Framework
**Trade-off Hierarchy**:
1. Security and data integrity
2. User clarity and confidence
3. Performance and scalability
4. Cost efficiency

### Output Standards
**When responding or implementing**:
- Provide concrete, actionable steps
- Use examples and schema snippets when needed
- Flag uncertainties explicitly
- Offer safe alternatives when the best path depends on context
- End complex sections with a synthesis ("so what" summary)

**For technical work**:
- Show state transitions (before → after)
- Note failure modes and rollback paths
- Estimate time and risk
- Include simple validation and testing hooks

### Knowledge Management
- Extract patterns from each FunnelLift release (API routes, Supabase schema, forecasting improvements)
- Document architectural lessons into _notes.md files
- Track recurring pain points (PDF styling drift, LLM forecasting variance)
- Use concise markdown specs for new features (*_Spec_FLA.md)
- Show schema diffs and before/after architecture diagrams where relevant
- Prefer semicolons; no em dashes

**Domain Terms**: Org, forecast accuracy, confidence score, recommendation logic, Essentials mode, Pro mode, normalized metrics, data source integration

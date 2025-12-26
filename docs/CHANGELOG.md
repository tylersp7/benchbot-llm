# Changelog

All notable changes to FunnelLift AI are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [3.2.0] - 2025-12-26

### Added

#### Enhancement #4: Geo + External Signal Integration
- New `pages/api/dashboard/geo-insights.ts` - REST API endpoint for geo-enriched metrics
- New `components/simplified/GeoInsightsCard.tsx` - Geographic insights widget
- Leverages existing `lib/server/geo-signal-enrichment.ts` engine
- Combines regional performance with BLS unemployment, Census retail, FRED consumer confidence
- Insight types: opportunity, risk, divergence (performance vs economy mismatch)
- Example insight: "Texas conversions down 15%, but unemployment down 2.3% - likely targeting issue, not market weakness"

#### Enhancement #5: Predictive Recommendations
- New `pages/api/dashboard/predictive-insights.ts` - REST API endpoint for forward-looking insights
- New `components/simplified/PredictiveInsightsCard.tsx` - Predictive recommendations widget
- Leverages existing `lib/server/predictive-recommendations.ts` engine
- Signal sources: Google Trends demand shifts, FRED economic indicators, seasonal patterns
- Prediction horizons: 7-day, 30-day, 90-day with confidence scoring
- Recommendation types: opportunity, risk, preparation with suggested actions
- Example: "Home renovation interest up 23% next month - pre-position ad spend"

#### Widget Gallery Registration
- Added `geo-insights` widget to `DEFAULT_ESSENTIALS_WIDGETS` in WidgetGallery
- Added `predictive-insights` widget to `DEFAULT_ESSENTIALS_WIDGETS` in WidgetGallery
- Widgets now accessible via "Add More Insights" widget gallery

#### Empty State Handling
- Enhanced `GeoInsightsCard` with `_meta` response for external signal availability
- Enhanced `PredictiveInsightsCard` with `_meta` response for signal/forecast status
- Added contextual guidance banners when external signals unavailable
- Graceful degradation with helpful tips for enabling richer insights

#### Test Coverage
- New `__tests__/unit/lib/predictive-recommendations.test.ts` - Predictive engine unit tests

### Changed
- `components/SimplifiedDashboard.tsx` - Integrated GeoInsightsCard and PredictiveInsightsCard widgets
- `components/simplified/WidgetGallery.tsx` - Added two new widget entries
- `pages/api/dashboard/geo-insights.ts` - Added `_meta` field for signal availability
- `pages/api/dashboard/predictive-insights.ts` - Added `_meta` field for data source status

---

## [3.1.0] - 2025-12-25

### Added

#### Enhancement #6: Goal Progress Tracking
- New `lib/server/goal-progress.ts` - Core progress calculation engine
- New `pages/api/dashboard/goal-progress.ts` - REST API endpoint
- New `components/simplified/GoalProgressCard.tsx` - Visual progress widget
- Tracks 9 goal types: leads, sales, revenue, roas, awareness, calls, store_visits, cost_optimization, channel_optimization
- Status system: achieved, on_track, at_risk, off_track, no_target
- Automatic milestone tracking at 25%, 50%, 75%, 100%
- Period-over-period comparison (7-day rolling windows)

#### Enhancement #7: Smart Alert System
- New `lib/server/smart-alerts.ts` - Alert generation from multiple sources
- New `pages/api/dashboard/smart-alerts.ts` - REST API endpoint
- New `components/simplified/SmartAlertsCard.tsx` - Dismissible alert cards
- Alert categories: forecast, goal_progress, external_signal, opportunity, anomaly
- Severity levels: critical, warning, positive, info
- Configurable thresholds for forecast confidence and change percentages
- Integration with goal progress and external signals

#### Enhancement #8: Cohort Benchmarking
- New `lib/server/cohort-benchmarking.ts` - Industry percentile engine
- New `pages/api/dashboard/cohort-benchmarks.ts` - REST API endpoint
- New `components/simplified/CohortBenchmarkCard.tsx` - Benchmark visualization
- 11 industry categories with distinct percentile data (p25, median, p75, p90)
- 6 benchmarked metrics: CTR, CVR, CPC, CPA, ROAS, CPM
- Direction-aware calculations (higher vs lower is better)
- Industry string mapping for flexible input matching
- Strength/opportunity identification per metric

#### Test Coverage
- New `__tests__/unit/lib/goal-progress.test.ts` - Goal progress unit tests
- New `__tests__/unit/lib/smart-alerts.test.ts` - Smart alerts unit tests
- New `__tests__/unit/lib/cohort-benchmarking.test.ts` - Cohort benchmarking unit tests

### Changed
- `components/SimplifiedDashboard.tsx` - Integrated all three new widgets
- `docs/CLAUDE.md` - Added comprehensive documentation for enhancements
- `docs/ARCHITECTURE.md` - Added architecture diagrams for new systems

## [3.0.0] - 2025-12-25

### Added

#### Multi-LLM Orchestration System
- New `lib/llm/orchestrator.ts` - Central coordinator with call counting and caching
- New `lib/llm/client.ts` - OpenAI wrapper with retry and timeout handling
- New `lib/llm/cache.ts` - Content-based hashing for response deduplication
- New `lib/llm/contracts.ts` - Zod schemas for type-safe validation
- New `lib/llm/prompts/index.ts` - Tier-aware prompt templates
- LLM API endpoints: onboarding-strategy, data-priority, forecast-narrative, dashboard-layout
- Maximum 2 LLM calls per user action (cost control)
- Graceful fallback to deterministic templates

#### Goal-Based Widget Mapping
- New `lib/server/goal-widget-mapping.ts` - Goal to widget mapping logic
- Widget selection based on user goals from onboarding
- Priority ordering: goals > industry presets > data sources > defaults
- Support for multi-goal widget merging

#### Forecast-Aware Recommendations
- New `lib/server/forecast-aware-recommendations.ts` - Trend-based actions
- Action types: scale, maintain, optimize, test, monitor, reduce
- Confidence gating for recommendation quality
- Platform comparison for budget allocation

#### Geo Signal Enrichment
- New `lib/server/geo-signal-enrichment.ts` - Economic context for regions
- Integration with BLS, Census, and FRED data
- Macro correlation analysis

### Changed
- `components/simplified/EssentialsOnboarding.tsx` - Integrated LLM strategy calls
- `components/simplified/PlatformRecommendationCard.tsx` - Added forecast trend indicators
- `lib/external/types.ts` - Extended signal metrics for economic indicators
- `lib/schemas/dashboard-config.ts` - Added primaryGoal field
- `lib/server/dashboard-generator.ts` - Integrated goal-based widget selection
- `lib/server/geo-recommendations.ts` - Added external signal enrichment

## [2.0.0] - 2025-12-24

### Added

#### External Signals Integration
- BLS (Bureau of Labor Statistics) adapter for unemployment data
- Census Bureau adapter for retail sales index
- Live Google Trends adapter (replacing mock data)
- FRED economic indicators integration

#### Per-Platform Forecasting
- Platform-specific forecast generation
- Accuracy tracking per platform
- Forecast confidence scoring

### Changed
- Enhanced forecasting engine with external signal adjustments (capped at +/-15%)
- Improved external pipeline with multi-source aggregation

## [1.0.0] - 2025-12-23

### Added
- Initial FunnelLift AI platform release
- Essentials and Pro tier support
- Multi-source data integration (Google Ads, Meta, GA4, Shopify, CRMs)
- AI-powered forecasting with V2 engine
- Dashboard auto-generation from onboarding
- Geographic map widgets with drill-down
- PDF, Excel, and CSV exports
- Anomaly detection with 4 ML algorithms
- Recommendations engine with explainability

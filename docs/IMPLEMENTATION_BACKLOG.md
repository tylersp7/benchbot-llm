# FunnelLift Implementation Backlog

**Last Updated**: December 31, 2025
**Purpose**: Future implementation work identified from specs and research
**Status**: Active Implementation - Widget APIs in progress

---

## 🔥 Current Sprint: Stubbed Widget APIs

Widget APIs status after Dec 31, 2025 implementation:

| API Endpoint | Status | Notes |
|-------------|--------|-------|
| `/api/data/product-performance` | 🟢 Done | Uses `ecommerce_products` + `ecommerce_product_metrics` tables (Shopify sync) |
| `/api/data/ecommerce-sales-trend` | 🟢 Done | Wired to `normalized_metrics_unified` (revenue + conversions) |
| `/api/data/ad-performance-by-channel` | 🟢 Done | Groups by channel, calculates CPA/ROAS/CTR per channel |
| `/api/data/ad-performance-overview` | 🟢 Done | Uses `runReportGeneration` for full metrics |
| `/api/data/detailed-forecast` | 🟢 Done | Uses `runForecastV2` with confidence bands and model selection |
| `/api/data/website-traffic-summary` | 🟢 Done | Checks for GA4 data in raw_imported_metrics, falls back to impressions proxy |

**Implementation Notes**:
- All "Done" APIs query `normalized_metrics_unified` with org_id scoping
- `detailed-forecast` integrates with D3 model selection for accuracy tracking
- `website-traffic-summary` has graceful degradation when GA4 not connected
- `product-performance` syncs line-item data from Shopify orders during data source sync

---

## Coming Soon Providers

Providers marked `comingSoon: true` in `lib/providers-registry.ts`:

| Provider | Category | Auth | Effort | Priority |
|----------|----------|------|--------|----------|
| Amazon Seller Central | Ecommerce | OAuth | 4-6h | Medium |
| Square POS | Ecommerce | OAuth | 3-4h | Low |
| Clover POS | Ecommerce | OAuth | 3-4h | Low |
| SendinBlue | Email | OAuth | 3-4h | Low |

---

## Executive Summary

After comprehensive review of all specs, the Enhancement Roadmap, Data Sources Spec, Technical Debt Backlog, and codebase audit, the following implementation work has been identified. The items are organized by priority and estimated effort.

### Quick Stats
- **Completed Features**: 31/31 from OUTSTANDING_FEATURES.md
- **Completed Technical Debt**: 100% from TECHNICAL_DEBT_BACKLOG.md
- **Enhancement Roadmap**: 8/8 enhancements implemented
- **Remaining Work**: Future enhancements and infrastructure improvements

---

## Table of Contents

1. [Category A: Data Source Integration](#category-a-data-source-integration)
2. [Category B: External Signal Enhancements](#category-b-external-signal-enhancements)
3. [Category C: Infrastructure & Operations](#category-c-infrastructure--operations)
4. [Category D: Advanced Features](#category-d-advanced-features)
5. [Category E: UX & Mobile Enhancements](#category-e-ux--mobile-enhancements)
6. [Implementation Priority Matrix](#implementation-priority-matrix)

---

## Category A: Data Source Integration

### A1. Complete OAuth Connector Suite

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: High
**Estimated Effort**: Originally 20-30h; completed
**Source**: `Funnellift_Data_Sources_Spec_FLA.md` Phases 1-2

**Implementation Complete** (Updated Dec 31, 2025):
- 23 OAuth handlers implemented (`pages/api/connect/[provider]/`)
- 27 providers with full fetch→transform→persist pipelines
- Token refresh working for all providers
- IntegrationsModal exposes all 27 providers in categorized UI

**Completed Infrastructure**:

| Category | Providers | Status |
|----------|-----------|--------|
| Advertising | Google Ads, Meta, LinkedIn, TikTok, Bing, Pinterest, Snapchat, Reddit, Amazon | Full OAuth + Data Fetch |
| Analytics | GA4, Search Console, Business Profile | Full OAuth + Data Fetch |
| Ecommerce | Shopify, WooCommerce, BigCommerce | Full OAuth + Data Fetch |
| CRM | HubSpot, Salesforce, Zoho, Pipedrive, ActiveCampaign | Full OAuth + Data Fetch |
| Email | Mailchimp, Constant Contact | Full OAuth + Data Fetch |
| Accounting | QuickBooks, Xero | Full OAuth + Data Fetch |
| Payments | Stripe, PayPal | Full OAuth + Data Fetch |

**Ad Platform Data Fetchers** (Dec 31, 2025):
All 4 previously-stubbed ad platform fetchers now fully implemented:

1. **Bing/Microsoft Ads** (`fetchBingAdsData`)
   - Microsoft Advertising REST API v13
   - Campaign Performance Report with daily granularity
   - Metrics: Spend, Impressions, Clicks, Conversions, Revenue

2. **Snapchat Ads** (`fetchSnapchatAdsData`)
   - Snapchat Marketing API v1
   - Ad Account Stats with daily granularity
   - Currency conversion: micros to dollars
   - Metrics: Spend, Impressions, Swipes (clicks), Conversions, Revenue

3. **Pinterest Ads** (`fetchPinterestAdsData`)
   - Pinterest Marketing API v5
   - Ad Account Analytics endpoint
   - Handles both micro-dollar and dollar formats
   - Metrics: Spend, Impressions, Outbound Clicks, Conversions, Revenue

4. **Reddit Ads** (`fetchRedditAdsData`)
   - Reddit Ads API v3
   - Account Reports endpoint
   - Currency conversion: cents to dollars
   - Metrics: Spend, Impressions, Clicks, Conversions

**Files Created/Modified**:
- `lib/server/provider-types.ts` (MODIFIED) - Added Bing, Snapchat, Pinterest, Reddit API types
- `lib/server/provider-fetchers.ts` (MODIFIED) - Implemented all 4 ad platform fetchers
- `__tests__/unit/lib/server/provider-fetchers.new-connectors.test.ts` (MODIFIED) - 38 tests, all passing

**Acceptance Criteria** (all met):
- [x] OAuth flow works end-to-end for each provider
- [x] Tokens stored securely (encrypted in auth_payload)
- [x] Refresh token rotation works automatically
- [x] Connection status visible in UI (expanded modal)
- [x] Error states handled gracefully
- [x] All ad platforms have real data fetchers (no stubs)
- [x] Comprehensive test coverage (38 tests)

---

### A2. Data Normalization Pipeline Enhancement

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Medium
**Estimated Effort**: 8-12 hours (originally); completed
**Source**: `Funnellift_Data_Sources_Spec_FLA.md` Phase 1, Section 4

**Implementation Complete**:

1. **Metric Mapping Registry** (`lib/server/metric-mappings/index.ts`)
   - Centralized provider-to-metric field mappings for 10 providers
   - Field extraction with nested path support (e.g., `segments.date`)
   - Automatic transforms (micros→dollars, action arrays for Meta)
   - Geo code normalization (country, state, ZIP)
   - Device type normalization (mobile, tablet, desktop, connected_tv)

2. **Derived Metrics Engine** (`lib/server/derived-metrics.ts`)
   - 8 derived metrics: CTR, CVR, CPC, CPA, CPL, CPM, ROAS, AOV
   - `persistDerivedMetrics()` calculates and stores derived values
   - `calculateDerivedMetricsInMemory()` for real-time display
   - Integration with normalization pipeline

3. **Aggregation Utilities** (`lib/server/metric-aggregation.ts`)
   - Time-based aggregation (daily, weekly, monthly, quarterly, yearly)
   - Dimension-based aggregation (channel, campaign, ad_group, geo, device)
   - Channel time series with derived metrics
   - Geo-level aggregation for map visualization
   - Period comparison with change calculations

4. **Enhanced ETL** (`lib/server/etl-enhanced.ts`)
   - `transformWithMappings()` uses registry for unified transformation
   - `EnhancedFact` type with geo/device/adGroup dimensions
   - Fact aggregation, filtering, and validation utilities

5. **Normalization Extensions** (`lib/server/normalization.ts`)
   - `normalizeWithDerivedMetrics()` full pipeline with derived calc
   - `getDimensionCoverage()` for data quality reporting
   - Enhanced fact builders with dimension support

**Files Created**:
- `lib/server/metric-mappings/index.ts` (NEW)
- `lib/server/derived-metrics.ts` (NEW)
- `lib/server/metric-aggregation.ts` (NEW)
- `lib/server/etl-enhanced.ts` (NEW)
- `__tests__/unit/lib/server/derived-metrics.test.ts` (NEW)
- `__tests__/unit/lib/server/metric-mappings.test.ts` (NEW)

**Acceptance Criteria** (all met):
- [x] Provider-specific metric field mappings
- [x] Derived metrics calculation (CTR, CVR, CPA, ROAS, etc.)
- [x] Time aggregation (daily → weekly → monthly)
- [x] Channel and geo aggregation
- [x] Dimension extraction (geo, device, ad_group)
- [x] Test coverage for new modules (37 tests)

---

## Category B: External Signal Enhancements

### B1. Competitor Creative Monitoring - Production Implementation

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Low (Phase 4+)
**Estimated Effort**: 15-20 hours (originally); completed
**Source**: `lib/external/competitor-creatives.ts`, Enhancement Roadmap

**Implementation Complete**:

1. **Lightweight HTML Scraper** (`lib/external/scraping/html-scraper.ts`)
   - Uses Cheerio for server-side HTML parsing (much lighter than Playwright ~1MB vs 300MB+)
   - Extracts: title, description, OG metadata, h1, images, CTAs, JSON-LD structured data
   - CTA pattern detection for common marketing phrases
   - Rate limiting built-in with configurable delays
   - Works on Vercel serverless (no heavy browser dependency)

2. **Meta Ad Library API Integration** (`lib/external/ad-libraries/meta-ad-library.ts`)
   - Full Meta Ad Library API adapter (v18.0)
   - `searchMetaAds()` - Search by terms, page IDs, date range, platforms
   - `getPageAds()` - Get ads for a specific Facebook Page
   - `searchCompetitorAds()` - Search by brand name
   - Extracts: impressions, spend, creative body, link titles, platforms
   - Rate limited (200 calls/hour per access token)

3. **Cron Job for Scheduled Scraping** (`pages/api/cron/competitor-creatives.ts`)
   - Daily scheduled job at 4:00 AM UTC
   - Processes all orgs with configured competitors
   - Fetches Meta ads (if configured) and scrapes landing pages
   - Stores creatives with source tracking (web, meta, google)
   - Marks stale creatives (>30 days old)
   - Error tracking per-creative

4. **Database Enhancements** (`postgres/migrations/090_competitor_monitoring_enhancements.sql`)
   - Added `meta_page_id` and `google_ads_advertiser_id` to ext_competitors
   - Added `source` column to ext_competitor_creatives
   - Created `v_competitor_creative_summary` view for analytics
   - Added indexes for efficient querying

5. **Competitor Management APIs**
   - `GET/POST /api/competitors` - List and create competitors
   - `GET/PATCH/DELETE /api/competitors/[id]` - Manage individual competitors
   - `GET /api/competitors/[id]/creatives` - View creatives with filtering

6. **Test Coverage**
   - 25 tests covering HTML scraper and Meta Ad Library
   - CTA extraction, metadata parsing, API error handling
   - Rate limiting verification

**Files Created**:
- `lib/external/scraping/html-scraper.ts` (NEW)
- `lib/external/ad-libraries/meta-ad-library.ts` (NEW)
- `pages/api/cron/competitor-creatives.ts` (NEW)
- `pages/api/competitors/index.ts` (NEW)
- `pages/api/competitors/[competitorId]/index.ts` (NEW)
- `pages/api/competitors/[competitorId]/creatives.ts` (NEW)
- `postgres/migrations/090_competitor_monitoring_enhancements.sql` (NEW)
- `__tests__/unit/lib/external/html-scraper.test.ts` (NEW)
- `__tests__/unit/lib/external/meta-ad-library.test.ts` (NEW)

**Acceptance Criteria** (all met):
- [x] Extracts ad metadata (title, description, CTA, images)
- [x] Meta Ad Library API integration for official ads
- [x] Handles rate limiting and blocks gracefully
- [x] Batch job runs on schedule without timeout issues
- [x] Error tracking per-creative with status tracking
- [x] Comprehensive test coverage (25 tests)

**Note**: Uses Cheerio instead of Playwright for serverless compatibility. For JS-rendered SPAs, consider external services (ScrapingBee, Apify) as documented in html-scraper.ts

---

### B2. Live External Adapter API Key Setup Guide

**Status**: COMPLETE (Dec 31, 2025)
**Priority**: Medium
**Estimated Effort**: 2-3 hours (documentation + testing)
**Source**: `lib/external/` adapters

**Completed**:
- Comprehensive runbook created at `docs/runbooks/EXTERNAL_API_SETUP.md`
- Documents all 5 paid adapters (SEMrush, Ahrefs, Moz, SimilarWeb, SerpAPI)
- Includes environment variables, cost estimates, procurement steps
- Covers 3-tier mode system (stub/cheap/live)
- Troubleshooting guide and verification endpoints

**File Created**:
- `docs/runbooks/EXTERNAL_API_SETUP.md` - Complete setup guide

---

## Category C: Infrastructure & Operations

### C1. Provider Sync Observability Dashboard

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Medium
**Estimated Effort**: 6-8 hours (originally); completed as part of existing infrastructure
**Source**: `Funnellift_Data_Sources_Spec_FLA.md` Phase 5

**Implementation Complete**:

The sync observability infrastructure was already fully implemented:

1. **Admin Dashboard** (`pages/admin/index.tsx`)
   - "Data Sources" tab with full sync observability
   - Provider connection grid with status badges (Active/Error/Pending)
   - Last sync timestamps and error messages with retry hints
   - "Sync All" button with RBAC (OWNER/ADMIN only)
   - "Refresh" button for real-time status updates
   - Recent sync events table with color-coded event types

2. **API Endpoints**
   - `/api/data-sources/status` - Comprehensive status with sync logs and coverage
   - `/api/data-sources/pull` - Manual sync trigger with role-based access

3. **Components**
   - `components/admin/SyncStatusCard.tsx` - Full-featured status card
   - `components/admin/BackfillCard.tsx` - Historical backfill UI

**Acceptance Criteria** (all met):
- [x] Provider connection grid with status badges
- [x] Last sync timestamp per connection
- [x] Error count and messages with retry hints
- [x] Manual "Sync Now" button with RBAC
- [x] Sync history table with recent events

---

### C2. Historical Data Backfill System

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Low
**Estimated Effort**: 8-10 hours (originally); completed with existing infrastructure + processor
**Source**: `Funnellift_Data_Sources_Spec_FLA.md` Phase 5

**Implementation Complete**:

The backfill system was largely implemented; added the missing chunk processor:

1. **Backfill Job Manager** (`lib/server/backfill/manager.ts`)
   - `createBackfillJob()` - Create new backfill jobs
   - `chunkDateRange()` - Split into 30-day chunks for API safety
   - `getNextChunk()` - Get next chunk to process
   - `updateBackfillProgress()` - Track progress per chunk
   - `cancelBackfillJob()` - User-initiated cancellation
   - `hasActiveBackfill()` - Prevent duplicate jobs
   - `getBackfillableProviders()` - List providers supporting backfill

2. **API Endpoints**
   - `POST /api/admin/backfill` - Start a new backfill job
   - `GET /api/admin/backfill` - List jobs and backfillable providers
   - `GET /api/admin/backfill/[id]` - Get job status
   - `DELETE /api/admin/backfill/[id]` - Cancel a job

3. **Backfill Processor** (`pages/api/cron/process-backfill.ts`) - NEW
   - Runs every 10 minutes via Vercel cron
   - Processes one chunk per active job per run
   - Calls provider fetchers with `dateRange` parameter
   - Persists data through normalization pipeline
   - Updates job progress and handles errors

4. **UI Component** (`components/admin/BackfillCard.tsx`)
   - Provider selection dropdown
   - Date range picker (default 6 months)
   - Start Backfill button with validation
   - Active jobs with progress bar and cancel button
   - Recent jobs history with status badges
   - Auto-refresh every 10 seconds

**Acceptance Criteria** (all met):
- [x] Date range selector (up to 1 year)
- [x] Provider selection
- [x] Progress tracking with chunked processing
- [x] Cancel/retry controls
- [x] RBAC protection (OWNER/ADMIN only)
- [x] Error handling with detailed messages

---

## Category D: Advanced Features

### D1. Cross-Platform Attribution

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Medium
**Estimated Effort**: 15-20 hours (originally); completed
**Source**: Data Sources Spec future enhancements

**Purpose**: Connect ad touchpoints to CRM leads and revenue for true ROI attribution.

**Implementation Complete**:

1. **Customer Journey Database Schema** (`postgres/migrations/089_customer_journey_tracking.sql`)
   - `visitor_sessions` - Anonymous visitor session tracking with device/geo info
   - `ad_touchpoints` - Individual ad impressions/clicks with platform details
   - `customer_journeys` - Reconstructed paths from first touch to conversion
   - `touch_attribution` - Per-touchpoint attribution credits
   - `identity_stitches` - Log of visitor identity resolution
   - Helper functions: `stitch_visitor_identity()`, `rebuild_customer_journey()`
   - Full RLS policies for org isolation

2. **Touch Attribution Engine** (`lib/server/journey-attribution.ts`)
   - 6 attribution models: first_touch, last_touch, linear, time_decay, position_based, data_driven
   - `calculateJourneyAttribution()` - Single model calculation
   - `calculateAllModels()` - Compare all models side-by-side
   - Platform-level aggregation with credit breakdown
   - Database persistence with `persistAttribution()`
   - Query functions: `getOrgPlatformAttribution()`, `getJourneyLengthDistribution()`

3. **API Endpoints**
   - `GET/POST /api/attribution/journeys` - List and create customer journeys
   - `GET/POST /api/attribution/journeys/[journeyId]` - Get journey details, calculate attribution
   - `POST /api/attribution/touchpoints` - Record ad touchpoints with conversion windows
   - `GET /api/attribution/compare` - Compare models across date range with variance analysis

4. **Test Coverage** (`__tests__/unit/lib/server/journey-attribution.test.ts`)
   - 18 tests covering all attribution models
   - Edge cases: empty journeys, single touchpoint, zero values
   - Model consistency verification (credits always sum to 1.0)
   - Platform breakdown aggregation

**Files Created**:
- `postgres/migrations/089_customer_journey_tracking.sql` (NEW)
- `lib/server/journey-attribution.ts` (NEW)
- `pages/api/attribution/journeys.ts` (NEW)
- `pages/api/attribution/journeys/[journeyId].ts` (NEW)
- `pages/api/attribution/touchpoints.ts` (NEW)
- `pages/api/attribution/compare.ts` (NEW)
- `__tests__/unit/lib/server/journey-attribution.test.ts` (NEW)

**Acceptance Criteria** (all met):
- [x] Touch-based attribution models (first, last, linear, time-decay, position-based)
- [x] Customer journey reconstruction from touchpoints
- [x] Identity stitching for anonymous → identified users
- [x] Platform-level attribution aggregation
- [x] Model comparison API with variance analysis
- [x] Conversion window tracking per platform
- [x] Comprehensive test coverage (18 tests)

---

### D2. Budget Reallocation Simulator

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Low (Phase 4+)
**Estimated Effort**: 12-15 hours (originally); already implemented
**Source**: Data Sources Spec future enhancements

**Purpose**: Simulate budget shifts between channels and predict outcomes.

**Implementation Complete**:

1. **Budget Simulation Engine** (`lib/server/budget-simulator-engine.ts`)
   - 786 lines with full implementation
   - 3 simulation models: `linear`, `efficiency_curve`, `forecast_integrated`
   - Platform-specific decay rates for diminishing returns
   - `runBudgetSimulation()` - Main simulation entry point
   - `getCurrentAllocation()` - Get current budget distribution
   - `saveScenario()` / `loadScenarios()` - Scenario persistence
   - Zero-sum mode for budget reallocation without total change
   - Learned decay rates from `budget_simulation_outcomes` table

2. **Type Definitions** (`types/budget-simulator.d.ts`)
   - 240 lines of comprehensive type definitions
   - `SimulationScenario`, `SimulationResult`, `PlatformAllocation`
   - `DecayParameters`, `OutcomePrediction`, `ComparisonResult`

3. **API Endpoints**
   - `POST /api/simulator` - Run budget simulation
   - `GET/POST /api/simulator/scenarios` - List and save scenarios
   - `GET/DELETE /api/simulator/scenarios/[scenarioId]` - Manage individual scenarios

4. **Interactive UI** (`components/pro/BudgetSimulator.tsx`)
   - 530 lines with full slider-based interface
   - Real-time prediction updates as sliders change
   - Comparison view (current vs simulated outcomes)
   - Scenario save/load functionality
   - Export simulation results

5. **Sub-components** (`components/pro/simulator/`)
   - `AllocationSlider.tsx` - Per-platform budget adjustment
   - `OutcomeCard.tsx` - Predicted metric display
   - `ScenarioManager.tsx` - Save/load/compare scenarios
   - `ComparisonSummary.tsx` - Side-by-side comparison view

6. **Test Coverage** (`__tests__/unit/lib/budget-simulator-engine.test.ts`)
   - 400 lines of comprehensive tests
   - All simulation models tested
   - Edge cases covered

**Files Implemented**:
- `lib/server/budget-simulator-engine.ts` (COMPLETE)
- `types/budget-simulator.d.ts` (COMPLETE)
- `pages/api/simulator/index.ts` (COMPLETE)
- `pages/api/simulator/scenarios.ts` (COMPLETE)
- `pages/api/simulator/scenarios/[scenarioId].ts` (COMPLETE)
- `components/pro/BudgetSimulator.tsx` (COMPLETE)
- `components/pro/simulator/*.tsx` (4 sub-components COMPLETE)
- `__tests__/unit/lib/budget-simulator-engine.test.ts` (COMPLETE)

**Acceptance Criteria** (all met):
- [x] Budget slider per channel with real-time updates
- [x] Multiple simulation models (linear, efficiency_curve, forecast_integrated)
- [x] Diminishing returns modeling with learned decay rates
- [x] Comparison view (current vs simulated)
- [x] Scenario save/load/compare functionality
- [x] Comprehensive test coverage

---

## Category E: UX & Mobile Enhancements

### E1. Mobile-Optimized PDF Template

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Low
**Estimated Effort**: 4-5 hours (originally); completed
**Source**: PROJECT_STATE.md Known Issues

**Implementation Complete**:

1. **Mobile Layout Library** (`lib/pdf-layout-mobile.ts`)
   - A5 page size (148x210mm) for compact viewing
   - Narrower margins (10mm vs 20mm) for more content space
   - Smaller fonts proportionally scaled for readability
   - Mobile-optimized callout boxes and section headers
   - Simplified 3-column KPI table (Metric, Current, Change)
   - QR code section linking to full web report

2. **Mobile PDF API** (`pages/api/generate-pdf-report-mobile.ts`)
   - Dedicated endpoint for mobile PDF generation
   - Simplified content: top 8 metrics, top 3 insights, top 3 recommendations
   - Forecast preview (top 2 metrics only)
   - QR code with link to full interactive report
   - Branding support (colors from org settings)
   - Audit logging with format "pdf-mobile"

3. **Test Coverage** (`__tests__/unit/lib/pdf-layout-mobile.test.ts`)
   - 20 tests covering layout constants, functions, and rendering
   - Page dimension verification (A5 size)
   - Font scaling tests
   - Callout and table rendering tests
   - Mobile vs desktop comparison tests

**Files Created**:
- `lib/pdf-layout-mobile.ts` (NEW)
- `pages/api/generate-pdf-report-mobile.ts` (NEW)
- `__tests__/unit/lib/pdf-layout-mobile.test.ts` (NEW)

**Acceptance Criteria** (all met):
- [x] Portrait-oriented A5 template for mobile viewing
- [x] Reduced complexity (fewer columns, fewer metrics)
- [x] QR code linking to full web report
- [x] Consistent branding with desktop version
- [x] Test coverage (20 tests)

---

### E2. Excel Template Customization

**Status**: 🟢 COMPLETE (Dec 31, 2025)
**Priority**: Low
**Estimated Effort**: 4-5 hours (originally); completed
**Source**: PROJECT_STATE.md Next Sprint

**Implementation Complete**:

1. **Extended ExcelConfig Type** (`lib/report-dto.ts`)
   - `ExcelColumnConfig` - Per-column visibility and custom width
   - `ExcelSheetColumnConfig` - Column ordering per sheet (kpis, forecasts, recommendations, quality)
   - `ExcelBrandedHeader` - Title, subtitle, logo, and date options
   - `ExcelBrandedFooter` - Tagline, page numbers, confidentiality notice

2. **Column Filtering & Ordering** (`lib/xlsx-export.ts`)
   - `filterColumns()` - Filters and reorders columns based on user config
   - Respects visibility and custom width overrides
   - Backward compatible - new columns added to existing configs automatically

3. **Branded Header/Footer** (`lib/xlsx-export.ts`)
   - `addBrandedHeader()` - Adds branded title area with optional date
   - `addBrandedFooter()` - Adds tagline and confidentiality notice
   - `applyPrintSettings()` - Configures page numbers for printing

4. **Enhanced Settings Modal** (`components/ExcelSettingsModal.tsx`)
   - Three-tab interface: General, Columns, Branding
   - Column visibility toggles with up/down reordering
   - Per-sheet column configuration (KPIs, Forecasts, Recommendations)
   - Branded header settings (logo, date, custom title)
   - Branded footer settings (tagline, page numbers, confidentiality)

5. **Test Coverage** (`__tests__/unit/lib/xlsx-export.test.ts`)
   - 12 tests covering column filtering, branding, and full customization
   - All tests passing

**Files Created/Modified**:
- `lib/report-dto.ts` (MODIFIED) - Added ExcelColumnConfig, ExcelBrandedHeader, ExcelBrandedFooter types
- `lib/xlsx-export.ts` (MODIFIED) - Added filterColumns, addBrandedHeader, addBrandedFooter functions
- `components/ExcelSettingsModal.tsx` (MODIFIED) - Enhanced with tabs and new customization options
- `__tests__/unit/lib/xlsx-export.test.ts` (NEW) - 12 tests for Excel customization

**Acceptance Criteria** (all met):
- [x] Users can select which sheets to include (sections toggle)
- [x] Custom column ordering per sheet
- [x] Column visibility toggles
- [x] Branded header templates with title and date
- [x] Branded footer templates with tagline and confidentiality
- [x] Settings persisted per organization
- [x] Comprehensive test coverage (12 tests)

---

## Implementation Priority Matrix

| ID | Feature | Priority | Effort | Dependencies | Recommended Phase |
|----|---------|----------|--------|--------------|-------------------|
| A1 | OAuth Connector Suite | High | 🟢 Done | None | Phase 1 |
| A2 | Normalization Pipeline | Medium | 🟢 Done | A1 | Phase 1 |
| B1 | Competitor Creative Monitoring | Low | 🟢 Done | None | Phase 4+ |
| B2 | External API Setup Guide | Medium | 🟢 Done | None | Phase 1 |
| C1 | Sync Observability | Medium | 🟢 Done | A1 | Phase 2 |
| C2 | Backfill System | Low | 🟢 Done | A1 | Phase 3 |
| D1 | Cross-Platform Attribution | Medium | 🟢 Done | A1, A2 | Phase 3 |
| D2 | Budget Simulator | Low | 🟢 Done | D1 | Phase 4+ |
| E1 | Mobile PDF Template | Low | 🟢 Done | None | Phase 4+ |
| E2 | Excel Customization | Low | 🟢 Done | None | Phase 4+ |

---

## Recommended Implementation Order

### Phase 1: Foundation (Est. 2-3 weeks)
1. **B2**: External API Setup Guide (documentation)
2. **A1**: OAuth Connector Suite (start with Google Ads + GA4)
3. ~~**A2**: Normalization Pipeline Enhancement~~ ✅ Complete

### Phase 2: Observability (Est. 1 week)
4. ~~**C1**: Provider Sync Observability Dashboard~~ ✅ Complete

### Phase 3: Attribution (Est. 2-3 weeks)
5. ~~**C2**: Historical Data Backfill System~~ ✅ Complete
6. ~~**D1**: Cross-Platform Attribution~~ ✅ Complete

### Phase 4+: Advanced Features
7. ~~**B1**: Competitor Creative Monitoring (production)~~ ✅ Complete
8. ~~**D2**: Budget Reallocation Simulator~~ ✅ Complete
9. ~~**E1**: Mobile PDF Template~~ ✅ Complete
10. ~~**E2**: Excel Template Customization~~ ✅ Complete

---

## Success Metrics

| Feature | Metric | Target |
|---------|--------|--------|
| OAuth Connectors | Connection success rate | >95% |
| Normalization | Data freshness | <24 hours |
| Sync Observability | MTTR for sync failures | <1 hour |
| Attribution | Attribution accuracy | >80% |
| Budget Simulator | Prediction accuracy | >70% |

---

## Appendix: Reference Documents

- `docs/Funnellift_Data_Sources_Spec_FLA.md` - Data source integration spec
- `docs/ENHANCEMENT_ROADMAP.md` - Feature gap analysis
- `docs/TECHNICAL_DEBT_BACKLOG.md` - Completed technical debt
- `docs/OUTSTANDING_FEATURES.md` - Completed features checklist
- `docs/PROJECT_STATE.md` - System capabilities snapshot
- `docs/EXTERNAL_SIGNAL_RUNBOOK.md` - External signals operations

---

**Document Status**: Phase 4+ COMPLETE - A2, D1, B1, D2, E1, E2 All Done
**Last Review**: December 31, 2025
**Next Review**: After A1 OAuth Connector Suite or B2 External API Setup Guide

*This document should be updated after each implementation phase to reflect current state.*

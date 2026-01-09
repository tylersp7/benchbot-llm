# Simplified Dashboard Documentation

This document describes the simplified dashboard features implemented per the FunnelLIFT Simplified Onboarding and Dashboard Spec.

## Overview

The simplified dashboard provides a streamlined view of advertising performance with:

- Easy-to-understand metrics and forecasts
- AI-powered recommendations with explainability
- Context signals for market awareness
- Geographic performance visualization
- In-app feedback collection

## Components

### 1. Context Chips (`components/simplified/ContextChips.tsx`)

Displays external market signals as visual chips to provide context for performance data.

**Signal Types:**

- `seasonality`: Calendar-based factors (holidays, weekends, seasonal patterns)
- `economic`: FRED economic indicators (CPI, consumer sentiment, unemployment)
- `trend`: Google Trends data showing search interest changes
- `event`: One-time events (conferences, industry events)

**Impact Levels:**

- `positive`: Green background - favorable conditions
- `negative`: Red background - challenging conditions
- `neutral`: Gray background - stable conditions

**Usage:**

```tsx
import {
  ContextChips,
  ContextSignal,
} from "@/components/simplified/ContextChips";

const signals: ContextSignal[] = [
  { type: "seasonality", label: "Holiday season", impact: "positive" },
  { type: "economic", label: "Inflation at 3.2%", impact: "negative" },
];

<ContextChips signals={signals} maxVisible={4} />;
```

**Helper Function:**

```tsx
import { mapExternalSignalsToChips } from "@/components/simplified/ContextChips";

// Convert API response to chip format
const chips = mapExternalSignalsToChips(apiSignals);
```

### 2. Geographic Performance Map (`components/simplified/GeoPerformanceMap.tsx`)

SVG-based US state map showing regional performance data.

**Features:**

- Color-coded states based on performance metrics
- Hover tooltips with region details
- Clickable regions for detailed view
- Data table showing top regions
- Legend explaining color coding

**Supported Metrics:**

- `leads`: Total lead count
- `spend`: Total ad spend
- `costPerLead`: Cost efficiency (lower is better)
- `roas`: Return on ad spend (higher is better)

**Usage:**

```tsx
import { GeoPerformanceMap } from "@/components/simplified/GeoPerformanceMap";

<GeoPerformanceMap
  data={regionData}
  metric="leads"
  title="Geographic Performance"
  onRegionClick={region => console.log(region)}
/>;
```

### 3. In-App Survey (`components/simplified/InAppSurvey.tsx`)

Configurable survey component for collecting user feedback.

**Survey Types:**

- `nps`: Net Promoter Score (0-10 scale)
- `rating`: 5-star rating
- `yesno`: Yes/No questions
- `feedback`: Free-text feedback

**Features:**

- Configurable trigger conditions (minimum days active)
- Maximum display limits
- LocalStorage-based eligibility tracking
- Automatic analytics tracking
- Thank you message after submission

**Usage:**

```tsx
import { InAppSurvey } from "@/components/simplified/InAppSurvey";

<InAppSurvey
  surveyId="dashboard-nps-v1"
  title="Quick feedback"
  question="How likely are you to recommend FunnelLIFT AI to a colleague?"
  type="nps"
  minDaysActive={3}
  maxDisplays={1}
  onComplete={response => console.log(response)}
/>;
```

### 4. Recommendations (`components/simplified/Recommendations.tsx`)

AI-generated action recommendations with explainability.

**Features:**

- Priority-based ordering
- Category icons (budget, targeting, creative, bidding, timing)
- Impact severity coloring (high/medium/low)
- "Why?" explainability panels
- Confidence scores with supporting metrics
- Action buttons/links

**Analytics Events:**

- `recommendation_viewed`: Fired on component mount
- `recommendation_clicked`: Fired when action is clicked
- `recommendation_explainability_viewed`: Fired when "Why?" is opened

## API Endpoints

### GET `/api/dashboard/geo-performance`

Returns geographic performance data by region.

**Query Parameters:**

- `days` (optional): Number of days to include (default: 30)
- `metric` (optional): Primary metric to optimize for (default: 'leads')

**Response:**

```json
{
  "ok": true,
  "data": [
    {
      "code": "CA",
      "name": "California",
      "leads": 245,
      "spend": 4500,
      "costPerLead": 18.37,
      "conversions": 245,
      "revenue": 12500,
      "roas": 2.78
    }
  ],
  "isSampleData": false
}
```

**Note:** Returns sample data if no geographic column exists in the database.

### GET `/api/dashboard/simplified-data`

Returns complete simplified dashboard data including context signals.

**Response includes:**

- `performanceSummary`: Traffic, cost efficiency, ROI forecast
- `forecastBlock`: 7-day and 30-day projections with confidence
- `recommendations`: AI-generated action items
- `contextSignals`: External market signals for chips display

## Analytics Events

The dashboard tracks the following events for product analytics:

### Landing Page

- `landing_page_viewed`: User views the landing page
- `landing_cta_clicked`: User clicks the main CTA button
- `sample_report_viewed`: User views the sample report

### Dashboard

- `dashboard_viewed`: User views any dashboard
- `simplified_dashboard_viewed`: User views the simplified dashboard
- `forecast_block_viewed`: Forecast component is rendered
- `forecast_confidence_displayed`: Confidence score is shown

### Recommendations

- `recommendation_viewed`: Recommendations are displayed
- `recommendation_clicked`: User clicks a recommendation action
- `recommendation_explainability_viewed`: User opens "Why?" panel

### Context & Geography

- `context_chip_clicked`: User clicks a context signal chip
- `geo_map_viewed`: Geographic map is displayed
- `geo_region_clicked`: User clicks a region on the map

### Survey

- `survey_displayed`: Survey is shown to user
- `survey_completed`: User submits survey response
- `survey_dismissed`: User dismisses survey

## Landing Page

The landing page (`pages/index.tsx`) implements an OAuth-first flow:

**Headline:** "Forecast your Ad ROI in 60 seconds"

**Value Propositions:**

1. "See what's coming" - 7-day and 30-day forecasts
2. "Know what to do" - AI recommendations ranked by impact
3. "Skip the guesswork" - One dashboard for all platforms

**Trust Cues:**

- 3-step process: Connect, Gather Data, See Forecast
- Emphasis on OAuth security
- Confidence scores for reliability

## Testing

Unit tests are located in `__tests__/unit/components/simplified/`:

- `context-chips.test.tsx`: ContextChips component tests
- `geo-performance-map.test.tsx`: GeoPerformanceMap component tests
- `in-app-survey.test.tsx`: InAppSurvey component tests
- `recommendations-analytics.test.tsx`: Recommendations analytics tests

API tests:

- `__tests__/unit/api/dashboard-geo-performance.test.ts`

Analytics tests:

- `__tests__/unit/components/analytics-expanded.test.ts`

Run tests:

```bash
npm run test:unit
```

## Configuration

### Widget Defaults

Default widgets shown on the simplified dashboard:

1. `ad_performance_overview`: Performance at a glance
2. `simplified_forecast`: Forecast projections
3. `simplified_recommendations`: AI recommendations

### Survey Trigger Settings

The NPS survey is configured to:

- Show after 3 days of use
- Display maximum 1 time per user
- Appear 5 seconds after page load
- Persist completion status in localStorage

## Data Flow

1. **External Signals**: Loaded from `external_signals` table via `loadExternalSignals()`
2. **Signal Mapping**: Converted to `ContextSignal[]` via `mapExternalSignalsToChips()`
3. **Context Display**: Rendered in `ForecastBlock` component
4. **Geographic Data**: Loaded from `normalized_metrics_unified` table with geo column
5. **Survey Eligibility**: Checked against localStorage on component mount

## Performance Optimizations

The dashboard implements a multi-tier caching and loading strategy for optimal performance:

### 1. SWR Client-Side Caching (`hooks/useDashboardData.ts`)

Uses the SWR library for client-side data fetching with:

- **Automatic request deduplication**: Same URL won't be re-fetched within 2 seconds
- **Stale-while-revalidate**: Shows cached data immediately while refreshing in background
- **Focus/reconnect revalidation**: Automatically refreshes when user returns to tab
- **Error retry with exponential backoff**: Retries failed requests up to 3 times

```typescript
import { useDashboardData, prefetchDashboardData } from "@/hooks/useDashboardData";

// In component
const { config, data, isLoading, isValidating, error, refresh } = useDashboardData();

// Prefetch before navigation (called in dashboard.tsx after auth)
await prefetchDashboardData();
```

**SWR Configuration:**
- Config endpoint: Refresh every 5 minutes, focus throttle 1 minute
- Data endpoint: Refresh every 2 minutes, focus throttle 30 seconds

### 2. Server-Side Redis Caching

The API endpoints use Redis with a stale-while-revalidate pattern:

- **`/api/dashboard/config`**: 5-minute TTL, rarely changes
- **`/api/dashboard/simplified-data`**:
  - Fresh (< 60s): Return cached immediately
  - Stale (60s-300s): Return cached, trigger background refresh
  - Expired (> 300s): Wait for fresh data

### 3. HTTP Browser Caching

Response headers enable browser-level caching:

```
Cache-Control: private, max-age=60, stale-while-revalidate=300  // config
Cache-Control: private, max-age=30, stale-while-revalidate=120  // data
```

### 4. Progressive Widget Loading (`components/LazyLoad.tsx`)

Below-fold widgets are deferred using IntersectionObserver:

```typescript
import { LazyLoad } from "@/components/LazyLoad";

// Above-fold content loads immediately
<SmartAlertsCard maxDisplay={3} />

// Below-fold content deferred until near viewport
<LazyLoad height={80}>
  <GoalProgressCard />
</LazyLoad>
```

**LazyLoad Props:**
- `height`: Placeholder height (default: "auto")
- `rootMargin`: Load trigger distance (default: "200px" before visible)
- `immediate`: Skip lazy loading for above-fold content
- `placeholder`: Custom placeholder component

### 5. Database Query Optimization

The `/api/dashboard/simplified-data` endpoint optimizes queries:

- **Parallel fetching**: Onboarding context fetched concurrently with main data
- **Combined queries**: MAX date lookup uses single COALESCE subquery instead of sequential queries

### 6. Prefetch on Authentication

Dashboard data is prefetched in `pages/dashboard.tsx` while checking org profile:

```typescript
// Run in parallel with org profile fetch
fetchOrgProfile();
prefetchDashboardData().catch(() => {
  // Non-critical - dashboard will fetch on mount
});
```

### Caching Hierarchy

```
Browser Cache (30-60s)
    ↓ miss
SWR Client Cache (2-5min refresh)
    ↓ miss
Redis Server Cache (60s stale, 300s max)
    ↓ miss
Database Query
```

## Future Enhancements

- [ ] Interactive state map with D3.js or react-simple-maps
- [ ] Additional survey types (matrix, slider)
- [ ] A/B testing for recommendation ordering
- [ ] Real-time data updates via WebSocket
- [x] Mobile-optimized layouts (completed January 2026)

---

## Recent Improvements (January 2026)

### 1. Onboarding Error Handling

**File:** `pages/api/onboarding/answers.ts`

- **Atomic upsert pattern**: Uses `ON CONFLICT DO UPDATE` for reliable saves
- **Structured error responses**: Returns actionable error messages
- **Input validation**: Validates all form fields before database write

### 2. URL Normalization

**File:** `lib/utils/url-utils.ts`

Accepts flexible URL input formats and normalizes to canonical form:

```typescript
import { normalizeWebsiteUrl } from "@/lib/utils/url-utils";

normalizeWebsiteUrl("lagraphia.com");
// => { canonical: "https://lagraphia.com", domain: "lagraphia.com", isValid: true }

normalizeWebsiteUrl("www.example.com/path/");
// => { canonical: "https://example.com", domain: "example.com", isValid: true }
```

**Validation:**
- Rejects localhost and IP addresses
- Requires valid TLD (2+ characters)
- Strips www prefix and trailing paths

### 3. Dashboard State Machine

**File:** `pages/api/org/profile.ts`

Dashboard routing is now based on a comprehensive state:

| State | Condition | Route |
|-------|-----------|-------|
| `onboarding_incomplete` | No dashboard config | `/onboarding` |
| `sources_unlinked` | Config exists, no connected sources | `/connectors` |
| `sync_in_progress` | Sources connected, no synced data | `/dashboard` (with banner) |
| `ready` | At least one source synced | `/dashboard` |

**API Response:**
```typescript
interface OrgProfileResponse {
  dashboardState: DashboardState;
  connectedSourcesCount: number;
  syncedSourcesCount: number;
  // ... other fields
}
```

### 4. Connectors Page Rebuild

**File:** `pages/connectors.tsx`

Complete rebuild with:

- **Provider benefit chips**: "What you get" descriptions for each connector
- **Connection status display**: Shows connected/syncing/error states
- **Error handling**: Structured error messages with actionable guidance
- **Shopify modal**: Domain input for Shopify store connection
- **Category grouping**: Advertising, Analytics, E-commerce, CRM sections

**Provider Benefits Example:**
```typescript
const PROVIDER_BENEFITS = {
  google_ads: ["Spend & budget tracking", "Conversions & CPA", "ROAS metrics", "Campaign performance"],
  ga4: ["Landing page performance", "Traffic sources", "Conversion paths", "User behavior"],
  // ...
};
```

### 5. Industry Taxonomy

**File:** `components/OnboardingForm.tsx`

Hierarchical industry selection with parent categories and subcategories:

```typescript
const INDUSTRY_TAXONOMY = [
  {
    value: "professional_services",
    label: "Professional Services",
    subcategories: [
      { value: "professional_services.marketing_agency", label: "Marketing Agency" },
      { value: "professional_services.consulting", label: "Consulting" },
      // ...
    ],
  },
  // ...
];
```

**Benefits:**
- Marketing Agency now available under Professional Services
- Stable IDs (e.g., `professional_services.marketing_agency`) for forecasting
- `<optgroup>` dropdown rendering for better UX

### 6. Mobile UX Polish

Applied across onboarding and connectors:

- **Sticky bottom CTA**: Fixed position submit button on mobile viewport
- **Larger tap targets**: Minimum 44-48px height for all interactive elements
- **Single-column layouts**: Forms stack vertically on narrow screens
- **Touch feedback**: `active:scale-[0.98]` for tactile response

**CSS Patterns:**
```css
/* Sticky mobile CTA */
.fixed.inset-x-0.bottom-0.sm:relative.sm:inset-auto

/* Mobile-first tap targets */
.min-h-[48px].sm:min-h-0

/* Single column on mobile */
.grid-cols-1.sm:grid-cols-2
```

### 7. Landing Page Screenshot Strip

**Files:** `lib/copy.ts`, `pages/index.tsx`

New "See It In Action" section with visual mockups:

| View | Caption |
|------|---------|
| Dashboard Overview | Find wasted ad spend at a glance |
| Recommendations | Plain-English actions ranked by impact |
| Forecasting | Forecast outcomes before you change budgets |

---

## Test Coverage

New tests added for the improvements:

- `__tests__/unit/lib/utils/url-utils.test.ts` - URL normalization (21 tests)
- `__tests__/unit/api/org-profile.test.ts` - Dashboard state (9 tests)
- `__tests__/unit/pages/connectors.test.tsx` - Connectors page (10 tests)

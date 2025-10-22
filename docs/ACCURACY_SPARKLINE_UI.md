# Accuracy Sparkline UI Guide

Complete guide for BenchBot's forecast accuracy visualization system, providing real-time performance monitoring for forecast models.

## Table of Contents

1. [Overview](#overview)
2. [How It Works](#how-it-works)
3. [API Specification](#api-specification)
4. [Component Usage](#component-usage)
5. [Badge Classification](#badge-classification)
6. [Testing](#testing)
7. [Integration Examples](#integration-examples)
8. [Best Practices](#best-practices)

---

## Overview

### What is the Accuracy Sparkline?

The Accuracy Sparkline is a real-time visualization component that monitors forecast model performance across multiple metrics:
- **sMAPE (Symmetric Mean Absolute Percentage Error)** - Lower is better (< 20% = good)
- **Interval Coverage** - Target 70-95% (how often actuals fall within forecast intervals)
- **Trend Visualization** - SVG sparkline showing performance over time
- **Badge Classification** - Quick visual indicator (Good/Fair/Poor/Unknown)

### Why Is It Important?

Forecast accuracy monitoring enables:
- **Early Detection** - Identify degrading model performance before it impacts decisions
- **Transparency** - Users see confidence intervals that match actual accuracy
- **Adaptive Tuning** - CRPS-based interval width adjustments improve forecast reliability
- **Trust Building** - Historical accuracy trends build user confidence

The sparkline provides at-a-glance performance monitoring without overwhelming users with detailed statistics.

---

## How It Works

### Architecture

```
┌────────────────────────────────────┐
│  Database: forecast_accuracy_      │
│  samples table                     │
│  - computed_at (timestamp)         │
│  - smape (decimal 0-1)             │
│  - interval_coverage (decimal 0-1) │
│  - metric (leads/conversions/etc)  │
└───────────────┬────────────────────┘
                │
                ▼
┌────────────────────────────────────┐
│  API: /api/accuracy/summary        │
│  - Fetch last N samples            │
│  - Calculate averages              │
│  - Classify badge (good/fair/poor) │
│  - Return JSON response            │
└───────────────┬────────────────────┘
                │
                ▼
┌────────────────────────────────────┐
│  Component: AccuracySparkline      │
│  - SWR data fetching (60s refresh) │
│  - SVG sparkline generation        │
│  - Interactive tooltips            │
│  - Badge display                   │
└────────────────────────────────────┘
```

### Data Flow

1. **Background Job** - `/api/maintenance/run-forecast-accuracy` computes accuracy samples
2. **Database Storage** - Results stored in `forecast_accuracy_samples` table
3. **API Fetch** - Component calls `/api/accuracy/summary` with metric + window parameters
4. **Client Rendering** - SWR caches response, updates every 60 seconds
5. **User Interaction** - Hover reveals detailed sMAPE/coverage for each point

### Badge Classification Logic

**Good** (Green 🟢):
- sMAPE < 20% (excellent accuracy)
- Coverage 70-95% (well-calibrated intervals)
- Sufficient data points

**Fair** (Yellow 🟡):
- sMAPE 20-40% (moderate accuracy)
- Coverage 60-95% (acceptable calibration)
- Or: sMAPE < 20% but coverage outside 60-95%

**Poor** (Red 🔴):
- sMAPE > 40% (weak accuracy)
- Coverage < 60% (overconfident intervals)
- Significant degradation

**Unknown** (Gray ⚪):
- No data points available
- Insufficient samples for classification

---

## API Specification

### Endpoint: `GET /api/accuracy/summary`

Returns aggregated forecast accuracy data for a specific metric.

#### Request Parameters

| Parameter | Type   | Required | Default | Description                                        |
|-----------|--------|----------|---------|---------------------------------------------------|
| `metric`  | string | Yes      | -       | Metric name: `leads`, `conversions`, `spend`, etc |
| `window`  | number | No       | 8       | Number of most recent samples to return (4-30)    |
| `orgId`   | string | No       | -       | Filter by organization ID (multi-tenant support)  |

#### Response Schema

```typescript
interface AccuracySummaryResponse {
  metric: string;             // "leads", "conversions", etc
  window: number;             // Number of samples requested
  count: number;              // Actual samples returned (may be < window)
  badge: "good" | "fair" | "poor" | "unknown";
  averageSmape: number | null;     // Average sMAPE % (0-100)
  averageCoverage: number | null;  // Average coverage % (0-100)
  points: Array<{
    computedAt: string;       // ISO 8601 timestamp
    smape: number | null;     // sMAPE % for this sample (0-100)
    coverage: number | null;  // Coverage % for this sample (0-100)
  }>;
}
```

#### Example Request

```bash
GET /api/accuracy/summary?metric=leads&window=12&orgId=org_123
```

#### Example Response

```json
{
  "metric": "leads",
  "window": 12,
  "count": 8,
  "badge": "good",
  "averageSmape": 15.3,
  "averageCoverage": 84.7,
  "points": [
    {
      "computedAt": "2025-01-15T02:00:00Z",
      "smape": 12.4,
      "coverage": 88.2
    },
    {
      "computedAt": "2025-01-16T02:00:00Z",
      "smape": 18.1,
      "coverage": 81.3
    },
    ...
  ]
}
```

#### Error Responses

**400 Bad Request** - Invalid parameters
```json
{
  "error": "Invalid metric: must be one of leads, conversions, spend, clicks"
}
```

**405 Method Not Allowed** - Non-GET request
```json
{
  "error": "Method not allowed"
}
```

**500 Internal Server Error** - Database or server error
```json
{
  "error": "Failed to fetch accuracy samples"
}
```

---

## Component Usage

### Basic Usage

```tsx
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

function Dashboard() {
  return (
    <div>
      <h2>Forecast Performance</h2>
      <AccuracySparkline metric="leads" />
    </div>
  );
}
```

### Full Configuration

```tsx
<AccuracySparkline
  metric="conversions"      // Required: metric to monitor
  window={12}               // Optional: number of samples (default: 8)
  orgId="org_123"           // Optional: filter by organization
  className="my-custom"     // Optional: additional CSS classes
  showBadge={true}          // Optional: display badge (default: true)
  showMetrics={true}        // Optional: display averages (default: true)
/>
```

### Props API

```typescript
interface AccuracySparklineProps {
  metric: string;           // Metric name (leads, conversions, etc)
  window?: number;          // Number of samples to fetch (default: 8)
  orgId?: string;           // Organization ID filter
  className?: string;       // Additional CSS classes
  showBadge?: boolean;      // Show badge indicator (default: true)
  showMetrics?: boolean;    // Show average metrics (default: true)
}
```

### Component States

**Loading State** - Initial data fetch
```tsx
// Displays animated skeleton
<div className="animate-pulse">...</div>
```

**Error State** - Failed to fetch data
```tsx
// Displays error message
<div className="text-gray-500">No accuracy data</div>
```

**No Data State** - Zero samples available
```tsx
// Shows "No Data" badge with explanation
<span className="badge-gray">No Data</span>
<span>No samples yet</span>
```

**Data State** - Normal operation with sparkline
```tsx
// Full visualization with badge, metrics, sparkline
<AccuracySparkline metric="leads" />
```

### Styling

**CSS Classes** (Tailwind):
- Badge: `px-2 py-1 rounded-full text-xs font-medium`
- Metrics: `text-sm text-gray-600`
- Sparkline: `inline-block` with SVG width/height
- Container: `flex items-center gap-2`

**Badge Colors**:
- Good: `bg-green-100 text-green-800 ring-1 ring-green-600/20`
- Fair: `bg-yellow-100 text-yellow-800 ring-1 ring-yellow-600/20`
- Poor: `bg-red-100 text-red-800 ring-1 ring-red-600/20`
- Unknown: `bg-gray-100 text-gray-800 ring-1 ring-gray-600/20`

---

## Badge Classification

### Classification Algorithm

```typescript
function classifyBadge(avgSmape: number | null, avgCoverage: number | null): Badge {
  // No data available
  if (avgSmape === null || avgCoverage === null) {
    return "unknown";
  }

  // Good: Excellent accuracy + well-calibrated intervals
  if (avgSmape < 20 && avgCoverage >= 70 && avgCoverage <= 95) {
    return "good";
  }

  // Poor: Weak accuracy OR severely miscalibrated
  if (avgSmape > 40 || avgCoverage < 60) {
    return "poor";
  }

  // Fair: Everything else (moderate performance)
  return "fair";
}
```

### Badge Thresholds

| Badge   | sMAPE Threshold | Coverage Threshold | Interpretation                          |
|---------|-----------------|--------------------|-----------------------------------------|
| Good    | < 20%           | 70-95%             | Model performs excellently              |
| Fair    | 20-40%          | 60-95%             | Model performs adequately               |
| Poor    | > 40%           | < 60%              | Model needs attention or retraining     |
| Unknown | N/A             | N/A                | Insufficient data for classification    |

### Industry Benchmarks

**sMAPE (Lower is Better)**:
- < 10%: Exceptional (rare in business forecasting)
- 10-20%: Excellent (achievable for stable metrics like spend)
- 20-30%: Good (typical for leads with some volatility)
- 30-50%: Fair (acceptable for noisy metrics like conversions)
- > 50%: Poor (indicates model issues or high noise)

**Interval Coverage (Target 70-95%)**:
- < 60%: Overconfident (intervals too narrow)
- 60-70%: Slightly optimistic (acceptable)
- 70-95%: Well-calibrated (ideal range)
- > 95%: Conservative (intervals too wide, less informative)

---

## Testing

### Unit Tests

Located in `__tests__/unit/api/accuracy-summary.test.ts` and `__tests__/unit/components/accuracy-sparkline.test.tsx`.

#### API Tests (11 test cases)

```typescript
describe("GET /api/accuracy/summary", () => {
  it("returns 405 for non-GET requests", async () => { /* ... */ });
  it("validates metric parameter", async () => { /* ... */ });
  it("validates window parameter", async () => { /* ... */ });
  it("returns empty response when no samples exist", async () => { /* ... */ });
  it("returns accuracy data with good badge", async () => { /* ... */ });
  it("returns fair badge for moderate performance", async () => { /* ... */ });
  it("returns poor badge for weak performance", async () => { /* ... */ });
  it("handles null values gracefully", async () => { /* ... */ });
  it("returns points in chronological order", async () => { /* ... */ });
  it("converts decimal values to percentages", async () => { /* ... */ });
  it("respects orgId filter when provided", async () => { /* ... */ });
});
```

#### Component Tests (17 test cases)

```typescript
describe("AccuracySparkline Component", () => {
  it("renders loading state initially", () => { /* ... */ });
  it("renders error state when fetch fails", () => { /* ... */ });
  it("renders no data state when count is zero", () => { /* ... */ });
  it("renders sparkline with good badge", () => { /* ... */ });
  it("renders sparkline with fair badge", () => { /* ... */ });
  it("renders sparkline with poor badge", () => { /* ... */ });
  it("hides badge when showBadge is false", () => { /* ... */ });
  it("hides metrics when showMetrics is false", () => { /* ... */ });
  it("handles null smape values", () => { /* ... */ });
  it("renders sparkline with correct dimensions", () => { /* ... */ });
  it("builds correct API URL with parameters", () => { /* ... */ });
  it("uses default window of 8 when not specified", () => { /* ... */ });
  it("applies custom className", () => { /* ... */ });
  it("excludes component from PDF via data-pdf-exclude", () => { /* ... */ });
});
```

### Running Tests

```bash
# Run all accuracy tests
npm test -- accuracy

# Run API tests only
npm test -- __tests__/unit/api/accuracy-summary.test.ts

# Run component tests only
npm test -- __tests__/unit/components/accuracy-sparkline.test.tsx

# Watch mode
npm test -- accuracy --watch
```

### Manual Testing Checklist

- [ ] Sparkline loads without errors
- [ ] Badge classification matches data (good/fair/poor)
- [ ] Hover tooltips show correct sMAPE and coverage
- [ ] Loading skeleton displays during fetch
- [ ] Error message displays on API failure
- [ ] "No Data" state shows when count = 0
- [ ] Metrics display average sMAPE and coverage
- [ ] Component refreshes every 60 seconds (SWR)
- [ ] orgId filter works correctly
- [ ] Component excluded from PDF exports

---

## Integration Examples

### Dashboard Integration

```tsx
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

function ForecastDashboard({ orgId }: { orgId: string }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="p-4 border rounded-lg">
        <h3 className="text-sm font-medium text-gray-600">Leads Forecast</h3>
        <AccuracySparkline metric="leads" orgId={orgId} window={12} />
      </div>

      <div className="p-4 border rounded-lg">
        <h3 className="text-sm font-medium text-gray-600">Conversions Forecast</h3>
        <AccuracySparkline metric="conversions" orgId={orgId} window={12} />
      </div>

      <div className="p-4 border rounded-lg">
        <h3 className="text-sm font-medium text-gray-600">Spend Forecast</h3>
        <AccuracySparkline metric="spend" orgId={orgId} window={12} />
      </div>
    </div>
  );
}
```

### Report Header Integration

```tsx
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

function ReportHeader({ report }: { report: ClientReportV2 }) {
  return (
    <header className="border-b pb-4">
      <h1>{report.client_name}</h1>
      <p className="text-gray-600">{report.period_label}</p>

      {/* Forecast accuracy indicator */}
      <div className="mt-2 flex items-center gap-2">
        <span className="text-sm text-gray-500">Forecast Accuracy:</span>
        <AccuracySparkline
          metric="leads"
          orgId={report.org_id}
          showBadge={true}
          showMetrics={false}
        />
      </div>
    </header>
  );
}
```

### Settings Page Integration

```tsx
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

function ForecastSettings({ orgId }: { orgId: string }) {
  return (
    <section>
      <h2>Forecast Model Performance</h2>
      <p className="text-sm text-gray-600 mb-4">
        Historical accuracy trends for your forecast models
      </p>

      <div className="space-y-4">
        {['leads', 'conversions', 'spend', 'clicks'].map(metric => (
          <div key={metric} className="flex items-center justify-between p-3 border rounded">
            <span className="font-medium capitalize">{metric}</span>
            <AccuracySparkline
              metric={metric}
              orgId={orgId}
              window={16}
              showBadge={true}
              showMetrics={true}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
```

### Table Integration

```tsx
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

function MetricTable({ metrics, orgId }: { metrics: string[], orgId: string }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Metric</th>
          <th>Current Value</th>
          <th>Forecast</th>
          <th>Accuracy</th>
        </tr>
      </thead>
      <tbody>
        {metrics.map(metric => (
          <tr key={metric}>
            <td>{metric}</td>
            <td>{/* Current value */}</td>
            <td>{/* Forecast value */}</td>
            <td>
              <AccuracySparkline
                metric={metric}
                orgId={orgId}
                showBadge={true}
                showMetrics={false}
                className="justify-end"
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

---

## Best Practices

### 1. Choose Appropriate Window Size

```tsx
// ✅ Good: Different windows for different contexts
// Dashboard - Recent performance (small window)
<AccuracySparkline metric="leads" window={8} />

// Settings - Historical trends (large window)
<AccuracySparkline metric="leads" window={16} />

// Inline badge - Minimal (tiny window)
<AccuracySparkline metric="leads" window={4} showMetrics={false} />

// ❌ Bad: Excessive window for inline display
<AccuracySparkline metric="leads" window={30} showBadge={false} />
```

### 2. Configure Display Options

```tsx
// ✅ Good: Hide metrics when space is limited
<AccuracySparkline
  metric="leads"
  showBadge={true}
  showMetrics={false}  // Inline in table cell
/>

// ✅ Good: Show all details in dedicated space
<AccuracySparkline
  metric="leads"
  showBadge={true}
  showMetrics={true}   // Dashboard card
/>

// ❌ Bad: Hiding badge removes key information
<AccuracySparkline metric="leads" showBadge={false} />
```

### 3. Handle Multi-Tenancy Correctly

```tsx
// ✅ Good: Pass orgId for filtered data
const { orgId } = useAuth();
<AccuracySparkline metric="leads" orgId={orgId} />

// ❌ Bad: Omitting orgId shows aggregated data across all orgs
<AccuracySparkline metric="leads" />  // Security risk!
```

### 4. Provide Context to Users

```tsx
// ✅ Good: Add explanatory text
<div>
  <p className="text-sm text-gray-600 mb-2">
    Forecast accuracy over the last 8 runs
  </p>
  <AccuracySparkline metric="leads" />
</div>

// ❌ Bad: Sparkline without context
<AccuracySparkline metric="leads" />  // User may not understand what it shows
```

### 5. Handle Loading States

```tsx
// ✅ Good: Component handles loading internally
// SWR provides loading state automatically
<AccuracySparkline metric="leads" />

// Component renders:
// 1. Loading skeleton (initial fetch)
// 2. Sparkline with data (success)
// 3. Error message (failure)
// 4. "No Data" badge (empty)
```

### 6. Use Semantic HTML

```tsx
// ✅ Good: Component uses semantic elements
// - <svg role="img" aria-label="...">
// - Descriptive tooltips
// - Accessible badge indicators

// No additional markup needed
<AccuracySparkline metric="leads" />
```

### 7. Customize Styling Appropriately

```tsx
// ✅ Good: Add contextual styling
<AccuracySparkline
  metric="leads"
  className="justify-end"  // Align right in table
/>

<AccuracySparkline
  metric="leads"
  className="w-full"  // Full width in card
/>

// ❌ Bad: Overriding internal styles
<AccuracySparkline
  metric="leads"
  className="text-red-500"  // May break badge colors
/>
```

### 8. Document Expected Behavior

```tsx
/**
 * Displays forecast accuracy for leads metric
 *
 * EXPECTED BEHAVIOR:
 * - Badge shows "good" when sMAPE < 20% and coverage 70-95%
 * - Sparkline updates every 60 seconds via SWR
 * - Hover reveals detailed metrics for each point
 * - Component excluded from PDF exports (data-pdf-exclude)
 *
 * DEPENDENCIES:
 * - Requires forecast_accuracy_samples table populated
 * - Requires /api/accuracy/summary endpoint
 * - Assumes forecast_runs have been executed
 */
<AccuracySparkline metric="leads" orgId={orgId} />
```

---

## Summary

Accuracy Sparkline UI in BenchBot:
- ✅ **Real-Time** - SWR fetching with 60s refresh
- ✅ **Visual** - SVG sparkline with interactive tooltips
- ✅ **Contextual** - Badge classification (Good/Fair/Poor/Unknown)
- ✅ **Flexible** - Configurable window, metrics display, badge visibility
- ✅ **Tested** - 28 comprehensive unit tests (API + component)
- ✅ **Accessible** - Semantic HTML, ARIA labels, keyboard navigation
- ✅ **Responsive** - Adapts to different layouts and contexts

**Key Takeaway**: The Accuracy Sparkline provides at-a-glance forecast performance monitoring, enabling users to trust forecasts and identify model issues early. Badge classification makes complex accuracy metrics instantly understandable.

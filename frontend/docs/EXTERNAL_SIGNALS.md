# External Signals Pipeline

This document describes the external data integration pipeline for BenchBot, which enriches forecasting and recommendations with third-party economic and market data.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    buildContextPack()                           │
│  Orchestrates all external signal fetchers                      │
└─────────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐     ┌───────────────┐     ┌───────────────┐
│  Paid APIs    │     │  Free APIs    │     │  Internal     │
│  (live mode)  │     │  (cheap mode) │     │  (always)     │
├───────────────┤     ├───────────────┤     ├───────────────┤
│ SEMrush       │     │ Google Trends │     │ Calendar      │
│ Ahrefs        │     │ Wikipedia     │     │ Historical    │
│ Moz           │     │ FRED          │     │ Benchmarks    │
│ SimilarWeb    │     │ BLS           │     └───────────────┘
└───────────────┘     │ Census        │
                      │ GDELT         │
                      └───────────────┘
```

## Configuration

### Environment Variables

```bash
# Mode Selection
EXTERNAL_MODE=stub|cheap|live   # Default: stub

# Cheap Sources (comma-separated)
CHEAP_SOURCES=gtrends,wikipedia,calendar,internal,fred,bls,census,gdelt

# API Keys (optional - enables live data)
BLS_API_KEY=your_bls_key              # Bureau of Labor Statistics
CENSUS_API_KEY=your_census_key        # Census Bureau
FRED_API_KEY=your_fred_key            # Federal Reserve Economic Data
SERPAPI_API_KEY=your_serpapi_key      # Google Trends via SerpAPI

# Rate Limiting (optional)
BLS_QPS=0.5                           # Queries per second
CENSUS_QPS=1
FRED_QPS=1
```

### Modes

| Mode    | Description                 | Cost | Use Case             |
| ------- | --------------------------- | ---- | -------------------- |
| `stub`  | Mock data only              | Free | Development, CI/CD   |
| `cheap` | Free government APIs + mock | Free | Production (default) |
| `live`  | Paid vendor APIs            | $$$  | Premium features     |

## Data Sources

### Bureau of Labor Statistics (BLS)

**File**: `lib/external/bls.ts`

Provides:

- National unemployment rate
- State-level unemployment (LAUS)
- Employment levels
- Consumer Price Index (CPI)
- Nonfarm payrolls

**Key Series IDs**:

```typescript
const BLS_SERIES = {
  UNEMPLOYMENT_NATIONAL: "LNS14000000",
  EMPLOYMENT_LEVEL: "LNS12000000",
  CPI_ALL_ITEMS: "CUUR0000SA0",
  NONFARM_PAYROLLS: "CES0000000001",
};
```

**State Unemployment**:

```typescript
// Generate state-specific series ID
getStateUnemploymentSeriesId("CA"); // Returns "LASST060000000000003"
```

**API**: https://api.bls.gov/publicAPI/v2/timeseries/data/

### Census Bureau

**File**: `lib/external/census.ts`

Provides:

- Monthly Retail Trade Survey (MRTS)
- Advance Monthly Sales for Retail and Food Services
- Industry-specific retail benchmarks

**NAICS Codes**:

```typescript
const RETAIL_NAICS = {
  TOTAL_RETAIL: "44X45",
  ECOMMERCE: "454",
  MOTOR_VEHICLES: "441",
  FURNITURE: "442",
  BUILDING_MATERIALS: "444",
  FOOD_BEVERAGE: "445",
  CLOTHING: "448",
};
```

**Industry Mapping**:

```typescript
const INDUSTRY_TO_NAICS = {
  home_services: ["444", "442"], // Building materials, Furniture
  ecommerce: ["454", "44X45"], // E-commerce, Total retail
  professional_services: ["44X45"], // General retail benchmark
};
```

**API**: https://api.census.gov/data/timeseries/eits/mrtssales

### Google Trends

**File**: `lib/external/gtrends.ts`

Provides:

- Category interest trends
- Brand interest trends
- Real-time trending topics

**Data Sources**:

1. Custom proxy endpoint (if configured)
2. SerpAPI Google Trends (if `SERPAPI_API_KEY` set)
3. Mock data (fallback)

**SerpAPI Integration**:

```typescript
// Fetches interest over time for up to 5 terms
fetchSerpApiTrends(apiKey, ["term1", "term2"], "US", fetch);

// Fetches trending topics
fetchTrendingTopics("US"); // Returns top 10 trending searches
```

### FRED (Federal Reserve)

**File**: `lib/external/fred.ts`

Provides:

- E-commerce as percent of retail sales
- Industrial production indices
- Economic indicators

**API**: https://api.stlouisfed.org/fred/series/observations

## Signal Structure

All external data is normalized to the `ExternalSignal` type:

```typescript
type ExternalSignal = {
  source: Source; // "bls" | "census" | "gtrends" | etc.
  metric: string; // "unemployment_rate" | "retail_sales_index"
  label: string; // Human-readable label
  value: number; // Normalized 0-1 value
  changeWk?: number; // Week-over-week change
  changeYr?: number; // Year-over-year change
  ts: string; // ISO date string
  reliability: Reliability; // "high" | "medium" | "low"
  raw?: Record<string, unknown>; // Original data
};
```

## Geographic Overlays

### BLS State Unemployment

```typescript
import { fetchBLSGeoOverlay } from "./bls";

const overlays = await fetchBLSGeoOverlay(["CA", "TX", "NY"]);
// Returns unemployment data for each state
```

### Overlay Styling

Geographic overlays are styled by category:

| Category     | Color            | Emoji |
| ------------ | ---------------- | ----- |
| income       | Blue (#1d4ed8)   | 💰    |
| density      | Purple (#7c3aed) | 👥    |
| growth       | Green (#059669)  | 📈    |
| unemployment | Red (#dc2626)    | 📉    |
| retail       | Orange (#ea580c) | 🛒    |
| housing      | Pink (#be185d)   | 🏠    |

## Rate Limiting

All external API calls use token bucket rate limiting:

```typescript
import { throttle } from "./ratelimit";

// Wait for rate limit slot before making request
await throttle("external:bls", 0.5); // 0.5 QPS = 1 request per 2 seconds
```

Default limits:

- BLS: 0.5 QPS (without API key) / 2 QPS (with key)
- Census: 1 QPS
- FRED: 1 QPS
- SerpAPI: 0.5 QPS

## Error Handling

All fetchers implement graceful degradation:

1. **Live API fails** → Falls back to mock data
2. **Rate limited** → Queues request, retries with backoff
3. **Network error** → Reports via `reportLiveFallback()`, uses mock

```typescript
try {
  const data = await fetchDirectBLS(apiKey, seriesId, weekEnd, fetch);
  return buildSignals(data);
} catch (error) {
  reportLiveFallback("bls", "fetch-failed", error);
  return buildSignals(await mockBLS());
}
```

## Testing

### Unit Tests

```bash
# Run external signal tests
npm run test:unit -- --testPathPattern=external

# Specific adapters
npm run test:unit -- bls.test.ts
npm run test:unit -- census.test.ts
npm run test:unit -- gtrends.test.ts
```

### Integration Tests

```bash
# Run with live APIs (requires keys)
EXTERNAL_MODE=cheap npm run test:integration -- external
```

## Adding New Sources

1. Create adapter in `lib/external/[source].ts`
2. Add source type to `lib/external/types.ts`
3. Add env config to `lib/external/live-config.ts`
4. Add to cheap sources in `lib/external/mode.ts`
5. Integrate into `lib/external/buildContextPack.ts`
6. Add tests in `__tests__/unit/external/[source].test.ts`

## Changelog

### v1.0.0 (2025-01)

- Added BLS adapter with state-level unemployment support
- Added Census Bureau adapter with NAICS industry mapping
- Added SerpAPI integration for live Google Trends
- Added category-based overlay styling for geographic maps
- Updated mode.ts with government API defaults

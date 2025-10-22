# ADR-004: Three-Mode External Signals Architecture

**Status**: Accepted
**Date**: 2025-10-18
**Decision Makers**: Tyler Sparks, Claude (AI Assistant)

## Context

BenchBot's forecasting system initially used only internal campaign data (spend, clicks, leads) for predictions. However, marketing performance is influenced by external factors:
- **Market Trends**: Google Trends data shows rising/falling category interest
- **Competitor Activity**: Competitor ad spend and creative changes
- **Seasonality**: Holidays, events, seasonal demand patterns
- **News Shocks**: Industry news affecting demand (GDELT news volume)

To improve forecast accuracy, we needed to integrate external data sources. However, challenges emerged:

1. **Cost Variability**: Paid vendors (SEMrush, Ahrefs, Moz) cost $99-$499/month each
2. **Development/Testing**: Needed realistic data without paying for vendor APIs
3. **Feature Complexity**: Advanced features (geo-weighting, CRPS tuning) added implementation risk
4. **Customer Segmentation**: Some customers need simple forecasts, others need advanced intelligence

Building a single-mode architecture would force all customers to pay for expensive features they don't need.

## Decision

**Implement a three-mode external signals architecture with progressive feature flagging.**

### Mode 1: Stub Mode (Default)
- **Purpose**: Development, testing, demonstrations
- **Data Source**: Hardcoded mock data simulating realistic trends
- **Cost**: $0
- **Use Case**: Local development, CI/CD testing, demos

### Mode 2: Cheap Mode (Recommended for Production)
- **Purpose**: Production deployment with zero vendor cost
- **Data Sources**:
  - Google Trends API (free, category/brand interest)
  - Wikipedia Pageviews API (free, brand awareness proxy)
  - GDELT 2.0 (free, news volume for category buzz)
  - Google Calendar API (free, holiday/event flags)
  - Internal proxies (derived from campaign data)
- **Cost**: $0 (all free APIs)
- **Use Case**: 80% of customers who want basic external intelligence

### Mode 3: Live Mode (Paid Vendors)
- **Purpose**: Advanced competitive intelligence for enterprise customers
- **Data Sources**:
  - SEMrush API (keyword volume, SERP features)
  - Ahrefs API (domain metrics, backlinks)
  - Moz API (domain authority, link metrics)
  - SimilarWeb API (traffic estimates)
- **Cost**: $99-$499/month per vendor (customer-funded)
- **Use Case**: 20% of enterprise customers needing competitive insights

### Mode Selection
```typescript
// Automatic based on environment variable
const mode = process.env.EXTERNAL_MODE || 'stub';  // stub | cheap | live
```

### Advanced Features (Feature-Flagged)
```typescript
// Optional advanced features
const advanced = process.env.EXTERNAL_ADVANCED === 'true';

if (advanced) {
  // CRPS interval tuning - adjust forecast confidence bands
  // Geo-weighted trends - combine trends by geography
  // Category auto-discovery - NLP-based term extraction
  // Competitor creative monitoring - track ad creatives
}
```

## Consequences

### Positive

1. **Zero-Cost Production Deployment**:
   - Cheap mode provides real external data at $0 cost
   - Google Trends, Wikipedia, GDELT all have free APIs
   - 80% of forecast improvement with 0% vendor cost

2. **Progressive Enhancement**:
   - Start simple (stub mode) → Add free data (cheap mode) → Upgrade to paid (live mode)
   - Customers pay only for features they need
   - Easy to test expensive features before committing

3. **Simplified Testing**:
   - Stub mode provides consistent test data (no API flakiness)
   - CI/CD never calls real APIs (no API keys needed)
   - Demos work offline with realistic data

4. **Vendor Risk Mitigation**:
   - Not locked into any single paid vendor
   - Can disable expensive vendors instantly (`EXTERNAL_MODE=cheap`)
   - Cheap mode fallback always available

5. **Customer Segmentation**:
   - SMB customers: Stub/Cheap mode (free)
   - Mid-market: Cheap mode with advanced features ($0-$50/month)
   - Enterprise: Live mode with all vendors ($200-$500/month)

### Negative

1. **Increased Complexity**:
   - Three code paths to maintain (stub, cheap, live)
   - Mode detection logic in every external signal fetch
   - Testing matrix: 3 modes × 4 advanced feature flags = 12 combinations

2. **Data Quality Variance**:
   - Stub data is synthetic (unrealistic edge cases)
   - Cheap mode has lower resolution (weekly vs daily data)
   - Live mode has vendor-specific biases and limitations

3. **Configuration Burden**:
   - Users must understand mode trade-offs
   - Environment variables more complex (EXTERNAL_MODE, CHEAP_SOURCES, EXTERNAL_ADVANCED)
   - Documentation needs to explain each mode clearly

4. **Partial Feature Parity**:
   - Some features only work in live mode (competitor creative tracking)
   - Cheap mode can't provide competitor backlink data
   - Advanced features may behave differently across modes

## Alternatives Considered

### Alternative 1: Single Mode (Live Only)
**Pros**: Simplest code, highest data quality
**Cons**: $500/month cost for all customers, testing requires paid APIs, demos don't work offline
**Rejected**: Cost prohibitive for SMB customers. Development/testing too expensive.

### Alternative 2: Two Modes (Mock + Live)
**Pros**: Simpler than three modes
**Cons**: No zero-cost production option (customers must pay $500/month or use mock data)
**Rejected**: Misses the opportunity to use free APIs in production (cheap mode).

### Alternative 3: Plugin Architecture (Customer-Selected Vendors)
**Pros**: Maximum flexibility, customers pick vendors à la carte
**Cons**: Complex configuration, N×M test matrix, vendor integration overhead
**Rejected**: Over-engineered for current scale. Can revisit if >100 enterprise customers.

### Alternative 4: Build Internal Data Scrapers
**Pros**: No vendor cost, full control over data collection
**Cons**: Legal risk (TOS violations), maintenance burden, rate limiting, IP bans
**Rejected**: Legal risk too high. Vendor APIs are approved/supported methods.

## Implementation Notes

**Mode Detection**:
```typescript
// lib/external/mode.ts
export function resolveExternalMode(): 'stub' | 'cheap' | 'live' {
  const mode = process.env.EXTERNAL_MODE?.toLowerCase();
  if (mode === 'live') return 'live';
  if (mode === 'cheap') return 'cheap';
  return 'stub';  // Default
}
```

**Cheap Mode Sources**:
```typescript
// Comma-separated list
const cheapSources = process.env.CHEAP_SOURCES?.split(',') || [
  'gtrends',    // Google Trends
  'wikipedia',  // Wikipedia pageviews
  'gdelt',      // GDELT news volume
  'calendar',   // Google Calendar holidays
  'internal',   // Internal demand/competitiveness proxies
];
```

**Database Schema**:
- `ext_term_sets` - Configured search terms
- `ext_fetch_runs` - Vendor fetch metadata
- `ext_series_points` - Time-series data
- `ext_signals` - Normalized signals (0-1 scale)

**Cost Controls** (Live Mode):
- Per-vendor daily budgets (max API calls/day)
- 24-hour KV caching (Redis/Vercel KV)
- Sampling limits (max terms per category)

## References

- Specification: `/BenchBot_ExternalTemp_Spec.md`
- Runbook: `/docs/EXTERNAL_SIGNAL_RUNBOOK.md`
- Mode Resolution: `/frontend/lib/external/mode.ts`
- Cheap Mode Adapters: `/frontend/lib/external/cheap/*`
- Database Schema: `/postgres/migrations/007_external_advanced.sql`

---

**Last Reviewed**: October 21, 2025

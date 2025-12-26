# FunnelLift Enhancement Roadmap

## Executive Summary

This document captures findings from a comprehensive audit of the FunnelLift codebase, identifying gaps where data exists but isn't being utilized effectively. The enhancements are organized into V1 (pre-launch critical) and V2 (post-launch) phases.

**Core Finding**: Data flows are siloed. Forecasts, recommendations, external signals, and geo insights each work independently rather than informing each other.

---

## Gap Analysis

### 1. Forecast-to-Recommendation Disconnect

**Current State**: Forecasts are generated with external signal adjustments (±15%), confidence scores, and trend analysis, but recommendations are based solely on historical ROI percentile rankings.

**Evidence**:
- `forecasting-v2.ts`: Creates `ExternalSignalAdjustment` with factors and rationales
- `platform-forecaster.ts`: Generates per-platform forecasts with confidence scores
- `/api/forecast/recommendations.ts`: Uses `comparePlatforms()` which ignores forecast trends

**Example Problem**:
- Forecast predicts: "Google Ads conversions will decrease 15% next week (confidence: 0.72)"
- Recommendation generated: "Increase Google Ads by 15%" (based on historical ROI)
- **Result**: Action contradicts forecast direction

### 2. External Signals Underutilization

**Current State**: BLS, Census, Google Trends, and FRED data are fetched and stored but mostly used for display only.

**Data Collected** (`buildContextPack.ts`):
- Google Trends: demand_index, category_interest, seasonality
- FRED: consumer confidence, inflation metrics
- BLS: unemployment, employment data (with geo parameter)
- Census: demographic and retail sales data

**Usage Gaps**:
| Signal Source | Current Use | Missing Use |
|--------------|-------------|-------------|
| Google Trends | Forecast boost ±15% | Predictive recommendations |
| BLS | Stored in DB | Geo recommendation context |
| Census | Stored in DB | Regional market sizing |
| FRED | Forecast boost | Economic headwind/tailwind alerts |

### 3. Goals Not Driving Experience

**Current State**: Users select goals during onboarding (leads, revenue, ROAS, etc.) but dashboard widgets are static.

**Evidence**:
- Goals captured in `onboarding-config.ts` and stored in DB
- Goals used ONLY for KPI inference
- `SimplifiedDashboard.tsx`: Hardcoded default widgets (lines 34-38)
- `dashboard-generator.ts`: Uses `pickIndustryWidgets()` not `pickGoalWidgets()`

**Example Problem**:
- User selects goal: "Lead generation"
- Dashboard shows: Generic performance, forecast, recommendations
- **Missing**: CPL Trend, Lead Quality Score, Funnel Drop-off widgets

### 4. Geo + External Data Isolation

**Current State**: Geo recommendations use only user performance data; external economic signals are ignored.

**Evidence**:
- `geo-recommendations.ts`: Uses only `GeoMetric` properties (spend, ROI, conversions)
- `buildContextPack.ts`: BLS data fetched WITH geo parameter
- **No connection** between geo-level external signals and geo recommendations

**Example Problem**:
- BLS shows: "Texas unemployment ↓2.3% WoW" (positive signal)
- Geo data shows: "Texas conversions ↓15% WoW" (declining)
- Current: Recommend cutting Texas spend
- Should: "Monitor Texas - external signals positive; test targeting before cutting"

### 5. Confidence Not Gating Actions

**Current State**: Low-confidence forecasts generate the same actionable recommendations as high-confidence ones.

**Risk**: Users act on uncertain predictions with the same conviction as reliable ones.

---

## V1 Enhancements (Pre-Launch)

### Enhancement #1: Connect Forecasts → Recommendations

**Priority**: Critical
**Impact**: Prevents contradictory guidance

**Implementation**:
```typescript
// lib/server/forecast-aware-recommendations.ts
interface ForecastContext {
  platformId: string;
  trend: 'increasing' | 'stable' | 'declining';
  changePercent: number;
  confidence: number;
  externalSignals?: ExternalSignalAdjustment;
}

function generateForecastAwareRecommendation(
  platform: PlatformScore,
  forecast: ForecastContext
): Recommendation {
  // Don't recommend scaling declining platforms
  if (forecast.trend === 'declining' && forecast.confidence > 0.6) {
    return {
      action: 'optimize',
      rationale: `Forecast shows ${forecast.changePercent}% decline over next 7 days`,
      confidence: forecast.confidence,
    };
  }
  // ... existing logic for stable/increasing
}
```

**Files Modified**:
- `lib/server/forecast-aware-recommendations.ts` (NEW)
- `pages/api/forecast/recommendations.ts` (integrate forecast context)
- `lib/server/recommendations.ts` (add forecast awareness)

### Enhancement #2: Goal-Driven Widget Selection

**Priority**: High
**Impact**: Personalized Essentials experience

**Implementation**:
```typescript
// lib/server/goal-widget-mapping.ts
const GOAL_WIDGET_PRIORITY: Record<PrimaryGoal, string[]> = {
  leads: ['cpl_trend', 'lead_volume', 'funnel_conversion', 'simplified_forecast'],
  sales: ['revenue_forecast', 'aov_trend', 'channel_mix', 'conversion_rate'],
  roas: ['roas_by_platform', 'spend_efficiency', 'cost_trends', 'budget_pacing'],
  awareness: ['reach_frequency', 'impression_share', 'brand_search', 'audience_growth'],
  calls: ['call_volume', 'cost_per_call', 'call_quality', 'peak_hours'],
};

function pickGoalWidgets(goal: PrimaryGoal, limit: number = 7): string[] {
  return GOAL_WIDGET_PRIORITY[goal]?.slice(0, limit) ?? GOAL_WIDGET_PRIORITY.leads;
}
```

**Files Modified**:
- `lib/server/goal-widget-mapping.ts` (NEW)
- `lib/server/dashboard-generator.ts` (use goal-based selection)
- `components/simplified/SimplifiedDashboard.tsx` (read goal from config)

### Enhancement #3: Confidence-Gated Recommendations

**Priority**: Medium
**Impact**: Prevents overconfident guidance on uncertain data

**Implementation**:
```typescript
// Confidence thresholds
const CONFIDENCE_THRESHOLDS = {
  HIGH: 0.7,    // "Increase budget by 15%"
  MEDIUM: 0.5,  // "Consider testing increased budget"
  LOW: 0,       // "Monitor closely - data insufficient"
};

function getRecommendationStyle(confidence: number): RecommendationStyle {
  if (confidence >= CONFIDENCE_THRESHOLDS.HIGH) {
    return { verb: 'Increase', qualifier: '', actionable: true };
  }
  if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) {
    return { verb: 'Consider', qualifier: 'testing', actionable: true };
  }
  return { verb: 'Monitor', qualifier: 'data insufficient for action', actionable: false };
}
```

**Files Modified**:
- `lib/server/recommendations.ts` (add confidence gating)
- `components/simplified/PlatformRecommendationCard.tsx` (display confidence level)

---

## V2 Enhancements (Post-Launch)

### Enhancement #4: Geo + External Signal Integration

**Priority**: High
**Impact**: Contextualizes regional performance with economic indicators

**Implementation**:
```typescript
// lib/server/geo-signal-enrichment.ts
interface EnrichedGeoRecommendation {
  region: string;
  performanceTrend: 'up' | 'down' | 'stable';
  externalContext: {
    unemployment: { value: number; trend: 'up' | 'down' };
    retailSales: { value: number; trend: 'up' | 'down' };
    consumerConfidence: { value: number; trend: 'up' | 'down' };
  };
  recommendation: string;
  rationale: string;
}

async function enrichGeoWithExternalSignals(
  geoMetrics: GeoMetric[],
  signals: ExternalSignal[]
): Promise<EnrichedGeoRecommendation[]> {
  // Match geo-level signals (BLS state unemployment, Census retail)
  // Contextualize performance with macro trends
  // Generate nuanced recommendations
}
```

**Example Output**:
```
Region: Texas
Performance: Conversions ↓15% WoW
External Context:
  • Unemployment: ↓2.3% (positive)
  • Retail Sales: ↑1.8% (positive)
  • Consumer Confidence: ↑3.2% (positive)

Recommendation: "Test audience targeting before cutting spend"
Rationale: "Performance declining but macro signals positive -
likely targeting issue, not market weakness"
```

### Enhancement #5: Predictive Recommendations

**Priority**: High
**Impact**: Forward-looking guidance instead of reactive alerts

**Implementation**:
```typescript
// lib/server/predictive-recommendations.ts
interface PredictiveRecommendation {
  type: 'opportunity' | 'risk' | 'preparation';
  horizon: '7d' | '30d' | '90d';
  signal: string;
  prediction: string;
  suggestedAction: string;
  confidence: number;
}

async function generatePredictiveRecommendations(
  orgId: string,
  industry: string,
  signals: ExternalSignal[]
): Promise<PredictiveRecommendation[]> {
  // Analyze Google Trends for upcoming demand shifts
  // Check FRED for economic headwinds/tailwinds
  // Cross-reference with historical seasonal patterns
  // Generate forward-looking recommendations
}
```

**Example Outputs**:
```
Type: Opportunity
Horizon: 30d
Signal: Google Trends shows 'home renovation' interest ↑23% next month
Prediction: Category demand surge expected in March
Action: "Pre-position ad spend increase; prepare seasonal creative"
Confidence: 0.78

Type: Risk
Horizon: 7d
Signal: FRED consumer confidence ↓5.2% MoM
Prediction: Conversion rates may soften across channels
Action: "Tighten targeting; pause broad audience tests"
Confidence: 0.65
```

---

## Future Enhancements (V2+)

### Enhancement #6: Goal Progress Tracking

Add goal progress widget for Essentials users showing progress toward stated objectives.

### Enhancement #7: Smart Alert System

Proactive notifications when forecasts indicate action needed:
- Forecast-triggered alerts
- External signal anomaly alerts
- Goal progress warnings

### Enhancement #8: Cohort Benchmarking

Anonymized peer comparison for context:
- Industry percentile rankings
- Similar business comparisons
- Benchmark-relative performance indicators

---

## Implementation Order

| Phase | Enhancement | Est. Effort | Dependencies |
|-------|------------|-------------|--------------|
| V1.1 | #1: Forecast → Recommendations | 4-6 hours | None |
| V1.2 | #2: Goal-Driven Widgets | 3-4 hours | None |
| V1.3 | #3: Confidence Gating | 2-3 hours | #1 |
| V2.1 | #4: Geo + External Integration | 4-6 hours | None |
| V2.2 | #5: Predictive Recommendations | 6-8 hours | #4 |
| V2.3 | #6: Goal Progress | 3-4 hours | #2 |
| V2.4 | #7: Smart Alerts | 4-6 hours | #1, #5 |
| V2.5 | #8: Cohort Benchmarking | 6-8 hours | None |

---

## Success Metrics

| Enhancement | Metric | Target |
|-------------|--------|--------|
| #1 Forecast-aware recommendations | Recommendation-forecast alignment | >90% |
| #2 Goal-driven widgets | User engagement with top widgets | +25% |
| #3 Confidence gating | User trust score (survey) | +15% |
| #4 Geo + external integration | Geo recommendation accuracy | +20% |
| #5 Predictive recommendations | Proactive action rate | +30% |

---

## Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2025-12-25 | 1.0 | Initial roadmap based on codebase audit |

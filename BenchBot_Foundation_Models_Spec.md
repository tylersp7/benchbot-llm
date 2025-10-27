# BenchBot Foundation Models Integration Spec

**Date**: 2025-10-26
**Status**: Implemented (Phase 2 rollout)
**Priority**: High (Phase 2 of Forecast Enhancements)

## Overview

Integrates time series foundation models (TimeGPT, Chronos) as fallback for ultra-short series (<10 points) where traditional statistical methods and transfer learning lack sufficient data.

## Implementation Notes (2025-10-26)

- The Next.js report generator now instantiates `createForecastingService` from `frontend/lib/server/forecasting-with-foundation-models`, wiring foundation providers ahead of transfer learning and traditional forecasts.
- Forecast calls include org and campaign context (client slug) so `foundation_model_usage`, `foundation_model_budgets`, `foundation_model_config`, and `foundation_model_cache` stay org-scoped.
- Metrics are normalized to the spend/impressions/clicks/conversions allowlist before hitting TimeGPT/Chronos to satisfy database constraints and align with budget tracking.
- Environment toggles live in `.env.local.example` (`FOUNDATION_MODELS_ENABLED`, `TIMEGPT_*`, `CHRONOS_*`, `FOUNDATION_MODELS_CACHE_TTL_HOURS`), enabling per-environment rollout and cache tuning.
- TimeGPT handles ultra-short paid metrics when budgets allow; Chronos provides a zero-cost fallback when TimeGPT is unavailable or budgets are exhausted, with automatic cache reuse and usage logging.

## Architecture

```
┌─────────────────────────────────────────────┐
│      Forecasting Service Decision Tree      │
└──────────────────┬──────────────────────────┘
                   │
                   ▼
          ┌────────────────┐
          │ Data Points?   │
          └────────┬───────┘
                   │
        ┌──────────┼──────────┐
        │          │          │
      <10        10-30       >30
        │          │          │
        ▼          ▼          ▼
   ┌────────┐ ┌─────────┐ ┌──────────┐
   │Foundation Transfer │Traditional│
   │ Models  │ Learning │  Methods  │
   └────┬───┘ └─────────┘ └──────────┘
        │
   ┌────┴────┐
   │         │
   ▼         ▼
TimeGPT   Chronos
 (API)    (Local)
```

## Supported Providers

### 1. TimeGPT (Nixtla) - Primary
**Type**: Commercial API
**Pricing**: Free 30-day trial, then enterprise pricing
**Use Case**: Production-ready, zero-shot forecasting

**Pros**:
- Production-ready API
- No infrastructure required
- Zero-shot learning (no training needed)
- 30-day free trial

**Cons**:
- Cost per API call
- Requires internet connection
- Rate limits based on plan

### 2. Chronos (Amazon) - Fallback
**Type**: Open source (Hugging Face)
**Pricing**: FREE (self-hosted)
**Use Case**: Cost-effective alternative when deployed

**Pros**:
- Free and open source
- Chronos-2: Latest version (Oct 2025)
- Chronos-Bolt: 250x faster variant
- No per-call costs

**Cons**:
- Requires deployment (SageMaker or self-host)
- Infrastructure costs
- More complex setup

## Provider Selection Strategy

**Automatic Provider Priority**:
1. **TimeGPT** (if `TIMEGPT_API_KEY` set and budget available)
2. **Chronos** (if `CHRONOS_ENDPOINT` configured)
3. **Transfer Learning** (fallback for 10-30 points)
4. **Traditional Methods** (final fallback)

**Manual Override**:
- Admin can force specific provider via API
- Per-org provider preferences in database

## Database Schema

### New Tables

```sql
-- Foundation model usage tracking
CREATE TABLE foundation_model_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  metric TEXT NOT NULL,
  provider TEXT NOT NULL,  -- 'timegpt', 'chronos'
  horizon_days INT NOT NULL,
  api_cost_usd NUMERIC(10, 4),  -- Cost in USD (null for free providers)
  tokens_used INT,  -- For token-based pricing
  latency_ms INT,
  forecasted_values JSONB NOT NULL,
  confidence_intervals JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_foundation_usage_org
  ON foundation_model_usage(org_id, created_at DESC);

CREATE INDEX idx_foundation_usage_provider
  ON foundation_model_usage(provider, created_at DESC);

-- Cost budgets per org
CREATE TABLE foundation_model_budgets (
  org_id TEXT PRIMARY KEY REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  monthly_budget_usd NUMERIC(10, 2) NOT NULL,
  current_spend_usd NUMERIC(10, 2) DEFAULT 0,
  last_reset_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, provider)
);

-- Provider configuration per org
CREATE TABLE foundation_model_config (
  org_id TEXT PRIMARY KEY REFERENCES orgs(org_id) ON DELETE CASCADE,
  preferred_provider TEXT,  -- 'timegpt', 'chronos', 'auto'
  timegpt_enabled BOOLEAN DEFAULT TRUE,
  chronos_enabled BOOLEAN DEFAULT TRUE,
  max_data_points_threshold INT DEFAULT 10,  -- Use foundation models only if <N points
  cache_ttl_hours INT DEFAULT 24,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

## Implementation Components

### 1. Foundation Model Interface

**File**: `lib/server/foundation-models/base.ts`

```typescript
export interface FoundationModelProvider {
  name: string;
  forecast(input: ForecastInput): Promise<ForecastOutput>;
  isAvailable(): Promise<boolean>;
  estimateCost(input: ForecastInput): Promise<number>;
}

export interface ForecastInput {
  series: number[];
  horizon: number;
  frequency?: 'D' | 'W' | 'M';  // Daily, Weekly, Monthly
  exogenous?: Record<string, number[]>;  // External features
}

export interface ForecastOutput {
  predictions: number[];
  confidenceIntervals?: {
    lower: number[];
    upper: number[];
  };
  metadata: {
    provider: string;
    latencyMs: number;
    costUsd?: number;
    tokensUsed?: number;
  };
}
```

### 2. TimeGPT Client

**File**: `lib/server/foundation-models/timegpt.ts`

**Features**:
- REST API integration with Nixtla
- Cost tracking and budget enforcement
- Response caching (24-hour TTL)
- Retry logic with exponential backoff
- Rate limiting

**API Endpoints**:
- `POST /forecast` - Generate forecast
- `GET /forecast/validate` - Validate input data

### 3. Chronos Client

**File**: `lib/server/foundation-models/chronos.ts`

**Integration Options**:
- **Option A**: Hugging Face Inference API (free tier available)
- **Option B**: Self-hosted via SageMaker endpoint
- **Option C**: Local deployment (future)

**Features**:
- Hugging Face API integration
- Model selection (chronos-t5-small, chronos-t5-base, chronos-t5-large)
- Chronos-Bolt support for faster inference
- Response caching

### 4. Provider Manager

**File**: `lib/server/foundation-models/manager.ts`

**Responsibilities**:
- Provider selection based on availability and budget
- Cost tracking and budget enforcement
- Usage logging to database
- Cache management
- Fallback orchestration

**Logic**:
```typescript
async function selectProvider(
  dataPoints: number,
  orgId: string
): Promise<FoundationModelProvider> {
  // 1. Check if foundation model needed (< threshold)
  if (dataPoints >= config.maxDataPointsThreshold) {
    return null;  // Use transfer learning or traditional
  }

  // 2. Check org preferences
  const config = await getOrgConfig(orgId);
  if (config.preferredProvider !== 'auto') {
    return getProvider(config.preferredProvider);
  }

  // 3. Check TimeGPT availability and budget
  if (config.timegptEnabled && await hasTimegptBudget(orgId)) {
    return timegptProvider;
  }

  // 4. Fall back to Chronos (free)
  if (config.chronosEnabled && chronosProvider.isAvailable()) {
    return chronosProvider;
  }

  // 5. No foundation model available
  return null;
}
```

### 5. Enhanced Forecasting Service

**File**: `lib/server/forecasting-with-foundation-models.ts`

**Extends**: `ForecastingServiceWithTransferLearning`

**New Logic**:
```typescript
async generateForecast(csvData, industry, periods, options) {
  const metricsData = this.extractMetricsTimeSeries(csvData);

  for (const [metric, data] of Object.entries(metricsData)) {
    // Determine forecasting strategy
    if (data.length < 10) {
      // Try foundation model first
      const provider = await this.foundationManager.selectProvider(
        data.length,
        options.orgId
      );

      if (provider) {
        const forecast = await provider.forecast({
          series: data,
          horizon: periods[0],
          frequency: 'D',
        });
        projections.push(this.convertToTrendProjection(forecast, metric));
        continue;
      }
    }

    // Fall back to transfer learning or traditional
    // ... existing logic ...
  }
}
```

## Cost Controls

### Budget Enforcement
- Monthly budget per org per provider
- Hard stop when budget exceeded
- Email alerts at 80% and 100% budget
- Budget resets automatically on 1st of month

### Caching Strategy
- Cache forecasts for 24 hours (configurable)
- Cache key: `org_id:campaign_id:metric:horizon:hash(data)`
- Reduces API calls by ~60-70%

### Rate Limiting
- Max 100 API calls per org per hour (configurable)
- Burst allowance: 20 calls per minute
- Returns cached response when rate limited

## API Endpoints

### Configuration

#### `GET /api/foundation-models/config`
Get org-specific foundation model configuration

**Response**:
```json
{
  "preferredProvider": "timegpt",
  "timegptEnabled": true,
  "chronosEnabled": true,
  "maxDataPointsThreshold": 10,
  "cacheTtlHours": 24
}
```

#### `PUT /api/foundation-models/config`
Update foundation model configuration (admin only)

**Request**:
```json
{
  "preferredProvider": "chronos",
  "maxDataPointsThreshold": 15
}
```

### Usage Tracking

#### `GET /api/foundation-models/usage`
Get usage statistics and costs

**Query Params**:
- `startDate`: ISO date string
- `endDate`: ISO date string
- `provider`: Filter by provider

**Response**:
```json
{
  "totalCostUsd": 12.45,
  "totalCalls": 1250,
  "byProvider": {
    "timegpt": {
      "calls": 850,
      "costUsd": 12.45,
      "avgLatencyMs": 450
    },
    "chronos": {
      "calls": 400,
      "costUsd": 0,
      "avgLatencyMs": 1200
    }
  },
  "budgetRemaining": 87.55
}
```

### Budget Management

#### `GET /api/foundation-models/budget`
Get current budget and spend

**Response**:
```json
{
  "monthlyBudgetUsd": 100,
  "currentSpendUsd": 12.45,
  "remainingUsd": 87.55,
  "percentUsed": 12.45,
  "lastResetAt": "2025-10-01T00:00:00Z"
}
```

#### `PUT /api/foundation-models/budget`
Update monthly budget (admin only)

**Request**:
```json
{
  "monthlyBudgetUsd": 200
}
```

## Environment Variables

```bash
# TimeGPT Configuration
TIMEGPT_API_KEY=your_api_key_here
TIMEGPT_BASE_URL=https://api.nixtla.io  # Optional, defaults to production

# Chronos Configuration
CHRONOS_PROVIDER=huggingface  # 'huggingface' | 'sagemaker' | 'local'
CHRONOS_ENDPOINT=https://api-inference.huggingface.co/models/amazon/chronos-t5-large
CHRONOS_API_KEY=your_hf_token  # Optional for Hugging Face

# Feature Flags
FOUNDATION_MODELS_ENABLED=true
FOUNDATION_MODELS_DEFAULT_PROVIDER=auto  # 'timegpt' | 'chronos' | 'auto'

# Cost Controls
FOUNDATION_MODELS_DEFAULT_BUDGET=100  # USD per month per org
FOUNDATION_MODELS_CACHE_TTL_HOURS=24
FOUNDATION_MODELS_MAX_DATA_POINTS=10  # Use FM only if <N points
```

## Testing Strategy

### Unit Tests
- TimeGPT client API calls (mocked)
- Chronos client API calls (mocked)
- Provider selection logic
- Budget enforcement
- Cache hit/miss scenarios

### Integration Tests
- End-to-end forecast with TimeGPT
- End-to-end forecast with Chronos
- Fallback logic when provider unavailable
- Cost tracking accuracy

### Load Tests
- Concurrent forecast requests
- Rate limiting behavior
- Cache performance

## Security Considerations

1. **API Key Storage**: Store in environment variables, never in database
2. **Org Isolation**: All queries filtered by `org_id`
3. **Budget Limits**: Prevent runaway costs
4. **Input Validation**: Sanitize all time series data
5. **Rate Limiting**: Prevent abuse

## Migration Plan

### Phase 1: Foundation (1-2 hours)
- ✅ Spec document (this file)
- Database schema migration
- Base interfaces and types

### Phase 2: TimeGPT Integration (2-3 hours)
- TimeGPT client implementation
- Cost tracking and budgets
- API endpoints for configuration

### Phase 3: Chronos Integration (2-3 hours)
- Chronos Hugging Face client
- Model selection logic
- Performance optimization

### Phase 4: Service Integration (1-2 hours)
- Update forecasting service
- Add fallback orchestration
- Testing and validation

### Total: 6-10 hours

## Success Metrics

**Target Improvements**:
- Handle campaigns with <10 data points (currently fail)
- Maintain <500ms latency for foundation model calls
- Keep costs <$0.10 per forecast
- Cache hit rate >60%

**Monitoring**:
- Track foundation model usage vs. traditional methods
- Monitor accuracy improvements on ultra-short series
- Alert on budget overruns
- Track API latency and errors

## Future Enhancements

### Phase 2+ (Post-MVP)
- **Self-hosted Chronos**: Deploy on own infrastructure for zero API costs
- **Fine-tuning**: Train custom models on BenchBot data
- **Multi-model Ensemble**: Blend TimeGPT + Chronos + Transfer Learning
- **Confidence Calibration**: Adjust prediction intervals based on historical accuracy
- **Real-time Monitoring Dashboard**: Admin UI for usage and costs

---

**Status**: Ready for implementation
**Next**: Database migration + TimeGPT client

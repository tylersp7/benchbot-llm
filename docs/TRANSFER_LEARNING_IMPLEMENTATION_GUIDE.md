# Transfer Learning Forecaster Implementation Guide

**Date**: 2025-10-26
**Status**: Implemented (Phase 1: Statistical Ensemble)
**Related Spec**: BenchBot_Transfer_Learning_Spec.md

## Overview

The Transfer Learning Forecaster dramatically improves forecast accuracy for campaigns with limited historical data (<30 points) by leveraging patterns learned across ALL campaigns in the database. This guide walks through setup, deployment, and usage.

## Architecture Summary

```
┌─────────────────────────────────────────────┐
│      Global Model Training Pipeline         │
│  (Aggregates patterns from all campaigns)   │
└──────────────────┬──────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────┐
│        Global Model Registry                │
│  Stores statistical patterns (trends,       │
│  seasonality, volatility) per metric        │
└──────────────────┬──────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────┐
│       Fine-Tuning Engine                    │
│  Blends global patterns with campaign       │
│  data using adaptive weighting              │
└──────────────────┬──────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────┐
│    Enhanced Forecasting Service             │
│  Generates predictions with improved        │
│  accuracy for sparse data campaigns         │
└─────────────────────────────────────────────┘
```

## Implementation Components

### 1. Database Schema

**Location**: `postgres/migrations/013_transfer_learning_models.sql`

**Tables Created**:
- `global_models` - Stores pretrained global model metadata
- `campaign_model_finetunes` - Campaign-specific fine-tuned models
- `model_training_logs` - Audit trail for all training operations
- `global_model_statistics` - Cached aggregated statistics

**Run Migration**:
```bash
psql $BENCHBOT_PG_CONNECTION_STRING < postgres/migrations/013_transfer_learning_models.sql
```

### 2. Core Modules

#### Global Model Training (`lib/server/transfer-learning.ts`)

**Purpose**: Trains global statistical ensemble model from all campaigns

**Key Classes**:
- `GlobalModelTrainer` - Orchestrates training pipeline
- `GlobalModelLoader` - Loads and caches active models

**Key Functions**:
- `trainGlobalModel(config)` - Train new global model
- `extractGlobalStatistics()` - Aggregate patterns from campaigns
- `computeMetricStatistics()` - Calculate trend slopes, volatility, seasonality
- `detectSeasonalPatterns()` - Identify weekly/monthly patterns

**Usage**:
```typescript
import { GlobalModelTrainer } from '@/lib/server/transfer-learning';

const trainer = new GlobalModelTrainer();
const modelId = await trainer.trainGlobalModel({
  modelType: 'statistical_ensemble',
  version: 'v2025.10.26',
  metrics: ['spend', 'impressions', 'conversions'],
  minCampaignsPerOrg: 5,
  minDataPoints: 14,
  industryAggregation: true,
  channelAggregation: true,
});

console.log('Model trained:', modelId);
```

#### Fine-Tuning Engine (`lib/server/transfer-learning-finetune.ts`)

**Purpose**: Adapts global patterns to campaign-specific data

**Key Classes**:
- `FineTuningEngine` - Blends global and local predictions

**Key Logic**:
- **Adaptive Blending**: Automatically adjusts blend weight based on data availability
  - <10 points: 80-90% global weight (trust global patterns)
  - 10-30 points: 50-70% global weight (balanced blend)
  - >30 points: 20-30% global weight (trust local data)

**Usage**:
```typescript
import { FineTuningEngine } from '@/lib/server/transfer-learning-finetune';

const engine = new FineTuningEngine();

const prediction = await engine.predict(
  {
    orgId: 'org_123',
    campaignId: 'campaign_456',
    metric: 'conversions',
    data: [10, 12, 15, 11, 13],
    dates: [...],
    metadata: {
      industry: 'b2b_saas',
      channel: 'google_ads',
    },
  },
  horizon: 14  // 14-day forecast
);

console.log('Predicted values:', prediction.projectedValues);
console.log('Confidence:', prediction.confidence);
console.log('Global contribution:', prediction.globalContribution);
```

#### Enhanced Forecasting Service (`lib/server/forecasting-with-transfer-learning.ts`)

**Purpose**: Integrates transfer learning into existing forecasting pipeline

**Key Class**:
- `ForecastingServiceWithTransferLearning` - Drop-in replacement for `ForecastingService`

**Automatic Fallback**:
- Transfer learning used for campaigns <30 data points
- Traditional methods used for richer datasets
- Ensemble blending when both available

**Usage**:
```typescript
import { createForecastingService } from '@/lib/server/forecasting-with-transfer-learning';

const service = createForecastingService();

const forecast = await service.generateForecast(
  csvData,
  'b2b_saas',
  ['7_day', '14_day', '30_day'],
  {
    orgId: 'org_123',
    campaignId: 'campaign_456',
    channel: 'google_ads',
  }
);

console.log('Projections:', forecast.trend_projections);
console.log('Insights:', forecast.forecast_insights);
```

### 3. API Endpoints

#### Train Global Model

**Endpoint**: `POST /api/admin/models/global/train`
**Auth**: Admin only
**Purpose**: Trigger global model training

**Request**:
```json
{
  "modelType": "statistical_ensemble",
  "metrics": ["spend", "impressions", "conversions"],
  "minCampaignsPerOrg": 5,
  "minDataPoints": 14,
  "industryAggregation": true,
  "channelAggregation": true
}
```

**Response**:
```json
{
  "success": true,
  "modelId": "uuid",
  "message": "Global model v2025.10.26 trained successfully"
}
```

#### List Global Models

**Endpoint**: `GET /api/admin/models/global/list`
**Auth**: Analyst+
**Purpose**: View all trained models

**Response**:
```json
{
  "success": true,
  "models": [
    {
      "id": "uuid",
      "modelType": "statistical_ensemble",
      "version": "v2025.10.26",
      "isActive": true,
      "trainingMetrics": {
        "mae": 12.3,
        "rmse": 18.5,
        "sMAPE": 8.2
      },
      "sampleCount": 1250,
      "trainedAt": "2025-10-26T10:00:00Z"
    }
  ]
}
```

#### Activate Model

**Endpoint**: `POST /api/admin/models/global/activate`
**Auth**: Admin only
**Purpose**: Switch active model version

**Request**:
```json
{
  "modelId": "uuid"
}
```

#### Automated Retraining (Cron)

**Endpoint**: `POST /api/cron/retrain-global-models`
**Auth**: Cron token
**Schedule**: Weekly (Sunday 2 AM)

**Vercel Cron Configuration** (`vercel.json`):
```json
{
  "crons": [
    {
      "path": "/api/cron/retrain-global-models",
      "schedule": "0 2 * * 0"
    }
  ]
}
```

## Setup Instructions

### Step 1: Environment Configuration

Add to `.env.local`:
```bash
# Enable transfer learning
FORECAST_TRANSFER_LEARNING=true

# Optional: Dev mode for testing
FORECAST_DEV_MODE=false
```

### Step 2: Run Database Migration

```bash
cd /home/sparkstyler/dev/benchbot
psql $BENCHBOT_PG_CONNECTION_STRING < postgres/migrations/013_transfer_learning_models.sql
```

### Step 3: Train Initial Global Model

**Option A: Via API (Recommended)**
```bash
curl -X POST https://your-app.vercel.app/api/admin/models/global/train \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "modelType": "statistical_ensemble",
    "metrics": ["spend", "impressions", "conversions"],
    "minCampaignsPerOrg": 5,
    "minDataPoints": 14
  }'
```

**Option B: Via Node Script**
```typescript
// scripts/train-global-model.ts
import { GlobalModelTrainer } from '@/lib/server/transfer-learning';

async function main() {
  const trainer = new GlobalModelTrainer();
  const modelId = await trainer.trainGlobalModel({
    modelType: 'statistical_ensemble',
    version: `v${new Date().toISOString().split('T')[0]}`,
    metrics: ['spend', 'impressions', 'conversions'],
    minCampaignsPerOrg: 5,
    minDataPoints: 14,
    industryAggregation: true,
    channelAggregation: true,
  });
  console.log('Model trained:', modelId);
}

main();
```

### Step 4: Configure Automated Retraining

**Update `vercel.json`**:
```json
{
  "crons": [
    {
      "path": "/api/cron/refresh-metrics",
      "schedule": "0 2 * * *"
    },
    {
      "path": "/api/cron/retrain-global-models",
      "schedule": "0 2 * * 0"
    }
  ]
}
```

**Note**: Vercel Hobby plan supports max 2 cron jobs. Consider Vercel Pro for more.

### Step 5: Update Report Generation API

**Modify `pages/api/generate-report.ts`**:

```typescript
// Replace existing forecasting service
import { createForecastingService } from '@/lib/server/forecasting-with-transfer-learning';

// In your report generation handler
const forecastingService = createForecastingService();

const forecastResult = await forecastingService.generateForecast(
  processedData,
  industry,
  ['7_day', '14_day', '30_day'],
  {
    orgId: authContext.orgId,
    campaignId: campaignId,  // Extract from CSV or request
    channel: channel,
  }
);
```

## Testing

### Unit Tests

**Test Global Model Training**:
```typescript
// __tests__/unit/transfer-learning/global-trainer.test.ts
import { GlobalModelTrainer } from '@/lib/server/transfer-learning';

describe('GlobalModelTrainer', () => {
  it('should train global model successfully', async () => {
    const trainer = new GlobalModelTrainer();
    const modelId = await trainer.trainGlobalModel({
      modelType: 'statistical_ensemble',
      version: 'v1.0.0-test',
      metrics: ['spend'],
      minCampaignsPerOrg: 1,
      minDataPoints: 7,
      industryAggregation: false,
      channelAggregation: false,
    });

    expect(modelId).toBeDefined();
  });
});
```

### Integration Tests

**Test End-to-End Forecast**:
```typescript
// __tests__/integration/transfer-learning-forecast.test.ts
import { createForecastingService } from '@/lib/server/forecasting-with-transfer-learning';

describe('Transfer Learning Forecast', () => {
  it('should generate forecast with transfer learning', async () => {
    const service = createForecastingService();

    const forecast = await service.generateForecast(
      mockCsvData,
      'b2b_saas',
      ['7_day'],
      {
        orgId: 'test_org',
        campaignId: 'test_campaign',
      }
    );

    expect(forecast.trend_projections).toBeDefined();
    expect(forecast.trend_projections.length).toBeGreaterThan(0);

    // Verify transfer learning was used
    const projection = forecast.trend_projections.find(
      p => p.method === 'transfer_learning' || p.method === 'ensemble'
    );
    expect(projection).toBeDefined();
  });
});
```

## Monitoring & Observability

### Key Metrics to Track

1. **Model Training Success Rate**: Monitor `model_training_logs` table
   ```sql
   SELECT
     training_type,
     COUNT(*) FILTER (WHERE status = 'success') AS successful,
     COUNT(*) FILTER (WHERE status = 'error') AS failed,
     AVG(runtime_seconds) AS avg_runtime
   FROM model_training_logs
   WHERE created_at > NOW() - INTERVAL '30 days'
   GROUP BY training_type;
   ```

2. **Forecast Accuracy**: Compare TL vs. traditional models
   ```sql
   SELECT
     model_used,
     AVG(mae) AS avg_mae,
     AVG(rmse) AS avg_rmse,
     AVG(smape) AS avg_smape,
     COUNT(*) AS forecast_count
   FROM forecast_metrics
   WHERE forecast_date > NOW() - INTERVAL '7 days'
   GROUP BY model_used;
   ```

3. **Fine-Tuning Coverage**: Track campaigns using TL
   ```sql
   SELECT
     COUNT(DISTINCT org_id) AS orgs_using_tl,
     COUNT(DISTINCT campaign_id) AS campaigns_using_tl,
     AVG(sample_size) AS avg_campaign_data_points
   FROM campaign_model_finetunes
   WHERE finetuned_at > NOW() - INTERVAL '7 days';
   ```

### Alerts

**Setup Alerts** (Vercel Log Drains or external monitoring):
- Training failures: `model_training_logs.status = 'error'`
- Poor accuracy: `forecast_metrics.mae > THRESHOLD`
- Stale models: `global_models.trained_at < NOW() - INTERVAL '14 days'`

## Performance Considerations

### Query Optimization

**Ensure indexes exist**:
```sql
-- Already created by migration, but verify
CREATE INDEX IF NOT EXISTS idx_global_models_active
  ON global_models(model_type, is_active) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_campaign_finetunes_org_campaign
  ON campaign_model_finetunes(org_id, campaign_id, metric);
```

### Caching Strategy

**Model Caching** (in-memory singleton):
```typescript
// Cached in GlobalModelLoader
const loader = new GlobalModelLoader();
await loader.loadActiveModel();  // Loads once, cached thereafter
```

**Clear cache on model updates**:
```typescript
import { GlobalModelLoader } from '@/lib/server/transfer-learning';
const loader = new GlobalModelLoader();
loader.clearCache();  // Call after activating new model
```

## Troubleshooting

### Issue: Training Fails with "Insufficient Data"

**Cause**: Not enough campaigns meet `minCampaignsPerOrg` threshold

**Solution**: Reduce `minCampaignsPerOrg` or `minDataPoints` in config:
```typescript
const config = {
  ...
  minCampaignsPerOrg: 3,  // Lower from 5
  minDataPoints: 10,      // Lower from 14
};
```

### Issue: Transfer Learning Not Applied

**Cause**: Feature flag disabled or campaign has >30 data points

**Solution**:
1. Verify `FORECAST_TRANSFER_LEARNING=true` in environment
2. Check data point count: TL only used for <30 points
3. Review logs for "Transfer learning failed" errors

### Issue: Poor Forecast Accuracy

**Cause**: Global model trained on insufficient or low-quality data

**Solution**:
1. Retrain with more restrictive filters:
   ```typescript
   minCampaignsPerOrg: 10,  // Only quality campaigns
   minDataPoints: 21,       // 3 weeks minimum
   ```
2. Review `model_training_logs.metrics` for validation scores
3. Consider ensemble blending (automatic in implementation)

## Roadmap

### Phase 2: Neural Transfer Learning (Future)

**When to Implement**: After Phase 1 proves >20% accuracy improvement

**Options**:
- LSTM-based forecaster (good for sequences)
- Transformer-based forecaster (state-of-art, higher cost)
- TimeGPT integration (external API, best for ultra-short series)

**Prerequisites**:
- TensorFlow.js or server-side Python integration
- GPU access for training (optional but recommended)
- Model versioning and rollback system

### Phase 3: Advanced Features

- **Synthetic Data Generation**: VAE/TimeGAN for ultra-sparse campaigns
- **Automated Model Selection**: A/B testing framework for model comparison
- **Explainability**: SHAP values for feature importance
- **Multi-Horizon Optimization**: Specialized models per forecast horizon

## Support

**Issues**: GitHub Issues or internal Slack #benchbot-support
**Documentation**: This guide + `BenchBot_Transfer_Learning_Spec.md`
**Code**: `/frontend/lib/server/transfer-learning*.ts`

---

**Last Updated**: 2025-10-26
**Maintainer**: Claude Code + Tyler Sparks

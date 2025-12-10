# BenchBot Transfer Learning Forecaster Spec

## Overview

The Transfer Learning Forecaster (TLF) implements a global pretrained model trained across ALL campaigns in the database, then fine-tunes on specific campaign data. This dramatically improves forecast accuracy for new campaigns with limited historical data by leveraging cross-campaign patterns.

## Architecture

### Core Components

```mermaid
graph TD
    A[Global Model Trainer] -->|Trains on| B[All Campaign Data]
    B --> C[Global Model Weights]
    C --> D[Model Registry]
    D --> E[Fine-Tuning Engine]
    F[New Campaign Data] --> E
    E --> G[Campaign-Specific Model]
    G --> H[Forecast Service]

    I[Retraining Scheduler] -->|Weekly| A
    J[Performance Monitor] -->|Triggers| A
```

### Data Flow

1. **Global Training Phase**: Aggregate all campaign time series data → Train global model → Store weights in model registry
2. **Fine-Tuning Phase**: For each campaign → Load global weights → Fine-tune on campaign-specific data → Generate predictions
3. **Continuous Improvement**: Monitor accuracy → Retrain global model when threshold is met

## Database Schema

### New Tables

#### `global_models` - Store pretrained global model weights

```sql
CREATE TABLE IF NOT EXISTS global_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_type TEXT NOT NULL,  -- 'lstm', 'transformer', 'statistical_ensemble'
  version TEXT NOT NULL,  -- semantic version (e.g., 'v1.0.0')
  weights_blob BYTEA,  -- serialized model weights (for small models)
  weights_s3_key TEXT,  -- S3/storage key for large models
  training_config JSONB NOT NULL,  -- hyperparameters, architecture details
  training_metrics JSONB,  -- MAE, RMSE, sMAPE across validation set
  sample_count INT NOT NULL,  -- number of campaigns used for training
  org_count INT NOT NULL,  -- number of orgs represented
  metric_focus TEXT[],  -- ['spend', 'impressions', 'conversions']
  is_active BOOLEAN DEFAULT FALSE,  -- only one active model per type
  trained_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_global_models_active ON global_models(model_type, is_active);
CREATE INDEX idx_global_models_version ON global_models(model_type, version);

COMMENT ON TABLE global_models IS 'Stores pretrained global forecasting models trained across all campaigns';
COMMENT ON COLUMN global_models.weights_blob IS 'Serialized model weights (use for models <10MB)';
COMMENT ON COLUMN global_models.weights_s3_key IS 'External storage key for large models (>10MB)';
```

#### `campaign_model_finetunes` - Track fine-tuned models per campaign

```sql
CREATE TABLE IF NOT EXISTS campaign_model_finetunes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,  -- from dim_campaigns
  global_model_id UUID NOT NULL REFERENCES global_models(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,  -- 'spend', 'impressions', 'conversions'
  weights_blob BYTEA,  -- fine-tuned weights
  weights_s3_key TEXT,  -- external storage
  finetuning_config JSONB NOT NULL,  -- learning rate, epochs, data augmentation
  validation_metrics JSONB,  -- MAE, RMSE, sMAPE on hold-out set
  sample_size INT NOT NULL,  -- campaign data points used
  convergence_epochs INT,  -- epochs until convergence
  finetuned_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, campaign_id, metric, global_model_id)
);

CREATE INDEX idx_campaign_finetunes_org_campaign
  ON campaign_model_finetunes(org_id, campaign_id, metric);

COMMENT ON TABLE campaign_model_finetunes IS 'Campaign-specific fine-tuned models derived from global models';
```

#### `model_training_logs` - Audit trail for training runs

```sql
CREATE TABLE IF NOT EXISTS model_training_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID REFERENCES global_models(id) ON DELETE CASCADE,
  training_type TEXT NOT NULL,  -- 'global_pretrain', 'finetune', 'retrain'
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'success', 'error')),
  config JSONB NOT NULL,  -- full training configuration
  metrics JSONB,  -- training loss, validation metrics per epoch
  error_message TEXT,
  runtime_seconds INT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_training_logs_model ON model_training_logs(model_id, created_at DESC);
CREATE INDEX idx_training_logs_status ON model_training_logs(status, training_type);

COMMENT ON TABLE model_training_logs IS 'Audit trail for all model training and fine-tuning operations';
```

## Implementation Strategy

### Phase 1: Statistical Ensemble Global Model (Recommended Start)

**Why Start Here**: Simpler to implement, no ML infrastructure required, proven accuracy gains

#### Components

1. **Global Statistical Patterns**: Extract patterns across all campaigns
   - Average trend slopes by industry/channel
   - Seasonal patterns aggregated across campaigns
   - Volatility distributions by metric type

2. **Campaign-Specific Adjustments**: Fine-tune based on local data
   - Scale global trend by campaign-specific recent velocity
   - Adjust seasonality amplitude based on campaign variance
   - Blend global and local predictions with confidence weighting

3. **Implementation Path**:
   - Extend `forecasting.ts` with `GlobalStatisticalModel` class
   - Aggregate statistics stored in `global_models` as JSONB
   - No external ML dependencies required

### Phase 2: Neural Transfer Learning (Advanced)

**When to Use**: After Phase 1 proves value and you need further accuracy gains

#### Architecture Options

**Option A: LSTM-Based Forecaster**
- Global LSTM trained on all campaign sequences
- Fine-tune last 2 layers for campaign-specific patterns
- Pros: Proven for time series, handles variable-length sequences
- Cons: Requires TensorFlow.js or server-side Python

**Option B: Transformer-Based Forecaster**
- Attention-based architecture (similar to TimeGPT approach)
- Pretrain on campaign embeddings + temporal features
- Fine-tune attention weights per campaign
- Pros: State-of-art accuracy, handles long sequences
- Cons: Higher computational cost, complex to implement

#### Implementation Requirements

1. **Training Infrastructure**:
   - Background job queue for long-running training
   - GPU access for neural network training (optional but recommended)
   - Model versioning and rollback system

2. **Feature Engineering**:
   - Normalize metrics across campaigns (z-score or min-max)
   - Add temporal features (day of week, month, trend)
   - Campaign metadata embeddings (industry, channel, size)

3. **Fine-Tuning Strategy**:
   - Freeze early layers, train last 1-3 layers
   - Use campaign-specific data with augmentation
   - Early stopping based on validation loss

## Integration with Existing Forecasting Service

### Modified `forecasting.ts` Architecture

```typescript
export class ForecastingService {
  private transferLearningPredictor?: TransferLearningPredictor;

  async generateForecast(
    csvData: CSVRow[],
    industry: string,
    periods: string[]
  ): Promise<ForecastingResult> {
    const metricsData = this.extractMetricsTimeSeries(csvData);

    // NEW: Check if transfer learning is available
    if (this.transferLearningPredictor) {
      const tlProjections = await this.transferLearningPredictor.predict(
        metricsData,
        industry,
        periods
      );

      // Blend with traditional forecasts for robustness
      const traditionalProjections = this.generateTrendProjections(metricsData, periods);
      return this.ensembleBlend(tlProjections, traditionalProjections);
    }

    // Fallback to existing methods
    return this.generateTrendProjections(metricsData, periods);
  }
}
```

### Transfer Learning Predictor Interface

```typescript
interface TransferLearningPredictor {
  // Load global model from registry
  loadGlobalModel(modelType: string, version?: string): Promise<void>;

  // Fine-tune on campaign data
  finetune(
    campaignData: CampaignTimeSeries,
    config: FineTuningConfig
  ): Promise<FineTuneResult>;

  // Generate predictions using fine-tuned model
  predict(
    metricsData: Record<string, number[]>,
    industry: string,
    periods: string[]
  ): Promise<TrendProjection[]>;

  // Evaluate model performance
  evaluate(
    testData: CampaignTimeSeries
  ): Promise<{ mae: number; rmse: number; sMAPE: number }>;
}
```

## API Endpoints

### Training & Management

#### `POST /api/admin/models/global/train`
Trigger global model training

**Request**:
```json
{
  "modelType": "statistical_ensemble",
  "metrics": ["spend", "impressions", "conversions"],
  "minCampaignsPerOrg": 5,
  "minDataPoints": 14
}
```

**Response**:
```json
{
  "trainingJobId": "uuid",
  "estimatedDurationSeconds": 300,
  "status": "queued"
}
```

#### `POST /api/models/finetune`
Fine-tune global model for specific campaign (org-scoped)

**Request**:
```json
{
  "campaignId": "campaign_123",
  "metric": "conversions",
  "globalModelId": "uuid",
  "config": {
    "epochs": 50,
    "learningRate": 0.001,
    "augmentation": "bootstrap"
  }
}
```

#### `GET /api/models/global`
List available global models

**Response**:
```json
{
  "models": [
    {
      "id": "uuid",
      "modelType": "statistical_ensemble",
      "version": "v1.2.0",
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

## Retraining Schedule

### Trigger Conditions

1. **Weekly Scheduled Retrain**: Every Sunday at 2 AM (via Vercel cron)
2. **Threshold-Based Retrain**: When global accuracy degrades >15%
3. **Data-Driven Retrain**: When 100+ new campaigns added since last train

### Cron Configuration

Add to `vercel.json`:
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

## Performance Optimization

### Caching Strategy

1. **Global Model Weights**: Cache in memory (singleton pattern)
2. **Fine-Tuned Models**: 24-hour cache per campaign
3. **Predictions**: 5-minute cache with org+campaign key

### Lazy Loading

- Load global model only when needed
- Fine-tune on-demand for new campaigns
- Reuse existing fine-tunes when available

## Dev Mode Features

### Environment Flags

```bash
# Enable transfer learning forecaster
FORECAST_TRANSFER_LEARNING=true

# Dev mode: test new models offline
FORECAST_DEV_MODE=true

# Global model version to use
FORECAST_GLOBAL_MODEL_VERSION=v1.2.0
```

### Automated Benchmarking

After each global model training, automatically:
1. Run predictions on validation set (20% holdout)
2. Compare MAE/RMSE/sMAPE to previous version
3. Generate performance report
4. Auto-promote if accuracy improves >5%

### Auto-Generated Spec

Create `_ForecastModel_v{version}_Spec.md` after promotion:

```markdown
# Forecast Model v1.2.0 Spec

**Model**: Statistical Ensemble with Transfer Learning
**Type**: Global pretrained + campaign fine-tuning
**Training Date**: 2025-10-26

## Performance Metrics

- **MAE**: 12.3 (↓ 8% from v1.1.0)
- **RMSE**: 18.5 (↓ 12% from v1.1.0)
- **sMAPE**: 8.2% (↓ 15% from v1.1.0)

## Training Details

- **Campaigns**: 1,250 campaigns across 85 organizations
- **Metrics**: Spend, Impressions, Conversions
- **Training Time**: 4.2 minutes
- **Validation Split**: 80/20 stratified by org

## Key Improvements

- Improved accuracy on low-data campaigns (<20 points) by 25%
- Better handling of seasonal patterns via global aggregation
- Reduced overfit through transfer learning regularization

## Trade-offs

- Adds 150ms to forecast generation time (global model load + fine-tune)
- Requires weekly retraining to stay current
- Memory footprint: +15MB for global model weights

## Recommendations

- Best for campaigns with <50 data points
- Falls back to traditional models for ultra-sparse (<5 points)
- Consider TimeGPT integration for edge cases
```

## Security & Privacy

### Org-Scoped Data Isolation

- Global model trained on **aggregated patterns only** (no raw data stored)
- Fine-tuned models stored per org_id (RLS enforced)
- All queries filtered by org_id per BenchBot security model

### Data Anonymization

- Campaign IDs hashed before global training
- Metric values normalized (z-score) to prevent reverse engineering
- No PII or customer data included in global model

## Success Metrics

### Target Improvements (vs. Baseline)

- **New Campaign Accuracy**: +30% improvement in MAE for campaigns <20 points
- **Cold Start Performance**: Usable forecasts from day 7 (vs. day 14 baseline)
- **Cross-Campaign Generalization**: sMAPE <10% on holdout campaigns

### Monitoring

Track in `forecast_metrics` table:
- Model used (traditional vs. transfer learning)
- Accuracy deltas per campaign
- Fine-tuning convergence time
- Prediction latency

## Implementation Roadmap

### Week 1: Foundation
- [ ] Database migrations (global_models, campaign_model_finetunes, model_training_logs)
- [ ] Basic TransferLearningPredictor interface
- [ ] Statistical ensemble global model (Phase 1)

### Week 2: Training Pipeline
- [ ] Global model training logic
- [ ] Fine-tuning engine
- [ ] Model registry and versioning

### Week 3: Integration
- [ ] Integrate with ForecastingService
- [ ] API endpoints for model management
- [ ] Caching and performance optimization

### Week 4: Observability
- [ ] Dev mode features and benchmarking
- [ ] Auto-generated spec documents
- [ ] Monitoring dashboards

## Next Steps

After Transfer Learning Forecaster is proven:
1. **TimeGPT Integration**: Add foundation model fallback for ultra-short series
2. **Advanced Neural Models**: Evaluate LSTM/Transformer architectures
3. **Synthetic Data Generation**: VAE/TimeGAN for data augmentation

---

**Status**: Ready for implementation
**Priority**: High (Immediate Business Value)
**Estimated Effort**: 3-4 weeks

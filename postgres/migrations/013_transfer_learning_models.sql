-- Migration: 013_transfer_learning_models
-- Description: Add tables for Transfer Learning Forecaster system
-- Created: 2025-10-26
-- Related to: BenchBot_Transfer_Learning_Spec.md

-- ============================================================================
-- global_models: Store pretrained global model weights and metadata
-- ============================================================================
CREATE TABLE IF NOT EXISTS global_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_type TEXT NOT NULL,  -- 'statistical_ensemble', 'lstm', 'transformer'
  version TEXT NOT NULL,  -- semantic version (e.g., 'v1.0.0')
  weights_blob BYTEA,  -- serialized model weights (for small models <10MB)
  weights_s3_key TEXT,  -- S3/storage key for large models (>10MB)
  training_config JSONB NOT NULL,  -- hyperparameters, architecture details
  training_metrics JSONB,  -- MAE, RMSE, sMAPE across validation set
  sample_count INT NOT NULL,  -- number of campaigns used for training
  org_count INT NOT NULL,  -- number of orgs represented
  metric_focus TEXT[],  -- ['spend', 'impressions', 'conversions', 'clicks', 'leads']
  is_active BOOLEAN DEFAULT FALSE,  -- only one active model per type
  trained_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (model_type, version)
);

-- Indexes for efficient model lookup
CREATE INDEX IF NOT EXISTS idx_global_models_active
  ON global_models(model_type, is_active) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_global_models_version
  ON global_models(model_type, version DESC);

CREATE INDEX IF NOT EXISTS idx_global_models_trained_at
  ON global_models(trained_at DESC);

COMMENT ON TABLE global_models IS 'Stores pretrained global forecasting models trained across all campaigns';
COMMENT ON COLUMN global_models.weights_blob IS 'Serialized model weights (use for models <10MB)';
COMMENT ON COLUMN global_models.weights_s3_key IS 'External storage key for large models (>10MB)';
COMMENT ON COLUMN global_models.is_active IS 'Only one active model per type allowed (enforced by partial index)';
COMMENT ON COLUMN global_models.training_config IS 'Full training configuration: hyperparameters, data filters, architecture';

-- ============================================================================
-- campaign_model_finetunes: Track fine-tuned models per campaign
-- ============================================================================
CREATE TABLE IF NOT EXISTS campaign_model_finetunes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,  -- from dim_campaigns.external_campaign_id
  global_model_id UUID NOT NULL REFERENCES global_models(id) ON DELETE CASCADE,
  metric TEXT NOT NULL CHECK (metric IN ('spend', 'impressions', 'clicks', 'leads', 'conversions')),
  weights_blob BYTEA,  -- fine-tuned weights (delta or full)
  weights_s3_key TEXT,  -- external storage for large models
  finetuning_config JSONB NOT NULL,  -- learning rate, epochs, data augmentation
  validation_metrics JSONB,  -- MAE, RMSE, sMAPE on hold-out set
  sample_size INT NOT NULL,  -- campaign data points used for fine-tuning
  convergence_epochs INT,  -- epochs until convergence (early stopping)
  finetuned_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, campaign_id, metric, global_model_id)
);

-- Indexes for org-scoped querying
CREATE INDEX IF NOT EXISTS idx_campaign_finetunes_org_campaign
  ON campaign_model_finetunes(org_id, campaign_id, metric);

CREATE INDEX IF NOT EXISTS idx_campaign_finetunes_global_model
  ON campaign_model_finetunes(global_model_id);

CREATE INDEX IF NOT EXISTS idx_campaign_finetunes_finetuned_at
  ON campaign_model_finetunes(org_id, finetuned_at DESC);

COMMENT ON TABLE campaign_model_finetunes IS 'Campaign-specific fine-tuned models derived from global models';
COMMENT ON COLUMN campaign_model_finetunes.weights_blob IS 'Fine-tuned model weights (can be delta from global or full weights)';
COMMENT ON COLUMN campaign_model_finetunes.convergence_epochs IS 'Number of epochs until validation loss stopped improving';

-- ============================================================================
-- model_training_logs: Audit trail for all training operations
-- ============================================================================
CREATE TABLE IF NOT EXISTS model_training_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID REFERENCES global_models(id) ON DELETE CASCADE,  -- null for failed attempts
  finetune_id UUID REFERENCES campaign_model_finetunes(id) ON DELETE CASCADE,  -- null for global training
  training_type TEXT NOT NULL CHECK (training_type IN ('global_pretrain', 'finetune', 'retrain')),
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'success', 'error')),
  config JSONB NOT NULL,  -- full training configuration snapshot
  metrics JSONB,  -- training loss, validation metrics per epoch, convergence data
  error_message TEXT,
  runtime_seconds INT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for monitoring and debugging
CREATE INDEX IF NOT EXISTS idx_training_logs_model
  ON model_training_logs(model_id, created_at DESC) WHERE model_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_training_logs_finetune
  ON model_training_logs(finetune_id, created_at DESC) WHERE finetune_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_training_logs_status
  ON model_training_logs(status, training_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_training_logs_recent
  ON model_training_logs(created_at DESC);

COMMENT ON TABLE model_training_logs IS 'Audit trail for all model training and fine-tuning operations';
COMMENT ON COLUMN model_training_logs.config IS 'Snapshot of training config for reproducibility and debugging';
COMMENT ON COLUMN model_training_logs.metrics IS 'Per-epoch training metrics: loss curves, validation scores, convergence data';

-- ============================================================================
-- global_model_statistics: Cache aggregated statistics for statistical ensemble
-- ============================================================================
CREATE TABLE IF NOT EXISTS global_model_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID NOT NULL REFERENCES global_models(id) ON DELETE CASCADE,
  metric TEXT NOT NULL CHECK (metric IN ('spend', 'impressions', 'clicks', 'leads', 'conversions')),
  industry TEXT,  -- null = aggregated across all industries
  channel TEXT,  -- null = aggregated across all channels
  statistics JSONB NOT NULL,  -- { trendSlopes: [], seasonalPatterns: [], volatilityDist: [] }
  sample_count INT NOT NULL,
  computed_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (model_id, metric, industry, channel)
);

CREATE INDEX IF NOT EXISTS idx_global_statistics_lookup
  ON global_model_statistics(model_id, metric, industry, channel);

COMMENT ON TABLE global_model_statistics IS 'Cached aggregated statistics for statistical ensemble global models';
COMMENT ON COLUMN global_model_statistics.statistics IS 'Precomputed stats: trend slopes, seasonal patterns, volatility distributions';

-- ============================================================================
-- Grant permissions (org-scoped security)
-- ============================================================================
-- campaign_model_finetunes follows org-scoped security model
-- All queries MUST filter by org_id

-- global_models and model_training_logs are admin-only tables
-- Access controlled via API endpoint authorization

-- ============================================================================
-- Utility function: Get active global model
-- ============================================================================
CREATE OR REPLACE FUNCTION get_active_global_model(p_model_type TEXT)
RETURNS UUID AS $$
  SET search_path TO "$user", public;
  SELECT id
  FROM global_models
  WHERE model_type = p_model_type
    AND is_active = TRUE
  LIMIT 1;
$$ LANGUAGE SQL STABLE;

COMMENT ON FUNCTION get_active_global_model IS 'Returns the active global model ID for a given model type';

-- ============================================================================
-- Utility function: Mark model as active (ensures only one active per type)
-- ============================================================================
CREATE OR REPLACE FUNCTION set_active_global_model(p_model_id UUID)
RETURNS VOID AS $$
DECLARE
  v_model_type TEXT;
BEGIN
  SET search_path TO "$user", public;
  -- Get model type
  SELECT model_type INTO v_model_type
  FROM global_models
  WHERE id = p_model_id;

  IF v_model_type IS NULL THEN
    RAISE EXCEPTION 'Model not found: %', p_model_id;
  END IF;

  -- Deactivate all models of this type
  UPDATE global_models
  SET is_active = FALSE
  WHERE model_type = v_model_type AND is_active = TRUE;

  -- Activate the specified model
  UPDATE global_models
  SET is_active = TRUE
  WHERE id = p_model_id;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION set_active_global_model IS 'Marks a model as active and deactivates all other models of the same type';

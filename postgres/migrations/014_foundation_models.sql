-- Migration: 014_foundation_models
-- Description: Add tables for foundation model integration (TimeGPT, Chronos)
-- Created: 2025-10-26
-- Related to: BenchBot_Foundation_Models_Spec.md

-- ============================================================================
-- foundation_model_usage: Track all foundation model API calls
-- ============================================================================
CREATE TABLE IF NOT EXISTS foundation_model_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('spend', 'impressions', 'clicks', 'leads', 'conversions')),
  provider TEXT NOT NULL CHECK (provider IN ('timegpt', 'chronos')),
  horizon_days INT NOT NULL CHECK (horizon_days > 0),
  api_cost_usd NUMERIC(10, 4),  -- Cost in USD (null for free providers like Chronos)
  tokens_used INT,  -- For token-based pricing
  latency_ms INT,
  forecasted_values JSONB NOT NULL,
  confidence_intervals JSONB,  -- { "lower": [...], "upper": [...] }
  error_message TEXT,
  cache_hit BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_foundation_usage_org
  ON foundation_model_usage(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_foundation_usage_provider
  ON foundation_model_usage(provider, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_foundation_usage_campaign
  ON foundation_model_usage(org_id, campaign_id, metric);

COMMENT ON TABLE foundation_model_usage IS 'Tracks all foundation model API calls for cost monitoring and analytics';
COMMENT ON COLUMN foundation_model_usage.api_cost_usd IS 'Cost in USD, null for free providers (e.g., Chronos)';
COMMENT ON COLUMN foundation_model_usage.cache_hit IS 'True if forecast was served from cache (no API call made)';

-- ============================================================================
-- foundation_model_budgets: Monthly budget limits per org
-- ============================================================================
CREATE TABLE IF NOT EXISTS foundation_model_budgets (
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('timegpt', 'chronos', 'all')),
  monthly_budget_usd NUMERIC(10, 2) NOT NULL CHECK (monthly_budget_usd >= 0),
  current_spend_usd NUMERIC(10, 2) DEFAULT 0 CHECK (current_spend_usd >= 0),
  last_reset_at TIMESTAMPTZ DEFAULT now(),
  alert_threshold_percent INT DEFAULT 80 CHECK (alert_threshold_percent BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (org_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_foundation_budgets_org
  ON foundation_model_budgets(org_id);

COMMENT ON TABLE foundation_model_budgets IS 'Monthly budget limits for foundation model usage per org';
COMMENT ON COLUMN foundation_model_budgets.alert_threshold_percent IS 'Send alert when spend reaches this % of budget (default 80%)';

-- ============================================================================
-- foundation_model_config: Provider configuration per org
-- ============================================================================
CREATE TABLE IF NOT EXISTS foundation_model_config (
  org_id TEXT PRIMARY KEY REFERENCES orgs(org_id) ON DELETE CASCADE,
  preferred_provider TEXT CHECK (preferred_provider IN ('timegpt', 'chronos', 'auto')),
  timegpt_enabled BOOLEAN DEFAULT TRUE,
  chronos_enabled BOOLEAN DEFAULT TRUE,
  max_data_points_threshold INT DEFAULT 10 CHECK (max_data_points_threshold > 0),
  cache_ttl_hours INT DEFAULT 24 CHECK (cache_ttl_hours > 0),
  rate_limit_per_hour INT DEFAULT 100 CHECK (rate_limit_per_hour > 0),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

COMMENT ON TABLE foundation_model_config IS 'Foundation model configuration and preferences per org';
COMMENT ON COLUMN foundation_model_config.preferred_provider IS 'Preferred provider: timegpt, chronos, or auto (automatic selection)';
COMMENT ON COLUMN foundation_model_config.max_data_points_threshold IS 'Use foundation models only when campaign has fewer than N data points';

-- ============================================================================
-- foundation_model_cache: Cache forecast results
-- ============================================================================
CREATE TABLE IF NOT EXISTS foundation_model_cache (
  cache_key TEXT PRIMARY KEY,  -- Hash of: org_id:campaign_id:metric:horizon:data_hash
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  forecasted_values JSONB NOT NULL,
  confidence_intervals JSONB,
  metadata JSONB,  -- { "latencyMs": 450, "tokensUsed": 100 }
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_foundation_cache_org
  ON foundation_model_cache(org_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_foundation_cache_expires
  ON foundation_model_cache(expires_at);

COMMENT ON TABLE foundation_model_cache IS 'Caches foundation model forecasts to reduce API calls and costs';
COMMENT ON COLUMN foundation_model_cache.cache_key IS 'SHA256 hash of: org_id:campaign_id:metric:horizon:data_hash';

-- ============================================================================
-- Utility Functions
-- ============================================================================

/**
 * Get current budget status for an org
 */
CREATE OR REPLACE FUNCTION get_budget_status(
  p_org_id TEXT,
  p_provider TEXT DEFAULT 'all'
)
RETURNS TABLE(
  monthly_budget_usd NUMERIC,
  current_spend_usd NUMERIC,
  remaining_usd NUMERIC,
  percent_used NUMERIC,
  is_exceeded BOOLEAN
) AS $$
BEGIN
  SET search_path TO "$user", public;
  RETURN QUERY
  SELECT
    b.monthly_budget_usd,
    b.current_spend_usd,
    b.monthly_budget_usd - b.current_spend_usd AS remaining_usd,
    ROUND((b.current_spend_usd / NULLIF(b.monthly_budget_usd, 0)) * 100, 2) AS percent_used,
    b.current_spend_usd >= b.monthly_budget_usd AS is_exceeded
  FROM foundation_model_budgets b
  WHERE b.org_id = p_org_id
    AND b.provider = p_provider;
END;
$$ LANGUAGE plpgsql;

/**
 * Track API usage and update budget
 */
CREATE OR REPLACE FUNCTION track_foundation_model_usage(
  p_org_id TEXT,
  p_provider TEXT,
  p_cost_usd NUMERIC
)
RETURNS VOID AS $$
BEGIN
  SET search_path TO "$user", public;
  -- Update current spend
  UPDATE foundation_model_budgets
  SET
    current_spend_usd = current_spend_usd + COALESCE(p_cost_usd, 0),
    updated_at = now()
  WHERE org_id = p_org_id
    AND provider = p_provider;

  -- If no budget exists, create default
  IF NOT FOUND THEN
    INSERT INTO foundation_model_budgets (
      org_id, provider, monthly_budget_usd, current_spend_usd
    )
    VALUES (
      p_org_id, p_provider, 100, COALESCE(p_cost_usd, 0)
    );
  END IF;
END;
$$ LANGUAGE plpgsql;

/**
 * Reset monthly budgets (called by cron on 1st of month)
 */
CREATE OR REPLACE FUNCTION reset_monthly_budgets()
RETURNS TABLE(
  org_id TEXT,
  provider TEXT,
  previous_spend NUMERIC,
  budget_usd NUMERIC
) AS $$
BEGIN
  SET search_path TO "$user", public;
  RETURN QUERY
  UPDATE foundation_model_budgets
  SET
    current_spend_usd = 0,
    last_reset_at = now(),
    updated_at = now()
  WHERE DATE_TRUNC('month', last_reset_at) < DATE_TRUNC('month', now())
  RETURNING
    foundation_model_budgets.org_id,
    foundation_model_budgets.provider,
    foundation_model_budgets.current_spend_usd AS previous_spend,
    foundation_model_budgets.monthly_budget_usd AS budget_usd;
END;
$$ LANGUAGE plpgsql;

/**
 * Clean expired cache entries
 */
CREATE OR REPLACE FUNCTION clean_expired_cache()
RETURNS INT AS $$
DECLARE
  deleted_count INT;
BEGIN
  SET search_path TO "$user", public;
  DELETE FROM foundation_model_cache
  WHERE expires_at < now();

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Grant permissions (org-scoped security)
-- ============================================================================
-- All tables follow BenchBot's org-scoped security model
-- All queries MUST filter by org_id

-- ============================================================================
-- Initial data for existing orgs
-- ============================================================================

-- Create default budgets for all existing orgs
INSERT INTO foundation_model_budgets (org_id, provider, monthly_budget_usd)
SELECT
  org_id,
  'all' AS provider,
  100 AS monthly_budget_usd
FROM orgs
ON CONFLICT (org_id, provider) DO NOTHING;

-- Create default config for all existing orgs
INSERT INTO foundation_model_config (org_id, preferred_provider)
SELECT
  org_id,
  'auto' AS preferred_provider
FROM orgs
ON CONFLICT (org_id) DO NOTHING;

COMMENT ON FUNCTION get_budget_status IS 'Returns current budget status for an org and provider';
COMMENT ON FUNCTION track_foundation_model_usage IS 'Tracks API usage and updates budget spend';
COMMENT ON FUNCTION reset_monthly_budgets IS 'Resets monthly budgets on 1st of month (called by cron)';
COMMENT ON FUNCTION clean_expired_cache IS 'Removes expired cache entries';

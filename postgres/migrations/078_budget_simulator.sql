-- 078_budget_simulator.sql
-- Budget Reallocation Simulator Schema
--
-- Stores saved scenarios for what-if budget reallocation analysis.
-- Users can save, load, and compare different budget allocation strategies.

-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Budget scenarios table
CREATE TABLE IF NOT EXISTS budget_scenarios (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,

  -- Current state snapshot at time of scenario creation
  current_total_budget NUMERIC(18,2) NOT NULL,
  current_allocation JSONB NOT NULL DEFAULT '[]',
  -- Format: [{ platform, budget, budgetShare, conversions, cpa, roas }]

  -- Proposed state (user's reallocation)
  proposed_total_budget NUMERIC(18,2) NOT NULL,
  proposed_allocation JSONB NOT NULL DEFAULT '[]',
  -- Format: [{ platform, budget, budgetShare }]

  -- Simulation results
  projected_outcomes JSONB NOT NULL DEFAULT '[]',
  -- Format: [{ platform, projectedConversions, projectedCPA, projectedROAS, confidence, warnings }]

  total_projected_conversions NUMERIC(18,4),
  total_projected_revenue NUMERIC(18,4),

  -- Simulation metadata
  simulation_model TEXT NOT NULL DEFAULT 'efficiency_curve'
    CHECK (simulation_model IN ('linear', 'efficiency_curve', 'forecast_integrated')),
  overall_confidence NUMERIC(5,4),
  warnings JSONB DEFAULT '[]',

  -- Date range the scenario was based on
  date_range_start DATE,
  date_range_end DATE,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Tracking if scenario was actually applied
  is_applied BOOLEAN DEFAULT false,
  applied_at TIMESTAMPTZ,
  applied_by TEXT
);

-- Index for listing user's scenarios
CREATE INDEX IF NOT EXISTS idx_budget_scenarios_user_lookup
  ON budget_scenarios(org_id, user_id, created_at DESC);

-- Index for finding applied scenarios
CREATE INDEX IF NOT EXISTS idx_budget_scenarios_applied
  ON budget_scenarios(org_id, is_applied, applied_at DESC)
  WHERE is_applied = true;

-- Index for date range filtering
CREATE INDEX IF NOT EXISTS idx_budget_scenarios_date_range
  ON budget_scenarios(org_id, date_range_start, date_range_end);

-- Update trigger for updated_at
CREATE OR REPLACE FUNCTION update_budget_scenarios_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS budget_scenarios_updated_at ON budget_scenarios;
CREATE TRIGGER budget_scenarios_updated_at
  BEFORE UPDATE ON budget_scenarios
  FOR EACH ROW
  EXECUTE FUNCTION update_budget_scenarios_updated_at();

-- Comment on table
COMMENT ON TABLE budget_scenarios IS 'Stores saved budget reallocation scenarios for what-if analysis';
COMMENT ON COLUMN budget_scenarios.simulation_model IS 'Model used: linear (simple), efficiency_curve (diminishing returns), forecast_integrated (ML-based)';
COMMENT ON COLUMN budget_scenarios.is_applied IS 'Whether user actually implemented this scenario';

-- Add CRPS support columns to forecast accuracy samples

ALTER TABLE forecast_accuracy_samples
  ADD COLUMN IF NOT EXISTS actual_total NUMERIC(18,6),
  ADD COLUMN IF NOT EXISTS forecast_total_p10 NUMERIC(18,6),
  ADD COLUMN IF NOT EXISTS forecast_total_p50 NUMERIC(18,6),
  ADD COLUMN IF NOT EXISTS forecast_total_p90 NUMERIC(18,6),
  ADD COLUMN IF NOT EXISTS crps NUMERIC(18,6);

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_samples_crps
  ON forecast_accuracy_samples (org_id, metric, horizon_days)
  WHERE crps IS NOT NULL;

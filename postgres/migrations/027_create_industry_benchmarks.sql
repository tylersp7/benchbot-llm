-- This migration creates the industry_benchmarks table for storing aggregated performance data.

CREATE TABLE IF NOT EXISTS industry_benchmarks (
  id SERIAL PRIMARY KEY,
  industry TEXT NOT NULL,
  geo TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  p25 DOUBLE PRECISION,
  p50 DOUBLE PRECISION,
  p75 DOUBLE PRECISION,
  p90 DOUBLE PRECISION,
  average DOUBLE PRECISION,
  sample_size INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (industry, geo, metric_type)
);


-- Create a trigger to call the function before any update on the industry_benchmarks table
DROP TRIGGER IF EXISTS set_timestamp ON industry_benchmarks;
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON industry_benchmarks
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

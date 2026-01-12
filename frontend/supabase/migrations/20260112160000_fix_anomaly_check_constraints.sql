-- Migration: Fix anomaly check constraints to match TypeScript types
-- Purpose: Align database constraints with anomaly-detection.ts type definitions

-- ============================================================================
-- 1. Drop existing check constraints on detected_anomalies
-- ============================================================================
ALTER TABLE detected_anomalies DROP CONSTRAINT IF EXISTS detected_anomalies_anomaly_type_check;
ALTER TABLE detected_anomalies DROP CONSTRAINT IF EXISTS detected_anomalies_severity_check;

-- ============================================================================
-- 2. Add new check constraints matching TypeScript AnomalyType and AnomalySeverity
-- TypeScript types from lib/server/anomaly-detection.ts:
--   AnomalyType = "spike" | "drop" | "trend_break" | "outlier" | "pattern_deviation" | "missing_data"
--   AnomalySeverity = "critical" | "warning" | "info"
-- ============================================================================
ALTER TABLE detected_anomalies
  ADD CONSTRAINT detected_anomalies_anomaly_type_check
  CHECK (anomaly_type IN ('spike', 'drop', 'trend_break', 'trend_change', 'outlier', 'pattern_deviation', 'missing_data'));

ALTER TABLE detected_anomalies
  ADD CONSTRAINT detected_anomalies_severity_check
  CHECK (severity IN ('critical', 'high', 'medium', 'low', 'warning', 'info'));

-- Note: Including both old values (trend_change, high, medium, low) and new values
-- for backwards compatibility with any existing data

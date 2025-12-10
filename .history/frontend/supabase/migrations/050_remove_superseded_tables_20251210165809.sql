-- Migration 050: Remove superseded public_data_points table
-- Reason: Superseded by ext_signals and ext_series_points (external signals architecture)
-- See: docs/ORPHANED_TABLES.md for full analysis

-- Drop table if exists (no writers, safe to remove)
DROP TABLE IF EXISTS public_data_points CASCADE;

-- Add schema comment documenting replacement
COMMENT ON TABLE ext_signals IS 'External signals (Google Trends, FRED, etc.) - replaces deprecated public_data_points table';
COMMENT ON TABLE ext_series_points IS 'Time series points for external signals - replaces deprecated public_data_points table';

-- This migration removes the redundant facts_daily table.
-- The normalized_metrics_unified table will now serve as the single source of truth for daily aggregated data.

DROP TABLE IF EXISTS facts_daily CASCADE;

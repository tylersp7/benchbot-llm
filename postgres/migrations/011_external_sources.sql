-- Expand external source enum to include cheap-mode adapters

ALTER TABLE ext_fetch_runs
  DROP CONSTRAINT IF EXISTS ext_fetch_runs_source_check;

ALTER TABLE ext_fetch_runs
  ADD CONSTRAINT ext_fetch_runs_source_check
  CHECK (source IN (
    'semrush',
    'gtrends',
    'moz',
    'ahrefs',
    'similarweb',
    'calendar',
    'curated',
    'wikipedia',
    'gdelt',
    'internal'
  ));

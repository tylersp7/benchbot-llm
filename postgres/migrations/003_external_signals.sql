-- BenchBot External Signals schema
-- Derived from BenchBot_ExternalDB_Spec.md

CREATE TABLE IF NOT EXISTS ext_term_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('brand','category')),
  terms TEXT[] NOT NULL,
  geo TEXT,
  category_label TEXT,
  hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, hash)
);

CREATE TABLE IF NOT EXISTS ext_fetch_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('semrush','gtrends','moz','ahrefs','similarweb','calendar','curated')),
  week_end DATE NOT NULL,
  term_set_id UUID REFERENCES ext_term_sets(id) ON DELETE SET NULL,
  params JSONB,
  status TEXT NOT NULL CHECK (status IN ('queued','success','error')) DEFAULT 'queued',
  error_message TEXT,
  fetched_at TIMESTAMPTZ,
  raw_sample JSONB,
  UNIQUE (org_id, source, week_end, term_set_id)
);

CREATE TABLE IF NOT EXISTS ext_signals (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES ext_fetch_runs(id) ON DELETE CASCADE,
  metric TEXT NOT NULL CHECK (metric IN (
    'demand_index','category_interest','brand_interest',
    'competitiveness','visibility','traffic_share','seasonality'
  )),
  label TEXT NOT NULL,
  value NUMERIC(8,6),
  change_wk NUMERIC(8,6),
  change_yr NUMERIC(8,6),
  reliability TEXT CHECK (reliability IN ('high','medium','low')),
  ts DATE NOT NULL,
  raw JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (run_id, metric)
);

CREATE INDEX IF NOT EXISTS ext_signals_org_week ON ext_signals(org_id, ts, metric);

CREATE TABLE IF NOT EXISTS ext_series_points (
  id BIGSERIAL PRIMARY KEY,
  run_id UUID NOT NULL REFERENCES ext_fetch_runs(id) ON DELETE CASCADE,
  ts DATE NOT NULL,
  value NUMERIC(18,6) NOT NULL,
  UNIQUE (run_id, ts)
);

CREATE INDEX IF NOT EXISTS ext_series_points_run_ts ON ext_series_points(run_id, ts);

CREATE TABLE IF NOT EXISTS ext_annotations (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES ext_fetch_runs(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_signal_links (
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES ext_fetch_runs(id) ON DELETE CASCADE,
  PRIMARY KEY (report_id, run_id)
);

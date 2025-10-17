-- BenchBot supporting tables for quality flags, attribution, FX, cohorts, experiments, templates, LLM cache, job ledger
-- Derived from BenchBot_DBTables_Spec.md

CREATE TABLE IF NOT EXISTS data_quality_flags (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('org','account','campaign','metric')),
  scope_id BIGINT,
  metric TEXT,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info','warn','block')),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_quality_flags_org_period ON data_quality_flags(org_id, period_start, period_end);

CREATE TABLE IF NOT EXISTS attribution_rules (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  pattern JSONB NOT NULL,
  channel TEXT NOT NULL,
  priority INT NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attribution_rules_org_priority ON attribution_rules(org_id, priority DESC);

CREATE TABLE IF NOT EXISTS fx_rates (
  as_of DATE NOT NULL,
  from_ccy TEXT NOT NULL,
  to_ccy TEXT NOT NULL,
  rate NUMERIC(18,8) NOT NULL,
  PRIMARY KEY (as_of, from_ccy, to_ccy)
);

CREATE TABLE IF NOT EXISTS cost_adjustments (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  effective_from DATE NOT NULL,
  effective_to DATE,
  kind TEXT NOT NULL CHECK (kind IN ('platform_fee','agency_fee','tooling','rebate')),
  percentage NUMERIC(6,4),
  flat NUMERIC(18,4),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cost_adjustments_org_dates ON cost_adjustments(org_id, effective_from, COALESCE(effective_to, effective_from));

CREATE TABLE IF NOT EXISTS experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hypothesis TEXT,
  start_date DATE NOT NULL,
  end_date DATE,
  primary_metric TEXT DEFAULT 'cvr',
  status TEXT NOT NULL CHECK (status IN ('planned','running','paused','complete')) DEFAULT 'running',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS experiment_assignments (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  campaign_id BIGINT REFERENCES dim_campaigns(id) ON DELETE SET NULL,
  variant TEXT NOT NULL CHECK (variant IN ('A','B','C')),
  UNIQUE (experiment_id, campaign_id)
);

CREATE TABLE IF NOT EXISTS cohorts (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  criteria JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cohort_memberships (
  cohort_id BIGINT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  campaign_id BIGINT NOT NULL REFERENCES dim_campaigns(id) ON DELETE CASCADE,
  PRIMARY KEY (cohort_id, campaign_id)
);

CREATE TABLE IF NOT EXISTS report_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT REFERENCES orgs(org_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  definition JSONB NOT NULL,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS report_templates_org ON report_templates(org_id, is_default DESC);

CREATE TABLE IF NOT EXISTS llm_prompt_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  prompt TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (name, version)
);

CREATE TABLE IF NOT EXISTS llm_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  prompt_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  input_ref TEXT,
  input_hash TEXT NOT NULL,
  output JSONB,
  token_usage JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, prompt_name, prompt_version, input_hash)
);
CREATE INDEX IF NOT EXISTS llm_runs_org_prompt ON llm_runs(org_id, prompt_name, created_at DESC);

CREATE TABLE IF NOT EXISTS job_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued','running','success','error')) DEFAULT 'queued',
  payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS job_ledger_org_kind ON job_ledger(org_id, kind, created_at DESC);


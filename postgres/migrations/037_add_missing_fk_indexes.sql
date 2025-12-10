-- Add missing indexes for foreign keys identified by Supabase advisory.
-- These indexes improve performance for JOINs and WHERE clauses on FKs.

-- audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON public.audit_log (user_id);

-- cohort_memberships
CREATE INDEX IF NOT EXISTS idx_cohort_memberships_campaign_id ON public.cohort_memberships (campaign_id);

-- cohorts
CREATE INDEX IF NOT EXISTS idx_cohorts_org_id ON public.cohorts (org_id);

-- csv_uploads
CREATE INDEX IF NOT EXISTS idx_csv_uploads_org_id ON public.csv_uploads (org_id);
CREATE INDEX IF NOT EXISTS idx_csv_uploads_user_id ON public.csv_uploads (user_id);

-- dim_campaigns
CREATE INDEX IF NOT EXISTS idx_dim_campaigns_account_id ON public.dim_campaigns (account_id);

-- experiment_assignments
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_campaign_id ON public.experiment_assignments (campaign_id);
CREATE INDEX IF NOT EXISTS idx_experiment_assignments_org_id ON public.experiment_assignments (org_id);

-- experiments
CREATE INDEX IF NOT EXISTS idx_experiments_org_id ON public.experiments (org_id);

-- ext_annotations
CREATE INDEX IF NOT EXISTS idx_ext_annotations_org_id ON public.ext_annotations (org_id);
CREATE INDEX IF NOT EXISTS idx_ext_annotations_run_id ON public.ext_annotations (run_id);

-- ext_fetch_runs
CREATE INDEX IF NOT EXISTS idx_ext_fetch_runs_term_set_id ON public.ext_fetch_runs (term_set_id);

-- forecast_accuracy_samples
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_samples_run_id ON public.forecast_accuracy_samples (run_id);

-- forecast_runs
CREATE INDEX IF NOT EXISTS idx_forecast_runs_created_by ON public.forecast_runs (created_by);

-- memberships
CREATE INDEX IF NOT EXISTS idx_memberships_user_id ON public.memberships (user_id);

-- metric_mapping
CREATE INDEX IF NOT EXISTS idx_metric_mapping_data_source_id ON public.metric_mapping (data_source_id);
CREATE INDEX IF NOT EXISTS idx_metric_mapping_upload_id ON public.metric_mapping (upload_id);

-- normalized_metrics_unified
CREATE INDEX IF NOT EXISTS idx_normalized_metrics_unified_source_provider_id ON public.normalized_metrics_unified (source_provider_id);

-- org_provider_connections
CREATE INDEX IF NOT EXISTS idx_org_provider_connections_provider_id ON public.org_provider_connections (provider_id);

-- raw_imported_metrics
CREATE INDEX IF NOT EXISTS idx_raw_imported_metrics_provider_id ON public.raw_imported_metrics (provider_id);

-- report_signal_links
CREATE INDEX IF NOT EXISTS idx_report_signal_links_run_id ON public.report_signal_links (run_id);

-- reports
CREATE INDEX IF NOT EXISTS idx_reports_created_by ON public.reports (created_by);

-- user_onboarding_answers
CREATE INDEX IF NOT EXISTS idx_user_onboarding_answers_org_id ON public.user_onboarding_answers (org_id);
CREATE INDEX IF NOT EXISTS idx_user_onboarding_answers_user_id ON public.user_onboarding_answers (user_id);

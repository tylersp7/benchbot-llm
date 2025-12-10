-- Drop unused indexes identified by Supabase advisory.
-- These indexes have been identified as never used and are candidates for removal
-- to improve write performance and reduce database size.

-- public.cost_adjustments
DROP INDEX IF EXISTS cost_adjustments_org_dates;

-- public.normalized_metrics_unified
DROP INDEX IF EXISTS normalized_org_channel_idx;
DROP INDEX IF EXISTS normalized_metric_type_idx;

-- public.csv_rows_staging
DROP INDEX IF EXISTS idx_csv_rows_staging_upload_id;

-- public.user_dashboard_widgets
DROP INDEX IF EXISTS idx_user_dashboard_widgets_org_id;

-- public.public_data_categories
DROP INDEX IF EXISTS idx_public_data_categories_key;

-- public.forecast_series_points
DROP INDEX IF EXISTS idx_forecast_series_points_run_day;

-- public.public_data_points
DROP INDEX IF EXISTS idx_public_data_points_geo_date;

-- public.ext_signals
DROP INDEX IF EXISTS ext_signals_org_week;

-- public.ext_series_points
DROP INDEX IF EXISTS ext_series_points_run_ts;
DROP INDEX IF EXISTS ext_series_points_day_brin;

-- public.attribution_rules
DROP INDEX IF EXISTS attribution_rules_org_priority;

-- public.report_templates
DROP INDEX IF EXISTS report_templates_org;

-- public.geo_metrics
DROP INDEX IF EXISTS idx_geo_metrics_org_geo_date;

-- public.llm_runs
DROP INDEX IF EXISTS llm_runs_org_prompt;

-- public.audit_log
DROP INDEX IF EXISTS idx_audit_log_org_created_at;

-- public.forecast_interval_tuning
DROP INDEX IF EXISTS idx_forecast_interval_tuning_org_metric;

-- public.forecast_accuracy_samples
DROP INDEX IF EXISTS idx_forecast_accuracy_samples_crps;

-- public.org_geo_weights
DROP INDEX IF EXISTS idx_org_geo_weights_org_metric;

-- public.user_column_mappings
DROP INDEX IF EXISTS idx_user_column_mappings_org_id;
DROP INDEX IF EXISTS idx_user_column_mappings_provider_connection_id;

-- public.global_models
DROP INDEX IF EXISTS idx_global_models_active;
DROP INDEX IF EXISTS idx_global_models_version;
DROP INDEX IF EXISTS idx_global_models_trained_at;

-- public.model_history
DROP INDEX IF EXISTS idx_model_history_org_campaign;
DROP INDEX IF EXISTS idx_model_history_retrain_date;

-- public.forecast_metrics
DROP INDEX IF EXISTS idx_forecast_metrics_org_date;
DROP INDEX IF EXISTS idx_forecast_metrics_run;
DROP INDEX IF EXISTS idx_forecast_metrics_model_performance;

-- public.campaign_model_finetunes
DROP INDEX IF EXISTS idx_campaign_finetunes_org_campaign;
DROP INDEX IF EXISTS idx_campaign_finetunes_global_model;
DROP INDEX IF EXISTS idx_campaign_finetunes_finetuned_at;

-- public.model_training_logs
DROP INDEX IF EXISTS idx_training_logs_model;
DROP INDEX IF EXISTS idx_training_logs_finetune;
DROP INDEX IF EXISTS idx_training_logs_status;
DROP INDEX IF EXISTS idx_training_logs_recent;

-- public.global_model_statistics
DROP INDEX IF EXISTS idx_global_statistics_lookup;

-- public.foundation_model_usage
DROP INDEX IF EXISTS idx_foundation_usage_org;
DROP INDEX IF EXISTS idx_foundation_usage_provider;
DROP INDEX IF EXISTS idx_foundation_usage_campaign;

-- public.foundation_model_budgets
DROP INDEX IF EXISTS idx_foundation_budgets_org;

-- public.foundation_model_cache
DROP INDEX IF EXISTS idx_foundation_cache_org;
DROP INDEX IF EXISTS idx_foundation_cache_expires;

-- public.org_settings
DROP INDEX IF EXISTS idx_org_settings_alert_enabled;

-- public.forecast_accuracy_alerts
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_archived;
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_resolved_unarchived;
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_org;
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_unresolved;
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_unnotified;
DROP INDEX IF EXISTS idx_forecast_accuracy_alerts_severity;

-- public.metric_mapping
DROP INDEX IF EXISTS metric_mapping_org;

-- public.analyst_notes
DROP INDEX IF EXISTS analyst_notes_org; -- Keep analyst_notes_org_created as the primary index
-- Note: analyst_notes_org_created was dropped in 036_drop_duplicate_indexes.sql.
-- So only need to drop analyst_notes_org here if that one wasn't used.
-- Since the advisory listed analyst_notes_org as unused and analyst_notes_org_created as duplicate,
-- I'll drop analyst_notes_org here to cover the unused aspect.

-- public.dashboard_configs
DROP INDEX IF EXISTS dashboard_configs_org;
DROP INDEX IF EXISTS dashboard_configs_org_updated;

-- public.industry_baselines
DROP INDEX IF EXISTS industry_baselines_idx;

-- public.org_provider_connections
DROP INDEX IF EXISTS org_provider_connections_org;

-- public.data_sources
DROP INDEX IF EXISTS data_sources_org_status;

-- public.provider_sync_logs
DROP INDEX IF EXISTS provider_sync_logs_opc;

-- public.public_data_fetch_log
DROP INDEX IF EXISTS public_data_fetch_log_recent;

-- public.orgs
DROP INDEX IF EXISTS idx_orgs_plan_tier;

-- public.raw_imported_metrics
DROP INDEX IF EXISTS raw_imported_metrics_org_provider_idx;
DROP INDEX IF EXISTS raw_imported_metrics_name_idx;
DROP INDEX IF EXISTS raw_imported_metrics_org_date;

-- Enable RLS on all public tables to satisfy security advisory
-- and ensure default-deny posture.

-- 1. Enable RLS on tables identified in security advisory
ALTER TABLE IF EXISTS public.cost_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.csv_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.csv_rows_staging ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.dim_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.dim_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_dashboard_widgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_series_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_accuracy_samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.public_data_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.public_data_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_term_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_fetch_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_series_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.attribution_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.report_signal_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.data_quality_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.fx_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.experiment_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cohort_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.report_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.llm_prompt_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.llm_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.job_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_interval_tuning ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.auth_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ext_competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.org_geo_weights ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_column_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.model_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_model_finetunes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.global_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.model_training_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.global_model_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.foundation_model_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.foundation_model_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.foundation_model_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.foundation_model_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.org_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.forecast_accuracy_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.orgs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.industry_benchmarks ENABLE ROW LEVEL SECURITY;

-- 2. Create basic service_role policies for these tables if they don't exist
-- This ensures the backend (running as service_role) can still access them,
-- while anon/authenticated users are blocked by default RLS (unless specific policies exist).

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'cost_adjustments', 'memberships', 'csv_uploads', 'csv_rows_staging', 'dim_accounts', 'dim_campaigns',
    'user_dashboard_widgets', 'forecast_runs', 'forecast_series_points', 'forecast_accuracy_samples',
    'public_data_categories', 'public_data_points', 'reports', 'ext_term_sets', 'ext_signals', 'ext_fetch_runs',
    'ext_series_points', 'attribution_rules', 'ext_annotations', 'report_signal_links', 'data_quality_flags',
    'fx_rates', 'experiments', 'experiment_assignments', 'cohorts', 'cohort_memberships', 'report_templates',
    'llm_prompt_versions', 'llm_runs', 'job_ledger', 'forecast_interval_tuning', 'auth_policies', 'audit_log',
    'ext_competitors', 'org_geo_weights', 'user_column_mappings', 'model_history', 'forecast_metrics',
    'campaign_model_finetunes', 'global_models', 'model_training_logs', 'global_model_statistics',
    'foundation_model_usage', 'foundation_model_budgets', 'foundation_model_config', 'foundation_model_cache',
    'org_settings', 'forecast_accuracy_alerts', 'orgs', 'user_profiles', 'industry_benchmarks'
  ];
  auth_schema_exists boolean := FALSE;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') INTO auth_schema_exists;

  IF NOT auth_schema_exists THEN
    RAISE WARNING 'Schema "auth" does not exist. Creating RLS policies for service_role only using current_user.';
  END IF;

  FOREACH t IN ARRAY tables LOOP
    BEGIN
      IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
        -- Drop existing policies that might conflict or be malformed
        EXECUTE format('DROP POLICY IF EXISTS "service_role_bypass_%I" ON public.%I;', t, t);
        EXECUTE format('DROP POLICY IF EXISTS "%I_service_role_only" ON public.%I;', t, t);
        
        IF auth_schema_exists THEN
          -- Drop existing policies to avoid duplicates and performance issues
          EXECUTE format('DROP POLICY IF EXISTS "%I_ro" ON public.%I;', t, t);
          EXECUTE format('DROP POLICY IF EXISTS "%I_rw" ON public.%I;', t, t);
          EXECUTE format('DROP POLICY IF EXISTS "%I_all_access" ON public.%I;', t, t);

          -- Create a single policy granting all access for service_role
          EXECUTE format('CREATE POLICY "%I_all_access" ON public.%I USING ((SELECT auth.role()) = ''service_role'') WITH CHECK ((SELECT auth.role()) = ''service_role'');', t, t);
        ELSE
          -- Fallback policy if auth schema doesn't exist, allow access only for the postgres.loqfnxpdokgvencbggvm user
          -- Drop existing policies
          EXECUTE format('DROP POLICY IF EXISTS "%I_service_role_only" ON public.%I;', t, t);
          EXECUTE format('DROP POLICY IF EXISTS "%I_all_access" ON public.%I;', t, t);

          EXECUTE format('CREATE POLICY "%I_all_access" ON public.%I USING (current_user = ''postgres.loqfnxpdokgvencbggvm'') WITH CHECK (current_user = ''postgres.loqfnxpdokgvencbggvm'');', t, t);
        END IF;
      END IF;
    END;
  END LOOP;

  -- Add specific RLS policies for tables identified as having RLS enabled but no policies
  IF auth_schema_exists THEN
    -- Policy for public.data_sources
    EXECUTE 'DROP POLICY IF EXISTS "data_sources_service_role_only" ON public.data_sources;';
    EXECUTE 'CREATE POLICY "data_sources_access" ON public.data_sources
      FOR ALL USING (
        (SELECT auth.role()) = ''service_role''
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = data_sources.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      ) WITH CHECK (
        (SELECT auth.role()) = ''service_role''
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = data_sources.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      );';

    -- Policy for public.metric_mapping
    EXECUTE 'DROP POLICY IF EXISTS "metric_mapping_service_role_only" ON public.metric_mapping;';
    EXECUTE 'CREATE POLICY "metric_mapping_access" ON public.metric_mapping
      FOR ALL USING (
        (SELECT auth.role()) = ''service_role''
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = metric_mapping.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      ) WITH CHECK (
        (SELECT auth.role()) = ''service_role''
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = metric_mapping.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      );';

    -- Policy for public.user_onboarding_answers
    EXECUTE 'DROP POLICY IF EXISTS "user_onboarding_answers_service_role_only" ON public.user_onboarding_answers;';
    EXECUTE 'CREATE POLICY "user_onboarding_answers_access" ON public.user_onboarding_answers
      FOR ALL USING (
        (SELECT auth.role()) = ''service_role''
        OR (user_onboarding_answers.user_id = (SELECT auth.uid())::text)
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = user_onboarding_answers.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      ) WITH CHECK (
        (SELECT auth.role()) = ''service_role''
        OR (user_onboarding_answers.user_id = (SELECT auth.uid())::text)
        OR EXISTS (
          SELECT 1 FROM public.memberships m
          WHERE m.org_id = user_onboarding_answers.org_id AND m.user_id = (SELECT auth.uid())::text
        )
      );';
  END IF;
END $$;

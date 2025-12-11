-- Migration 049: CSV Upload ETL Integration
-- Routes CSV uploads through raw_imported_metrics → normalization pipeline
-- Replaces legacy facts_daily direct insertion path

-- Drop existing merge_upload if present (legacy version)
DROP FUNCTION IF EXISTS merge_upload(uuid);

DO $DO_BLOCK$
BEGIN
  CREATE ROLE authenticated;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END
$DO_BLOCK$;

CREATE OR REPLACE FUNCTION merge_upload(upload_id_param UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $FUNCTION_BLOCK$
DECLARE
  v_org_id text;
  v_raw_payload text;
  v_rows_inserted bigint := 0;
  v_rows_normalized bigint := 0;
  v_header_row text[];
  v_data_rows text[];
  v_row text;
  v_columns text[];
  v_col_count int;
  v_day_col_idx int := NULL;
  v_spend_col_idx int := NULL;
  v_leads_col_idx int := NULL;
  v_conversions_col_idx int := NULL;
  v_day_value text;
  v_spend_value numeric;
  v_leads_value numeric;
  v_conversions_value numeric;
  v_source_provider_id uuid;
BEGIN
  -- Get org_id and raw payload
  SELECT cu.org_id, crs.raw_payload
  INTO v_org_id, v_raw_payload
  FROM csv_uploads cu
  JOIN csv_rows_staging crs ON crs.upload_id = cu.id
  WHERE cu.id = upload_id_param
  LIMIT 1;

  IF v_org_id IS NULL OR v_raw_payload IS NULL THEN
    RAISE EXCEPTION 'Upload not found or missing payload: %', upload_id_param;
  END IF;

  -- Parse CSV into rows (split by newlines)
  v_data_rows := string_to_array(v_raw_payload, E'\n');
  
  IF array_length(v_data_rows, 1) < 2 THEN
    RAISE EXCEPTION 'CSV must have at least header + 1 data row';
  END IF;

  -- Extract header row and normalize column names
  v_header_row := string_to_array(v_data_rows[1], ',');
  v_col_count := array_length(v_header_row, 1);

  -- Find column indices (case-insensitive matching)
  FOR i IN 1..v_col_count LOOP
    CASE lower(trim(both '"' from v_header_row[i]))
      WHEN 'day', 'date' THEN v_day_col_idx := i;
      WHEN 'spend', 'cost' THEN v_spend_col_idx := i;
      WHEN 'leads' THEN v_leads_col_idx := i;
      WHEN 'conversions', 'sales' THEN v_conversions_col_idx := i;
      ELSE NULL;
    END CASE;
  END LOOP;

  IF v_day_col_idx IS NULL THEN
    RAISE EXCEPTION 'CSV must contain a "day" or "date" column';
  END IF;

  -- Get or create csv_upload provider ID for this org
  INSERT INTO providers (org_id, name, provider_type, status)
  VALUES (v_org_id, 'CSV Upload', 'manual', 'active')
  ON CONFLICT (org_id, name) DO UPDATE SET status = 'active'
  RETURNING id INTO v_source_provider_id;

  -- Process data rows (skip header)
  FOR i IN 2..array_length(v_data_rows, 1) LOOP
    v_row := v_data_rows[i];
    
    -- Skip empty rows
    IF trim(v_row) = '' THEN
      CONTINUE;
    END IF;

    v_columns := string_to_array(v_row, ',');
    
    -- Extract values with null safety
    v_day_value := trim(both '"' from v_columns[v_day_col_idx]);
    v_spend_value := CASE 
      WHEN v_spend_col_idx IS NOT NULL THEN 
        NULLIF(trim(both '"' from v_columns[v_spend_col_idx]), '')::numeric 
      ELSE NULL 
    END;
    v_leads_value := CASE 
      WHEN v_leads_col_idx IS NOT NULL THEN 
        NULLIF(trim(both '"' from v_columns[v_leads_col_idx]), '')::numeric 
      ELSE NULL 
    END;
    v_conversions_value := CASE 
      WHEN v_conversions_col_idx IS NOT NULL THEN 
        NULLIF(trim(both '"' from v_columns[v_conversions_col_idx]), '')::numeric 
      ELSE NULL 
    END;

    -- Insert spend metric if present
    IF v_spend_value IS NOT NULL THEN
      INSERT INTO raw_imported_metrics (
        org_id, source_provider_id, metric_name, metric_value, metric_day, source_record_id
      ) VALUES (
        v_org_id, v_source_provider_id, 'spend', v_spend_value, v_day_value::date, 
        upload_id_param::text || '_' || i::text || '_spend'
      )
      ON CONFLICT (org_id, source_record_id) 
      DO UPDATE SET metric_value = EXCLUDED.metric_value;
      
      v_rows_inserted := v_rows_inserted + 1;
    END IF;

    -- Insert leads metric if present
    IF v_leads_value IS NOT NULL THEN
      INSERT INTO raw_imported_metrics (
        org_id, source_provider_id, metric_name, metric_value, metric_day, source_record_id
      ) VALUES (
        v_org_id, v_source_provider_id, 'leads', v_leads_value, v_day_value::date,
        upload_id_param::text || '_' || i::text || '_leads'
      )
      ON CONFLICT (org_id, source_record_id) 
      DO UPDATE SET metric_value = EXCLUDED.metric_value;
      
      v_rows_inserted := v_rows_inserted + 1;
    END IF;

    -- Insert conversions metric if present
    IF v_conversions_value IS NOT NULL THEN
      INSERT INTO raw_imported_metrics (
        org_id, source_provider_id, metric_name, metric_value, metric_day, source_record_id
      ) VALUES (
        v_org_id, v_source_provider_id, 'conversions', v_conversions_value, v_day_value::date,
        upload_id_param::text || '_' || i::text || '_conversions'
      )
      ON CONFLICT (org_id, source_record_id) 
      DO UPDATE SET metric_value = EXCLUDED.metric_value;
      
      v_rows_inserted := v_rows_inserted + 1;
    END IF;
  END LOOP;

  -- Trigger normalization to normalized_metrics_unified
  -- This would be handled by existing normalization.ts code in the app layer
  -- For now we just mark the upload as processed
  UPDATE csv_uploads
  SET processed_at = now()
  WHERE id = upload_id_param;

  RETURN;
END;
$FUNCTION_BLOCK$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION merge_upload(uuid) TO authenticated;

-- Add RLS policy for providers table (if not already present)
DO $DO_BLOCK_RLS$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'providers' AND column_name = 'org_id'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'providers'
        AND policyname = 'Users can view their org providers'
    ) THEN
      CREATE POLICY "Users can view their org providers" ON providers
        FOR SELECT USING (org_id = current_setting('app.current_org_id', TRUE));
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'providers'
        AND policyname = 'Users can insert their org providers'
    ) THEN
      CREATE POLICY "Users can insert their org providers" ON providers
        FOR INSERT WITH CHECK (org_id = current_setting('app.current_org_id', TRUE));
    END IF;
  ELSE
    RAISE NOTICE 'providers.org_id column not found; skipping provider RLS policies';
  END IF;
END $DO_BLOCK_RLS$;
-- Add processed_at column to csv_uploads if not present
DO $DO_BLOCK_COLUMN$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'csv_uploads'
      AND column_name = 'processed_at'
  ) THEN
    ALTER TABLE csv_uploads ADD COLUMN processed_at timestamptz;
  END IF;
END $DO_BLOCK_COLUMN$;

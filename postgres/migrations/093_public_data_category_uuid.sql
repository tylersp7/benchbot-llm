-- Migration: 093_public_data_category_uuid.sql
-- Description: Standardize public_data_categories/public_data_points on UUID ids and enforce FK.
-- Notes: Creates a legacy mapping table when migrating from bigint ids.

DO $$
DECLARE
  categories_id_type TEXT;
  categories_has_id_uuid BOOLEAN;
  categories_has_legacy BOOLEAN;
  pk_name TEXT;
BEGIN
  SELECT data_type INTO categories_id_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'public_data_categories'
    AND column_name = 'id';

  IF categories_id_type IS NULL THEN
    RAISE NOTICE 'public_data_categories not found; skipping UUID migration.';
    RETURN;
  END IF;

  IF categories_id_type <> 'uuid' THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'public_data_categories'
        AND column_name = 'id_uuid'
    ) INTO categories_has_id_uuid;

    IF NOT categories_has_id_uuid THEN
      EXECUTE 'ALTER TABLE public_data_categories ADD COLUMN id_uuid uuid DEFAULT gen_random_uuid()';
    END IF;

    EXECUTE 'UPDATE public_data_categories SET id_uuid = gen_random_uuid() WHERE id_uuid IS NULL';

    EXECUTE '
      CREATE TABLE IF NOT EXISTS public_data_category_id_map (
        legacy_id bigint PRIMARY KEY,
        category_id uuid NOT NULL UNIQUE
      )';

    EXECUTE '
      INSERT INTO public_data_category_id_map (legacy_id, category_id)
      SELECT id, id_uuid FROM public_data_categories
      ON CONFLICT (legacy_id) DO UPDATE SET category_id = EXCLUDED.category_id';

    FOR pk_name IN
      SELECT constraint_name
      FROM information_schema.table_constraints
      WHERE table_schema = 'public'
        AND table_name = 'public_data_categories'
        AND constraint_type = 'PRIMARY KEY'
    LOOP
      EXECUTE format('ALTER TABLE public_data_categories DROP CONSTRAINT %I', pk_name);
    END LOOP;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'public_data_categories'
        AND column_name = 'id_legacy_bigint'
    ) INTO categories_has_legacy;

    IF NOT categories_has_legacy THEN
      EXECUTE 'ALTER TABLE public_data_categories RENAME COLUMN id TO id_legacy_bigint';
      EXECUTE 'ALTER TABLE public_data_categories RENAME COLUMN id_uuid TO id';
    END IF;

    EXECUTE 'ALTER TABLE public_data_categories ADD PRIMARY KEY (id)';
  END IF;
END $$;

DO $$
DECLARE
  points_type TEXT;
  categories_type TEXT;
  points_has_uuid BOOLEAN;
  points_has_legacy BOOLEAN;
BEGIN
  SELECT data_type INTO categories_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'public_data_categories'
    AND column_name = 'id';

  IF categories_type <> 'uuid' THEN
    RAISE NOTICE 'public_data_categories.id is not UUID after migration; skipping public_data_points updates.';
    RETURN;
  END IF;

  SELECT data_type INTO points_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'public_data_points'
    AND column_name = 'category_id';

  IF points_type IS NULL THEN
    EXECUTE $ddl$
      CREATE TABLE public_data_points (
        id BIGSERIAL PRIMARY KEY,
        category_id uuid NOT NULL,
        geo TEXT NOT NULL,
        date DATE NOT NULL,
        value NUMERIC(18,6) NOT NULL,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT now(),
        UNIQUE (category_id, geo, date)
      )
    $ddl$;
  ELSIF points_type <> 'uuid' THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'public_data_points'
        AND column_name = 'category_id_uuid'
    ) INTO points_has_uuid;

    IF NOT points_has_uuid THEN
      EXECUTE 'ALTER TABLE public_data_points ADD COLUMN category_id_uuid uuid';
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = 'public_data_category_id_map'
    ) THEN
      EXECUTE '
        UPDATE public_data_points p
        SET category_id_uuid = m.category_id
        FROM public_data_category_id_map m
        WHERE p.category_id = m.legacy_id';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'public_data_points'
        AND column_name = 'category_id_legacy_bigint'
    ) INTO points_has_legacy;

    IF NOT points_has_legacy THEN
      EXECUTE 'ALTER TABLE public_data_points RENAME COLUMN category_id TO category_id_legacy_bigint';
      EXECUTE 'ALTER TABLE public_data_points RENAME COLUMN category_id_uuid TO category_id';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'public_data_points'
      AND constraint_name = 'public_data_points_category_id_fkey'
  ) THEN
    EXECUTE 'ALTER TABLE public_data_points ADD CONSTRAINT public_data_points_category_id_fkey FOREIGN KEY (category_id) REFERENCES public_data_categories(id) ON DELETE CASCADE';
  END IF;
END $$;

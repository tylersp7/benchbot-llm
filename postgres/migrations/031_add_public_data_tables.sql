-- 031_add_public_data_tables.sql

DROP TABLE IF EXISTS public.public_data_points;
DROP TABLE IF EXISTS public.public_data_categories;

-- Create public_data_categories table
CREATE TABLE IF NOT EXISTS public.public_data_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE, -- e.g. 'bls_unemployment', 'census_household_income', 'fred_cpi', 'gtrends_keyword'
  name TEXT NOT NULL,
  source TEXT NOT NULL,     -- 'bls' | 'census' | 'fred' | 'google_trends' | etc.
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index on category key for faster lookups
CREATE INDEX idx_public_data_categories_key ON public.public_data_categories (key);

-- Create public_data_points table
CREATE TABLE IF NOT EXISTS public.public_data_points (
  id BIGSERIAL PRIMARY KEY,
  category_id UUID NOT NULL REFERENCES public.public_data_categories (id) ON DELETE CASCADE,
  geo_level TEXT NOT NULL,  -- 'zip' | 'county' | 'state' | 'country'
  geo_code TEXT NOT NULL,   -- e.g. '85001', '04013', 'AZ', 'US'
  date DATE NOT NULL,
  value NUMERIC NOT NULL,
  extra JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index for efficient querying of public data points by category, geography, and date
CREATE INDEX idx_public_data_points_geo_date ON public.public_data_points (category_id, geo_level, geo_code, date DESC);

-- Optional: Add Row Level Security (RLS) policies for public data if needed
-- For now, assuming public data is globally accessible.

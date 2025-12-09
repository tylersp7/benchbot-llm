-- This migration creates the user_column_mappings table for storing user-defined CSV column mappings.

CREATE TABLE IF NOT EXISTS user_column_mappings (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider_connection_id UUID REFERENCES provider_connections(id) ON DELETE SET NULL,
  mapping_name TEXT NOT NULL,
  column_mapping JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, mapping_name)
);

-- Add indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_user_column_mappings_org_id ON user_column_mappings(org_id);
CREATE INDEX IF NOT EXISTS idx_user_column_mappings_provider_connection_id ON user_column_mappings(provider_connection_id);

-- Create a function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create a trigger to call the function before any update on the user_column_mappings table
CREATE TRIGGER set_timestamp
BEFORE UPDATE ON user_column_mappings
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

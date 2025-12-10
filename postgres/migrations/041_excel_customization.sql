-- Migration: 041_excel_customization
-- Description: Add configuration column for Excel export customization

ALTER TABLE org_settings ADD COLUMN IF NOT EXISTS excel_config JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN org_settings.excel_config IS 'JSON configuration for Excel exports (colors, sections, logo)';

-- Migration: 043_add_org_branding_settings
-- Description: Add logo_url and brand_primary_color to org_settings table for custom branding

ALTER TABLE org_settings
ADD COLUMN IF NOT EXISTS logo_url TEXT,
ADD COLUMN IF NOT EXISTS brand_primary_color TEXT;

COMMENT ON COLUMN org_settings.logo_url IS 'URL for organization logo for custom branding';
COMMENT ON COLUMN org_settings.brand_primary_color IS 'Primary brand color (e.g., hex code) for custom branding';

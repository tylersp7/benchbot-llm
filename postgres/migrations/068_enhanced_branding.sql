-- Migration: 068_enhanced_branding
-- Description: Enhance org branding with secondary color, favicon, and custom email settings

-- Add enhanced branding columns to org_settings
ALTER TABLE org_settings
ADD COLUMN IF NOT EXISTS brand_secondary_color TEXT,
ADD COLUMN IF NOT EXISTS favicon_url TEXT,
ADD COLUMN IF NOT EXISTS email_from_name TEXT,
ADD COLUMN IF NOT EXISTS email_reply_to TEXT;

COMMENT ON COLUMN org_settings.brand_secondary_color IS 'Secondary brand color for accents (hex code)';
COMMENT ON COLUMN org_settings.favicon_url IS 'URL for custom favicon in white-label reports';
COMMENT ON COLUMN org_settings.email_from_name IS 'Custom sender name for scheduled report emails';
COMMENT ON COLUMN org_settings.email_reply_to IS 'Custom reply-to address for scheduled report emails';

-- Create index for orgs with custom branding (for quick lookups)
CREATE INDEX IF NOT EXISTS idx_org_settings_has_branding
ON org_settings(org_id)
WHERE logo_url IS NOT NULL OR brand_primary_color IS NOT NULL;

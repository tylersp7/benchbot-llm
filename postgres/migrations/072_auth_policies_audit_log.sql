-- Migration: 072_auth_policies_audit_log
-- Description: Database-driven authorization policies and persistent audit logging
-- Source: BenchBot_Fixes.md Section 3 - Auth/Audit DB Hardening
--
-- REASONING:
-- - Move from inline Clerk role checks to DB-driven access control
-- - Enable persistent audit logging for compliance and security
-- - Supports fine-grained per-org policy customization
-- - Integrates with existing lib/server/authz.ts implementation

-- ============================================================================
-- AUTH_POLICIES TABLE
-- ============================================================================
-- Stores authorization policies for resource/action access by role
-- Each org can have custom policies; defaults are seeded below

CREATE TABLE IF NOT EXISTS auth_policies (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  role TEXT NOT NULL,
  resource TEXT NOT NULL,
  action TEXT NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Unique constraint ensures one policy per org/role/resource/action
  CONSTRAINT auth_policies_unique UNIQUE (org_id, role, resource, action)
);

-- Drop FK constraint if it exists (migration 006 created it, but we need '*' for defaults)
ALTER TABLE auth_policies DROP CONSTRAINT IF EXISTS auth_policies_org_id_fkey;

-- Index for fast policy lookups (the most common query pattern)
CREATE INDEX IF NOT EXISTS idx_auth_policies_lookup
ON auth_policies (org_id, role, resource, action);

-- Index for listing all policies for an org
CREATE INDEX IF NOT EXISTS idx_auth_policies_org
ON auth_policies (org_id);

-- Trigger to update updated_at on changes
CREATE OR REPLACE FUNCTION update_auth_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS auth_policies_updated_at ON auth_policies;
CREATE TRIGGER auth_policies_updated_at
  BEFORE UPDATE ON auth_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_auth_policies_updated_at();

COMMENT ON TABLE auth_policies IS 'Database-driven authorization policies for RBAC';
COMMENT ON COLUMN auth_policies.org_id IS 'Organization ID (use ''*'' for global defaults)';
COMMENT ON COLUMN auth_policies.role IS 'Role name: OWNER, ADMIN, ANALYST, VIEWER, CLIENT';
COMMENT ON COLUMN auth_policies.resource IS 'Resource type: report, member, settings, org, dashboard, etc.';
COMMENT ON COLUMN auth_policies.action IS 'Action: view, download, create, update, delete, manage';
COMMENT ON COLUMN auth_policies.allowed IS 'Whether this role can perform this action on this resource';

-- ============================================================================
-- AUDIT_LOG TABLE
-- ============================================================================
-- Persistent audit trail for sensitive actions
-- Supports compliance requirements and security monitoring

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  resource TEXT,
  ref_id TEXT,
  meta JSONB DEFAULT '{}',
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add missing columns if table already exists from older migration
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ip_address INET;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS user_agent TEXT;

-- Index for querying by org (most common pattern)
CREATE INDEX IF NOT EXISTS idx_audit_log_org
ON audit_log (org_id, created_at DESC);

-- Index for querying by user
CREATE INDEX IF NOT EXISTS idx_audit_log_user
ON audit_log (user_id, created_at DESC) WHERE user_id IS NOT NULL;

-- Index for querying by action type
CREATE INDEX IF NOT EXISTS idx_audit_log_action
ON audit_log (action, created_at DESC);

-- Index for querying by resource
CREATE INDEX IF NOT EXISTS idx_audit_log_resource
ON audit_log (resource, ref_id) WHERE resource IS NOT NULL;

-- Index for recent logs queries (full index, as partial with NOW() is not possible)
CREATE INDEX IF NOT EXISTS idx_audit_log_recent
ON audit_log (created_at DESC);

COMMENT ON TABLE audit_log IS 'Persistent audit trail for security and compliance';
COMMENT ON COLUMN audit_log.org_id IS 'Organization ID for multi-tenant isolation';
COMMENT ON COLUMN audit_log.user_id IS 'Clerk user ID who performed the action';
COMMENT ON COLUMN audit_log.action IS 'Action performed: report.view, report.download, member.invite, etc.';
COMMENT ON COLUMN audit_log.resource IS 'Resource type affected: report, member, settings, org';
COMMENT ON COLUMN audit_log.ref_id IS 'Specific resource ID (report_id, member_id, etc.)';
COMMENT ON COLUMN audit_log.meta IS 'Additional context as JSON (format, previous_value, etc.)';
COMMENT ON COLUMN audit_log.ip_address IS 'Client IP address for security auditing';
COMMENT ON COLUMN audit_log.user_agent IS 'Client user agent for device tracking';

-- ============================================================================
-- SEED DEFAULT POLICIES (Global Defaults)
-- ============================================================================
-- These policies apply when no org-specific policy exists
-- org_id = '*' means global default

-- Resource types:
--   report: View/download/generate reports
--   member: Manage organization members
--   settings: Configure organization settings
--   org: Organization-level actions
--   dashboard: Dashboard configuration
--   model: ML model management

-- Actions:
--   view: Read access
--   download: Export/download
--   create: Create new resources
--   update: Modify existing resources
--   delete: Remove resources
--   manage: Full management (includes all above)

-- OWNER permissions (full access to everything)
INSERT INTO auth_policies (org_id, role, resource, action, allowed) VALUES
  ('*', 'OWNER', 'report', 'view', true),
  ('*', 'OWNER', 'report', 'download', true),
  ('*', 'OWNER', 'report', 'create', true),
  ('*', 'OWNER', 'report', 'delete', true),
  ('*', 'OWNER', 'member', 'view', true),
  ('*', 'OWNER', 'member', 'manage', true),
  ('*', 'OWNER', 'settings', 'view', true),
  ('*', 'OWNER', 'settings', 'update', true),
  ('*', 'OWNER', 'org', 'manage', true),
  ('*', 'OWNER', 'org', 'delete', true),
  ('*', 'OWNER', 'dashboard', 'view', true),
  ('*', 'OWNER', 'dashboard', 'update', true),
  ('*', 'OWNER', 'model', 'view', true),
  ('*', 'OWNER', 'model', 'manage', true)
ON CONFLICT (org_id, role, resource, action) DO NOTHING;

-- ADMIN permissions (most access except org deletion and ownership transfer)
INSERT INTO auth_policies (org_id, role, resource, action, allowed) VALUES
  ('*', 'ADMIN', 'report', 'view', true),
  ('*', 'ADMIN', 'report', 'download', true),
  ('*', 'ADMIN', 'report', 'create', true),
  ('*', 'ADMIN', 'report', 'delete', true),
  ('*', 'ADMIN', 'member', 'view', true),
  ('*', 'ADMIN', 'member', 'manage', true),
  ('*', 'ADMIN', 'settings', 'view', true),
  ('*', 'ADMIN', 'settings', 'update', true),
  ('*', 'ADMIN', 'org', 'manage', false),  -- Cannot manage org itself
  ('*', 'ADMIN', 'org', 'delete', false),  -- Cannot delete org
  ('*', 'ADMIN', 'dashboard', 'view', true),
  ('*', 'ADMIN', 'dashboard', 'update', true),
  ('*', 'ADMIN', 'model', 'view', true),
  ('*', 'ADMIN', 'model', 'manage', true)
ON CONFLICT (org_id, role, resource, action) DO NOTHING;

-- ANALYST permissions (create and view reports, view settings)
INSERT INTO auth_policies (org_id, role, resource, action, allowed) VALUES
  ('*', 'ANALYST', 'report', 'view', true),
  ('*', 'ANALYST', 'report', 'download', true),
  ('*', 'ANALYST', 'report', 'create', true),
  ('*', 'ANALYST', 'report', 'delete', false),
  ('*', 'ANALYST', 'member', 'view', true),
  ('*', 'ANALYST', 'member', 'manage', false),
  ('*', 'ANALYST', 'settings', 'view', true),
  ('*', 'ANALYST', 'settings', 'update', false),
  ('*', 'ANALYST', 'org', 'manage', false),
  ('*', 'ANALYST', 'org', 'delete', false),
  ('*', 'ANALYST', 'dashboard', 'view', true),
  ('*', 'ANALYST', 'dashboard', 'update', false),
  ('*', 'ANALYST', 'model', 'view', true),
  ('*', 'ANALYST', 'model', 'manage', false)
ON CONFLICT (org_id, role, resource, action) DO NOTHING;

-- VIEWER permissions (view and download reports only)
INSERT INTO auth_policies (org_id, role, resource, action, allowed) VALUES
  ('*', 'VIEWER', 'report', 'view', true),
  ('*', 'VIEWER', 'report', 'download', true),
  ('*', 'VIEWER', 'report', 'create', false),
  ('*', 'VIEWER', 'report', 'delete', false),
  ('*', 'VIEWER', 'member', 'view', false),
  ('*', 'VIEWER', 'member', 'manage', false),
  ('*', 'VIEWER', 'settings', 'view', false),
  ('*', 'VIEWER', 'settings', 'update', false),
  ('*', 'VIEWER', 'org', 'manage', false),
  ('*', 'VIEWER', 'org', 'delete', false),
  ('*', 'VIEWER', 'dashboard', 'view', true),
  ('*', 'VIEWER', 'dashboard', 'update', false),
  ('*', 'VIEWER', 'model', 'view', false),
  ('*', 'VIEWER', 'model', 'manage', false)
ON CONFLICT (org_id, role, resource, action) DO NOTHING;

-- CLIENT permissions (view own reports only)
INSERT INTO auth_policies (org_id, role, resource, action, allowed) VALUES
  ('*', 'CLIENT', 'report', 'view', true),
  ('*', 'CLIENT', 'report', 'download', true),
  ('*', 'CLIENT', 'report', 'create', false),
  ('*', 'CLIENT', 'report', 'delete', false),
  ('*', 'CLIENT', 'member', 'view', false),
  ('*', 'CLIENT', 'member', 'manage', false),
  ('*', 'CLIENT', 'settings', 'view', false),
  ('*', 'CLIENT', 'settings', 'update', false),
  ('*', 'CLIENT', 'org', 'manage', false),
  ('*', 'CLIENT', 'org', 'delete', false),
  ('*', 'CLIENT', 'dashboard', 'view', true),
  ('*', 'CLIENT', 'dashboard', 'update', false),
  ('*', 'CLIENT', 'model', 'view', false),
  ('*', 'CLIENT', 'model', 'manage', false)
ON CONFLICT (org_id, role, resource, action) DO NOTHING;

-- ============================================================================
-- HELPER FUNCTION: Copy global defaults to new org
-- ============================================================================
-- Call this when creating a new organization to copy default policies

CREATE OR REPLACE FUNCTION copy_default_policies_to_org(target_org_id TEXT)
RETURNS INTEGER AS $$
DECLARE
  copied_count INTEGER;
BEGIN
  INSERT INTO auth_policies (org_id, role, resource, action, allowed)
  SELECT target_org_id, role, resource, action, allowed
  FROM auth_policies
  WHERE org_id = '*'
  ON CONFLICT (org_id, role, resource, action) DO NOTHING;

  GET DIAGNOSTICS copied_count = ROW_COUNT;
  RETURN copied_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION copy_default_policies_to_org IS 'Copy global default policies to a new organization';

-- ============================================================================
-- HELPER FUNCTION: Check policy (for testing/debugging)
-- ============================================================================

CREATE OR REPLACE FUNCTION check_policy(
  p_org_id TEXT,
  p_role TEXT,
  p_resource TEXT,
  p_action TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  result BOOLEAN;
BEGIN
  -- First check org-specific policy
  SELECT allowed INTO result
  FROM auth_policies
  WHERE org_id = p_org_id AND role = p_role AND resource = p_resource AND action = p_action
  LIMIT 1;

  IF FOUND THEN
    RETURN result;
  END IF;

  -- Fall back to global default
  SELECT allowed INTO result
  FROM auth_policies
  WHERE org_id = '*' AND role = p_role AND resource = p_resource AND action = p_action
  LIMIT 1;

  RETURN COALESCE(result, false);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION check_policy IS 'Check if a role has permission for a resource/action (org-specific first, then global)';

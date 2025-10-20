-- BenchBot Auth Policies & Audit Log
-- Implements DB-backed authorization policies and persistent auditing.
-- Derived from BenchBot_Fixes.md (Auth/Audit Hardening).

CREATE TABLE IF NOT EXISTS auth_policies (
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('OWNER','ADMIN','ANALYST','VIEWER','CLIENT')),
  resource TEXT NOT NULL,
  action TEXT NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, role, resource, action)
);

CREATE INDEX IF NOT EXISTS idx_auth_policies_org_resource
  ON auth_policies (org_id, resource);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  user_id TEXT REFERENCES user_profiles(user_id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource TEXT,
  ref_id TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_org_created_at
  ON audit_log (org_id, created_at DESC);

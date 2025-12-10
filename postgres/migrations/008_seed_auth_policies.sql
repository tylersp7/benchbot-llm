-- Seed default authorization policies and ensure new orgs receive them automatically.
-- Derived from BenchBot_Fixes.md (Auth/Audit Hardening follow-up).

CREATE OR REPLACE FUNCTION seed_default_auth_policies(p_org_id TEXT)
RETURNS VOID AS $$
BEGIN
  SET search_path TO "$user", public;
  -- Admin job console (read + retry)
  INSERT INTO auth_policies (org_id, role, resource, action, allowed)
  VALUES
    (p_org_id, 'OWNER', 'admin.jobs', 'read', TRUE),
    (p_org_id, 'OWNER', 'admin.jobs', 'retry', TRUE),
    (p_org_id, 'ADMIN', 'admin.jobs', 'read', TRUE),
    (p_org_id, 'ADMIN', 'admin.jobs', 'retry', TRUE)
  ON CONFLICT (org_id, role, resource, action) DO UPDATE
  SET allowed = EXCLUDED.allowed,
      updated_at = now();
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION seed_default_auth_policies_trigger()
RETURNS TRIGGER AS $$
BEGIN
  SET search_path TO "$user", public;
  PERFORM seed_default_auth_policies(NEW.org_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_seed_auth_policies ON orgs;
CREATE TRIGGER trg_seed_auth_policies
AFTER INSERT ON orgs
FOR EACH ROW
EXECUTE FUNCTION seed_default_auth_policies_trigger();

-- Backfill existing organizations
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN SELECT org_id FROM orgs LOOP
    PERFORM seed_default_auth_policies(rec.org_id);
  END LOOP;
END;
$$;

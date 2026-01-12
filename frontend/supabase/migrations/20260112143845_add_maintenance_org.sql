-- Migration: Add maintenance org record
-- Purpose: Create system org for maintenance jobs to satisfy FK constraint on job_ledger.org_id
-- Related job: refresh-metrics

INSERT INTO orgs (org_id, name, slug)
VALUES ('maintenance', 'System Maintenance', 'maintenance')
ON CONFLICT (org_id) DO NOTHING;

-- Also add 'system' org for cleanup-alerts and other system jobs
INSERT INTO orgs (org_id, name, slug)
VALUES ('system', 'System', 'system')
ON CONFLICT (org_id) DO NOTHING;

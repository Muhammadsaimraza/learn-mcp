-- Step 10: Skills over MCP - per-company playbook settings
-- Stores per-company sales targets, product terms, and sign-off steps used by
-- the company-playbook skill. Runs against shared and enterprise databases.

-- 1. Create company_playbook_settings table scoped by org_id with RLS
CREATE TABLE IF NOT EXISTS company_playbook_settings (
  org_id TEXT PRIMARY KEY,
  sales_targets TEXT NOT NULL DEFAULT '',
  product_terms TEXT NOT NULL DEFAULT '',
  sign_off_steps TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (org_id) REFERENCES tenants(org_id) ON DELETE CASCADE
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS company_playbook_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS company_playbook_settings FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies
DO $$
BEGIN
  DROP POLICY IF EXISTS company_playbook_settings_isolation ON company_playbook_settings;
END $$;
CREATE POLICY company_playbook_settings_isolation ON company_playbook_settings
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON company_playbook_settings TO learn_mcp_connector;

-- 5. Seed default empty settings for existing orgs
INSERT INTO company_playbook_settings (org_id)
SELECT org_id FROM tenants
ON CONFLICT (org_id) DO NOTHING;

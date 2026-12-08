-- Step 07: Multi-tenancy - tenants and company_settings tables
-- Run this migration against both shared and enterprise databases

-- 1. Create tenants table to track which tier each org uses
CREATE TABLE IF NOT EXISTS tenants (
  org_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'shared' CHECK (tier IN ('shared', 'enterprise')),
  hyperdrive_binding TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Create company_settings table for per-company configuration
CREATE TABLE IF NOT EXISTS company_settings (
  org_id TEXT PRIMARY KEY,
  currency TEXT NOT NULL DEFAULT 'USD',
  fiscal_year_start TEXT NOT NULL DEFAULT '01-01',
  sales_threshold NUMERIC(10, 2) NOT NULL DEFAULT 1000.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (org_id) REFERENCES tenants(org_id) ON DELETE CASCADE
);

-- 3. Enable and FORCE ROW LEVEL SECURITY on tenants table
ALTER TABLE IF EXISTS tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS tenants FORCE ROW LEVEL SECURITY;

-- 4. Enable and FORCE ROW LEVEL SECURITY on company_settings table
ALTER TABLE IF EXISTS company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS company_settings FORCE ROW LEVEL SECURITY;

-- 5. Create RLS policies for tenants table
DO $$
BEGIN
  DROP POLICY IF EXISTS tenants_isolation ON tenants;
END $$;
CREATE POLICY tenants_isolation ON tenants
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 6. Create RLS policies for company_settings table
DO $$
BEGIN
  DROP POLICY IF EXISTS company_settings_isolation ON company_settings;
END $$;
CREATE POLICY company_settings_isolation ON company_settings
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 7. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON tenants TO learn_mcp_connector;
GRANT SELECT, INSERT, UPDATE, DELETE ON company_settings TO learn_mcp_connector;

-- 8. Seed default settings for existing orgs
INSERT INTO tenants (org_id, tier)
SELECT DISTINCT org_id, 'shared'
FROM customers
ON CONFLICT (org_id) DO NOTHING;

INSERT INTO company_settings (org_id)
SELECT DISTINCT org_id
FROM tenants
ON CONFLICT (org_id) DO NOTHING;
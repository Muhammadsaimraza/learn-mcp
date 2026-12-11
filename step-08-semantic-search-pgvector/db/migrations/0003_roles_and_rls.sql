-- Step 06: Least-privilege connector role and Row-Level Security
-- Run this migration against the production branch (step-06) as the owner/migration role
-- Idempotent: safe to re-run; uses DROP POLICY IF EXISTS + CREATE POLICY to update definitions

-- 1. Create least-privilege connector role for the Worker (no BYPASSRLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'learn_mcp_connector') THEN
    CREATE ROLE learn_mcp_connector WITH LOGIN NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO learn_mcp_connector;

-- 2. Grant SELECT, INSERT, UPDATE, DELETE on business tables (not TRUNCATE, not ALTER)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  customers,
  categories,
  products,
  orders,
  order_items
TO learn_mcp_connector;

-- 3. Explicitly REVOKE TRUNCATE on business tables (RLS does not apply to TRUNCATE)
REVOKE TRUNCATE ON
  customers,
  categories,
  products,
  orders,
  order_items
FROM learn_mcp_connector;

-- 4. Enable and FORCE ROW LEVEL SECURITY on all business tables
ALTER TABLE IF EXISTS customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS customers FORCE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS categories FORCE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS products FORCE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS orders FORCE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS order_items FORCE ROW LEVEL SECURITY;

-- 5. Create RLS policies for all roles (PUBLIC = all roles including connector)
-- USING/with CHECK use NULLIF(current_setting(...), '') so failing closed when
-- app.tenant_id is NULL or empty string — never leaks across tenants.
-- Idempotent: DROP POLICY IF EXISTS + CREATE POLICY
DO $$
BEGIN
  DROP POLICY IF EXISTS customers_tenant_isolation ON customers;
END $$;
CREATE POLICY customers_tenant_isolation ON customers
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

DO $$
BEGIN
  DROP POLICY IF EXISTS categories_tenant_isolation ON categories;
END $$;
CREATE POLICY categories_tenant_isolation ON categories
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

DO $$
BEGIN
  DROP POLICY IF EXISTS products_tenant_isolation ON products;
END $$;
CREATE POLICY products_tenant_isolation ON products
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

DO $$
BEGIN
  DROP POLICY IF EXISTS orders_tenant_isolation ON orders;
END $$;
CREATE POLICY orders_tenant_isolation ON orders
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

DO $$
BEGIN
  DROP POLICY IF EXISTS order_items_tenant_isolation ON order_items;
END $$;
CREATE POLICY order_items_tenant_isolation ON order_items
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 6. Ensure no SECURITY DEFINER functions exist that could bypass RLS
-- (This migration creates none; if any exist from prior steps, they would need to be dropped)

-- 7. Ensure no non-security_invoker views or materialized views expose cross-tenant data
-- (None created in this step; if any exist, they must be dropped or recreated as security_invoker)

-- 8. Prevent TRUNCATE for owner/migration role too (defense in depth)
-- Note: TRUNCATE bypasses RLS entirely. Neither role should have TRUNCATE on business tables.
REVOKE TRUNCATE ON
  customers,
  categories,
  products,
  orders,
  order_items
FROM CURRENT_USER;
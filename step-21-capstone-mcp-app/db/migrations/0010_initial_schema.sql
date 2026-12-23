-- Stockroom Inventory Initial Schema (Step 21)
-- Multi-tenant schema with org_id isolation on all business tables

-- ============================================================
-- Organizations and Members (auth)
-- ============================================================

CREATE TABLE IF NOT EXISTS organization (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tier TEXT NOT NULL DEFAULT 'shared' CHECK (tier IN ('shared', 'enterprise')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS member (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  organization_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, organization_id)
);

-- ============================================================
-- Business Data (3NF normalized, org_id scoped)
-- ============================================================

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  cost_price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  retail_price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  current_stock INTEGER NOT NULL DEFAULT 0,
  min_stock_level INTEGER NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Row-level security: every query must scope by org_id
-- (enforced via RLS policies set up separately; set_config('app.tenant_id', orgId, true) per transaction)

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_email TEXT,
  phone TEXT,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'delivered', 'canceled')),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_by_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  quantity INTEGER NOT NULL,
  reason TEXT,
  reference_id UUID,
  reference_type TEXT,
  created_by_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Per-Company Settings (cached in KV)
-- ============================================================

CREATE TABLE IF NOT EXISTS company_settings (
  org_id UUID PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'USD',
  fiscal_year_start DATE NOT NULL DEFAULT '2025-01-01',
  low_stock_threshold INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Billing / Stripe integration data
-- ============================================================

CREATE TABLE IF NOT EXISTS company_plans (
  org_id UUID PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro', 'team')),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled')),
  last_event_created INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stripe_processed_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  event_created INTEGER NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stripe_checkout_sessions (
  session_id TEXT PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  target_plan TEXT NOT NULL,
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Audit log (shared, append-only)
-- ============================================================

CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organization(id) ON DELETE SET NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for performance (org_id scoped)
CREATE INDEX IF NOT EXISTS idx_products_org_id ON products(org_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_suppliers_org_id ON suppliers(org_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_org_id ON purchase_orders(org_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_po_id ON order_items(po_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_org_id ON stock_movements(org_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_id ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_company_settings_org_id ON company_settings(org_id);
CREATE INDEX IF NOT EXISTS idx_company_plans_org_id ON company_plans(org_id);

-- Seed data for two sample companies

-- Organization A: Acme Distributors
INSERT INTO organization (id, name, slug, tier, created_at) VALUES ('11111111-1111-4111-8111-111111111111', 'Acme Distributors', 'acme-distributors', 'shared', now());
INSERT INTO member (id, user_id, organization_id, role, created_at) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'user-a-1', '11111111-1111-4111-8111-111111111111', 'owner', now());
INSERT INTO member (id, user_id, organization_id, role, created_at) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'user-a-2', '11111111-1111-4111-8111-111111111111', 'admin', now());

-- Organization B: Banner Retail
INSERT INTO organization (id, name, slug, tier, created_at) VALUES ('22222222-2222-4222-8222-222222222222', 'Banner Retail', 'banner-retail', 'shared', now());
INSERT INTO member (id, user_id, organization_id, role, created_at) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'user-b-1', '22222222-2222-4222-8222-222222222222', 'owner', now());
INSERT INTO member (id, user_id, organization_id, role, created_at) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'user-b-2', '22222222-2222-4222-8222-222222222222', 'admin', now());

-- Insert some sample products for Org A
INSERT INTO products (id, org_id, sku, name, description, cost_price, retail_price, current_stock, min_stock_level, created_at, updated_at) VALUES ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', '11111111-1111-4111-8111-111111111111', 'SKU-001', 'Widget Classic', 'Classic widget for general use', 10.00, 25.00, 100, 5, now(), now());
INSERT INTO products (id, org_id, sku, name, description, cost_price, retail_price, current_stock, min_stock_level, created_at, updated_at) VALUES ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', '11111111-1111-4111-8111-111111111111', 'SKU-002', 'Gadget Pro', 'Professional gadget with advanced features', 25.00, 49.99, 50, 10, now(), now());

-- Insert some sample products for Org B
INSERT INTO products (id, org_id, sku, name, description, cost_price, retail_price, current_stock, min_stock_level, created_at, updated_at) VALUES ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '22222222-2222-4222-8222-222222222222', 'SKU-003', 'Basic Bolt', 'Standard bolt for construction', 5.00, 12.00, 200, 20, now(), now());
INSERT INTO products (id, org_id, sku, name, description, cost_price, retail_price, current_stock, min_stock_level, created_at, updated_at) VALUES ('dddddddd-dddd-4ddd-8ddd-ddddddddddd2', '22222222-2222-4222-8222-222222222222', 'SKU-004', 'Nut Set', 'Complete nut set with various sizes', 8.00, 19.99, 150, 15, now(), now());

-- Grant permissions for the connector role (no BYPASSRLS)
-- These indexes and RLS policies will be applied via set_config in every query


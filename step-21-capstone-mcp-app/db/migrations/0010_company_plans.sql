-- Step 20: Company plans with Stripe integration
-- Stores per-company plan tier, Stripe customer/subscription IDs, and status.
-- Runs against shared and enterprise databases with RLS enabled.

-- 1. Create company_plans table scoped by org_id with RLS
CREATE TABLE IF NOT EXISTS company_plans (
  org_id TEXT PRIMARY KEY,
  plan_tier TEXT NOT NULL CHECK (plan_tier IN ('free', 'pro', 'team')),
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceled', 'past_due')),
  last_event_created BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (org_id) REFERENCES tenants(org_id) ON DELETE CASCADE
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS company_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS company_plans FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies - data is isolated per tenant via app.tenant_id
DO $$
BEGIN
  DROP POLICY IF EXISTS company_plans_isolation ON company_plans;
END $$;
CREATE POLICY company_plans_isolation ON company_plans
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON company_plans TO learn_mcp_connector;

-- 5. Seed default free plan for existing orgs (no Stripe IDs initially)
INSERT INTO company_plans (org_id, plan_tier, status)
SELECT org_id, 'free', 'active'
FROM tenants
ON CONFLICT (org_id) DO NOTHING;

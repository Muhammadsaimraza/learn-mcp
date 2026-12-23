-- Step 20: Stripe checkout sessions table
-- Records Checkout session IDs against company org_ids so webhooks can resolve
-- org_id strictly from this server-recorded table, never from client metadata.

-- 1. Create stripe_checkout_sessions table scoped by org_id with RLS
CREATE TABLE IF NOT EXISTS stripe_checkout_sessions (
  session_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  target_plan TEXT NOT NULL CHECK (target_plan IN ('free', 'pro', 'team')),
  created_by_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (org_id) REFERENCES tenants(org_id) ON DELETE CASCADE
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS stripe_checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS stripe_checkout_sessions FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies
DO $$
BEGIN
  DROP POLICY IF EXISTS stripe_checkout_sessions_isolation ON stripe_checkout_sessions;
END $$;
CREATE POLICY stripe_checkout_sessions_isolation ON stripe_checkout_sessions
  FOR ALL TO PUBLIC
  USING (org_id::text = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id::text = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON stripe_checkout_sessions TO learn_mcp_connector;

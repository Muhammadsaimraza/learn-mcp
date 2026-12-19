-- Step 15: MCP Events extension
-- Creates domain_events and org_event_settings tables for emitting domain events,
-- scoped by org_id with Row-Level Security.

-- 1. Create the domain_events table scoped by org_id
CREATE TABLE IF NOT EXISTS domain_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('order.created', 'sales.threshold_reached')),
  payload JSONB NOT NULL,
  dedup_key TEXT NOT NULL,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, dedup_key)
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS domain_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS domain_events FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies scoped to org_id
DO $$
BEGIN
  DROP POLICY IF EXISTS domain_events_organization_isolation ON domain_events;
END $$;
CREATE POLICY domain_events_organization_isolation ON domain_events
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON domain_events TO learn_mcp_connector;

-- 5. Add comment documenting the table purpose
COMMENT ON TABLE domain_events IS 'Domain events emitted by the MCP server, scoped by organization with Row-Level Security. Each event carries an id and dedup_key for idempotent delivery.';

-- 6. Create the org_event_settings table for per-company event configuration
CREATE TABLE IF NOT EXISTS org_event_settings (
  org_id TEXT PRIMARY KEY,
  monthly_sales_threshold NUMERIC NOT NULL DEFAULT 10000,
  webhook_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Enable and FORCE ROW LEVEL SECURITY on org_event_settings
ALTER TABLE IF EXISTS org_event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS org_event_settings FORCE ROW LEVEL SECURITY;

-- 8. Create RLS policies scoped to org_id
DO $$
BEGIN
  DROP POLICY IF EXISTS org_event_settings_organization_isolation ON org_event_settings;
END $$;
CREATE POLICY org_event_settings_organization_isolation ON org_event_settings
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 9. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON org_event_settings TO learn_mcp_connector;

-- 10. Add comment documenting the table purpose
COMMENT ON TABLE org_event_settings IS 'Per-company event settings: monthly sales threshold and optional webhook URL for event delivery.';

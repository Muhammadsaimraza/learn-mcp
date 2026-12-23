-- Step 20: Stripe processed events table for idempotency
-- Records every Stripe event ID processed so the same event is never applied twice.

-- 1. Create stripe_processed_events table
CREATE TABLE IF NOT EXISTS stripe_processed_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  event_created BIGINT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS stripe_processed_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS stripe_processed_events FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies
DO $$
BEGIN
  DROP POLICY IF EXISTS stripe_processed_events_isolation ON stripe_processed_events;
END $$;
CREATE POLICY stripe_processed_events_isolation ON stripe_processed_events
  FOR ALL TO PUBLIC
  USING (true) -- system-wide idempotency table, not tenant-scoped
  WITH CHECK (true);

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON stripe_processed_events TO learn_mcp_connector;

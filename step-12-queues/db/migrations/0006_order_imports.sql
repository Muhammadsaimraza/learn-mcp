-- Step 12: Background Work with Queues - Order imports table
-- Creates the imports table for tracking CSV imports, scoped by org_id with RLS

-- 1. Create the imports table scoped by org_id
CREATE TABLE IF NOT EXISTS imports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'refused')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  rows_done INTEGER NOT NULL DEFAULT 0,
  rows_failed INTEGER NOT NULL DEFAULT 0,
  failures JSONB NOT NULL DEFAULT '[]'::jsonb,
  refusal_reason TEXT,
  import_id TEXT NOT NULL,
  row_number INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, import_id, row_number)
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS imports FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies scoped to org_id
DO $$
BEGIN
  DROP POLICY IF EXISTS imports_organization_isolation ON imports;
END $$;
CREATE POLICY imports_organization_isolation ON imports
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON imports TO learn_mcp_connector;

-- 5. Add unique constraint on (org_id, import_id, row_number) to prevent duplicates
-- This ensures idempotency: retried queue messages with the same import_id and row_number
-- will not create duplicate orders since the INSERT will conflict on the unique constraint.
--
-- Note: The constraint UNIQUE (org_id, import_id, row_number) above already handles this.
-- When a batch is retried, the same import_id and row_number will conflict,
-- and the INSERT will be silently skipped (ON CONFLICT DO NOTHING pattern in consumer).

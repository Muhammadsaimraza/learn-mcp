-- Step 13: Durable Jobs with Cloudflare Workflows - Sales Reports table
-- Creates the reports table for tracking durable workflow runs, scoped by org_id with RLS

-- 1. Create the reports table scoped by org_id
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  year INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'waiting_approval', 'published', 'refused', 'failed')),
  current_step TEXT,
  summary JSONB DEFAULT '{}'::jsonb,
  error_message TEXT,
  approved_by TEXT,
  refusal_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, year, user_id)
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS reports FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies scoped to org_id
DO $$
BEGIN
  DROP POLICY IF EXISTS reports_organization_isolation ON reports;
END $$;
CREATE POLICY reports_organization_isolation ON reports
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON reports TO learn_mcp_connector;

-- 5. Add comment documenting the table purpose
COMMENT ON TABLE reports IS 'Sales report workflow runs, scoped by organization with Row-Level Security. Each run has a status that progresses from running -> waiting_approval -> published/refused/failed.';

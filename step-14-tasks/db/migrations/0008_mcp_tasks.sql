-- Step 14: MCP Tasks extension
-- Creates the mcp_tasks table for tracking Cloudflare Workflow-backed MCP tasks, scoped by org_id with RLS

-- 1. Create the mcp_tasks table scoped by org_id
CREATE TABLE IF NOT EXISTS mcp_tasks (
  task_id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('working', 'input_required', 'completed', 'failed', 'cancelled')),
  progress_percent INTEGER DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  progress_message TEXT,
  months_requested INTEGER DEFAULT 12,
  elicitation_prompt TEXT,
  result JSONB DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, user_id, task_id)
);

-- 2. Enable and FORCE ROW LEVEL SECURITY
ALTER TABLE IF EXISTS mcp_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS mcp_tasks FORCE ROW LEVEL SECURITY;

-- 3. Create RLS policies scoped to org_id
DO $$
BEGIN
  DROP POLICY IF EXISTS mcp_tasks_organization_isolation ON mcp_tasks;
END $$;
CREATE POLICY mcp_tasks_organization_isolation ON mcp_tasks
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 4. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp_tasks TO learn_mcp_connector;

-- 5. Add comment documenting the table purpose
COMMENT ON TABLE mcp_tasks IS 'MCP Tasks table tracking Cloudflare Workflow-backed jobs, scoped by organization with Row-Level Security. Status progresses through working -> input_required (if paused) -> completed/failed/cancelled.';
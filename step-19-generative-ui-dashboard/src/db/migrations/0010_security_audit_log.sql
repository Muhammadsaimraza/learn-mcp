-- Step 16 Security Audit Log
-- Appends only: records every tool call for audit purposes
-- Never logs secrets, tokens, or full PII

CREATE TABLE IF NOT EXISTS security_audit_log (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  status TEXT NOT NULL,  -- 'success' or 'failure' or 'error'
  reason TEXT,           -- Brief reason; no secrets or full PII
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookups by org/user/tool
CREATE INDEX IF NOT EXISTS idx_security_audit_log_org_user_tool ON security_audit_log (org_id, user_id, tool_name);
-- Index for fast lookups by status
CREATE INDEX IF NOT EXISTS idx_security_audit_log_status ON security_audit_log (status);
-- Index for fast lookups by time range
CREATE INDEX IF NOT EXISTS idx_security_audit_log_created_at ON security_audit_log (created_at);

-- Comment: This table is append-only in production. DDL changes must be
-- approved through the migration review process.
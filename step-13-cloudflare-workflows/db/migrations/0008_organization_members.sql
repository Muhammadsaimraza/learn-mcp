CREATE TABLE IF NOT EXISTS organization_members (
  org_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  PRIMARY KEY (org_id, user_id)
);

INSERT INTO organization_members (org_id, user_id, role)
SELECT DISTINCT org_id, user_id, 'admin'
FROM reports
ON CONFLICT (org_id, user_id) DO UPDATE SET role = 'admin';
-- Step 08: Enable pgvector and create semantic search tables with RLS

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. policy_documents table: one row per loaded policy document per org
CREATE TABLE IF NOT EXISTS policy_documents (
  org_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  title TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, document_id)
);

-- 3. policy_passages table: one row per rule (passage) with embedding
CREATE TABLE IF NOT EXISTS policy_passages (
  org_id TEXT NOT NULL,
  passage_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  line INTEGER NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1024),
  PRIMARY KEY (org_id, passage_id),
  FOREIGN KEY (org_id, document_id) REFERENCES policy_documents (org_id, document_id)
);

-- 4. Add description embedding column to products table
ALTER TABLE products ADD COLUMN IF NOT EXISTS description_embedding vector(1024);

-- 5. Enable and FORCE ROW LEVEL SECURITY on policy_documents
ALTER TABLE policy_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_documents FORCE ROW LEVEL SECURITY;

CREATE POLICY policy_documents_isolation ON policy_documents
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 6. Enable and FORCE ROW LEVEL SECURITY on policy_passages
ALTER TABLE policy_passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE policy_passages FORCE ROW LEVEL SECURITY;

CREATE POLICY policy_passages_isolation ON policy_passages
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 7. Enable and FORCE ROW LEVEL SECURITY on products (description_embedding)
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;

CREATE POLICY products_isolation ON products
  FOR ALL TO PUBLIC
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- 8. Grant permissions to connector role
GRANT SELECT, INSERT, UPDATE, DELETE ON policy_documents TO learn_mcp_connector;
GRANT SELECT, INSERT, UPDATE, DELETE ON policy_passages TO learn_mcp_connector;
GRANT SELECT, INSERT, UPDATE, DELETE ON products TO learn_mcp_connector;
-- 1. Enable and Force RLS on products & order_items
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;

-- 2. Products RLS policy (direct uuid org_id)
DROP POLICY IF EXISTS products_tenant_isolation ON products;
CREATE POLICY products_tenant_isolation ON products
  USING (org_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- 3. Order items RLS policy (via purchase_orders.org_id)
DROP POLICY IF EXISTS order_items_tenant_isolation ON order_items;
CREATE POLICY order_items_tenant_isolation ON order_items
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = order_items.po_id
        AND po.org_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = order_items.po_id
        AND po.org_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  );

-- 4. Revoke TRUNCATE from connector and current owner role on business tables
REVOKE TRUNCATE ON products, order_items, orders, customers, categories FROM CURRENT_USER;
REVOKE TRUNCATE ON products, order_items, orders, customers, categories FROM PUBLIC;
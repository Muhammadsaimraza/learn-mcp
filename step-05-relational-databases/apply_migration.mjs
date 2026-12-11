import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Drop old policies and create new ones with NULLIF
  await client.query(`DROP POLICY IF EXISTS customers_tenant_isolation ON customers`);
  await client.query(`
    CREATE POLICY customers_tenant_isolation ON customers
      FOR ALL TO PUBLIC
      USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
      WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  `);
  await client.query(`DROP POLICY IF EXISTS categories_tenant_isolation ON categories`);
  await client.query(`
    CREATE POLICY categories_tenant_isolation ON categories
      FOR ALL TO PUBLIC
      USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
      WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  `);
  await client.query(`DROP POLICY IF EXISTS products_tenant_isolation ON products`);
  await client.query(`
    CREATE POLICY products_tenant_isolation ON products
      FOR ALL TO PUBLIC
      USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
      WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  `);
  await client.query(`DROP POLICY IF EXISTS orders_tenant_isolation ON orders`);
  await client.query(`
    CREATE POLICY orders_tenant_isolation ON orders
      FOR ALL TO PUBLIC
      USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
      WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  `);
  await client.query(`DROP POLICY IF EXISTS order_items_tenant_isolation ON order_items`);
  await client.query(`
    CREATE POLICY order_items_tenant_isolation ON order_items
      FOR ALL TO PUBLIC
      USING (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
      WITH CHECK (org_id = NULLIF(current_setting('app.tenant_id', true), ''))
  `);
  console.log("Migration applied successfully - all policies updated with NULLIF");
} catch (e) {
  console.log("Error applying migration:", e.message);
} finally {
  await client.end();
}
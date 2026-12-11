import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Test 1: no tenant set -> should see 0 rows
  const r1 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("No tenant set, customers count:", r1.rows[0].cnt);

  // Test 2: set tenant to orgA -> should see orgA rows only
  await client.query(`SELECT set_config('app.tenant_id', 'org-demo-stockroom', true)`);
  const r2 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("Tenant=org-demo-stockroom, customers count:", r2.rows[0].cnt);

  // Test 3: set tenant to nonexistent -> 0 rows
  await client.query(`SELECT set_config('app.tenant_id', 'nonexistent-org', true)`);
  const r3 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("Tenant=nonexistent, customers count:", r3.rows[0].cnt);

  // Test 4: set tenant to empty string -> ?
  await client.query(`SELECT set_config('app.tenant_id', '', true)`);
  const r4 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("Tenant='', customers count:", r4.rows[0].cnt);

  // Test 5: cross-tenant insert should throw 42501
  await client.query(`SELECT set_config('app.tenant_id', 'org-demo-stockroom', true)`);
  try {
    await client.query(`
      INSERT INTO customers (org_id, customer_id, customer_code, customer_name, customer_email, customer_city)
      VALUES ('org-OTHER', 'cust-x1', 'CUST-X1', 'Other', 'x@x.com', 'NYC')
    `);
    console.log("Cross-tenant insert: NO ERROR (BUG!)");
  } catch (e) {
    console.log("Cross-tenant insert error code:", e.code, "message:", e.message.slice(0, 80));
  }
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}

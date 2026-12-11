import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Check if we can SET ROLE learn_mcp_connector
  try {
    await client.query(`SET ROLE learn_mcp_connector`);
    const r = await client.query(`SELECT CURRENT_ROLE, CURRENT_USER`);
    console.log("After SET ROLE:", r.rows[0]);

    // Now test RLS
    await client.query(`SELECT set_config('app.tenant_id', 'org-test-matrix-a', true)`);
    const r2 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
    console.log("customers count with tenant=orgA:", r2.rows[0].cnt);

    await client.query(`SELECT set_config('app.tenant_id', 'org-test-matrix-b', true)`);
    const r3 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
    console.log("customers count with tenant=orgB:", r3.rows[0].cnt);

    // No tenant
    await client.query(`RESET app.tenant_id`);
    const r4 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
    console.log("customers count no tenant:", r4.rows[0].cnt);

    await client.query(`RESET ROLE`);
  } catch(e) {
    console.log("SET ROLE error:", e.message);
  }
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
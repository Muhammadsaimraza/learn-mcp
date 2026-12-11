import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Get the policy definition in SQL
  const r1 = await client.query(`
    SELECT pg_get_expr(polqual, polrelid) AS qual_sql
    FROM pg_policy
    WHERE polrelid = 'customers'::regclass
  `);
  console.log("Policy qual SQL:", r1.rows);

  const r2 = await client.query(`
    SELECT pg_get_expr(polwithcheck, polrelid) AS withcheck_sql
    FROM pg_policy
    WHERE polrelid = 'customers'::regclass
  `);
  console.log("Policy withcheck SQL:", r2.rows);

  // Now check what happens when we query with no tenant set
  const r3 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("No tenant, customers count:", r3.rows[0].cnt);

  // Set tenant to something that doesn't exist
  await client.query(`SELECT set_config('app.tenant_id', 'nonexistent', false)`);
  const r4 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("Tenant=nonexistent, customers count:", r4.rows[0].cnt);

  // Set tenant to empty string
  await client.query(`SELECT set_config('app.tenant_id', '', false)`);
  const r5 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("Tenant='', customers count:", r5.rows[0].cnt);
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
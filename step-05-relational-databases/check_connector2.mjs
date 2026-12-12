import { Client } from "pg";
const url = "";
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
try {
  await client.connect();
  console.log("Connected as connector role");
  const r1 = await client.query(`SELECT CURRENT_ROLE, CURRENT_USER`);
  console.log("Role:", r1.rows[0]);
  await client.query(`SELECT set_config('app.tenant_id', 'org-test-matrix-a', true)`);
  const r2 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("customers count with tenant=orgA:", r2.rows[0].cnt);
} catch (e) {
  console.log("Error:", e.message);
} finally {
  try { await client.end(); } catch { /* ignore */ }
}

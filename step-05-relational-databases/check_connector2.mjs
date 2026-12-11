import { Client } from "pg";
const url = "postgresql://learn_mcp_connector:rls-matrix-test-password-2026@ep-withered-wave-bdxalg4s-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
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
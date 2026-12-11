import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  await client.query(`RESET ALL`);
  const r1 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v, current_setting('app.tenant_id', false) AS v2`);
  console.log("After RESET ALL:", JSON.stringify(r1.rows[0]));

  await client.query(`SELECT set_config('app.tenant_id', 'test-org', true)`);
  const r2 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v, current_setting('app.tenant_id', false) AS v2`);
  console.log("After set (local):", JSON.stringify(r2.rows[0]));

  await client.query(`SELECT set_config('app.tenant_id', 'test-org2', false)`);
  const r3 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v, current_setting('app.tenant_id', false) AS v2`);
  console.log("After set (global):", JSON.stringify(r3.rows[0]));

  await client.query(`RESET app.tenant_id`);
  const r4 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v, current_setting('app.tenant_id', false) AS v2`);
  console.log("After RESET:", JSON.stringify(r4.rows[0]));
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
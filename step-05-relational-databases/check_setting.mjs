import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  const r1 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v`);
  console.log("current_setting(app.tenant_id, true) [no set]:", r1.rows[0].v);
  const r2 = await client.query(`SELECT current_setting('app.tenant_id', false) AS v`);
  console.log("current_setting(app.tenant_id, false) [no set]:", r2.rows[0].v);
  const r3 = await client.query(`SHOW app.tenant_id`);
  console.log("SHOW app.tenant_id:", JSON.stringify(r3.rows[0]));
  await client.query(`SELECT set_config('app.tenant_id', 'test-org', true)`);
  const r4 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v`);
  console.log("current_setting after set (true):", r4.rows[0].v);
  const r5 = await client.query(`SELECT current_setting('app.tenant_id', false) AS v`);
  console.log("current_setting after set (false):", r5.rows[0].v);
  await client.query(`RESET app.tenant_id`);
  const r6 = await client.query(`SELECT current_setting('app.tenant_id', true) AS v`);
  console.log("current_setting after RESET (true):", JSON.stringify(r6.rows[0]));
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Check current role
  const r1 = await client.query(`SELECT CURRENT_ROLE AS role`);
  console.log("Current role:", r1.rows[0].role);

  // Check active role
  const r2 = await client.query(`SELECT SET_ROLE AS role`);
  // Actually let me check using pg_stat_user_role
  const r3 = await client.query(`
    SELECT rolname, memberof
    FROM pg_roles
    WHERE rolname IN ('learn_mcp_connector', 'PUBLIC')
  `);
  console.log("Roles:", r3.rows);

  // Check if policies apply to our role
  const r4 = await client.query(`
    SELECT polname, polcmd, polroles IS NULL AS applies_to_all, polroles::regrole[] AS roles
    FROM pg_policy
    WHERE polrelid = 'customers'::regclass
  `);
  console.log("Policy details:", r4.rows);

  // Try as postgres-like: set role to public
  await client.query(`SET ROLE PUBLIC`);
  const r5 = await client.query(`SELECT CURRENT_ROLE`);
  console.log("After SET ROLE PUBLIC:", r5.rows[0]);

  const r6 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("customers count as PUBLIC:", r6.rows[0].cnt);

  // Now set role back
  await client.query(`SET ROLE learn_mcp_connector`);
  const r7 = await client.query(`SELECT CURRENT_ROLE`);
  console.log("After SET ROLE learn_mcp_connector:", r7.rows[0]);
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
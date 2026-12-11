import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Check role membership of learn_mcp_connector
  const r1 = await client.query(`
    SELECT r.rolname, m.roleid::regrole AS member_role, m.member::regrole AS member_of
    FROM pg_auth_members m
    JOIN pg_roles r ON r.oid = m.roleid
    WHERE r.rolname IN ('learn_mcp_connector', 'neondb_owner')
    ORDER BY r.rolname, m.roleid, m.member;
  `);
  console.log("Role memberships:", r1.rows);

  // Check if connector can read tables
  const r2 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("customers count as neondb_owner:", r2.rows[0].cnt);

  // Check if connector role exists and has login
  const r3 = await client.query(`SELECT rolname, rolcanlogin, rolbypassrls FROM pg_roles WHERE rolname = 'learn_mcp_connector'`);
  console.log("Connector role:", r3.rows[0]);

  // Test if we can SET ROLE learn_mcp_connector
  try {
    await client.query(`SET ROLE learn_mcp_connector`);
    const r4 = await client.query(`SELECT CURRENT_ROLE`);
    console.log("After SET ROLE:", r4.rows[0].role);
    const r5 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
    console.log("customers count as learn_mcp_connector:", r5.rows[0].cnt);
    await client.query(`SET ROLE neondb_owner`);
  } catch(e) {
    console.log("SET ROLE error:", e.message);
  }
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
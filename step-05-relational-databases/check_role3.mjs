import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // List all roles
  const r1 = await client.query(`SELECT rolname FROM pg_roles WHERE rolname NOT IN ('pg_', 'information_schema') ORDER BY rolname`);
  console.log("User roles:", r1.rows.map(r => r.rolname));

  // Try to set role to a nonexistent one to see behavior
  try {
    await client.query(`SET ROLE nonexistent_role`);
  } catch(e) {
    console.log("SET ROLE nonexistent error:", e.message);
  }

  // Check policy with SET ROLE PUBLIC
  await client.query(`SET ROLE PUBLIC`);
  const r2 = await client.query(`SELECT CURRENT_ROLE`);
  console.log("Current role after PUBLIC:", r2.rows[0].role);

  const r3 = await client.query(`SELECT COUNT(*)::int AS cnt FROM customers`);
  console.log("customers count as PUBLIC:", r3.rows[0].cnt);

  // Now set back to default and check with FORCE
  // Actually let me just test with SET LOCAL too
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
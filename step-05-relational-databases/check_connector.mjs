import { Client } from "pg";
const url = "";
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  const r1 = await client.query(`SELECT rolname, rolcanlogin, rolbypassrls FROM pg_roles WHERE rolname = 'learn_mcp_connector'`);
  console.log("Connector role exists:", r1.rows);
} catch (e) {
  console.log("Error checking connector role:", e.message);
} finally {
  await client.end();
}

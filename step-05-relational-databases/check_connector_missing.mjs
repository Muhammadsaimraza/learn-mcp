import { Client } from "pg";
const url = "postgresql://neondb_owner:npg_2j7SloBxiLCs@ep-withered-wave-bdxalg4s-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  const r1 = await client.query(`SELECT rolname, rolcanlogin, rolbypassrls, rolpassword FROM pg_roles WHERE rolname = 'learn_mcp_connector'`);
  console.log("Connector role details:", r1.rows);
} catch (e) {
  console.log("Error:", e.message);
} finally {
  await client.end();
}
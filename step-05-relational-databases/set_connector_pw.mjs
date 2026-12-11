import { Client } from "pg";
const url = "postgresql://neondb_owner:npg_2j7SloBxiLCs@ep-withered-wave-bdxalg4s-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  await client.query(`ALTER ROLE learn_mcp_connector WITH PASSWORD 'rls-matrix-test-password-2026'`);
  console.log("Password set successfully");
} catch (e) {
  console.log("Error setting password:", e.message);
} finally {
  await client.end();
}
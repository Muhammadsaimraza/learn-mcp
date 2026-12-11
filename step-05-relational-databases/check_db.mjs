import { Client } from "pg";
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL not set"); process.exit(1); }
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  console.log("=== pg_class relrowsecurity / relforcerowsecurity ===");
  const r1 = await client.query(`
    SELECT relname, relrowsecurity, relforcerowsecurity
    FROM pg_class
    WHERE relname IN ('customers','categories','products','orders','order_items')
      AND relnamespace = 'public'::regnamespace
    ORDER BY relname;
  `);
  console.table(r1.rows);

  console.log("=== RLS policies ===");
  const r2 = await client.query(`
    SELECT polname, polrelid::regclass AS table_name, polcmd, polqual, polwithcheck, polroles::regrole[] AS roles
    FROM pg_policy
    JOIN pg_class ON pg_policy.polrelid = pg_class.oid
    WHERE pg_class.relname IN ('customers','categories','products','orders','order_items')
      AND pg_class.relnamespace = 'public'::regnamespace
    ORDER BY table_name, polname;
  `);
  console.table(r2.rows);

  console.log("=== connector role ===");
  const r3 = await client.query(`
    SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname = 'learn_mcp_connector';
  `);
  console.table(r3.rows);

  console.log("=== grants ===");
  const r4 = await client.query(`
    SELECT grantee, privilege_type FROM information_schema.role_table_grants
    WHERE table_name IN ('customers','categories','products','orders','order_items')
      AND table_schema = 'public'
      AND grantee IN ('learn_mcp_connector','PUBLIC')
    ORDER BY grantee, table_name, privilege_type;
  `);
  console.table(r4.rows);
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
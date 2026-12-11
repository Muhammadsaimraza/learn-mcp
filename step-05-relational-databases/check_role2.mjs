import { Client } from "pg";
const url = process.env.DATABASE_URL;
const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();
try {
  // Check current role
  const r1 = await client.query(`SELECT CURRENT_ROLE AS role`);
  console.log("Current role:", r1.rows[0].role);

  // Check current_user
  const r2 = await client.query(`SELECT CURRENT_USER AS user`);
  console.log("Current user:", r2.rows[0].user);

  // Check policy details on customers
  const r3 = await client.query(`
    SELECT polname, polcmd, polqual::text AS qual_text, polroles::regrole[] AS roles
    FROM pg_policy
    WHERE polrelid = 'customers'::regclass
  `);
  console.log("Policy qual_text:", r3.rows.map(r => ({ polname: r.polname, polcmd: r.polcmd, roles: r.roles, qual_text: r.qual_text.slice(0, 120) })));

  // Check if policies apply to our role
  const r4 = await client.query(`
    SELECT polname, polcmd, polroles IS NULL AS applies_to_all_roles, polroles::regrole[] AS roles
    FROM pg_policy
    WHERE polrelid = 'customers'::regclass
  `);
  console.log("Applies to all roles?", r4.rows);
} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await client.end();
}
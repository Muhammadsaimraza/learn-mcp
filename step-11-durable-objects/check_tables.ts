import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL!);
const tables = await sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
console.log("Tables:", tables);

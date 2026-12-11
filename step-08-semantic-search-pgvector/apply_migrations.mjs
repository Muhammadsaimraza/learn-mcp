#!/usr/bin/env node
import { Client } from "pg";
import fs from "fs";
import path from "path";

const DATABASE_URL = process.env.DATABASE_URL;
const HYPERDRIVE_ENTERPRISE = process.env.HYPERDRIVE_ENTERPRISE;

if (!DATABASE_URL) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

async function applyMigrations(connectionString, label) {
  console.log(`\n=== Applying migrations to ${label} ===`);

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: true }
  });

  try {
    await client.connect();
    console.log(`Connected to ${label}`);

    // Create migrations table if not exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // Get already applied migrations
    const applied = await client.query("SELECT filename FROM schema_migrations ORDER BY filename");
    const done = new Set(applied.rows.map(r => r.filename));

    // Migration files in order
    const migrationFiles = [
      "0001_flat_sales_staging.sql",
      "0002_normalize_3nf.sql",
      "0003_roles_and_rls.sql",
      "0004_tenants_and_settings.sql",
      "0005_semantic_search.sql"
    ];

    for (const filename of migrationFiles) {
      if (done.has(filename)) {
        console.log(`  Skipping ${filename} (already applied)`);
        continue;
      }

      const filepath = path.join("db/migrations", filename);
      const sql = fs.readFileSync(filepath, "utf8");

      console.log(`  Applying ${filename}...`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
        await client.query("COMMIT");
        console.log(`    ✓ ${filename} applied`);
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`    ✗ ${filename} failed:`, err.message);
        throw err;
      }
    }

    // Verify pgvector extension
    const extCheck = await client.query("SELECT extname FROM pg_extension WHERE extname = 'vector'");
    if (extCheck.rows.length > 0) {
      console.log(`  ✓ pgvector extension is enabled`);
    } else {
      console.log(`  ⚠ pgvector extension NOT found`);
    }

    // Verify tables
    const tables = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name IN ('policy_documents', 'policy_passages', 'products')
      ORDER BY table_name
    `);
    console.log(`  Tables found: ${tables.rows.map(r => r.table_name).join(", ")}`);

    // Verify RLS
    const rls = await client.query(`
      SELECT relname, relrowsecurity, relforcerowsecurity
      FROM pg_class
      WHERE relname IN ('policy_documents', 'policy_passages', 'products')
      ORDER BY relname
    `);
    console.log("  RLS status:");
    for (const row of rls.rows) {
      console.log(`    ${row.relname}: rowsecurity=${row.relrowsecurity}, forcerowsecurity=${row.relforcerowsecurity}`);
    }

  } catch (err) {
    console.error(`Error on ${label}:`, err);
    throw err;
  } finally {
    await client.end();
  }
}

async function main() {
  console.log("Applying migrations to both databases...");

  // Apply to shared database
  await applyMigrations(DATABASE_URL, "Shared (DATABASE_URL)");

  // Apply to enterprise database
  if (HYPERDRIVE_ENTERPRISE) {
    await applyMigrations(HYPERDRIVE_ENTERPRISE, "Enterprise (HYPERDRIVE_ENTERPRISE)");
  }

  console.log("\n✓ All migrations applied successfully!");
}

main().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});
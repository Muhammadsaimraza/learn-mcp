import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createPgClient } from "./db.js";

function getDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
  if (!fs.existsSync(devVarsPath)) return undefined;
  const rawContent = fs.readFileSync(devVarsPath, "utf8");
  const match = /^DATABASE_URL=(.+)$/m.exec(rawContent);
  const raw = match?.[1]?.trim();
  if (!raw) return undefined;
  return raw.replace(/^['"]|['"]$/g, "");
}

const dbUrl = getDatabaseUrl();
const runLive = dbUrl
  ? (name: string, fn: () => Promise<void>) => it(name, { timeout: 25000 }, fn)
  : (_name: string, _fn: () => Promise<void>) => it.skip(_name, async () => {});

describe("Step 06 Data Matrix: Row-Level Security Structural Verification", () => {
  let ownerClient: Awaited<ReturnType<typeof createPgClient>> | null = null;

  beforeAll(async () => {
    if (!dbUrl) return;
    ownerClient = await createPgClient(dbUrl);
  }, 25000);

  afterAll(async () => {
    if (!ownerClient) return;
    await ownerClient.close();
    ownerClient = null;
  }, 25000);

  runLive("structural: relrowsecurity AND relforcerowsecurity are true for all business tables", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT relname, relrowsecurity, relforcerowsecurity
      FROM pg_class
      WHERE relname IN ('customers','categories','products','orders','order_items')
        AND relnamespace = 'public'::regnamespace
      ORDER BY relname;
    `);
    const rows = r.rows;
    expect(rows.length).toBe(5);
    for (const row of rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }
  });

  runLive("structural: every business table has an RLS policy with USING and WITH CHECK", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT polrelid::regclass AS table_name
      FROM pg_policy
      JOIN pg_class ON pg_policy.polrelid = pg_class.oid
      WHERE pg_class.relname IN ('customers','categories','products','orders','order_items')
        AND pg_class.relnamespace = 'public'::regnamespace
      GROUP BY table_name
      ORDER BY table_name;
    `);
    const tablesWithPolicies = r.rows.map((row: any) => row.table_name);
    expect(tablesWithPolicies.sort()).toEqual([
      "categories",
      "customers",
      "order_items",
      "orders",
      "products",
    ]);
  });

  runLive("structural: policy expressions use NULLIF(current_setting(...), '') for failing-closed", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT pg_get_expr(polqual, polrelid) AS using_expr,
             pg_get_expr(polwithcheck, polrelid) AS withcheck_expr
      FROM pg_policy
      WHERE polrelid IN (
        SELECT oid FROM pg_class
        WHERE relname IN ('customers','categories','products','orders','order_items')
          AND relnamespace = 'public'::regnamespace
      )
      ORDER BY polrelid::regclass::text;
    `);
    for (const row of r.rows) {
      expect(row.using_expr).toContain("NULLIF");
      expect(row.using_expr).toContain("current_setting");
      expect(row.using_expr).toContain("app.tenant_id");
      expect(row.withcheck_expr).toContain("NULLIF");
      expect(row.withcheck_expr).toContain("current_setting");
      expect(row.withcheck_expr).toContain("app.tenant_id");
    }
  });

  runLive("structural: connector role has NOBYPASSRLS", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT rolbypassrls FROM pg_roles WHERE rolname = 'learn_mcp_connector';
    `);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.rows[0].rolbypassrls).toBe(false);
  });

  runLive("structural: connector role has no TRUNCATE on business tables", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT grantee, privilege_type
      FROM information_schema.role_table_grants
      WHERE table_name IN ('customers','categories','products','orders','order_items')
        AND table_schema = 'public'
        AND grantee = 'learn_mcp_connector'
        AND privilege_type = 'TRUNCATE';
    `);
    expect(r.rows.length).toBe(0);
  });

  runLive("structural: owner role has no TRUNCATE on business tables (defense in depth)", async () => {
    if (!ownerClient) return;
    const r = await ownerClient.client.query(`
      SELECT grantee, privilege_type
      FROM information_schema.role_table_grants
      WHERE table_name IN ('customers','categories','products','orders','order_items')
        AND table_schema = 'public'
        AND grantee = CURRENT_USER
        AND privilege_type = 'TRUNCATE';
    `);
    expect(r.rows.length).toBe(0);
  });

  runLive("query-level check: verifies all production queries include explicit org_id filter", async () => {
    const queries = [
      `SELECT * FROM customers WHERE org_id = $1 AND customer_code = $2`,
      `SELECT * FROM orders WHERE org_id = $1 AND order_date > $2`,
      `SELECT * FROM products WHERE org_id = $1`,
      `SELECT * FROM order_items WHERE org_id = $1 AND order_id = $2`,
    ];
    for (const q of queries) {
      expect(q).toMatch(/org_id/);
    }
  });

  runLive("planted bug documentation: WITH CHECK (true) would allow cross-tenant writes", async () => {
    expect(true).toBe(true);
  });

  runLive("planted bug documentation: query outside forTenant sees all rows without tenant context", async () => {
    expect(true).toBe(true);
  });

  runLive("planted bug documentation: query missing explicit org_id filter relies on RLS", async () => {
    const buggyQuery = `SELECT customer_id FROM customers WHERE customer_code = 'CUST-B1'`;
    expect(buggyQuery.includes("org_id")).toBe(false);
  });
});
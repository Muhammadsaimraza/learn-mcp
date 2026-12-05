import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createServer } from "./createServer.js";
import {
  BUSINESS_QUESTIONS,
  compareDesigns,
  getSchemaDescription,
  runBusinessQuestion,
} from "./salesQueries.js";

function getDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
  if (!fs.existsSync(devVarsPath)) return undefined;
  const content = fs.readFileSync(devVarsPath, "utf8");
  const match = /^DATABASE_URL=(.+)$/m.exec(content);
  const raw = match?.[1]?.trim();
  if (!raw) return undefined;
  return raw.replace(/^['"]|['"]$/g, "");
}

describe("Step 05 Relational Database & 3NF MCP Server", () => {
  it("exposes the 3NF schema with composite org_id keys and intentional unit_price copy", () => {
    const schema = getSchemaDescription();
    expect(schema.tables.map((t) => t.table)).toEqual([
      "customers",
      "categories",
      "products",
      "orders",
      "order_items",
    ]);
    expect(schema.deliberateDenormalization).toContain("order_items.unit_price");
    for (const tbl of schema.tables) {
      expect(tbl.primaryKey[0]).toBe("org_id");
    }
  });

  it("requires an authenticated orgId when creating the MCP server", () => {
    expect(() =>
      createServer({
        databaseUrl: "postgresql://example.invalid/db",
        auth: { orgId: "" },
      }),
    ).toThrow(/orgId/);
  });

  it("supports all 10 parameterized business questions", () => {
    expect(BUSINESS_QUESTIONS).toHaveLength(10);
  });

  const dbUrl = getDatabaseUrl();
  const runLive = dbUrl ? it : it.skip;

  runLive("runs parameterized queries and isolates data per org_id", async () => {
    const orgA = "org-test-alpha";
    const orgB = "org-test-beta";

    const aRes = await runBusinessQuestion(dbUrl!, orgA, "monthly_revenue");
    const bRes = await runBusinessQuestion(dbUrl!, orgB, "top_products");

    expect(aRes.orgId).toBe(orgA);
    expect(aRes.rows.length).toBeGreaterThan(0);
    expect(bRes.orgId).toBe(orgB);
    expect(bRes.rows.length).toBeGreaterThan(0);

    const cmp = await compareDesigns(dbUrl!, "org-demo-stockroom", "best_customers");
    expect(cmp.anomaliesDetected.conflictingCustomerCities.length).toBeGreaterThan(0);
  });
});
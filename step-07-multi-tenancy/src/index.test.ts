import { describe, expect, it } from "vitest";
import { createServer } from "./createServer.js";
import { BUSINESS_QUESTIONS, getSchemaDescription } from "./salesQueries.js";

function getDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const devVarsPath = new URL("../../.dev.vars", import.meta.url);
  if (typeof fetch === "undefined") return undefined;
  return undefined;
}

describe("Step 07 Multi-Tenancy MCP Server", () => {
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
        env: {} as any,
        auth: { orgId: "", role: "" as any, tier: "shared" as const, requestId: "" as any } as any,
      }),
    ).toThrow(/orgId/);
  });

  it("supports all 10 parameterized business questions", () => {
    expect(BUSINESS_QUESTIONS).toHaveLength(10);
  });

  it("creates server with TenantContext auth", () => {
    const result = createServer({
      env: {} as any,
      auth: { orgId: "test-org", userId: "user-1", role: "member", tier: "shared" as const, requestId: "req-1" } as any,
    });
    expect(result).toBeDefined();
  });
});
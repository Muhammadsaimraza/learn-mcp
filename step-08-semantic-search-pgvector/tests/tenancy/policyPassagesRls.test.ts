import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { forTenant } from "../../src/tenantContext.js";
import { tenantKey, type TenantContext } from "../../src/tenant.js";

// Load .dev.vars if DATABASE_URL not set
if (!process.env.DATABASE_URL) {
  const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
  if (fs.existsSync(devVarsPath)) {
    const rawContent = fs.readFileSync(devVarsPath, "utf8");
    for (const line of rawContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL required for policy_passages RLS tests");
}

const mockEnv = {
  HYPERDRIVE: { connectionString: DATABASE_URL },
  HYPERDRIVE_ENTERPRISE: { connectionString: DATABASE_URL },
};

describe("Policy Passages RLS Isolation Tests", () => {
  const ctxA: TenantContext = {
    orgId: "org-company-a",
    userId: "user-a",
    role: "member",
    tier: "shared",
    requestId: "req-a-1",
  };

  const ctxBEnterprise: TenantContext = {
    orgId: "org-company-b",
    userId: "user-b",
    role: "member",
    tier: "enterprise",
    requestId: "req-b-1",
  };

  it("Company A cannot read Company B's policy passages", { timeout: 30000 }, async () => {
    const rows = await forTenant(mockEnv, ctxA, async (client) => {
      // Verify tenant context is set
      const settingRes = await client.query<{ tenant_id: string }>(
        "SELECT current_setting('app.tenant_id', true) as tenant_id"
      );
      expect(settingRes.rows[0]?.tenant_id).toBe(ctxA.orgId);

      // Try to read Company B's passages (should return 0 rows due to RLS)
      const res = await client.query(
        "SELECT COUNT(*)::text AS cnt FROM policy_passages WHERE org_id = $1 AND document_id = 'discount-policy'",
        ["org-company-b"]
      );

      return Number(res.rows[0]?.cnt ?? "0");
    });

    expect(rows).toBe(0);
  });

  it("Company A cannot read Company B's policy documents", { timeout: 30000 }, async () => {
    const rows = await forTenant(mockEnv, ctxA, async (client) => {
      const res = await client.query(
        "SELECT COUNT(*)::text AS cnt FROM policy_documents WHERE org_id = $1 AND document_id = 'discount-policy'",
        ["org-company-b"]
      );

      return Number(res.rows[0]?.cnt ?? "0");
    });

    expect(rows).toBe(0);
  });

  it("Company B cannot read Company A's policy passages", { timeout: 30000 }, async () => {
    const rows = await forTenant(mockEnv, ctxBEnterprise, async (client) => {
      const settingRes = await client.query<{ tenant_id: string }>(
        "SELECT current_setting('app.tenant_id', true) as tenant_id"
      );
      expect(settingRes.rows[0]?.tenant_id).toBe(ctxBEnterprise.orgId);

      const res = await client.query(
        "SELECT COUNT(*)::text AS cnt FROM policy_passages WHERE org_id = $1 AND document_id = 'discount-policy'",
        ["org-company-a"]
      );

      return Number(res.rows[0]?.cnt ?? "0");
    });

    expect(rows).toBe(0);
  });

  it("KV keys are isolated per company", () => {
    const keyA = tenantKey(ctxA, "policy-passages");
    const keyB = tenantKey(ctxBEnterprise, "policy-passages");

    expect(keyA).toBe(`org:${ctxA.orgId}:policy-passages`);
    expect(keyB).toBe(`org:${ctxBEnterprise.orgId}:policy-passages`);
    expect(keyA).not.toBe(keyB);
  });

  it("Policy passages table enforces RLS with USING and WITH CHECK", { timeout: 30000 }, async () => {
    await forTenant(mockEnv, ctxA, async (client) => {
      // Verify the table has RLS enabled
      const rlsRes = await client.query(`
        SELECT relrowsecurity, relforcerowsecurity
        FROM pg_class
        WHERE relname = 'policy_passages'
      `);

      expect(rlsRes.rows.length).toBeGreaterThan(0);
      expect(rlsRes.rows[0]?.relrowsecurity).toBe(true);
      expect(rlsRes.rows[0]?.relforcerowsecurity).toBe(true);
    });
  });

  it("Policy passages RLS policies use NULLIF(current_setting(...), '')", { timeout: 30000 }, async () => {
    await forTenant(mockEnv, ctxA, async (client) => {
      const res = await client.query(`
        SELECT pg_get_expr(polqual, polrelid) AS using_expr,
               pg_get_expr(polwithcheck, polrelid) AS withcheck_expr
        FROM pg_policy
        JOIN pg_class ON pg_policy.polrelid = pg_class.oid
        WHERE pg_class.relname = 'policy_passages'
      `);

      for (const row of res.rows) {
        expect(row.using_expr).toContain("NULLIF");
        expect(row.using_expr).toContain("current_setting");
        expect(row.using_expr).toContain("app.tenant_id");
        expect(row.withcheck_expr).toContain("NULLIF");
        expect(row.withcheck_expr).toContain("current_setting");
        expect(row.withcheck_expr).toContain("app.tenant_id");
      }
    });
  });
});
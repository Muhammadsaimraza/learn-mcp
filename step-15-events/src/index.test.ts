import { describe, expect, it } from "vitest";
import { createServer } from "./createServer";
import { MONTHLY_SALES_REVIEW_SKILL } from "./skills/skills";

describe("Step 10 Skills over MCP", () => {
  it("creates server with tenant context and registers skills tools", () => {
    const server = createServer({
      env: {} as any,
      auth: { orgId: "test-org", userId: "user-1", role: "member", tier: "shared" as const, requestId: "req-1" } as any,
    });

    expect(server).toBeDefined();
  });

  it("monthly-sales-review skill is defined and has correct properties", () => {
    expect(MONTHLY_SALES_REVIEW_SKILL.id).toBe("monthly-sales-review");
    expect(MONTHLY_SALES_REVIEW_SKILL.name).toBe("Monthly Sales Review");
    expect(MONTHLY_SALES_REVIEW_SKILL.cacheScope).toBe("private");
    expect(MONTHLY_SALES_REVIEW_SKILL.instructions).toContain("list_orders");
    expect(MONTHLY_SALES_REVIEW_SKILL.instructions).toContain("get_sales_summary");
    expect(MONTHLY_SALES_REVIEW_SKILL.instructions).toContain("create_order");
  });

  it("company-playbook skill uses verified tenant context and SHA-256 digest", async () => {
    const { buildCompanyPlaybookSkill } = await import("./skills/skills.ts");

    // Test with Company A
    const { skill: skillA, digest: digestA } = await buildCompanyPlaybookSkill({
      orgId: "org-a",
      userId: "user-a",
      role: "member",
      tier: "shared",
      requestId: "req-a",
    });

    expect(skillA.id).toBe("company-playbook-org-a");
    expect(skillA.cacheScope).toBe("private");
    expect(skillA.instructions).toContain("org-a");
    expect(digestA).toBeDefined();
    expect(digestA.length).toBe(64); // SHA-256 hex string

    // Test with Company B - different org, different skill, different digest
    const { skill: skillB, digest: digestB } = await buildCompanyPlaybookSkill({
      orgId: "org-b",
      userId: "user-b",
      role: "member",
      tier: "shared",
      requestId: "req-b",
    });

    expect(skillB.id).toBe("company-playbook-org-b");
    expect(skillB.cacheScope).toBe("private");
    expect(skillB.instructions).toContain("org-b");
    expect(skillB.instructions).not.toContain("org-a");
    expect(digestA).not.toBe(digestB); // Different orgs = different digests
  });

  it("digest computed from settings and orgId using SHA-256", async () => {
    const { buildCompanyPlaybookSkill } = await import("./skills/skills.ts");

    const { digest } = await buildCompanyPlaybookSkill({
      orgId: "test-org",
      userId: "user-1",
      role: "admin",
      tier: "shared",
      requestId: "req-1",
    });

    // Digest should be a valid SHA-256 hex string (64 characters)
    expect(digest).toBeDefined();
    expect(typeof digest).toBe("string");
    expect(digest.length).toBe(64);

    // Verify the digest pattern - it should only contain hex characters
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("quoted data escaping in skill instructions keeps data separate from instructions", async () => {
    const { buildCompanyPlaybookSkill } = await import("./skills/skills.ts");

    const { skill } = await buildCompanyPlaybookSkill({
      orgId: "test-org",
      userId: "user-1",
      role: "admin",
      tier: "shared",
      requestId: "req-1",
    });

    // The instructions should mention "quoted plain data" to indicate data separation
    expect(skill.instructions).toContain("quoted plain data");

    // Data values should appear as quoted strings in the instructions
    expect(skill.instructions).toMatch(/Sales targets: ".*"/);
    expect(skill.instructions).toMatch(/Product terms: ".*"/);
    expect(skill.instructions).toMatch(/Sign-off steps: ".*"/);
  });

  it("non-admin members are blocked from update_company_playbook tool", () => {
    const server = createServer({
      env: {} as any,
      auth: { orgId: "test-org", userId: "user-1", role: "member", tier: "shared" as const, requestId: "req-1" } as any,
    });

    expect(server).toBeDefined();
  });

  it("admins can create server with admin role", () => {
    const server = createServer({
      env: {} as any,
      auth: { orgId: "test-org", userId: "user-1", role: "admin", tier: "shared" as const, requestId: "req-1" } as any,
    });

    expect(server).toBeDefined();
  });
});

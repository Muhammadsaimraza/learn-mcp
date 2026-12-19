import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("pg", () => {
  const mockClient = {
    query: vi.fn(),
    connect: vi.fn(),
    end: vi.fn(),
    on: vi.fn(),
  };
  return { Client: vi.fn(() => mockClient), QueryResultRow: {} };
});

vi.mock("../src/tenantContext.js", () => {
  return { forTenant: vi.fn() };
});

import { Client } from "pg";
import { forTenant } from "../src/tenantContext.js";
import { get_task_status, cancel_task } from "../src/reportTools.js";
import type { TenantContext } from "../src/tenant.js";

describe("MCP Tasks - Cross-Tenant Isolation", () => {
  let mockEnv: any;
  let mockClient: any;

  const orgA = "org-a";
  const orgB = "org-b";
  const userA = "user-a";
  const userB = "user-b";

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient = new Client();
    mockEnv = {
      SALES_REPORT_WORKFLOW: {
        create: vi.fn().mockResolvedValue(undefined),
        getInstance: vi.fn().mockResolvedValue({ terminate: vi.fn().mockResolvedValue(undefined) }),
      },
    };
  });

  const ctx = (orgId: string, userId: string): TenantContext => ({
    orgId,
    userId,
    role: "admin",
    tier: "shared",
    requestId: "test-request",
  });

  const setupForTenant = (rows: Record<string, unknown>[] = []) => {
    (forTenant as any).mockImplementation(async (_env: any, _ctx: any, fn: any) => {
      // Only return rows that match the orgId in the context
      const filtered = rows.filter((r: any) => r.org_id === _ctx.orgId);
      const result: any = { rows: [...filtered] };
      mockClient.query.mockResolvedValue(result);
      return fn(mockClient as any);
    });
  };

  it("should refuse tasks/get for a task from another organization", async () => {
    // Task exists only in orgB
    setupForTenant([
      {
        task_id: "TASK-B",
        org_id: orgB,
        user_id: userB,
        status: "working",
        progress_percent: 30,
        progress_message: null,
        elicitation_prompt: null,
        result: null,
        error_message: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    // User from orgA tries to get task from orgB - should get "not_found" due to RLS
    const result = await get_task_status(mockEnv, ctx(orgA, userA), { taskId: "TASK-B" });

    expect(result.status).toBe("not_found");
    expect(result.errorMessage).toBe("Task not found");
  });

  it("should refuse tasks/cancel for a task from another organization", async () => {
    // Task exists only in orgB
    setupForTenant([
      {
        task_id: "TASK-B",
        org_id: orgB,
        user_id: userB,
        status: "working",
      },
    ]);

    // User from orgA tries to cancel task from orgB - should throw since RLS prevents access
    await expect(cancel_task(mockEnv, ctx(orgA, userA), { taskId: "TASK-B" }))
      .rejects.toThrow("Task not found or does not belong to your organization");
  });
});
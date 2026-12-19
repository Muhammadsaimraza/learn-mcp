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
import { generate_sales_report } from "../src/reportTools.js";
import type { TenantContext } from "../src/tenant.js";

describe("MCP Tasks - Input Required Elicitation", () => {
  let mockEnv: any;
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockClient = new Client();
    mockEnv = {
      SALES_REPORT_WORKFLOW: {
        create: vi.fn().mockResolvedValue(undefined),
      },
    };
  });

  const ctx: TenantContext = {
    orgId: "org-1",
    userId: "user-1",
    role: "admin",
    tier: "shared",
    requestId: "test-request",
  };

  it("should start a task for months > 12", async () => {
    (forTenant as any).mockImplementation(async (_env: any, _ctx: any, fn: any) => {
      const result: any = { rows: [] };
      mockClient.query.mockResolvedValue(result);
      return fn(mockClient as any);
    });

    const result = await generate_sales_report(mockEnv, ctx, { year: 2025, months: 18 });

    expect(result.task).toBeDefined();
    expect(result.task.status).toBe("working");
    expect(mockEnv.SALES_REPORT_WORKFLOW.create).toHaveBeenCalled();
  });
});
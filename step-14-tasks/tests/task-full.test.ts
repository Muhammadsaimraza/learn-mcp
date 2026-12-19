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
import {
  generate_sales_report,
  get_task_status,
  cancel_task,
} from "../src/reportTools.js";
import type { TenantContext } from "../src/tenant.js";

type QueryResult = { rows: Record<string, unknown>[] };

describe("MCP Tasks - Full Lifecycle", () => {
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

  // Mock forTenant to filter rows by orgId (simulating RLS)
  const setupForTenant = (rows: Record<string, unknown>[] = []) => {
    (forTenant as any).mockImplementation(async (_env: any, _ctx: any, fn: any) => {
      const filtered = rows.filter((r: any) => r.org_id === _ctx.orgId);
      const result: QueryResult = { rows: [...filtered] };
      mockClient.query.mockResolvedValue(result);
      return fn(mockClient as any);
    });
  };

  // ------------------------------------------------------------------
  // Task creation returning a task handle
  // ------------------------------------------------------------------
  describe("create_task (generate_sales_report)", () => {
    it("should start a workflow instance and return a task handle", async () => {
      setupForTenant([]);
      const result = await generate_sales_report(mockEnv, ctx(orgA, userA), { year: 2025, months: 12 });

      expect(mockEnv.SALES_REPORT_WORKFLOW.create).toHaveBeenCalled();
      expect(result.task).toBeDefined();
      expect(result.task.id).toBeDefined();
      expect(result.task.status).toBe("working");
    });
  });

  // ------------------------------------------------------------------
  // tasks/get progress and completed result
  // ------------------------------------------------------------------
  describe("tasks/get (get_task_status)", () => {
    it("should return task status and progress", async () => {
      setupForTenant([
        {
          task_id: "TASK-1",
          org_id: orgA,
          user_id: userA,
          status: "working",
          progress_percent: 50,
          progress_message: "Processing orders...",
          elicitation_prompt: null,
          result: null,
          error_message: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);

      const result = await get_task_status(mockEnv, ctx(orgA, userA), { taskId: "TASK-1" });

      expect(result.status).toBe("working");
      expect(result.taskId).toBe("TASK-1");
      expect(result.progressPercent).toBe(50);
      expect(result.progressMessage).toBe("Processing orders...");
      expect(result.inputRequiredSchema).toBeNull();
      expect(result.result).toBeNull();
    });

    it("should return completed task with result", async () => {
      setupForTenant([
        {
          task_id: "TASK-2",
          org_id: orgA,
          user_id: userA,
          status: "completed",
          progress_percent: 100,
          progress_message: "Report completed successfully",
          elicitation_prompt: null,
          result: JSON.stringify({ monthly_revenue: [{ month: "2025-01", total_revenue: "5000", order_count: 5 }] }),
          error_message: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);

      const result = await get_task_status(mockEnv, ctx(orgA, userA), { taskId: "TASK-2" });

      expect(result.status).toBe("completed");
      expect(result.progressPercent).toBe(100);
      expect(result.result).toBeDefined();
    });

    it("should return not_found for non-existent task", async () => {
      setupForTenant([]);

      const result = await get_task_status(mockEnv, ctx(orgA, userA), { taskId: "NONEXISTENT" });

      expect(result.status).toBe("not_found");
      expect(result.errorMessage).toBe("Task not found");
    });
  });

  // ------------------------------------------------------------------
  // Cross-tenant isolation
  // ------------------------------------------------------------------
  describe("Cross-tenant isolation", () => {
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

      // User from orgA tries to get task from orgB - RLS hides it since org_id doesn't match orgA
      const result = await get_task_status(mockEnv, ctx(orgA, userA), { taskId: "TASK-B" });

      expect(result.status).toBe("not_found");
      expect(result.errorMessage).toBe("Task not found");
    });

    it("should refuse tasks/cancel for a task from another organization", async () => {
      setupForTenant([
        {
          task_id: "TASK-B",
          org_id: orgB,
          user_id: userB,
          status: "working",
        },
      ]);

      // User from orgA tries to cancel task from orgB - should throw since RLS hides it
      await expect(cancel_task(mockEnv, ctx(orgA, userA), { taskId: "TASK-B" }))
        .rejects.toThrow("Task not found or does not belong to your organization");
    });
  });

  // ------------------------------------------------------------------
  // tasks/cancel terminating the Workflow run
  // ------------------------------------------------------------------
  describe("tasks/cancel (cancel_task)", () => {
    it("should terminate the Workflow instance and mark task as cancelled", async () => {
      setupForTenant([
        {
          task_id: "TASK-C",
          org_id: orgA,
          user_id: userA,
          status: "working",
        },
      ]);

      const result = await cancel_task(mockEnv, ctx(orgA, userA), { taskId: "TASK-C" });

      expect(result.cancelled).toBe(true);
      expect(mockEnv.SALES_REPORT_WORKFLOW.getInstance).toHaveBeenCalledWith("TASK-C");
    });

    it("should cancel when user removed while task waits (runtime authority check)", async () => {
      let callCount = 0;
      (forTenant as any).mockImplementation(async (_env: any, _ctx: any, fn: any) => {
        callCount++;
        if (callCount === 1) {
          const result: QueryResult = { rows: [{
            task_id: "TASK-IR",
            org_id: orgA,
            user_id: userA,
            status: "input_required",
            progress_percent: 65,
            progress_message: "Waiting for user confirmation on large report",
            elicitation_prompt: null,
            result: null,
            error_message: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }] };
          mockClient.query.mockResolvedValue(result);
          return fn(mockClient as any);
        } else if (callCount === 2) {
          const result: QueryResult = { rows: [] };
          mockClient.query.mockResolvedValue(result);
          return fn(mockClient as any);
        } else if (callCount === 3) {
          mockClient.query.mockResolvedValue({ rows: [] });
          return fn(mockClient as any);
        }
        mockClient.query.mockResolvedValue({ rows: [] });
        return fn(mockClient as any);
      });

      const result = await cancel_task(mockEnv, ctx(orgA, userA), { taskId: "TASK-IR" });

      expect(result.cancelled).toBe(true);
    });
  });
});
import { describe, expect, it, vi } from "vitest";

// Mock cloudflare:workers
vi.mock("cloudflare:workers", () => {
  return {
    WorkflowEntrypoint: class MockWorkflowEntrypoint {
      env: any;
      params: any;
      constructor(env: any, params: any) {
        this.env = env;
        this.params = params;
      }
    },
    WorkflowEvent: class MockWorkflowEvent {
      payload: any;
      constructor(payload: any) {
        this.payload = payload;
      }
    },
    WorkflowStep: class MockWorkflowStep {
      async do(name: string, fn: () => Promise<void>) {
        return fn();
      }
      async waitForEvent(type: string, options: { timeout: string }) {
        return { payload: { approved: true, userId: "user-1" } };
      }
    },
  };
});

describe("GenerateSalesReportWorkflow", () => {
  it("should be importable", async () => {
    const { GenerateSalesReportWorkflow } = await import("../src/workflows/salesReportWorkflow.js");
    expect(GenerateSalesReportWorkflow).toBeDefined();
  });
});
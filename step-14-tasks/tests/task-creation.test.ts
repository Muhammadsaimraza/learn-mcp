import { describe, expect, it, vi } from "vitest";

describe("MCP Tasks - Task Creation", () => {
  it("should export create_task", async () => {
    const { create_task } = await import("../src/reportTools.js");
    expect(create_task).toBeDefined();
  });

  it("should export get_task_status", async () => {
    const { get_task_status } = await import("../src/reportTools.js");
    expect(get_task_status).toBeDefined();
  });

  it("should export cancel_task", async () => {
    const { cancel_task } = await import("../src/reportTools.js");
    expect(cancel_task).toBeDefined();
  });
});
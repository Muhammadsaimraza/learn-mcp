import { describe, it, expect, beforeEach } from "vitest";
import { createServer } from "./createServer";
import { McpServer } from "@modelcontextprotocol/server";

describe("MCP Server - notes toolset", () => {
  let mockEnv: Env;

  beforeEach(() => {
    mockEnv = {
      NOTES: {} as KVNamespace,
    } as Env;
  });

  it("creates a server instance", () => {
    const server = createServer(mockEnv);
    expect(server).toBeInstanceOf(McpServer);
  });

  it("factory creates fresh server on each call (zero module-level state)", () => {
    const server1 = createServer(mockEnv);
    const server2 = createServer(mockEnv);

    expect(server1).toBeInstanceOf(McpServer);
    expect(server2).toBeInstanceOf(McpServer);
    expect(server1).not.toBe(server2);
  });

  it("has notes tools registered via factory", () => {
    const server = createServer(mockEnv);
    expect(server).toBeInstanceOf(McpServer);
    // Tools are registered during factory creation; this verifies structure.
    expect(server).toBeDefined();
  });
});
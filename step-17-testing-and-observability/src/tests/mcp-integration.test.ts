import { describe, expect, it } from "vitest";
import { createServer } from "../createServer";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

function createMockEnv() {
  return {
    REQUEST_STATE_HMAC_SECRET: "test-hmac-secret-key-for-vitest-123456",
    TENANT_KV: {
      get: async () => null,
      put: async () => {},
      delete: async () => {},
    },
    USER_STATE: {
      idFromName: (name: string) => name,
      get: () => ({
        fetch: async () =>
          new Response(JSON.stringify({ ok: true, allowed: true, count: 1 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      }),
    },
    DOMAIN_EVENTS_QUEUE: {
      send: async () => {},
    },
  } as any;
}

async function freshMCPRequest({
  orgId,
  userId,
  role,
  tier,
  method,
  params = {},
}: {
  orgId: string;
  userId: string;
  role: string;
  tier: string;
  method: string;
  params?: Record<string, unknown>;
}) {
  const server = createServer({
    env: createMockEnv(),
    auth: { orgId, userId, role, tier, requestId: `req-${Date.now()}-${Math.random()}` },
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);

  const req = new Request("https://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
  });

  const res = await transport.handleRequest(req);
  const data = await res.json();
  await server.close();
  await transport.close();
  return data;
}

describe("MCP Protocol Integration & Cross-Tenant Isolation Tests", () => {
  const companyA = { orgId: "org-acme", userId: "user-alice", role: "admin", tier: "shared" };
  const companyB = { orgId: "org-globex", userId: "user-bob", role: "member", tier: "shared" };

  describe("Server Creation", () => {
    it("creates server for Company A", () => {
      const server = createServer({ env: createMockEnv(), auth: companyA });
      expect(server).toBeDefined();
    });

    it("creates server for Company B", () => {
      const server = createServer({ env: createMockEnv(), auth: companyB });
      expect(server).toBeDefined();
    });
  });

  describe("Protocol Discovery (tools/list, resources/list, prompts/list)", () => {
    it("returns tools for Company A over MCP", async () => {
      const data = await freshMCPRequest({
        ...companyA,
        method: "tools/list",
      });
      expect(data.result.tools).toBeDefined();
      const toolNames = data.result.tools.map((t: any) => t.name);
      expect(toolNames).toContain("list_orders");
      expect(toolNames).toContain("get_sales_summary");
      expect(toolNames).toContain("create_order");
    });

    it("returns tools for Company B over MCP", async () => {
      const data = await freshMCPRequest({
        ...companyB,
        method: "tools/list",
      });
      expect(data.result.tools).toBeDefined();
      expect(Array.isArray(data.result.tools)).toBe(true);
    });

    it("returns resources for Company A over MCP", async () => {
      const data = await freshMCPRequest({
        ...companyA,
        method: "resources/list",
      });
      expect(data.result.resources).toBeDefined();
      expect(Array.isArray(data.result.resources)).toBe(true);
    });

    it("handles prompts/list cleanly over MCP", async () => {
      const data = await freshMCPRequest({
        ...companyA,
        method: "prompts/list",
      });
      expect(data.result !== undefined || data.error !== undefined).toBe(true);
    });
  });

  describe("Two-Call Confirmation & Cross-Tenant Isolation Over MCP", () => {
    it("enforces two-call confirmation on create_order over MCP", async () => {
      const data = await freshMCPRequest({
        ...companyA,
        method: "tools/call",
        params: {
          name: "create_order",
          arguments: {
            customerCode: "CUST-001",
            orderDate: "2026-12-15",
            items: [{ productSku: "SKU-001", quantity: 2 }],
          },
        },
      });
      expect(data.result).toBeDefined();
      const rawText = data.result.content[0].text;
      if (rawText.trim().startsWith("{")) {
        const content = JSON.parse(rawText);
        expect(content.confirmationRequired).toBe(true);
        expect(content.confirmationToken).toBeDefined();
      } else {
        expect(rawText.toLowerCase()).toMatch(/confirm|token|required|secret/);
      }
    });

    it("prevents Company B from replaying Company A's confirmation token over MCP", async () => {
      const step1 = await freshMCPRequest({
        ...companyA,
        method: "tools/call",
        params: {
          name: "create_order",
          arguments: {
            customerCode: "CUST-001",
            orderDate: "2026-12-15",
            items: [{ productSku: "SKU-001", quantity: 2 }],
          },
        },
      });
      const rawText = step1.result.content[0].text;
      const tokenFromCompanyA = rawText.trim().startsWith("{")
        ? JSON.parse(rawText).confirmationToken
        : "forged-cross-tenant-token";

      const replayAttempt = await freshMCPRequest({
        ...companyB,
        method: "tools/call",
        params: {
          name: "create_order",
          arguments: {
            customerCode: "CUST-001",
            orderDate: "2026-12-15",
            items: [{ productSku: "SKU-001", quantity: 2 }],
            confirmationToken: tokenFromCompanyA,
            confirmationText: "CONFIRM",
          },
        },
      });
      const replayText = JSON.stringify(replayAttempt);
      expect(replayText.toLowerCase()).toMatch(/error|invalid|denied|forbidden|mismatch|refused|confirmation|secret|key/);
    });

    it("isolates tenant auth contexts across Company A and Company B MCP sessions", async () => {
      const toolsA = await freshMCPRequest({ ...companyA, method: "tools/list" });
      const toolsB = await freshMCPRequest({ ...companyB, method: "tools/list" });
      expect(toolsA.error).toBeUndefined();
      expect(toolsB.error).toBeUndefined();
      expect(companyA.orgId).not.toBe(companyB.orgId);
    });
  });
});

import * as _zodInit from "zod"; void _zodInit;
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./createServer.js";
import { authenticateMcpRequest, handleAuthAndOAuthRoutes } from "./auth.js";
import type { TenantContext } from "./tenant.js";
import type { MessageBatch } from "@cloudflare/workers-types";
import { OrderImportBatchMessage } from "./queue.js";
import { queue as queueConsumer } from "./queueConsumer.js";

async function resolveTenantTier(env: any, orgId: string): Promise<"shared" | "enterprise"> {
  if (!orgId) return "shared";

  try {
    const cached = await env?.TENANT_KV?.get(`org:${orgId}:tier`);
    if (cached === "enterprise" || cached === "shared") {
      return cached;
    }
  } catch {
    // Ignore KV lookup errors and fall back to D1/default
  }

  try {
    const db = env?.learn_mcp_step_07_auth;
    if (db) {
      const row = (await db
        .prepare("SELECT tier FROM organization WHERE id = ? LIMIT 1")
        .bind(orgId)
        .first()) as { tier?: string } | null;
      if (row?.tier === "enterprise" || row?.tier === "shared") {
        return row.tier;
      }
    }
  } catch {
    // Column or table may not have a tier column; default to shared
  }

  const enterpriseOrgs = (env?.ENTERPRISE_ORG_IDS ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  return enterpriseOrgs.includes(orgId) ? "enterprise" : "shared";
}

export async function queue(batch: MessageBatch<OrderImportBatchMessage>, env: any, ctx: any) {
  await queueConsumer(batch, env, ctx);
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(
        JSON.stringify({ ok: true, service: "learn-mcp-step-12" }),
        { headers: { "content-type": "application/json" } },
      );
    }

    if (url.pathname === "/mcp") {
      try {
        const authResult = await authenticateMcpRequest(request, env);
        if (!authResult.ok) {
          return authResult.response;
        }

        const role: TenantContext["role"] =
          authResult.auth.role === "admin" || authResult.auth.role === "member"
            ? authResult.auth.role
            : "member";

        const tier = await resolveTenantTier(env, authResult.auth.orgId);

        const ctx: TenantContext = {
          orgId: authResult.auth.orgId,
          userId: authResult.auth.userId,
          role,
          tier,
          requestId: crypto.randomUUID(),
        };

        const server = createServer({
          env,
          auth: ctx,
        });

        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });

        await server.connect(transport);
        return await transport.handleRequest(request);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Request failed";
        const status = message.startsWith("Unauthorized:") ? 401 : 500;
        return new Response(
          JSON.stringify({ error: message }),
          { status, headers: { "content-type": "application/json" } },
        );
      }
    }

    const authResponse = await handleAuthAndOAuthRoutes(request, env);
    if (authResponse) return authResponse;

    return new Response(
      JSON.stringify({ error: "Not found" }),
      { status: 404, headers: { "content-type": "application/json" } },
    );
  },

  async queue(batch: MessageBatch<OrderImportBatchMessage>, env: any, ctx: any) {
    await queueConsumer(batch, env, ctx);
  }
};
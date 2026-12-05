import { createServer } from "./createServer.js";

export interface Env {
  DATABASE_URL: string;
  BETTER_AUTH_SECRET?: string;
  learn_mcp_step_05_auth?: D1Database;
}

export function resolveAuthenticatedOrgId(request: Request): string {
  // Never trust client-supplied org_id in query or body; derive from authenticated header/session
  const headerOrg = request.headers.get("x-authenticated-org-id")?.trim();
  if (!headerOrg) {
    throw new Error("Unauthorized: missing authenticated organization context.");
  }
  return headerOrg;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ ok: true, service: "learn-mcp-step-05" }), {
        headers: { "content-type": "application/json" },
      });
    }

    try {
      const orgId = resolveAuthenticatedOrgId(request);
      const userId = request.headers.get("x-authenticated-user-id")?.trim() || undefined;
      const server = createServer({
        databaseUrl: env.DATABASE_URL,
        auth: { userId, orgId },
      });

      return new Response(
        JSON.stringify({
          ok: true,
          serverName: "learn-mcp-step-05-relational-db",
          orgId,
          toolsRegistered: ["describe_schema", "answer_business_question", "compare_designs"],
        }),
        { headers: { "content-type": "application/json" } },
      );
    } catch (err) {
      return new Response(
        JSON.stringify({
          error: err instanceof Error ? err.message : "Request failed",
        }),
        {
          status: 401,
          headers: { "content-type": "application/json" },
        },
      );
    }
  },
};
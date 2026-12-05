import { createMcpHandler } from "agents/mcp";
import { authenticateMcpRequest, handleAuthAndOAuthRoutes } from "./auth";
import { createServer } from "./createServer";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Session-Id",
        },
      });
    }

    const authRouteResponse = await handleAuthAndOAuthRoutes(request, env);
    if (authRouteResponse) {
      return authRouteResponse;
    }

    const url = new URL(request.url);
    if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) {
      const authResult = await authenticateMcpRequest(request, env);
      if (!authResult.ok) {
        return authResult.response;
      }

      const mcpHandler = createMcpHandler(() => createServer(env, authResult.auth));
      return mcpHandler(request, env, ctx);
    }

    return Response.json({
      service: "learn-mcp-step-04",
      status: "ok",
      mcp_endpoint: `${url.origin}/mcp`,
      protected_resource_metadata: `${url.origin}/.well-known/oauth-protected-resource`,
    });
  },
};

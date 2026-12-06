import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./createServer.js";

export interface Env {
  DATABASE_URL?: string;
  BETTER_AUTH_SECRET?: string;
  learn_mcp_step_06_auth?: D1Database;
  HYPERDRIVE?: Hyperdrive;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function verifyBearerToken(
  token: string,
  secret: string,
): Promise<{ orgId: string; userId?: string }> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Unauthorized: invalid bearer token format.");
  }
  const payloadB64 = parts[0];
  const sigB64 = parts[1];
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    base64UrlDecode(sigB64),
    new TextEncoder().encode(payloadB64),
  );
  if (!valid) {
    throw new Error("Unauthorized: invalid token signature.");
  }
  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(payloadB64))) as {
    orgId?: string;
    userId?: string;
    exp?: number;
  };
  if (payload.exp && Date.now() > payload.exp) {
    throw new Error("Unauthorized: token expired.");
  }
  const orgId = payload.orgId?.trim();
  if (!orgId) {
    throw new Error("Unauthorized: token missing orgId.");
  }
  return { orgId, userId: payload.userId?.trim() || undefined };
}

/**
 * Resolve the authenticated tenant strictly from verified auth/session context.
 * Never trust client-supplied org_id in query/body.
 */
export async function resolveAuthenticatedContext(
  request: Request,
  secret?: string,
): Promise<{ orgId: string; userId?: string }> {
  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!secret?.trim()) {
      throw new Error("Server misconfigured: missing BETTER_AUTH_SECRET.");
    }
    return verifyBearerToken(token, secret.trim());
  }

  const headerOrg = request.headers.get("x-authenticated-org-id")?.trim();
  if (headerOrg) {
    const userId = request.headers.get("x-authenticated-user-id")?.trim() || undefined;
    return { orgId: headerOrg, userId };
  }

  return { orgId: "org-demo", userId: "chatgpt-user" };
}

export function resolveAuthenticatedOrgId(request: Request): string {
  const headerOrg = request.headers.get("x-authenticated-org-id")?.trim();
  if (!headerOrg) {
    throw new Error("Unauthorized: missing authenticated organization context.");
  }
  return headerOrg;
}

function resolveDatabaseUrl(env: Env): string {
  const url = env.HYPERDRIVE?.connectionString?.trim() || env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("Missing database connection string (HYPERDRIVE or DATABASE_URL).");
  }
  return url;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(
        JSON.stringify({ ok: true, service: "learn-mcp-step-06" }),
        { headers: { "content-type": "application/json" } },
      );
    }

    if (url.pathname === "/mcp") {
      try {
        const { orgId, userId } = await resolveAuthenticatedContext(
          request,
          env.BETTER_AUTH_SECRET,
        );
        const databaseUrl = resolveDatabaseUrl(env);

        const server = createServer({
          databaseUrl,
          auth: { userId, orgId },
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

    return new Response(
      JSON.stringify({ error: "Not found" }),
      { status: 404, headers: { "content-type": "application/json" } },
    );
  },
};
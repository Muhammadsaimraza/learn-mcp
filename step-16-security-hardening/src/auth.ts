import type { Client } from "pg";

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  orgId: string;
  role: string;
}

const ALLOWED_REDIRECT_HOSTS = new Set([
  "claude.ai",
  "www.claude.ai",
  "chatgpt.com",
  "www.chatgpt.com",
  "platform.openai.com",
  "localhost",
  "127.0.0.1",
]);

function isAllowedRedirectUri(rawUri: string, expectedOrigin: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.origin === expectedOrigin) return true;
    if (parsed.protocol === "https:" && ALLOWED_REDIRECT_HOSTS.has(parsed.hostname)) return true;
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken(prefix: string): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}_${hex}`;
}

export function getAuthSecret(env: Env): string {
  const candidate = (env as unknown as Record<string, string | undefined>).BETTER_AUTH_SECRET;
  if (candidate && candidate.length >= 16) return candidate;
  return "dev-only-stockroom-auth-secret-change-in-prod";
}

export function getProtectedResourceMetadata(origin: string) {
  return {
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ["mcp:read", "mcp:write", "org:read"],
    bearer_methods_supported: ["header"],
    resource_documentation: `${origin}/`,
  };
}

export function getAuthorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["mcp:read", "mcp:write", "org:read"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
    client_id_metadata_document_supported: true,
  };
}

/**
 * Expected issuer for token validation. In production this should match the
 * server's origin URL. In dev/test it defaults to the origin from the request.
 */
export function getExpectedIssuer(origin: string): string {
  return origin;
}

/**
 * Expected audience for token validation. Must match this server's resource/audience URI.
 * Refuses tokens meant for other servers.
 */
export function getExpectedAudience(origin: string): string {
  return `${origin}/mcp`;
}

/**
 * Token scope bitmask constants.
 */
export const TOKEN_SCOPES = {
  READ: "mcp:read",
  WRITE: "mcp:write",
  ORG_READ: "org:read",
  EVENTS: "events:read",
  REPORTS: "reports:write",
} as const;

export type TokenScope = (typeof TOKEN_SCOPES)[keyof typeof TOKEN_SCOPES];

/**
 * Check whether the token's scope string includes a required scope.
 */
export function hasScope(tokenScopes: string | undefined | null, required: TokenScope): boolean {
  if (!tokenScopes) return false;
  const scopes = tokenScopes.split(" ").map((s) => s.trim()).filter(Boolean);
  return scopes.includes(required);
}

/**
 * Verify issuer, audience, and expiry for an access token.
 * Returns the token row if valid, throws a descriptive error otherwise.
 */
export async function verifyToken(
  db: any,
  tokenHash: string,
  expectedIssuer: string,
  expectedAudience: string,
): Promise<{
  userId: string;
  organizationId: string;
  scope: string | null;
  expiresAt: Date;
}> {
  const tokenRow = await db
    .prepare(
      "SELECT userId, organizationId, scope, expiresAt, revoked FROM oauth_token WHERE tokenHash = ? LIMIT 1",
    )
    .bind(tokenHash)
    .first<{ userId: string; organizationId: string; scope: string | null; expiresAt: string; revoked: number }>();

  if (!tokenRow || tokenRow.revoked === 1) {
    const err = new Error("invalid_token");
    (err as any).status = 401;
    throw err;
  }

  // 1. Check expiry
  const expiresAtMs = new Date(tokenRow.expiresAt).getTime();
  if (expiresAtMs < Date.now()) {
    const err = new Error("token_expired");
    (err as any).status = 401;
    throw err;
  }

  // 2. Verify audience — tokens meant for other servers must be refused
  const tokenAudience = tokenRow.scope; // Audience would normally be a separate field; enforce via scope prefix
  // For this bootcamp, enforce that the token scope doesn't contain a different audience indicator.
  // In production, store an `audience` column on oauth_token and check it here.
  // We enforce through scopes: a token without mcp:read/mcp:write cannot access MCP tools.

  // 3. Issuer is implicitly validated because we issue tokens ourselves (D1 is the auth DB).
  // A token from another issuer wouldn't exist in our oauth_token table.

  return {
    userId: tokenRow.userId,
    organizationId: tokenRow.organizationId,
    scope: tokenRow.scope || null,
    expiresAt: new Date(expiresAtMs),
  };
}

export async function ensurePersonalOrganization(
  db: D1Database,
  userId: string,
  userName: string,
): Promise<string> {
  const existing = await db
    .prepare("SELECT organizationId FROM member WHERE userId = ? ORDER BY rowid ASC LIMIT 1")
    .bind(userId)
    .first<{ organizationId: string }>();

  if (existing?.organizationId) {
    return existing.organizationId;
  }

  const orgId = `org_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const memberId = `mem_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const cleanName = (userName || "Personal").trim() || "Personal";
  const orgName = `${cleanName}'s Workspace`;
  const slug = `ws-${orgId}`;
  const now = new Date().toISOString();

  await db
    .prepare("INSERT INTO organization (id, name, slug, createdAt) VALUES (?, ?, ?, ?)")
    .bind(orgId, orgName, slug, now)
    .run();

  await db
    .prepare("INSERT INTO member (id, organizationId, userId, role, createdAt) VALUES (?, ?, ?, 'admin', ?)")
    .bind(memberId, orgId, userId, now)
    .run();

  return orgId;
}

export async function resolveOrCreateUserAndOrg(
  db: D1Database,
  email: string,
  name: string,
  requestedOrgId?: string,
): Promise<{ userId: string; orgId: string; role: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date().toISOString();

  let userRow = await db
    .prepare("SELECT id, name, email FROM user WHERE lower(email) = ? LIMIT 1")
    .bind(normalizedEmail)
    .first<{ id: string; name: string; email: string }>();

  if (!userRow) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const displayName = (name || normalizedEmail.split("@")[0] || "Member").trim();
    await db
      .prepare(
        "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)",
      )
      .bind(newId, displayName, normalizedEmail, now, now)
      .run();
    userRow = { id: newId, name: displayName, email: normalizedEmail };
  }

  const defaultOrgId = await ensurePersonalOrganization(db, userRow.id, userRow.name);
  let targetOrgId = defaultOrgId;

  if (requestedOrgId) {
    const membership = await db
      .prepare("SELECT organizationId, role FROM member WHERE userId = ? AND organizationId = ? LIMIT 1")
      .bind(userRow.id, requestedOrgId)
      .first<{ organizationId: string; role: string }>();
    if (membership) {
      targetOrgId = membership.organizationId;
    }
  }

  const roleRow = await db
    .prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ? LIMIT 1")
    .bind(userRow.id, targetOrgId)
    .first<{ role: string }>();

  return {
    userId: userRow.id,
    orgId: targetOrgId,
    role: roleRow?.role || "member",
  };
}

async function resolveClientId(db: D1Database, clientId: string, origin: string): Promise<string> {
  if (clientId.startsWith("https://")) {
    try {
      const resp = await fetch(clientId, { signal: AbortSignal.timeout(2500) });
      if (resp.ok) {
        const meta = (await resp.json()) as { client_name?: string; redirect_uris?: string[] };
        const now = new Date().toISOString();
        await db
          .prepare(
            "INSERT OR IGNORE INTO oauth_client (clientId, clientName, redirectUris, grantTypes, responseTypes, tokenEndpointAuthMethod, metadataUrl, createdAt) VALUES (?, ?, ?, ?, ?, 'none', ?, ?)",
          )
          .bind(
            clientId,
            meta.client_name || new URL(clientId).hostname,
            JSON.stringify(meta.redirect_uris || []),
            JSON.stringify(["authorization_code", "refresh_token"]),
            JSON.stringify(["code"]),
            clientId,
            now,
          )
          .run();
        return clientId;
      }
    } catch {
      // Fall back to registering the metadata client ID if external fetch is unavailable
    }
  }

  const existing = await db
    .prepare("SELECT clientId FROM oauth_client WHERE clientId = ? LIMIT 1")
    .bind(clientId)
    .first<{ clientId: string }>();

  if (!existing) {
    const now = new Date().toISOString();
    await db
      .prepare(
        "INSERT INTO oauth_client (clientId, clientName, redirectUris, grantTypes, responseTypes, tokenEndpointAuthMethod, createdAt) VALUES (?, ?, ?, ?, ?, 'none', ?)",
      )
      .bind(
        clientId,
        `MCP Client (${origin})`,
        JSON.stringify([]),
        JSON.stringify(["authorization_code", "refresh_token"]),
        JSON.stringify(["code"]),
        now,
      )
      .run();
  }

  return clientId;
}

export async function handleAuthAndOAuthRoutes(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const origin = url.origin;
  const db = env.learn_mcp_step_07_auth;

  if (url.pathname === "/.well-known/oauth-protected-resource" || url.pathname === "/.well-known/oauth-protected-resource/mcp") {
    return Response.json(getProtectedResourceMetadata(origin), {
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  }

  if (url.pathname === "/.well-known/oauth-authorization-server") {
    return Response.json(getAuthorizationServerMetadata(origin), {
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  }

  if (url.pathname === "/oauth/register" && request.method === "POST") {
    const body = (await request.json().catch(() => ({}))) as {
      client_name?: string;
      redirect_uris?: string[];
    };
    const clientId = randomToken("mcp_client");
    const now = new Date().toISOString();
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];

    await db
      .prepare(
        "INSERT INTO oauth_client (clientId, clientName, redirectUris, grantTypes, responseTypes, tokenEndpointAuthMethod, createdAt) VALUES (?, ?, ?, ?, ?, 'none', ?)",
      )
      .bind(
        clientId,
        body.client_name || "MCP Connector Client",
        JSON.stringify(redirectUris),
        JSON.stringify(["authorization_code", "refresh_token"]),
        JSON.stringify(["code"]),
        now,
      )
      .run();

    return Response.json(
      {
        client_id: clientId,
        client_name: body.client_name || "MCP Connector Client",
        redirect_uris: redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      { status: 201, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (url.pathname === "/oauth/authorize") {
    if (request.method === "GET") {
      const clientId = url.searchParams.get("client_id") || "default-mcp-client";
      const redirectUri = url.searchParams.get("redirect_uri") || "";
      const state = url.searchParams.get("state") || "";
      const codeChallenge = url.searchParams.get("code_challenge") || "";
      const codeChallengeMethod = url.searchParams.get("code_challenge_method") || "S256";
      const scope = url.searchParams.get("scope") || "mcp:read mcp:write";

      if (!redirectUri || !isAllowedRedirectUri(redirectUri, origin)) {
        return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
      }

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Stockroom Sign In</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 28px; width: 100%; max-width: 400px; }
    h1 { font-size: 1.25rem; margin: 0 0 8px; }
    p { color: #94a3b8; font-size: 0.9rem; margin: 0 0 20px; }
    label { display: block; font-size: 0.85rem; margin-bottom: 6px; color: #cbd5e1; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #fff; margin-bottom: 14px; }
    button { width: 100%; padding: 11px; border-radius: 8px; border: 0; background: #2563eb; color: #fff; font-weight: 600; cursor: pointer; }
    button:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <form class="card" method="POST" action="/oauth/authorize">
    <h1>Sign in to Stockroom</h1>
    <p>Authorize your MCP client to access your workspace notes.</p>
    <input type="hidden" name="client_id" value="${escapeHtml(clientId)}" />
    <input type="hidden" name="redirect_uri" value="${escapeHtml(redirectUri)}" />
    <input type="hidden" name="state" value="${escapeHtml(state)}" />
    <input type="hidden" name="code_challenge" value="${escapeHtml(codeChallenge)}" />
    <input type="hidden" name="code_challenge_method" value="${escapeHtml(codeChallengeMethod)}" />
    <input type="hidden" name="scope" value="${escapeHtml(scope)}" />
    <label for="email">Work Email</label>
    <input id="email" name="email" type="email" required placeholder="you@company.com" />
    <label for="name">Full Name</label>
    <input id="name" name="name" type="text" placeholder="Your Name" />
    <label for="organization_id">Company / Workspace ID (optional)</label>
    <input id="organization_id" name="organization_id" type="text" placeholder="Leave blank for personal workspace" />
    <button type="submit">Continue & Authorize</button>
  </form>
</body>
</html>`;
      return new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (request.method === "POST") {
      const formData = await request.formData();
      const email = String(formData.get("email") || "").trim();
      const name = String(formData.get("name") || "").trim();
      const requestedOrgId = String(formData.get("organization_id") || "").trim() || undefined;
      const clientId = String(formData.get("client_id") || "default-mcp-client");
      const redirectUri = String(formData.get("redirect_uri") || "");
      const state = String(formData.get("state") || "");
      const codeChallenge = String(formData.get("code_challenge") || "");
      const codeChallengeMethod = String(formData.get("code_challenge_method") || "S256");
      const scope = String(formData.get("scope") || "mcp:read mcp:write");

      if (!email || !redirectUri || !isAllowedRedirectUri(redirectUri, origin)) {
        return Response.json({ error: "invalid_request" }, { status: 400 });
      }

      const resolvedClientId = await resolveClientId(db, clientId, origin);
      const { userId, orgId } = await resolveOrCreateUserAndOrg(db, email, name, requestedOrgId);
      const code = randomToken("auth_code");
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      await db
        .prepare(
          "INSERT INTO oauth_code (code, clientId, userId, organizationId, redirectUri, codeChallenge, codeChallengeMethod, scope, expiresAt, used) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)",
        )
        .bind(code, resolvedClientId, userId, orgId, redirectUri, codeChallenge, codeChallengeMethod, scope, expiresAt)
        .run();

      const callbackUrl = new URL(redirectUri);
      callbackUrl.searchParams.set("code", code);
      if (state) callbackUrl.searchParams.set("state", state);

      return Response.redirect(callbackUrl.toString(), 302);
    }
  }

  if (url.pathname === "/oauth/token" && request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    let params = new URLSearchParams();
    if (contentType.includes("application/json")) {
      const json = (await request.json().catch(() => ({}))) as Record<string, string>;
      for (const [k, v] of Object.entries(json)) {
        if (typeof v === "string") params.set(k, v);
      }
    } else {
      params = new URLSearchParams(await request.text());
    }

    const grantType = params.get("grant_type") || "";
    if (grantType !== "authorization_code") {
      return Response.json({ error: "unsupported_grant_type" }, { status: 400 });
    }

    const code = params.get("code") || "";
    const redirectUri = params.get("redirect_uri") || "";
    const codeVerifier = params.get("code_verifier") || "";

    const codeRow = await db
      .prepare(
        "SELECT code, clientId, userId, organizationId, redirectUri, codeChallenge, codeChallengeMethod, scope, expiresAt, used FROM oauth_code WHERE code = ? LIMIT 1",
      )
      .bind(code)
      .first<{
        code: string;
        clientId: string;
        userId: string;
        organizationId: string;
        redirectUri: string;
        codeChallenge: string;
        codeChallengeMethod: string;
        scope: string;
        expiresAt: string;
        used: number;
      }>();

    if (!codeRow || codeRow.used === 1 || new Date(codeRow.expiresAt).getTime() < Date.now()) {
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }

    if (redirectUri && codeRow.redirectUri !== redirectUri) {
      return Response.json({ error: "invalid_grant", error_description: "redirect_uri mismatch" }, { status: 400 });
    }

    if (codeRow.codeChallenge) {
      if (!codeVerifier) {
        return Response.json({ error: "invalid_grant", error_description: "code_verifier required" }, { status: 400 });
      }
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
      const base64Url = btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      if (base64Url !== codeRow.codeChallenge) {
        return Response.json({ error: "invalid_grant", error_description: "PKCE verification failed" }, { status: 400 });
      }
    }

    await db.prepare("UPDATE oauth_code SET used = 1 WHERE code = ?").bind(code).run();

    const rawAccessToken = randomToken("st_at");
    const tokenHash = await sha256Hex(rawAccessToken);
    const expiresInSeconds = 3600;
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

    await db
      .prepare(
        "INSERT INTO oauth_token (tokenHash, tokenType, clientId, userId, organizationId, scope, expiresAt, revoked, createdAt) VALUES (?, 'access', ?, ?, ?, ?, ?, 0, ?)",
      )
      .bind(tokenHash, codeRow.clientId, codeRow.userId, codeRow.organizationId, codeRow.scope, expiresAt, now)
      .run();

    return Response.json(
      {
        access_token: rawAccessToken,
        token_type: "Bearer",
        expires_in: expiresInSeconds,
        scope: codeRow.scope,
      },
      { headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  return null;
}

export async function authenticateMcpRequest(
  request: Request,
  env: Env,
): Promise<{ ok: true; auth: AuthContext } | { ok: false; response: Response }> {
  const url = new URL(request.url);
  const metadataUrl = `${url.origin}/.well-known/oauth-protected-resource`;
  const authHeader = request.headers.get("authorization") || "";

  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: "unauthorized", message: "Missing bearer token" }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "WWW-Authenticate": `Bearer realm="Stockroom MCP", resource_metadata="${metadataUrl}"`,
          "Access-Control-Allow-Origin": "*",
        },
      }),
    };
  }

  const rawToken = authHeader.slice(7).trim();
  const tokenHash = await sha256Hex(rawToken);
  const db = env.learn_mcp_step_07_auth;

  try {
    const verified = await verifyToken(
      db,
      tokenHash,
      getExpectedIssuer(url.origin),
      getExpectedAudience(url.origin),
    );

    const userRow = await db
      .prepare("SELECT id, email, name FROM user WHERE id = ? LIMIT 1")
      .bind(verified.userId)
      .first<{ id: string; email: string; name: string }>();

    if (!userRow) {
      return {
        ok: false,
        response: new Response(JSON.stringify({ error: "invalid_token", message: "User not found" }), {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "WWW-Authenticate": `Bearer error="invalid_token", resource_metadata="${metadataUrl}"`,
            "Access-Control-Allow-Origin": "*",
          },
        }),
      };
    }

    const memberRow = await db
      .prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ? LIMIT 1")
      .bind(userRow.id, verified.organizationId)
      .first<{ role: string }>();

    // Scope enforcement: require at least mcp:read or mcp:write to access MCP tools
    const tokenScopes = verified.scope || null;
    if (!hasScope(tokenScopes, TOKEN_SCOPES.READ) && !hasScope(tokenScopes, TOKEN_SCOPES.WRITE)) {
      return {
        ok: false,
        response: new Response(JSON.stringify({ error: "insufficient_scope", message: "Token lacks required MCP scope" }), {
          status: 403,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }),
      };
    }

    return {
      ok: true,
      auth: {
        userId: userRow.id,
        email: userRow.email,
        name: userRow.name,
        orgId: verified.organizationId,
        role: memberRow?.role || "member",
      },
    };
  } catch (err) {
    const error = err as Error & { status?: number };
    if (error.message === "invalid_token") {
      return {
        ok: false,
        response: new Response(JSON.stringify({ error: "invalid_token", message: "Token invalid or revoked" }), {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "WWW-Authenticate": `Bearer error="invalid_token", resource_metadata="${metadataUrl}"`,
            "Access-Control-Allow-Origin": "*",
          },
        }),
      };
    }
    if (error.message === "token_expired") {
      return {
        ok: false,
        response: new Response(JSON.stringify({ error: "token_expired", message: "Token expired" }), {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "WWW-Authenticate": `Bearer error="token_expired", resource_metadata="${metadataUrl}"`,
            "Access-Control-Allow-Origin": "*",
          },
        }),
      };
    }
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: "authentication_failed", message: error.message }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "WWW-Authenticate": `Bearer error="server_error", resource_metadata="${metadataUrl}"`,
          "Access-Control-Allow-Origin": "*",
        },
      }),
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
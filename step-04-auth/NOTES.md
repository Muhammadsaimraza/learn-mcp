https://learn-mcp-step-04.saimraza-mcp.workers.dev/mcp

## OAuth 2.1, Discovery & Per-User Authorization
- Unauthenticated requests to `/mcp` return `401 Unauthorized` with a `WWW-Authenticate` header pointing to `/.well-known/oauth-protected-resource`, which links to `/.well-known/oauth-authorization-server`.
- Supports Client ID Metadata Documents (URL `client_id`) as well as Dynamic Client Registration (`/oauth/register`) fallback, PKCE (`S256`) authorization (`/oauth/authorize`), and token exchange (`/oauth/token`).
- Verified bearer tokens resolve `userId` and active `orgId` (never taken from tool arguments), while `role` (`admin` / `member`) is queried from D1's `member` table on every request.

## Multi-Tenancy, Per-User KV Isolation & Admin Tool
- First sign-in creates a personal workspace (`organization` + `member` with `admin` role) in Cloudflare D1 (`learn_mcp_step_04_auth`).
- All notes in Workers KV use `org:<orgId>:user:<userId>:note:<noteId>` and list only `org:<orgId>:user:<userId>:note:`, keeping each company and user strictly isolated.
- `list_company_members` checks the caller's role in D1 and returns a `403` error if the caller is not an `admin` (`owner` / `admin`).

## Security Review & SSO / Enterprise-Managed Authorization (ID-JAG)
- **Security review:** Raw tokens are never stored directly—only SHA-256 hashes are persisted in `oauth_token`; redirect URIs are validated against an explicit allowlist/origin; secrets live in `BETTER_AUTH_SECRET` rather than source code. (For production hardening: tighten CORS from `*` to explicit MCP client origins and add rate limiting on `/oauth/authorize` and `/oauth/token`.)
- **SSO vs. Enterprise-Managed Authorization (ID-JAG):** SSO (`@better-auth/sso` via OIDC/SAML) authenticates a user with their company IdP during sign-in, while our server still enforces tenant and role rules. Enterprise-Managed Authorization lets an enterprise IdP issue an ID-JAG so an admin authorizes a connector once for employees without individual consent prompts; accepting an ID-JAG requires verifying its signature via the IdP's JWKS, `iss`, `aud`, and `exp`, mapping `sub`/`email` to a user and company, and issuing a local MCP token.

## Reflection
I learned how OAuth discovery metadata, D1 tenant/role lookups, and `org:<orgId>:user:<userId>:note:<noteId>` KV prefixes protect multi-tenant MCP tools and isolate each user's notes.
The hardest part was hitting a `ZodLazy is not a constructor` bundle validation failure during Wrangler deployment, which I resolved by keeping runtime auth/OAuth/D1 logic clean in `src/auth.ts` and verifying `typecheck`, `vitest`, and `wrangler deploy`.
Next, I want to explore how MCP apps, interactive UIs, and background tasks build on authenticated per-user sessions.

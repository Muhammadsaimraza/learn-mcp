https://learn-mcp-step-07.saimraza-mcp.workers.dev/mcp

## Step 07: Multi-Tenancy, Tenant Router, KV Cache & Isolation

### Deployment & Verification Summary
- **Live MCP Endpoint:** `https://learn-mcp-step-07.saimraza-mcp.workers.dev/mcp`
- **Shared Tier (`org-company-a` / `member`):** Verified via Claude (`claude.png`) — returns only `ORD-A-101` from the shared PostgreSQL database with Row-Level Security (`app.tenant_id`), blocks cross-tenant access to `ORD-B-201`, and rejects `update_company_settings` with `403 Forbidden` for the `member` role.
- **Enterprise Tier (`org-company-b` / `admin`):** Verified via ChatGPT (`chatgpt.png`) — routes to the dedicated enterprise PostgreSQL database (`HYPERDRIVE_ENTERPRISE`), returns only `ORD-B-201`, and permits the `admin` role to run `update_company_settings` with KV cache invalidation via `TENANT_KV`.

### Reflection
In this step, I learned how to design and deploy a multi-tenant MCP server that dynamically routes requests between a shared PostgreSQL database with Row-Level Security (RLS) and a dedicated enterprise database using Cloudflare KV caching and role-based access control.
The main challenges were aligning the remote Cloudflare D1 authentication tables and resolving local ISP `ERR_CONNECTION_RESET` issues during the `*.workers.dev` OAuth flow, which I solved by initializing the exact D1 schema and verifying both tenants live on Claude and ChatGPT using Cloudflare WARP.
Next, I plan to explore automated tenant onboarding, per-tenant rate limiting, and dynamic connection pooling for production multi-tenant AI agents.
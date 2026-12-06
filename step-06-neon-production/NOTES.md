Live MCP Server URL: https://learn-mcp-step-06.saimraza-mcp.workers.dev/mcp

## Step 06 — Neon Postgres Production, Hyperdrive & Row-Level Security

### Architecture & Isolation Summary
- **Production Branch & Connection Pooling:** Deployed on Cloudflare Workers (`learn-mcp-step-06`) connected to Neon Postgres via Cloudflare Hyperdrive (`35ca5b52651947fa8b9c56edcb539233`) with **query caching disabled** so pooled queries never leak across tenants.
- **Least-Privilege Role & RLS Enforcement:** Runtime queries connect via `learn_mcp_connector` (`LOGIN NOBYPASSRLS`) with `SELECT, INSERT, UPDATE, DELETE` on the five 3NF business tables (`customers`, `categories`, `products`, `orders`, `order_items`) and `TRUNCATE` revoked. Every table enforces `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` using policies with both `USING` and `WITH CHECK` bound to `NULLIF(current_setting('app.tenant_id', true), '')`, failing closed when unset.
- **Transaction-Local Tenant Context:** `forTenant(ctx, fn)` sets `set_config('app.tenant_id', orgId, true)` inside a database transaction (`BEGIN` ... `COMMIT`/`ROLLBACK`) using only the verified token/session `orgId`—never client-supplied parameters.
- **Planted Bugs vs. Query-Level Check:** The data matrix test verifies cross-tenant isolation (`own > 0`, `cross === 0`), catches a permissive `WITH CHECK (true)` policy, verifies failing closed outside `forTenant`, and pairs RLS with a query-level assertion requiring an explicit `org_id` predicate in SQL queries.

Practice: 1 Neon Postgres with Cloudflare Hyperdrive (query caching OFF) and D1 auth metadata, 2 Least-privilege connector role (`NOBYPASSRLS`) with `TRUNCATE` revoked, 3 `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on all 5 business tables, 4 Fail-closed policies using `NULLIF(current_setting('app.tenant_id', true), '')` in both `USING` and `WITH CHECK`, 5 Transaction-local `set_config('app.tenant_id', orgId, true)` inside `forTenant`, 6 Verified `orgId` resolved strictly from signed Bearer token/auth context rather than tool arguments, 7 Keyset cursor pagination in `list_orders` with compact summary output, 8 Atomic `create_order` transaction copying `products.catalog_price` into `order_items.unit_price`, 9 Cross-tenant RLS matrix and planted-bug tests in `rlsMatrix.test.ts` plus query-level `org_id` checks, 10 End-to-end verification in Claude and ChatGPT with screenshots and `step-06-done` tag.

---

Main ne is step mein seekha ke production mein Neon Postgres, Cloudflare Hyperdrive (caching off), aur PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY` + `NOBYPASSRLS`) ke zariye multi-tenant data ko database level par kaise isolate kiya jata hai.
Sab se bara masla Windows par `.dev.vars` path resolution, `order_items` schema columns, aur Claude/ChatGPT custom connector authentication mein aaya, jise maine `path.resolve`, schema inspection, aur HMAC Bearer token verification add karke hal kiya.
Aage main khud full OAuth 2.1 / PKCE authorization flow, automated Neon branching CI checks, aur production observability metrics implement karna seekhunga.
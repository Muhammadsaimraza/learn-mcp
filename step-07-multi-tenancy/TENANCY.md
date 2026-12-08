# Tenancy Decision Record

## Isolation Models Compared

| Model | Isolation | Cost | Migrations | Noisy Neighbours | Backups | Compliance |
| --- | --- | --- | --- | --- | --- | --- |
| **Shared schema with Row-Level Security** | Tenant-scoped rows via `org_id` + PostgreSQL RLS (`FORCE ROW LEVEL SECURITY`) | Lowest — single database serves all tenants | Single migration script runs on all tenant databases simultaneously | RLS blocks cross-tenant reads at SQL level | Standard cloud backups; rows are naturally isolated | Good — RLS policies enforce data residency per tenant |
| **Schema per tenant** | Separate database schema per tenant (`SET search_path`) | Medium — each tenant gets its own schema, still shared DB | Separate migration per tenant or orchestrated batch | Schemas are isolated, but same DB connection could leak context | Separate schemas get separate backups | Very good — schema isolation provides strong boundaries |
| **Database / Neon project per tenant** | Dedicated database/Neon project per tenant | Highest — separate database infrastructure per tenant | Separate migration runs per database; can use different versions | Complete isolation — no shared resources | Dedicated backups per tenant | Excellent — meets strict compliance (GDPR, HIPAA) etc. |

## Architectural Choice: Shared Schema + RLS for Default Tier + Dedicated Neon DB for Enterprise Tier

- **Deployment & Bindings (`learn-mcp-step-07`)**: Deployed to Cloudflare Workers at `https://learn-mcp-step-07.saimraza-mcp.workers.dev/mcp` using `HYPERDRIVE` (`learn-mcp-step-07-shared-hd`, caching disabled) for shared tenants, `HYPERDRIVE_ENTERPRISE` (`learn-mcp-step-07-enterprise-hd`, caching disabled) for enterprise tenants, `TENANT_KV` for per-tenant cached config, and `learn_mcp_step_07_auth` (D1) for auth/membership state.

### Rationale

1. **Cost Efficiency**: Shared schema + RLS serves the majority of "shared-tier" companies with minimal infrastructure overhead. Only enterprise companies that require dedicated databases pay the premium.

2. **Migration Simplicity**: A single numbered migration script (`runAllMigrations.ts`) applies identically to both shared and enterprise databases. This ensures schema parity while avoiding the complexity of per-tenant migration orchestration.

3. **Row-Level Security Enforcement**: PostgreSQL RLS with `FORCE ROW LEVEL SECURITY` and `current_setting('app.tenant_id', true)` ensures that **at the database level**, rows from one org can never be accessed by another org, regardless of application code. This is a defense-in-depth measure — even if a tool accidentally omits an `org_id` filter, RLS blocks it.

4. **Enterprise Isolation**: Dedicated Neon databases (via `HYPERDRIVE_ENTERPRISE`) provide complete infrastructure isolation for enterprise tenants. These companies can have their own security policies, backup schedules, and compliance requirements that differ from shared tenants.

5. **Tenant Router Pattern**: The `src/tenantRouter.ts` abstracts away which database a tenant uses. No tool code knows or cares whether a given org is shared or enterprise — they all go through the same tool calls, and the router handles the database selection and tenant context setup.

### Touchpoints and Tenant Context

Every touchpoint in the server receives the verified tenant context through the following mechanisms:

- **Tools**: All MCP tools receive `orgId` from the verified bearer token via `resolveAuthenticatedContext`. The `forTenant()` helper sets `app.tenant_id` per transaction, and the tenant router selects the appropriate database client.

- **Resources**: Any database resources follow the same pattern — resolve org from auth, set tenant context, execute query with RLS.

- **Prompts**: Prompts that reference business data resolve the org from the token and scope all references through the tenant router.

- **KV Keys**: All KV keys follow the pattern `org:${orgId}:...` built with the `tenantKey()` helper, ensuring Company A's cached settings never leak to Company B.

- **Background Envelopes**: Queue messages, Workflow params, tasks, and events all carry a `TenantEnvelope` (`{ orgId, userId, requestId }`). Handlers re-verify the envelope before touching data.

- **Logs**: All structured logs include `orgId` and `userId` from the authenticated context, enabling per-tenant log queries and auditing.

- **Authentication**: The verified token is the single source of truth for `orgId`. No tool, resource, or prompt accepts `org_id` or `user_id` as input parameters — they must all resolve from the verified session.

## Key Design Decisions

- **No tool accepts `org_id` as input**: The `orgId` is always resolved from the verified Bearer token once per request strictly in `resolveAuthenticatedContext()`.

- **Per-request verification**: On every single request, the server verifies against the D1/auth membership table that `userId` is still an active member of `orgId` and loads their current `role` (`admin` vs `member`). A removed member or demoted admin loses access on the very next call.

- **KV-namespaced config**: Per-company settings are cached in Workers KV under `org:${orgId}:settings` with a short TTL. On cache miss, they load from Postgres via the tenant router.

- **Migration parity**: The same numbered SQL migrations run on both shared and enterprise databases, ensuring schema consistency across tiers.

- **Cross-tenant tests**: Every step from step 8 onward keeps a cross-tenant test suite passing, proving that Company A can never read or overwrite Company B's data.

## Verification & Test Results

- **Test Suite (`npm test`)**: Passed **3 test files (21 tests)** across `src/index.test.ts` (4 tests), `src/rlsMatrix.test.ts` (10 tests), and `tests/tenancy/crossTenant.test.ts` (7 tests), validating RLS enforcement, `app.tenant_id` transaction scoping, KV key isolation, and cross-tenant query blocking.
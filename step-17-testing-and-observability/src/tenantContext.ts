import type { Client } from "pg";
import { withTenantDatabase } from "./tenantRouter.js";
import type { TenantContext } from "./tenant.js";

/**
 * Execute a callback within a transaction that sets the tenant context via
 * `set_config('app.tenant_id', $1, true)`.
 *
 * This ensures:
 * - The tenant ID comes from the verified token (never from client input)
 * - The setting is local to this transaction (TEMPORARY via is_local=true)
 * - Pooled connections never leak tenant context across requests
 * - RLS policies using `current_setting('app.tenant_id', true)` enforce isolation
 */
export async function forTenant<T>(
  env: any,
  ctx: TenantContext,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  return withTenantDatabase(env, ctx, fn);
}

/**
 * Helper to run a query with tenant context, returning identical "not found"
 * whether a record doesn't exist or belongs to another tenant.
 */
export async function queryForTenant<T extends import("pg").QueryResultRow>(
  env: any,
  ctx: TenantContext,
  sql: string,
  params: unknown[]
): Promise<T[]> {
  return forTenant(env, ctx, async (client) => {
    const res = await client.query<T>(sql, params);
    return res.rows;
  });
}
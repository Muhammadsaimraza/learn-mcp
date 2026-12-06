import type { QueryResultRow } from "pg";
import type { Client } from "pg";
import { withPgClient } from "./db.js";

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
  databaseUrl: string,
  orgId: string,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const cleanOrgId = orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required for tenant-scoped operation.");
  }

  return withPgClient(databaseUrl, async (client) => {
    await client.query("BEGIN");
    try {
      // Set tenant context for this transaction only (is_local = true)
      // Using a parameterized query to prevent any injection risk
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [cleanOrgId]);

      const result = await fn(client);

      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });
}

/**
 * Helper to run a query with tenant context, returning identical "not found"
 * whether a record doesn't exist or belongs to another tenant.
 */
export async function queryForTenant<T extends QueryResultRow>(
  databaseUrl: string,
  orgId: string,
  sql: string,
  params: unknown[]
): Promise<T[]> {
  return forTenant(databaseUrl, orgId, async (client) => {
    const res = await client.query<T>(sql, params);
    return res.rows;
  });
}
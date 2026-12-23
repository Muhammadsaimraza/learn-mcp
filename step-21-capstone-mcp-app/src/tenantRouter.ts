const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function toTenantUuid(orgId: string): Promise<string> {
  const clean = orgId.trim();
  if (UUID_RE.test(clean)) return clean;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
import type { Client } from "pg";
import { withPgClient } from "./db.js";
import type { TenantContext } from "./tenant.js";

export interface DatabaseClient {
  query: (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>;
}

export class TenantDatabase {
  constructor(private connectionString: string) {}

  async query<T = unknown>(sql: string, params: unknown[] = []): Promise<{ rows: T[] }> {
    return withPgClient(this.connectionString, async (client) => {
      const res = await client.query<T & import("pg").QueryResultRow>(sql, params);
      return { rows: res.rows };
    });
  }
}

export function getTenantDatabase(env: any, ctx: TenantContext): TenantDatabase {
  const connectionString =
    ctx.tier === "enterprise"
      ? (env?.HYPERDRIVE_ENTERPRISE?.connectionString ?? process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL)
      : (env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL);

  if (!connectionString) {
    throw new Error(`Missing database connection string for tier ${ctx.tier}`);
  }

  return new TenantDatabase(connectionString);
}

export async function withTenantDatabase<T>(
  env: any,
  ctx: TenantContext,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  if (!ctx || typeof ctx.orgId !== "string" || !ctx.orgId.trim()) {
    throw new Error("Invalid or missing tenant orgId in TenantContext");
  }

  const connectionString =
    ctx.tier === "enterprise"
      ? (env?.HYPERDRIVE_ENTERPRISE?.connectionString ?? process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL)
      : (env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL);

  if (!connectionString) {
    throw new Error(`Missing database connection string for tier ${ctx.tier}`);
  }

  return withPgClient(connectionString, async (client) => {
    await client.query("BEGIN");
    try {
      const tenantUuid = await toTenantUuid(ctx.orgId);
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantUuid]);
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });
}
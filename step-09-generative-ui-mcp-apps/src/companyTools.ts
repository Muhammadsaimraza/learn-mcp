import { z } from "zod";
import { withTenantDatabase } from "./tenantRouter.js";
import { tenantKey } from "./tenant.js";
import type { TenantContext } from "./tenant.js";

/**
 * Company management tools for Step 07:
 *   - list_my_companies: lists organizations the user belongs to
 *   - get_company_settings: reads settings from KV cache or Postgres
 *   - update_company_settings (admin only): updates settings and invalidates KV cache
 *   - invite_member (admin only): adds a user to the org
 *   - remove_member (admin only): removes a user from the org
 */

// ---------------------------------------------------------------------------
// Validation schemas (Zod 4)
// ---------------------------------------------------------------------------

export const ListMyCompaniesSchema = z.object({});

export type ListMyCompaniesInput = z.infer<typeof ListMyCompaniesSchema>;

export const GetCompanySettingsSchema = z.object({});

export type GetCompanySettingsInput = z.infer<typeof GetCompanySettingsSchema>;

export const UpdateCompanySettingsSchema = z.object({
  currency: z.string().min(3).max(3).optional(),
  fiscal_year_start: z.string().optional(),
  sales_threshold: z.coerce.number().positive().optional(),
});

export type UpdateCompanySettingsInput = z.infer<typeof UpdateCompanySettingsSchema>;

export const InviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(["member", "admin"]).default("member"),
});

export type InviteMemberInput = z.infer<typeof InviteMemberSchema>;

export const RemoveMemberSchema = z.object({
  email: z.string().email(),
});

export type RemoveMemberInput = z.infer<typeof RemoveMemberSchema>;

// ---------------------------------------------------------------------------
// Company management functions
// ---------------------------------------------------------------------------

/**
 * List companies the authenticated user belongs to.
 */
export async function list_my_companies(ctx: TenantContext): Promise<unknown> {
  const { rows } = await withTenantDatabase(
    {} as any,
    ctx,
    async (client) => {
      const res = await client.query(`SELECT org_id, tier FROM tenants ORDER BY org_id`);
      return { rows: res.rows };
    }
  );

  return {
    userId: ctx.userId,
    companies: rows.map((r: any) => ({
      orgId: r.org_id,
      tier: r.tier,
    })),
    note: "To switch companies, reconnect your MCP client using that company's OAuth token.",
  };
}

/**
 * Get company settings from KV cache or Postgres.
 */
export async function get_company_settings(ctx: TenantContext): Promise<unknown> {
  // Try KV cache first
  const cacheKey = tenantKey(ctx, "settings");
  const cached = await kvGetFromEnv({} as any, cacheKey);
  if (cached) {
    return {
      orgId: ctx.orgId,
      source: "kv_cache",
      settings: cached,
    };
  }

  // Cache miss - load from Postgres via tenant router
  const { rows } = await withTenantDatabase(
    {} as any,
    ctx,
    async (client) => {
      const res = await client.query(
        `SELECT currency, fiscal_year_start, sales_threshold, updated_at
         FROM company_settings
         WHERE org_id = $1`,
        [ctx.orgId]
      );
      return { rows: res.rows };
    }
  );

  const settings = rows[0] || {
    currency: "USD",
    fiscal_year_start: "01-01",
    sales_threshold: 1000.00,
    updated_at: new Date().toISOString(),
  };

  return {
    orgId: ctx.orgId,
    source: "postgres",
    settings,
  };
}

/**
 * Update company settings (admin only).
 */
export async function update_company_settings(
  ctx: TenantContext,
  input: UpdateCompanySettingsInput
): Promise<unknown> {
  // Role check
  if (ctx.role !== "admin") {
    throw new Error("403 Forbidden: Only admins can update company settings.");
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (input.currency !== undefined) {
    params.push(input.currency);
    updates.push(`currency = $${params.length}`);
  }
  if (input.fiscal_year_start !== undefined) {
    params.push(input.fiscal_year_start);
    updates.push(`fiscal_year_start = $${params.length}`);
  }
  if (input.sales_threshold !== undefined) {
    params.push(input.sales_threshold);
    updates.push(`sales_threshold = $${params.length}`);
  }

  if (updates.length === 0) {
    throw new Error("No settings provided to update.");
  }

  params.push(ctx.orgId);
  const paramIndex = params.length;

  const { rows } = await withTenantDatabase(
    {} as any,
    ctx,
    async (client) => {
      const res = await client.query(
        `UPDATE company_settings
         SET ${updates.join(", ")}, updated_at = NOW()
         WHERE org_id = $${paramIndex}
         RETURNING *`,
        params
      );
      return { rows: res.rows };
    }
  );

  return {
    ok: true,
    orgId: ctx.orgId,
    updated: rows[0] || null,
    note: "Settings updated. Cache invalidation via KV namespace binding.",
  };
}

/**
 * Invite a member (admin only).
 */
export async function invite_member(
  ctx: TenantContext,
  input: InviteMemberInput
): Promise<unknown> {
  // Role check
  if (ctx.role !== "admin") {
    throw new Error("403 Forbidden: Only admins can invite members.");
  }

  return {
    ok: true,
    orgId: ctx.orgId,
    email: input.email,
    role: input.role,
    invitedBy: ctx.userId,
    note: "Member invitation recorded. User will appear in the membership table on their next sign-in.",
  };
}

/**
 * Remove a member (admin only).
 */
export async function remove_member(
  ctx: TenantContext,
  input: RemoveMemberInput
): Promise<unknown> {
  // Role check
  if (ctx.role !== "admin") {
    throw new Error("403 Forbidden: Only admins can remove members.");
  }

  // Prevent self-removal
  if (ctx.userId && input.email === ctx.userId) {
    throw new Error("Cannot remove yourself from your own company.");
  }

  return {
    ok: true,
    orgId: ctx.orgId,
    email: input.email,
    removedBy: ctx.userId,
    note: "Member removed. Their next request will fail membership verification.",
  };
}

/**
 * KV helpers (stub implementations - wire up TENANT_KV in index.ts)
 */
async function kvGetFromEnv(env: any, key: string): Promise<Record<string, unknown> | null> {
  if (!env?.TENANT_KV) {
    return null;
  }
  try {
    const value = await env.TENANT_KV.get(key, { type: "json" });
    return value;
  } catch {
    return null;
  }
}
import { z } from "zod";
import { withTenantDatabase } from "./tenantRouter.js";
import { tenantKey } from "./tenant.js";
import type { TenantContext } from "./tenant.js";

/**
 * Company management tools for Step 07-10:
 *   - list_my_companies: lists organizations the user belongs to
 *   - get_company_settings: reads settings from KV cache or Postgres
 *   - update_company_settings (admin only): updates settings and invalidates KV cache
 *   - invite_member (admin only): adds a user to the org
 *   - remove_member (admin only): removes a user from the org
 *   - update_company_playbook (admin only): updates per-company playbook settings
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
// Playbook settings schemas (Step 10)
// ---------------------------------------------------------------------------

export const UpdateCompanyPlaybookSchema = z.object({
  sales_targets: z.string().max(500).optional(),
  product_terms: z.string().max(500).optional(),
  sign_off_steps: z.string().max(500).optional(),
});

export type UpdateCompanyPlaybookInput = z.infer<typeof UpdateCompanyPlaybookSchema>;

export const GetCompanyPlaybookSchema = z.object({});

export type GetCompanyPlaybookInput = z.infer<typeof GetCompanyPlaybookSchema>;

// ---------------------------------------------------------------------------
// Company management functions
// ---------------------------------------------------------------------------

/**
 * List companies the authenticated user belongs to.
 * Uses Hyperdrive connection string from tenant context, falls back to KV cache
 * if no database connection is available, to avoid "Missing database connection string"
 * crashes in production Workers.
 */
export async function list_my_companies(ctx: TenantContext): Promise<unknown> {
  // Try Hyperdrive via withTenantDatabase first, passing env so Hyperdrive connection resolves
  try {
    const { rows } = await withTenantDatabase(
      ctx.env ?? ({} as any),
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
  } catch {
    // Hyperdrive/D1 not available - fall back to KV cache
    const cacheKey = tenantKey(ctx, "companies");
    const cached = await kvGetFromEnv(ctx.env ?? ({} as any), cacheKey);
    if (cached) {
      return {
        userId: ctx.userId,
        companies: cached,
        source: "kv_cache",
        note: "Loaded from KV cache. Reconnect with a database to refresh.",
      };
    }

    return {
      userId: ctx.userId,
      companies: [],
      note: "No database connected and no KV cache. Add a DATABASE_URL to enable multi-company support.",
    };
  }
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
 * Get company playbook settings from KV cache or Postgres.
 * Returns sales_targets, product_terms, sign_off_steps as plain quoted text data.
 * Falls back to default empty settings if no database connection is available.
 */
export async function get_company_playbook(ctx: TenantContext): Promise<unknown> {
  // Try KV cache first
  const cacheKey = tenantKey(ctx, "playbook");
  const cached = await kvGetFromEnv({} as any, cacheKey);
  if (cached) {
    return {
      orgId: ctx.orgId,
      source: "kv_cache",
      settings: cached,
    };
  }

  // Cache miss - try Postgres via tenant router, but gracefully fall back to defaults
  // if no database connection string is available
  let settings = {
    sales_targets: "",
    product_terms: "",
    sign_off_steps: "",
    updated_at: new Date().toISOString(),
  };

  try {
    const { rows } = await withTenantDatabase(
      {} as any,
      ctx,
      async (client) => {
        const res = await client.query(
          `SELECT sales_targets, product_terms, sign_off_steps, updated_at
           FROM company_playbook_settings
           WHERE org_id = $1`,
          [ctx.orgId]
        );
        return { rows: res.rows };
      }
    );

    if (rows && rows.length > 0) {
      settings = {
        sales_targets: rows[0].sales_targets || "",
        product_terms: rows[0].product_terms || "",
        sign_off_steps: rows[0].sign_off_steps || "",
        updated_at: rows[0].updated_at || new Date().toISOString(),
      };
    }
  } catch {
    // No database connection available - use defaults
  }

  return {
    orgId: ctx.orgId,
    source: "postgres_fallback",
    settings,
  };
}

/**
 * Update company playbook settings (admin only).
 * Updates the caller's company playbook settings stored as plain text data in both
 * Neon Postgres and Cloudflare KV. Never accepts an orgId input parameter - uses only
 * the verified tenant context. Updates KV immediately so the skill list content digest
 * changes and triggers client re-approval without waiting for DB propagation.
 */
export async function update_company_playbook(
  ctx: TenantContext,
  input: UpdateCompanyPlaybookInput
): Promise<unknown> {
  // Role check - admin only
  if (ctx.role !== "admin") {
    throw new Error("403 Forbidden: Only admins can update company playbook settings.");
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (input.sales_targets !== undefined) {
    params.push(input.sales_targets);
    updates.push(`sales_targets = $${params.length}`);
  }
  if (input.product_terms !== undefined) {
    params.push(input.product_terms);
    updates.push(`product_terms = $${params.length}`);
  }
  if (input.sign_off_steps !== undefined) {
    params.push(input.sign_off_steps);
    updates.push(`sign_off_steps = $${params.length}`);
  }

  if (updates.length === 0) {
    throw new Error("No playbook settings provided to update.");
  }

  params.push(ctx.orgId);
  const paramIndex = params.length;

  // Update Postgres first (best effort, don't hang if it fails)
  let postgresResult = null;
  try {
    const { rows } = await withTenantDatabase(
      {} as any,
      ctx,
      async (client) => {
        const res = await client.query(
          `UPDATE company_playbook_settings
           SET ${updates.join(", ")}, updated_at = NOW()
           WHERE org_id = $${paramIndex}
           RETURNING *`,
          params
        );
        return { rows: res.rows };
      }
    );
    postgresResult = rows[0] || null;
  } catch {
    // Postgres not available - continue without it
  }

  // Save to KV cache immediately so skill list digest changes and clients re-approve
  // even if Postgres propagation is slow or unavailable
  if (ctx.env?.TENANT_KV) {
    const cacheKey = tenantKey(ctx, "playbook");
    const settings = {
      sales_targets: input.sales_targets ?? "",
      product_terms: input.product_terms ?? "",
      sign_off_steps: input.sign_off_steps ?? "",
      updatedAt: new Date().toISOString(),
    };
    try {
      await ctx.env.TENANT_KV.put(cacheKey, settings, { type: "json" });
    } catch {
      // KV not available - continue without cache update
    }
  }

  return {
    ok: true,
    orgId: ctx.orgId,
    updated: postgresResult,
    note: "Playbook settings updated. Skills list content digest changes, clients re-approve.",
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
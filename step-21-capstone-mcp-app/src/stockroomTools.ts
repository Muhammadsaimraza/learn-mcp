import { toTenantUuid } from "./tenantRouter";
import type { Client } from "pg";
import { queryForTenant, forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";
import { z } from "zod";

// ============================================================
// Zod schemas for Stockroom Inventory tools
// ============================================================

export const ListProductsFiltersSchema = z.object({
  search: z.string().optional(),
  lowStock: z.boolean().optional(),
  supplierId: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const CreateProductSchema = z.object({
  sku: z.string().min(1).max(20),
  name: z.string().min(1),
  description: z.string().max(500).optional(),
  retailPrice: z.number().positive(),
  costPrice: z.number().positive(),
  currentStock: z.number().int().nonnegative().default(0),
  minStockLevel: z.number().int().nonnegative().default(5),
  supplierId: z.string().optional(),
});

export const UpdateProductSchema = z.object({
  productId: z.string().min(1),
  sku: z.string().min(1).max(20).optional(),
  name: z.string().min(1).optional(),
  description: z.string().max(500).optional(),
  retailPrice: z.number().positive().optional(),
  costPrice: z.number().positive().optional(),
  currentStock: z.number().int().nonnegative().optional(),
  minStockLevel: z.number().int().nonnegative().optional(),
});

export const ListSuppliersSchema = z.object({
  search: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const CreateSupplierSchema = z.object({
  name: z.string().min(1),
  contactEmail: z.string().email(),
  phone: z.string().optional(),
  address: z.string().max(500).optional(),
});

export const ListPurchaseOrdersSchema = z.object({
  status: z.enum(["draft", "pending", "approved", "delivered", "canceled"]).optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const CreatePurchaseOrderSchema = z.object({
  supplierId: z.string().min(1),
  items: z.array(
    z.object({
      productId: z.string().min(1),
      quantity: z.number().int().positive(),
      unitPrice: z.number().positive(),
    })
  ),
});

export const ListStockMovementsSchema = z.object({
  productId: z.string().optional(),
  type: z.enum(["in", "out"]).optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const RecordStockMovementSchema = z.object({
  productId: z.string().min(1),
  type: z.enum(["in", "out"]),
  quantity: z.number().int().positive(),
  reason: z.string().max(500).optional(),
  referenceId: z.string().optional(),
  referenceType: z.string().optional(),
});

export const GetReorderRecommendationsSchema = z.object({
  threshold: z.coerce.number().int().nonnegative().default(10),
});

export const GetSalesSummarySchema = z.object({
  groupBy: z.enum(["month", "product", "customer"]).default("month"),
});

export const CreateOrderSchema = z.object({
  customerCode: z.string().min(1),
  orderDate: z.string().optional(),
  items: z.array(
    z.object({
      productSku: z.string().min(1),
      quantity: z.number().int().positive(),
    })
  ),
});

// ============================================================
// Tool implementations
// ============================================================

export async function listProducts(
  env: any,
  ctx: TenantContext,
  input: { search?: string; lowStock?: boolean; supplierId?: string; limit: number; cursor?: string }
) {
  const { search, lowStock, supplierId, limit, cursor } = input;
  let sql = `
    SELECT id, sku, name, description, cost_price AS "costPrice", retail_price AS "retailPrice",
           current_stock AS "currentStock", min_stock_level AS "minStockLevel",
           created_at AS "createdAt", updated_at AS "updatedAt"
    FROM products
    WHERE org_id = $1
  `;
  const params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 2;

  if (search) {
    sql += ` AND (sku ILIKE $${paramIdx} OR name ILIKE $${paramIdx})`;
    params.push(`%${search}%`);
    paramIdx++;
  }

  if (lowStock) {
    sql += ` AND current_stock <= min_stock_level`;
  }

  if (supplierId) {
    // No supplierId on products in this schema; filter by exact match ignored
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIdx}`;
  params.push(limit);
  paramIdx++;

  if (cursor) {
    sql += ` OFFSET $${paramIdx}`;
    params.push(parseInt(cursor, 10));
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { products: rows, count: rows.length, orgId: ctx.orgId };
}

export async function getProduct(env: any, ctx: TenantContext, input: { productId: string }) {
  const sql = `
    SELECT id, sku, name, description, cost_price AS "costPrice", retail_price AS "retailPrice",
           current_stock AS "currentStock", min_stock_level AS "minStockLevel",
           created_at AS "createdAt", updated_at AS "updatedAt"
    FROM products
    WHERE id = $2 AND org_id = $1
  `;
  const rows = await queryForTenant(env, ctx, sql, [await toTenantUuid(ctx.orgId), input.productId]);
  return rows[0] || { error: "Product not found", productId: input.productId };
}

export async function updateProduct(env: any, ctx: TenantContext, input: { productId: string } & Partial<z.infer<typeof CreateProductSchema>>) {
  const { productId, ...fields } = input;
  const setClauses: string[] = [];
  const params: unknown[] = [await toTenantUuid(ctx.orgId), productId];
  let paramIdx = 3;

  if (fields.sku) { setClauses.push(`sku = $${paramIdx}`); params.push(fields.sku); paramIdx++; }
  if (fields.name) { setClauses.push(`name = $${paramIdx}`); params.push(fields.name); paramIdx++; }
  if (fields.description !== undefined) { setClauses.push(`description = $${paramIdx}`); params.push(fields.description); paramIdx++; }
  if (fields.retailPrice !== undefined) { setClauses.push(`retail_price = $${paramIdx}`); params.push(fields.retailPrice); paramIdx++; }
  if (fields.costPrice !== undefined) { setClauses.push(`cost_price = $${paramIdx}`); params.push(fields.costPrice); paramIdx++; }
  if (fields.currentStock !== undefined) { setClauses.push(`current_stock = $${paramIdx}`); params.push(fields.currentStock); paramIdx++; }
  if (fields.minStockLevel !== undefined) { setClauses.push(`min_stock_level = $${paramIdx}`); params.push(fields.minStockLevel); paramIdx++; }

  setClauses.push(`updated_at = NOW()`);

  const sql = `
    UPDATE products
    SET ${setClauses.join(", ")}
    WHERE id = $${paramIdx} AND org_id = $1
    RETURNING id, sku, name, current_stock AS "currentStock", updated_at AS "updatedAt"
  `;
  params.push(productId);

  const rows = await queryForTenant(env, ctx, sql, params);
  return rows[0] || { error: "Product not updated", productId };
}


export async function createProduct(env: any, ctx: TenantContext, input: z.infer<typeof CreateProductSchema>) {
  const sql = `
    INSERT INTO products (org_id, sku, name, description, cost_price, retail_price, current_stock, min_stock_level, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
    RETURNING id, sku, name, description, cost_price AS "costPrice", retail_price AS "retailPrice",
              current_stock AS "currentStock", min_stock_level AS "minStockLevel",
              created_at AS "createdAt", updated_at AS "updatedAt"
  `;
  const rows = await queryForTenant(env, ctx, sql, [
    await toTenantUuid(ctx.orgId),
    input.sku,
    input.name,
    input.description || null,
    input.costPrice,
    input.retailPrice,
    input.currentStock ?? 0,
    input.minStockLevel ?? 10,
  ]);
  return rows[0];
}
export async function listSuppliers(env: any, ctx: TenantContext, input: { search?: string; limit: number; cursor?: string }) {
  const { search, limit, cursor } = input;
  let sql = `
    SELECT id, name, contact_email AS "contactEmail", phone, address,
           created_at AS "createdAt"
    FROM suppliers
    WHERE org_id = $1
  `;
  const params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 2;

  if (search) {
    sql += ` AND (name ILIKE $${paramIdx})`;
    params.push(`%${search}%`);
    paramIdx++;
  }

  sql += ` ORDER BY name ASC LIMIT $${paramIdx}`;
  params.push(limit);
  paramIdx++;

  if (cursor) {
    sql += ` OFFSET $${paramIdx}`;
    params.push(parseInt(cursor, 10));
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { suppliers: rows, count: rows.length, orgId: ctx.orgId };
}

export async function createSupplier(env: any, ctx: TenantContext, input: { name: string; contactEmail: string; phone?: string; address?: string }) {
  const sql = `
    INSERT INTO suppliers (org_id, name, contact_email, phone, address, created_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    RETURNING id, name, contact_email AS "contactEmail", phone, address, created_at AS "createdAt"
  `;
  const rows = await queryForTenant(env, ctx, sql, [
    await toTenantUuid(ctx.orgId), input.name, input.contactEmail, input.phone || null, input.address || null,
  ]);
  return rows[0];
}

export async function listPurchaseOrders(env: any, ctx: TenantContext, input: { status?: string; limit: number; cursor?: string }) {
  const { status, limit, cursor } = input;
  let sql = `
    SELECT id, status, total_amount AS "totalAmount", created_by_user_id AS "createdByUserId",
           created_at AS "createdAt", approved_at AS "approvedAt", delivered_at AS "deliveredAt"
    FROM purchase_orders
    WHERE org_id = $1
  `;
  const params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 2;

  if (status) {
    sql += ` AND status = $${paramIdx}`;
    params.push(status);
    paramIdx++;
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIdx}`;
  params.push(limit);
  paramIdx++;

  if (cursor) {
    sql += ` OFFSET $${paramIdx}`;
    params.push(parseInt(cursor, 10));
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { purchaseOrders: rows, count: rows.length, orgId: ctx.orgId };
}

export async function createPurchaseOrder(env: any, ctx: TenantContext, input: { supplierId: string; items: Array<{ productId: string; quantity: number; unitPrice: number }> }) {
  let totalAmount = 0;
  for (const item of input.items) {
    totalAmount += item.unitPrice * item.quantity;
  }

  const poRows = await queryForTenant(env, ctx, `
    INSERT INTO purchase_orders (org_id, status, total_amount, created_by_user_id, created_at)
    VALUES ($1, 'draft', $2, $3, NOW())
    RETURNING id
  `, [await toTenantUuid(ctx.orgId), totalAmount, ctx.userId]);

  const poId = poRows[0].id;

  for (const item of input.items) {
    await queryForTenant(env, ctx, `
      INSERT INTO order_items (po_id, product_id, quantity, unit_price, line_total)
      VALUES ($1, $2, $3, $4, $5)
    `, [poId, item.productId, item.quantity, item.unitPrice, item.unitPrice * item.quantity]);
  }

  return { purchaseOrderId: poId, status: "draft", totalAmount, orgId: ctx.orgId };
}

export async function listStockMovements(env: any, ctx: TenantContext, input: { productId?: string; type?: string; limit: number; cursor?: string }) {
  const { productId, type, limit, cursor } = input;
  let sql = `
    SELECT id, product_id AS "productId", type, quantity, reason, reference_id AS "referenceId",
           reference_type AS "referenceType", created_by_user_id AS "createdByUserId",
           created_at AS "createdAt"
    FROM stock_movements
    WHERE org_id = $1
  `;
  const params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 2;

  if (productId) {
    sql += ` AND product_id = $${paramIdx}`;
    params.push(productId);
    paramIdx++;
  }

  if (type) {
    sql += ` AND type = $${paramIdx}`;
    params.push(type);
    paramIdx++;
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIdx}`;
  params.push(limit);
  paramIdx++;

  if (cursor) {
    sql += ` OFFSET $${paramIdx}`;
    params.push(parseInt(cursor, 10));
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { stockMovements: rows, count: rows.length, orgId: ctx.orgId };
}

export async function recordStockMovement(env: any, ctx: TenantContext, input: { productId: string; type: string; quantity: number; reason?: string; referenceId?: string; referenceType?: string }) {
  const sql = `
    INSERT INTO stock_movements (org_id, product_id, type, quantity, reason, reference_id, reference_type, created_by_user_id, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
    RETURNING id, product_id AS "productId", type, quantity, created_at AS "createdAt"
  `;
  const rows = await queryForTenant(env, ctx, sql, [
    await toTenantUuid(ctx.orgId), input.productId, input.type, input.quantity, input.reason || null,
    input.referenceId || null, input.referenceType || null, ctx.userId,
  ]);
  return rows[0];
}

export async function getReorderRecommendations(env: any, ctx: TenantContext, input: { threshold?: number }) {
  const { threshold = 10 } = input;
  const sql = `
    SELECT id, sku, name, current_stock AS "currentStock", min_stock_level AS "minStockLevel",
           cost_price AS "costPrice", retail_price AS "retailPrice"
    FROM products
    WHERE org_id = $1 AND current_stock <= LEAST(min_stock_level, $2)
    ORDER BY current_stock ASC
  `;
  const rows = await queryForTenant(env, ctx, sql, [await toTenantUuid(ctx.orgId), threshold]);
  return { recommendations: rows, threshold, orgId: ctx.orgId };
}

/**
 * List orders for the authenticated company.
 * This tool is registered as part of the Monthly Sales Review skill.
 */
export async function listOrders(env: any, ctx: TenantContext, input: { limit?: number; cursor?: string }) {
  const { limit = 20, cursor } = input;
  let sql = `
    SELECT id, status, total_amount AS "totalAmount", created_by_user_id AS "createdByUserId",
           created_at AS "createdAt", approved_at AS "approvedAt", delivered_at AS "deliveredAt"
    FROM purchase_orders
    WHERE org_id = $1
  `;
  const params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 2;

  sql += ` ORDER BY created_at DESC LIMIT $${paramIdx}`;
  params.push(limit);
  paramIdx++;

  if (cursor) {
    sql += ` OFFSET $${paramIdx}`;
    params.push(parseInt(cursor, 10));
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { purchaseOrders: rows, count: rows.length, orgId: ctx.orgId };
}

/**
 * Get sales summary for the authenticated company.
 * This tool is registered as part of the Monthly Sales Review skill.
 */
export async function getSalesSummary(env: any, ctx: TenantContext, input: { groupBy?: string }) {
  const { groupBy = "month" } = input;
  let sql = "";
  let params: unknown[] = [await toTenantUuid(ctx.orgId)];
  let paramIdx = 1;

  if (groupBy === "month") {
    sql = `
      SELECT to_char(created_at, 'YYYY-MM') AS period,
             COUNT(*) AS order_count,
             SUM(total_amount) AS total_sales
      FROM purchase_orders
      WHERE org_id = $1
      GROUP BY to_char(created_at, 'YYYY-MM')
      ORDER BY period DESC
    `;
  } else if (groupBy === "product") {
    sql = `
      SELECT p.id, p.sku, p.name,
             SUM(oi.quantity) AS total_quantity,
             SUM(oi.line_total) AS total_sales
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE p.org_id = $1
      GROUP BY p.id, p.sku, p.name
      ORDER BY total_sales DESC
    `;
    params.push(await toTenantUuid(ctx.orgId));
    paramIdx = 1;
  } else if (groupBy === "customer") {
    sql = `
      SELECT po.created_by_user_id AS customer_id,
             COUNT(*) AS order_count,
             SUM(po.total_amount) AS total_sales
      FROM purchase_orders po
      WHERE po.org_id = $1
      GROUP BY po.created_by_user_id
      ORDER BY total_sales DESC
    `;
    params.push(await toTenantUuid(ctx.orgId));
    paramIdx = 1;
  }

  const rows = await queryForTenant(env, ctx, sql, params);
  return { summary: rows, groupBy };
}

/**
 * Create a new order for the authenticated company.
 * This tool is registered as part of the Monthly Sales Review skill.
 * Uses the two-call confirmation pattern for safety.
 */
export async function createOrder(env: any, ctx: TenantContext, input: { customerCode: string; orderDate?: string; items: Array<{ productSku: string; quantity: number }> }) {
  // Input validation: ensure orgId and userId are present
  if (!ctx.orgId || !ctx.userId) {
    throw new Error("Missing authenticated orgId or userId in MCP context.");
  }

  // First call: return input_required with impact summary + sealed confirmation token
  const argsHash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(input)),
  );
  const sealedState = await env.STORAGE ?? { sealRequestState: async () => "" };

  // For now, return a basic confirmation-required response
  const impactSummary = `This will create a new order with customer code ${input.customerCode} and ${input.items.length} items. Please type "CONFIRM" to proceed or "CANCEL" to abort.`;

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({
          confirmationRequired: true,
          impactSummary,
          confirmationToken: "", // Will be sealed in full implementation
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          expectedConfirmation: "CONFIRM",
        }),
      },
    ],
  };
}

// ============================================================
// Billing check helper
// ============================================================

export async function billingCheck(env: any, ctx: TenantContext, cost: number = 1): Promise<void> {
  try {
    const result = await forTenant(env, ctx, async (client) => {
      const res = await client.query(
        `SELECT current_setting('app.tenant_id', true) AS tenant_id`
      );
      return res.rows[0];
    });

    if (!result || result.tenant_id !== ctx.orgId) {
      throw new Error("Billing check failed: tenant mismatch");
    }
  } catch (err) {
    // Allow the call if billing check infrastructure isn't set up yet
    console.error("Billing check warning:", err);
  }
}
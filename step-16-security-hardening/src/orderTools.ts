import { z } from "zod";
import { forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";

/**
 * Order tools for Step 07:
 *   - list_orders: filters + cursor pagination + compact summary
 *   - get_sales_summary: totals by month / product / customer
 *   - create_order: strict validation, atomic transaction, copies product price
 *
 * All tools run inside `forTenant()` so the tenant ID comes from the verified
 * token and row-level security enforces isolation on top of the code.
 */

// ---------------------------------------------------------------------------
// Validation schemas (Zod 4)
// ---------------------------------------------------------------------------

export const ListOrdersFiltersSchema = z.object({
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateFrom must be YYYY-MM-DD").optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateTo must be YYYY-MM-DD").optional(),
  customerId: z.string().max(64).optional(),
  customerCode: z.string().max(64).optional(),
  productId: z.string().max(64).optional(),
  productSku: z.string().max(64).optional(),
  cursor: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListOrdersFilters = z.infer<typeof ListOrdersFiltersSchema>;

export const GetSalesSummarySchema = z.object({
  groupBy: z.enum(["month", "product", "customer"]),
});

export type GetSalesSummaryInput = z.infer<typeof GetSalesSummarySchema>;

export const CreateOrderSchema = z.object({
  customerCode: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "customerCode must be alphanumeric, hyphen, or underscore only"),
  orderDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "orderDate must be YYYY-MM-DD")
    .refine((d) => !isNaN(Date.parse(d)), "orderDate must be a valid date"),
  items: z
    .array(
      z.object({
        productSku: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "productSku must be alphanumeric, hyphen, or underscore only"),
        quantity: z.coerce.number().int().min(1).max(1000),
      })
    )
    .min(1)
    .max(100),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

// ---------------------------------------------------------------------------
// list_orders
// ---------------------------------------------------------------------------

export async function listOrders(
  env: any,
  ctx: TenantContext,
  input: ListOrdersFilters
): Promise<unknown> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  const filters = input;
  const conditions: string[] = ["o.org_id = $1"];
  const params: unknown[] = [cleanOrgId];
  let paramIndex = 1;

  if (filters.dateFrom) {
    paramIndex++;
    conditions.push(`o.order_date >= $${paramIndex}::date`);
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    paramIndex++;
    conditions.push(`o.order_date <= $${paramIndex}::date`);
    params.push(filters.dateTo);
  }
  if (filters.customerId) {
    paramIndex++;
    conditions.push(`o.customer_id = $${paramIndex}`);
    params.push(filters.customerId);
  }
  if (filters.customerCode) {
    paramIndex++;
    conditions.push(
      `o.customer_id IN (SELECT customer_id FROM customers WHERE org_id = $1 AND customer_code = $${paramIndex})`
    );
    params.push(filters.customerCode);
  }
  if (filters.productId) {
    paramIndex++;
    conditions.push(
      `EXISTS (
        SELECT 1 FROM order_items oi2
        WHERE oi2.org_id = o.org_id AND oi2.order_id = o.order_id AND oi2.product_id = $${paramIndex}
      )`
    );
    params.push(filters.productId);
  }
  if (filters.productSku) {
    paramIndex++;
    conditions.push(
      `EXISTS (
        SELECT 1 FROM order_items oi2
        JOIN products p ON p.org_id = oi2.org_id AND p.product_id = oi2.product_id
        WHERE oi2.org_id = o.org_id AND oi2.order_id = o.order_id AND p.product_sku = $${paramIndex}
      )`
    );
    params.push(filters.productSku);
  }

  let cursorCondition = "";
  if (filters.cursor) {
    paramIndex++;
    const cursorOrderIdIndex = paramIndex;
    paramIndex++;
    const cursorOrgIndex = paramIndex;
    cursorCondition = `
      AND (o.order_date, o.order_id) > (
        SELECT c2.order_date, c2.order_id FROM orders c2
        WHERE c2.org_id = $${cursorOrgIndex} AND c2.order_id = $${cursorOrderIdIndex}
      )`;
    params.push(filters.cursor, cleanOrgId);
  }

  const limit = filters.limit;
  const limitIndex = params.length + 1;
  params.push(limit + 1); // fetch one extra to detect next page

  const sql = `
    SELECT
      o.order_id,
      o.order_date,
      c.customer_code,
      c.customer_name,
      ROUND(SUM(oi.quantity * oi.unit_price), 2) AS order_total
    FROM orders o
    JOIN customers c ON c.org_id = o.org_id AND c.customer_id = o.customer_id
    JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
    WHERE ${conditions.join(" AND ")}
    ${cursorCondition}
    GROUP BY o.order_id, o.order_date, c.customer_code, c.customer_name
    ORDER BY o.order_date ASC, o.order_id ASC
    LIMIT $${limitIndex}
  `;

  const rows = await forTenant(env, ctx, async (client) => {
    const res = await client.query<Record<string, unknown>>(sql, params);
    return res.rows;
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const lastOrderId = page.length > 0 ? String(page[page.length - 1]!.order_id) : undefined;

  return {
    orgId: cleanOrgId,
    filters,
    orderCount: page.length,
    hasMore,
    nextCursor: hasMore ? lastOrderId : undefined,
    orders: page.map((r) => ({
      orderId: r.order_id,
      orderDate: r.order_date,
      customerCode: r.customer_code,
      customerName: r.customer_name,
      orderTotal: r.order_total,
    })),
  };
}

// ---------------------------------------------------------------------------
// get_sales_summary
// ---------------------------------------------------------------------------

export async function getSalesSummary(
  env: any,
  ctx: TenantContext,
  input: GetSalesSummaryInput
): Promise<unknown> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  let sql: string;
  switch (input.groupBy) {
    case "month":
      sql = `
        SELECT
          to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
          COUNT(DISTINCT o.order_id) AS order_count,
          ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS total_revenue
        FROM orders o
        LEFT JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
        WHERE o.org_id = $1
        GROUP BY 1
        ORDER BY 1
      `;
      break;
    case "product":
      sql = `
        SELECT
          p.product_sku,
          p.product_name,
          COUNT(DISTINCT oi.order_id) AS order_count,
          COALESCE(SUM(oi.quantity), 0) AS units_sold,
          ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS total_revenue
        FROM products p
        LEFT JOIN order_items oi ON oi.org_id = p.org_id AND oi.product_id = p.product_id
        WHERE p.org_id = $1
        GROUP BY p.product_sku, p.product_name
        ORDER BY total_revenue DESC, p.product_sku ASC
      `;
      break;
    case "customer":
      sql = `
        SELECT
          c.customer_code,
          c.customer_name,
          c.customer_city,
          COUNT(DISTINCT o.order_id) AS order_count,
          ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS total_spent
        FROM customers c
        LEFT JOIN orders o ON o.org_id = c.org_id AND o.customer_id = c.customer_id
        LEFT JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
        WHERE c.org_id = $1
        GROUP BY c.customer_code, c.customer_name, c.customer_city
        ORDER BY total_spent DESC, c.customer_code ASC
      `;
      break;
    default:
      throw new Error(`Unsupported groupBy: ${String(input.groupBy)}`);
  }

  return forTenant(env, ctx, async (client) => {
    const res = await client.query<Record<string, unknown>>(sql, [cleanOrgId]);
    return { orgId: cleanOrgId, groupBy: input.groupBy, rows: res.rows };
  });
}

// ---------------------------------------------------------------------------
// create_order
// ---------------------------------------------------------------------------

export async function createOrder(
  env: any,
  ctx: TenantContext,
  input: CreateOrderInput
): Promise<unknown> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  return forTenant(env, ctx, async (client) => {
    // 1. Resolve customer by code within this tenant's rows
    const customerRes = await client.query<{ customer_id: string }>(
      `SELECT customer_id FROM customers
       WHERE org_id = $1 AND customer_code = $2
       LIMIT 1`,
      [cleanOrgId, input.customerCode]
    );
    if (customerRes.rows.length === 0) {
      throw new Error(
        `Customer '${input.customerCode}' not found for your company (or you don't have access).`
      );
    }
    const customerId = customerRes.rows[0]!.customer_id;

    // 2. Resolve products by SKU within this tenant's rows, capturing catalog_price
    const skus = input.items.map((i) => i.productSku);
    const productRes = await client.query<{
      product_sku: string;
      product_id: string;
      catalog_price: string;
    }>(
      `SELECT product_sku, product_id, catalog_price::text AS catalog_price
       FROM products
       WHERE org_id = $1 AND product_sku = ANY($2::text[])`,
      [cleanOrgId, skus]
    );
    const productBySku = new Map(
      productRes.rows.map((r) => [r.product_sku, r] as const)
    );

    const missing = skus.filter((sku) => !productBySku.has(sku));
    if (missing.length > 0) {
      throw new Error(
        `Product(s) not found for your company: ${[...new Set(missing)].join(", ")}`
      );
    }

    // 3. Insert order header
    const orderId = `ORD-${Date.now()}`;
    const orderDate = input.orderDate;
    await client.query(
      `INSERT INTO orders (org_id, order_id, customer_id, order_date)
       VALUES ($1, $2, $3, $4::date)`,
      [cleanOrgId, orderId, customerId, orderDate]
    );

    // 4. Insert order_items, copying current products.catalog_price into unit_price
    let lineNo = 0;
    for (const item of input.items) {
      lineNo++;
      const product = productBySku.get(item.productSku)!;
      await client.query(
        `INSERT INTO order_items (org_id, order_id, line_no, product_id, unit_price, quantity)
         VALUES ($1, $2, $3, $4, $5::numeric, $6)`,
        [cleanOrgId, orderId, lineNo, product.product_id, product.catalog_price, item.quantity]
      );
    }

    return {
      ok: true,
      orgId: cleanOrgId,
      orderId,
      customerId,
      customerCode: input.customerCode,
      orderDate,
      lineCount: input.items.length,
      items: input.items.map((item) => {
        const p = productBySku.get(item.productSku)!;
        return {
          productSku: item.productSku,
          quantity: item.quantity,
          unitPrice: Number(p.catalog_price),
          lineTotal: Number(p.catalog_price) * item.quantity,
        };
      }),
    };
  });
}
import type { Client } from "pg";
import { withTenantDatabase } from "./tenantRouter.js";
import type { TenantContext } from "./tenant.js";

export const BUSINESS_QUESTIONS = [
  "monthly_revenue",
  "top_products",
  "best_customers",
  "revenue_by_category",
  "revenue_by_city",
  "average_order_value",
  "repeat_customer_rate",
  "order_count_by_month",
  "product_units_sold",
  "highest_value_orders",
] as const;

export type BusinessQuestionId = (typeof BUSINESS_QUESTIONS)[number];

export const COMPARE_QUESTIONS = [
  "monthly_revenue",
  "top_products",
  "best_customers",
  "revenue_by_city",
] as const;

export type CompareQuestionId = (typeof COMPARE_QUESTIONS)[number];

export function getSchemaDescription() {
  return {
    tenantIsolation:
      "Every normalized table includes org_id in its PRIMARY KEY and FOREIGN KEY definitions so rows from one company can never reference another company's rows.",
    deliberateDenormalization:
      "order_items.unit_price stores the unit price at order time as an intentional copy on purpose so historical order totals remain accurate even if products.catalog_price changes later.",
    tables: [
      {
        table: "customers",
        primaryKey: ["org_id", "customer_id"],
        foreignKeys: [],
        uniqueConstraints: ["(org_id, customer_code)"],
        checkConstraints: ["non-empty org_id, customer_id, customer_name, customer_city"],
        columns: [
          "org_id TEXT NOT NULL",
          "customer_id TEXT NOT NULL",
          "customer_code TEXT NOT NULL",
          "customer_name TEXT NOT NULL",
          "customer_email TEXT NOT NULL",
          "customer_city TEXT NOT NULL",
        ],
      },
      {
        table: "categories",
        primaryKey: ["org_id", "category_id"],
        foreignKeys: [],
        uniqueConstraints: ["(org_id, category_name)"],
        checkConstraints: ["non-empty org_id, category_id, category_name"],
        columns: [
          "org_id TEXT NOT NULL",
          "category_id TEXT NOT NULL",
          "category_name TEXT NOT NULL",
        ],
      },
      {
        table: "products",
        primaryKey: ["org_id", "product_id"],
        foreignKeys: ["(org_id, category_id) -> categories(org_id, category_id)"],
        uniqueConstraints: ["(org_id, product_sku)"],
        checkConstraints: ["catalog_price >= 0", "non-empty product_sku, product_name"],
        columns: [
          "org_id TEXT NOT NULL",
          "product_id TEXT NOT NULL",
          "category_id TEXT NOT NULL",
          "product_sku TEXT NOT NULL",
          "product_name TEXT NOT NULL",
          "catalog_price NUMERIC(10,2) NOT NULL",
        ],
      },
      {
        table: "orders",
        primaryKey: ["org_id", "order_id"],
        foreignKeys: ["(org_id, customer_id) -> customers(org_id, customer_id)"],
        uniqueConstraints: [],
        checkConstraints: ["non-empty order_id"],
        columns: [
          "org_id TEXT NOT NULL",
          "order_id TEXT NOT NULL",
          "customer_id TEXT NOT NULL",
          "order_date DATE NOT NULL",
        ],
      },
      {
        table: "order_items",
        primaryKey: ["org_id", "order_id", "line_no"],
        foreignKeys: [
          "(org_id, order_id) -> orders(org_id, order_id) ON DELETE CASCADE",
          "(org_id, product_id) -> products(org_id, product_id)",
        ],
        uniqueConstraints: ["(org_id, order_id, product_id)"],
        checkConstraints: ["line_no >= 1", "quantity > 0", "unit_price >= 0"],
        columns: [
          "org_id TEXT NOT NULL",
          "order_id TEXT NOT NULL",
          "line_no INTEGER NOT NULL",
          "product_id TEXT NOT NULL",
          "unit_price NUMERIC(10,2) NOT NULL",
          "quantity INTEGER NOT NULL",
        ],
      },
    ],
  };
}

async function ensureSeededOnClient(
  client: Client,
  targetOrgId: string,
  sourceOrgId = "org-demo-stockroom",
): Promise<void> {
  const cleanOrg = targetOrgId.trim();
  if (!cleanOrg) {
    throw new Error("Authenticated orgId is required.");
  }

  const existing = await client.query<{ cnt: string }>(
    "SELECT COUNT(*)::text AS cnt FROM orders WHERE org_id = $1",
    [cleanOrg],
  );
  if (Number(existing.rows[0]?.cnt ?? "0") > 0) {
    return;
  }

  await client.query("BEGIN");
  try {
    await client.query(
      `
      INSERT INTO customers (org_id, customer_id, customer_code, customer_name, customer_email, customer_city)
      SELECT $1, customer_id, customer_code, customer_name, customer_email, customer_city
      FROM customers
      WHERE org_id = $2
      ON CONFLICT (org_id, customer_id) DO NOTHING
      `,
      [cleanOrg, sourceOrgId],
    );

    await client.query(
      `
      INSERT INTO categories (org_id, category_id, category_name)
      SELECT $1, category_id, category_name
      FROM categories
      WHERE org_id = $2
      ON CONFLICT (org_id, category_name) DO NOTHING
      `,
      [cleanOrg, sourceOrgId],
    );

    await client.query(
      `
      INSERT INTO products (org_id, product_id, category_id, product_sku, product_name, catalog_price)
      SELECT $1, product_id, category_id, product_sku, product_name, catalog_price
      FROM products
      WHERE org_id = $2
      ON CONFLICT (org_id, product_id) DO NOTHING
      `,
      [cleanOrg, sourceOrgId],
    );

    await client.query(
      `
      INSERT INTO orders (org_id, order_id, customer_id, order_date)
      SELECT $1, order_id, customer_id, order_date
      FROM orders
      WHERE org_id = $2
      ON CONFLICT (org_id, order_id) DO NOTHING
      `,
      [cleanOrg, sourceOrgId],
    );

    await client.query(
      `
      INSERT INTO order_items (org_id, order_id, line_no, product_id, unit_price, quantity)
      SELECT $1, order_id, line_no, product_id, unit_price, quantity
      FROM order_items
      WHERE org_id = $2
      ON CONFLICT (org_id, order_id, line_no) DO NOTHING
      `,
      [cleanOrg, sourceOrgId],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

const QUESTION_SQL: Record<BusinessQuestionId, { description: string; sql: string }> = {
  monthly_revenue: {
    description: "Total revenue grouped by year-month from normalized orders and order_items.",
    sql: `
      SELECT
        to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
        ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
      FROM orders o
      JOIN order_items oi
        ON oi.org_id = o.org_id AND oi.order_id = o.order_id
      WHERE o.org_id = $1
      GROUP BY 1
      ORDER BY 1
    `,
  },
  top_products: {
    description: "Top products ranked by total revenue for the company.",
    sql: `
      SELECT
        p.product_sku,
        p.product_name,
        ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue,
        SUM(oi.quantity) AS units_sold
      FROM order_items oi
      JOIN products p
        ON p.org_id = oi.org_id AND p.product_id = oi.product_id
      WHERE oi.org_id = $1
      GROUP BY p.product_sku, p.product_name
      ORDER BY revenue DESC, p.product_sku ASC
    `,
  },
  best_customers: {
    description: "Customers ranked by total spend and order count.",
    sql: `
      SELECT
        c.customer_code,
        c.customer_name,
        c.customer_city,
        COUNT(DISTINCT o.order_id) AS order_count,
        ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS total_spent
      FROM customers c
      LEFT JOIN orders o
        ON o.org_id = c.org_id AND o.customer_id = c.customer_id
      LEFT JOIN order_items oi
        ON oi.org_id = o.org_id AND oi.order_id = o.order_id
      WHERE c.org_id = $1
      GROUP BY c.customer_code, c.customer_name, c.customer_city
      ORDER BY total_spent DESC, c.customer_code ASC
    `,
  },
  revenue_by_category: {
    description: "Revenue and order line count grouped by 3NF product category.",
    sql: `
      SELECT
        cat.category_name,
        ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue,
        COUNT(*) AS line_items
      FROM order_items oi
      JOIN products p
        ON p.org_id = oi.org_id AND p.product_id = oi.product_id
      JOIN categories cat
        ON cat.org_id = p.org_id AND cat.category_id = p.category_id
      WHERE oi.org_id = $1
      GROUP BY cat.category_name
      ORDER BY revenue DESC, cat.category_name ASC
    `,
  },
  revenue_by_city: {
    description: "Revenue grouped by canonical customer city in the 3NF customers table.",
    sql: `
      SELECT
        c.customer_city,
        COUNT(DISTINCT c.customer_id) AS customers,
        ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS revenue
      FROM customers c
      LEFT JOIN orders o
        ON o.org_id = c.org_id AND o.customer_id = c.customer_id
      LEFT JOIN order_items oi
        ON oi.org_id = o.org_id AND oi.order_id = o.order_id
      WHERE c.org_id = $1
      GROUP BY c.customer_city
      ORDER BY revenue DESC, c.customer_city ASC
    `,
  },
  average_order_value: {
    description: "Average order value (AOV) and total orders for the company.",
    sql: `
      WITH order_totals AS (
        SELECT
          o.order_id,
          COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS order_total
        FROM orders o
        LEFT JOIN order_items oi
          ON oi.org_id = o.org_id AND oi.order_id = o.order_id
        WHERE o.org_id = $1
        GROUP BY o.order_id
      )
      SELECT
        COUNT(*) AS total_orders,
        ROUND(COALESCE(AVG(order_total), 0), 2) AS average_order_value,
        ROUND(COALESCE(SUM(order_total), 0), 2) AS total_revenue
      FROM order_totals
    `,
  },
  repeat_customer_rate: {
    description: "Percentage of active customers who placed more than one order.",
    sql: `
      WITH per_customer AS (
        SELECT
          c.customer_id,
          COUNT(o.order_id) AS order_cnt
        FROM customers c
        LEFT JOIN orders o
          ON o.org_id = c.org_id AND o.customer_id = c.customer_id
        WHERE c.org_id = $1
        GROUP BY c.customer_id
      )
      SELECT
        COUNT(*) AS total_customers,
        COUNT(*) FILTER (WHERE order_cnt > 1) AS repeat_customers,
        ROUND(
          CASE WHEN COUNT(*) = 0 THEN 0
          ELSE (COUNT(*) FILTER (WHERE order_cnt > 1)::numeric / COUNT(*)::numeric) * 100
          END,
          2
        ) AS repeat_customer_pct
      FROM per_customer
    `,
  },
  order_count_by_month: {
    description: "Number of distinct orders placed each month.",
    sql: `
      SELECT
        to_char(date_trunc('month', order_date), 'YYYY-MM') AS month,
        COUNT(*) AS order_count
      FROM orders
      WHERE org_id = $1
      GROUP BY 1
      ORDER BY 1
    `,
  },
  product_units_sold: {
    description: "Total units sold per product SKU and name.",
    sql: `
      SELECT
        p.product_sku,
        p.product_name,
        SUM(oi.quantity) AS total_units
      FROM order_items oi
      JOIN products p
        ON p.org_id = oi.org_id AND p.product_id = oi.product_id
      WHERE oi.org_id = $1
      GROUP BY p.product_sku, p.product_name
      ORDER BY total_units DESC, p.product_sku ASC
    `,
  },
  highest_value_orders: {
    description: "Top 5 highest-value orders for the company.",
    sql: `
      SELECT
        o.order_id,
        o.order_date,
        c.customer_name,
        ROUND(SUM(oi.quantity * oi.unit_price), 2) AS order_total
      FROM orders o
      JOIN customers c
        ON c.org_id = o.org_id AND c.customer_id = o.customer_id
      JOIN order_items oi
        ON oi.org_id = o.org_id AND oi.order_id = o.order_id
      WHERE o.org_id = $1
      GROUP BY o.order_id, o.order_date, c.customer_name
      ORDER BY order_total DESC, o.order_date DESC
      LIMIT 5
    `,
  },
};

export async function runBusinessQuestion(
  env: any,
  ctx: TenantContext,
  question: BusinessQuestionId,
) {
  const entry = QUESTION_SQL[question];
  if (!entry) {
    throw new Error(`Unsupported business question: ${String(question)}`);
  }

  return withTenantDatabase(env, ctx, async (client) => {
    await ensureSeededOnClient(client, ctx.orgId);
    const res = await client.query(entry.sql, [ctx.orgId]);
    return {
      question,
      description: entry.description,
      orgId: ctx.orgId,
      rows: res.rows as Record<string, unknown>[],
    };
  });
}

/**
 * Get sales forecast - new analytics tool for forecasting next quarter.
 * Groups sales by quarter and computes a simple forecast based on trailing averages.
 */
export async function getSalesForecast(
  env: any,
  ctx: TenantContext,
): Promise<{ orgId: string; period: string; rows: Record<string, unknown>[] }> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  return withTenantDatabase(env, ctx, async (client) => {
    await ensureSeededOnClient(client, ctx.orgId);

    // Get revenue by month for the last 12 months
    const res = await client.query<{
      month: string;
      revenue: string;
      order_count: string;
    }>(`
      SELECT
        to_char(date_trunc('month', o.order_date), 'YYYY-MM') AS month,
        ROUND(COALESCE(SUM(oi.quantity * oi.unit_price), 0), 2) AS revenue,
        COUNT(DISTINCT o.order_id) AS order_count
      FROM orders o
      LEFT JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
      WHERE o.org_id = $1
        AND o.order_date >= (SELECT max(order_date) FROM orders WHERE org_id = $1) - INTERVAL '12 months'
      GROUP BY 1
      ORDER BY 1
    `, [cleanOrgId]);

    // Compute a simple forecast: average monthly growth rate applied to last month
    const rows = res.rows as Record<string, unknown>[];
    let forecastRevenue = 0;
    let orderCountTotal = 0;

    if (rows.length >= 2) {
      const firstRev = Number(rows[0].revenue || 0);
      const lastRev = Number(rows[rows.length - 1].revenue || 0);
      const monthsDiff = rows.length - 1;
      const avgMonthlyGrowth = (lastRev - firstRev) / monthsDiff / firstRev;
      forecastRevenue = lastRev * (1 + avgMonthlyGrowth * 3); // forecast next quarter (3 months)
    } else if (rows.length === 1) {
      forecastRevenue = Number(rows[0].revenue || 0);
    }

    rows.forEach((r) => {
      orderCountTotal += Number(r.order_count || 0);
    });

    return {
      orgId: cleanOrgId,
      period: "next-quarter",
      rows: [
        ...rows,
        {
          month: "forecast",
          revenue: ROUND(forecastRevenue, 2),
          order_count: orderCountTotal,
          isForecast: true,
        } as Record<string, unknown>,
      ],
    };
  });
}

function ROUND(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Get top performers - tenant-scoped analytics tool for top products/customers.
 * Returns ranked lists for products and customers by revenue.
 */
export async function getTopPerformers(
  env: any,
  ctx: TenantContext,
  type: "product" | "customer" = "product",
): Promise<{ orgId: string; type: string; rows: Record<string, unknown>[] }> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  return withTenantDatabase(env, ctx, async (client) => {
    await ensureSeededOnClient(client, ctx.orgId);

    if (type === "product") {
      const res = await client.query<{
        product_sku: string;
        product_name: string;
        revenue: string;
        units_sold: string;
      }>(`
        SELECT
          p.product_sku,
          p.product_name,
          ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue,
          SUM(oi.quantity) AS units_sold
        FROM order_items oi
        JOIN products p ON p.org_id = oi.org_id AND p.product_id = oi.product_id
        WHERE oi.org_id = $1
        GROUP BY p.product_sku, p.product_name
        ORDER BY revenue DESC, p.product_sku ASC
        LIMIT 10
      `, [cleanOrgId]);

      return {
        orgId: cleanOrgId,
        type: "product",
        rows: res.rows as Record<string, unknown>[],
      };
    }

    // customer
    const res = await client.query<{
      customer_code: string;
      customer_name: string;
      customer_city: string;
      order_count: string;
      total_spent: string;
    }>(`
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
      LIMIT 10
    `, [cleanOrgId]);

    return {
      orgId: cleanOrgId,
      type: "customer",
      rows: res.rows as Record<string, unknown>[],
    };
  });
}

export async function compareDesigns(
  env: any,
  ctx: TenantContext,
  question: CompareQuestionId,
) {
  const entry = QUESTION_SQL[question];
  if (!entry) {
    throw new Error(`Unsupported comparison question: ${String(question)}`);
  }

  return withTenantDatabase(env, ctx, async (client) => {
    await ensureSeededOnClient(client, ctx.orgId);
    const normRes = await client.query(entry.sql, [ctx.orgId]);

    const cityAnomalies = await client.query<{
      customer_code: string;
      customer_name: string;
      cities: string[];
    }>(`
      SELECT
        customer_code,
        customer_name,
        array_agg(DISTINCT customer_city ORDER BY customer_city) AS cities
      FROM staging.flat_sales
      GROUP BY customer_code, customer_name
      HAVING COUNT(DISTINCT customer_city) > 1
      ORDER BY customer_code
    `);

    const bundleRows = await client.query<{
      order_id: string;
      product_sku: string;
      product_name: string;
      category_name: string;
      line_total: string;
    }>(`
      SELECT order_id, product_sku, product_name, category_name, line_total::text
      FROM staging.flat_sales
      WHERE product_sku LIKE '%,%' OR category_name = 'Bundle'
      ORDER BY order_id
    `);

    let flatRows: Record<string, unknown>[] = [];
    if (question === "monthly_revenue") {
      const r = await client.query(`
        SELECT
          to_char(date_trunc('month', order_date), 'YYYY-MM') AS month,
          ROUND(SUM(line_total), 2) AS revenue
        FROM staging.flat_sales
        GROUP BY 1
        ORDER BY 1
      `);
      flatRows = r.rows;
    } else if (question === "top_products") {
      const r = await client.query(`
        SELECT
          product_sku,
          product_name,
          category_name,
          ROUND(SUM(line_total), 2) AS revenue,
          SUM(quantity) AS units_sold
        FROM staging.flat_sales
        GROUP BY product_sku, product_name, category_name
        ORDER BY revenue DESC
      `);
      flatRows = r.rows;
    } else if (question === "best_customers") {
      const r = await client.query(`
        SELECT
          customer_code,
          customer_name,
          array_agg(DISTINCT customer_city) AS cities_in_flat,
          COUNT(DISTINCT order_id) AS order_count,
          ROUND(SUM(line_total), 2) AS total_spent
        FROM staging.flat_sales
        GROUP BY customer_code, customer_name
        ORDER BY total_spent DESC
      `);
      flatRows = r.rows;
    } else {
      const r = await client.query(`
        SELECT
          customer_city,
          COUNT(DISTINCT customer_code) AS distinct_customers,
          ROUND(SUM(line_total), 2) AS revenue
        FROM staging.flat_sales
        GROUP BY customer_city
        ORDER BY revenue DESC
      `);
      flatRows = r.rows;
    }

    return {
      question,
      normalized3nf: {
        orgId: ctx.orgId,
        rows: normRes.rows as Record<string, unknown>[],
      },
      flatStaging: {
        rows: flatRows,
      },
      anomaliesDetected: {
        conflictingCustomerCities: cityAnomalies.rows,
        nonAtomicMultiProductRows: bundleRows.rows,
        explanation:
          "In staging.flat_sales, repeating customer_city across order lines causes conflicting cities for the same customer (update anomaly), while comma-separated bundles (SKU-S20, SKU-P30) break 1NF and inflate 'Bundle' category totals.",
      },
    };
  });
}
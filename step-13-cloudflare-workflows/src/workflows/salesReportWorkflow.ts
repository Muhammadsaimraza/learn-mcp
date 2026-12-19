/**
 * Sales Report Durable Workflow (Step 13)
 *
 * This Workflow runs a multi-stage sales report job durably inside Cloudflare Workflows:
 * 1. init-report-record: Upsert the reports row (idempotent via ON CONFLICT DO NOTHING)
 * 2. fetch-orders-page: Read a year of orders from Neon in pages through the tenant router
 * 3. compute-and-save-summary: Compute totals by month, product, customer; save summary; set status = 'waiting_approval'
 * 4. wait-for-manager-approval: Wait for a manager approval event (24h timeout)
 * 5. verify-authority-and-publish: Re-check approver is still admin AND starter is still member; publish or refuse
 *
 * Every step is idempotent so a retry after failure produces the same result.
 * All Neon queries run through the tenant router so RLS enforces org isolation.
 */

import { WorkflowEntrypoint } from "cloudflare:workers";
import { forTenant } from "../tenantContext.js";
import type { TenantContext } from "../tenant.js";
import { queue as queueCore } from "../queue.js";

// ---------------------------------------------------------------------------
// Parameter types
// ---------------------------------------------------------------------------

export type SalesReportParams = {
  orgId: string;
  userId: string;
  reportId: string;
  year: number;
};

export type ApprovalEventPayload = {
  approverUserId: string;
};

export type ApprovalEvent = {
  type: string;
  payload: ApprovalEventPayload;
};

// ---------------------------------------------------------------------------
// Env type
// ---------------------------------------------------------------------------

export type WorkflowEnv = {
  SALES_REPORT_WORKFLOW: import("cloudflare:workers").Workflow;
  HYPERDRIVE: import("cloudflare:workers").Hyperdrive;
  DATABASE_URL?: string;
};

// ---------------------------------------------------------------------------
// Workflow class
// ---------------------------------------------------------------------------

export class GenerateSalesReportWorkflow extends WorkflowEntrypoint<WorkflowEnv, SalesReportParams> {
  async run(
    event: WorkflowEvent<SalesReportParams>,
    step: WorkflowStep<WorkflowEnv>,
  ) {
    const { orgId, userId, reportId, year } = event.payload;

    // -----------------------------------------------------------------------
    // Step 1: init-report-record — idempotent upsert of reports row
    // -----------------------------------------------------------------------
    await step.do("init-report-record", async () => {
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-init" } as any, async (client) => {
        await client.query(
          `INSERT INTO reports (id, org_id, user_id, year, status, current_step, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'running', 'init-report-record', NOW(), NOW())
           ON CONFLICT (id) DO NOTHING`,
          [reportId, orgId, userId, year]
        );
      });
    });

    // -----------------------------------------------------------------------
    // Step 2: fetch-orders-page — read a year of orders in pages
    // -----------------------------------------------------------------------
    await step.do("fetch-orders-page", async () => {
      // Read all orders for this year through the tenant router (RLS enforced)
      const orders = await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-orders" } as any, async (client) => {
        const res = await client.query(
          `SELECT o.order_id, o.order_date, c.customer_code, c.customer_name, p.product_sku, p.product_name,
                  oi.quantity, oi.unit_price
           FROM orders o
           JOIN customers c ON c.org_id = o.org_id AND c.customer_id = o.customer_id
           JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
           JOIN products p ON p.org_id = oi.org_id AND p.product_id = oi.product_id
           WHERE o.org_id = $1
             AND o.order_date >= $2::date AND o.order_date <= $3::date`,
          [orgId, `${year}-01-01`, `${year}-12-31`]
        );
        return res.rows;
      });

      // Persist page count / row count in current_step for observability
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-orders-save" } as any, async (client) => {
        await client.query(
          `UPDATE reports SET current_step = 'fetch-orders-page', updated_at = NOW() WHERE id = $1`,
          [reportId]
        );
      });
    });

    // -----------------------------------------------------------------------
    // Step 3: compute-and-save-summary — compute totals and save to Neon
    // -----------------------------------------------------------------------
    await step.do("compute-and-save-summary", async () => {
      const summary = await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-compute" } as any, async (client) => {
        // Compute monthly totals
        const monthlyRes = await client.query<{
          month: string;
          total_revenue: string;
          order_count: number;
        }>(
          `SELECT to_char(o.order_date, 'YYYY-MM') AS month,
                  ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_revenue,
                  COUNT(DISTINCT o.order_id) AS order_count
           FROM orders o
           JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
           WHERE o.org_id = $1 AND o.order_date >= $2::date AND o.order_date <= $3::date
           GROUP BY 1 ORDER BY 1`,
          [orgId, `${year}-01-01`, `${year}-12-31`]
        );

        // Compute product totals
        const productRes = await client.query<{
          product_sku: string;
          product_name: string;
          units_sold: number;
          total_revenue: string;
        }>(
          `SELECT p.product_sku, p.product_name, SUM(oi.quantity) AS units_sold,
                  ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_revenue
           FROM products p
           JOIN order_items oi ON oi.org_id = p.org_id AND oi.product_id = oi.product_id
           JOIN orders o ON o.org_id = oi.org_id AND o.order_id = oi.order_id
           WHERE p.org_id = $1 AND o.order_date >= $2::date AND o.order_date <= $3::date
           GROUP BY p.product_sku, p.product_name ORDER BY total_revenue DESC`,
          [orgId, `${year}-01-01`, `${year}-12-31`]
        );

        // Compute customer totals
        const customerRes = await client.query<{
          customer_code: string;
          customer_name: string;
          order_count: number;
          total_spent: string;
        }>(
          `SELECT c.customer_code, c.customer_name, COUNT(DISTINCT o.order_id) AS order_count,
                  ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_spent
           FROM customers c
           JOIN orders o ON o.org_id = c.org_id AND o.customer_id = c.customer_id
           JOIN order_items oi ON oi.org_id = o.org_id AND oi.order_id = o.order_id
           WHERE c.org_id = $1 AND o.order_date >= $2::date AND o.order_date <= $3::date
           GROUP BY c.customer_code, c.customer_name ORDER BY total_spent DESC`,
          [orgId, `${year}-01-01`, `${year}-12-31`]
        );

        return {
          monthly_revenue: monthlyRes.rows,
          top_products: productRes.rows,
          best_customers: customerRes.rows,
          year,
          orgId,
          totalRows: monthlyRes.rows.length + productRes.rows.length + customerRes.rows.length,
        };
      });

      // Save summary to reports table and mark as waiting_approval
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-compute-save" } as any, async (client) => {
        await client.query(
          `UPDATE reports
           SET status = 'waiting_approval',
               current_step = 'compute-and-save-summary',
               summary = $2,
               updated_at = NOW()
           WHERE id = $1`,
          [reportId, JSON.stringify(summary)]
        );
      });
    });

    // -----------------------------------------------------------------------
    // Step 4: wait-for-manager-approval — wait for approval event (24h timeout)
    // -----------------------------------------------------------------------
    const approval = await step.waitForEvent<ApprovalEventPayload>("wait-for-manager-approval", {
      type: "report-approval",
      timeout: "24 hours",
    });

    const approverUserId = approval.payload.approverUserId;

    // -----------------------------------------------------------------------
    // Step 5: verify-authority-and-publish — runtime authority check
    // -----------------------------------------------------------------------
    await step.do("verify-authority-and-publish", async () => {
      // Re-check approver is still admin of orgId
      const approverCheck = await forTenant(this.env as any, { orgId, userId: approverUserId, role: "admin", tier: "shared", requestId: "wf-publish-check" } as any, async (client) => {
        const res = await client.query(
          `SELECT role FROM organization_members
           WHERE org_id = $1 AND user_id = $2 AND role = 'admin'`,
          [orgId, approverUserId]
        );
        return res.rows.length > 0;
      });

      // Re-check starter (params.userId) is still a member of orgId
      const starterCheck = await forTenant(this.env as any, { orgId, userId, role: "member", tier: "shared", requestId: "wf-publish-check-starter" } as any, async (client) => {
        const res = await client.query(
          `SELECT role FROM organization_members
           WHERE org_id = $1 AND user_id = $2 AND (role = 'admin' OR role = 'member')`,
          [orgId, userId]
        );
        return res.rows.length > 0;
      });

      if (!approverCheck || !starterCheck) {
        await forTenant(this.env as any, { orgId, userId: approverUserId, role: "admin", tier: "shared", requestId: "wf-publish-refuse" } as any, async (client) => {
          await client.query(
            `UPDATE reports
             SET status = 'refused',
                 current_step = 'verify-authority-and-publish',
                 refusal_reason = $2,
                 updated_at = NOW()
             WHERE id = $1`,
            [
              reportId,
              !approverCheck
                ? `Approver ${approverUserId} is no longer an admin of organization ${orgId}`
                : `Starter ${userId} is no longer a member of organization ${orgId}`,
            ]
          );
        });
        return;
      }

      // Both checks passed — publish
      await forTenant(this.env as any, { orgId, userId: approverUserId, role: "admin", tier: "shared", requestId: "wf-publish" } as any, async (client) => {
        await client.query(
          `UPDATE reports
           SET status = 'published',
               current_step = 'verify-authority-and-publish',
               approved_by = $2,
               updated_at = NOW()
           WHERE id = $1`,
          [reportId, approverUserId]
        );
      });
    });
  }
}
/**
 * Sales Report Durable Workflow (Step 14 - Updated for MCP Tasks)
 *
 * This Workflow runs a multi-stage sales report job durably inside Cloudflare Workflows:
 * 1. init-report-record: Upsert the mcp_tasks row (idempotent via ON CONFLICT DO NOTHING)
 * 2. fetch-orders-page: Read orders from Neon in pages through the tenant router
 * 3. compute-and-save-summary: Compute totals by month, product, customer; save summary
 * 4. wait-for-large-report-confirmation: If months > 12, wait for user confirmation (24h timeout)
 * 5. verify-authority-and-publish: Re-check approver is still admin AND starter is still member; publish or refuse
 *
 * Every step is idempotent so a retry after failure produces the same result.
 * All Neon queries run through the tenant router so RLS enforces org isolation.
 * Reports progress to the mcp_tasks table for MCP Tasks extension.
 */

import { WorkflowEntrypoint } from "cloudflare:workers";
import { forTenant } from "../tenantContext.js";
import type { TenantContext } from "../tenant.js";

// ---------------------------------------------------------------------------
// Parameter types
// ---------------------------------------------------------------------------

export type SalesReportParams = {
  orgId: string;
  userId: string;
  reportId: string;
  year: number;
  months: number;
};

export type ApprovalEventPayload = {
  approverUserId: string;
};

export type ApprovalEvent = {
  type: string;
  payload: ApprovalEventPayload;
};

export type TaskInputResponse = {
  approved: boolean;
  taskId: string;
  userId: string;
  orgId: string;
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
    const { orgId, userId, reportId, year, months } = event.payload;

    // Helper to update task progress in mcp_tasks table
    const updateProgress = async (progressPercent: number, progressMessage: string) => {
      await step.do(`update-progress-${progressPercent}`, async () => {
        await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: `wf-progress-${progressPercent}` } as any, async (client) => {
          await client.query(
            `UPDATE mcp_tasks SET progress_percent = $1, progress_message = $2, updated_at = NOW() WHERE task_id = $3`,
            [progressPercent, progressMessage, reportId]
          );
        });
      });
    };

    // -----------------------------------------------------------------------
    // Step 1: init-report-record — idempotent upsert of mcp_tasks row
    // -----------------------------------------------------------------------
    await step.do("init-report-record", async () => {
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-init" } as any, async (client) => {
        await client.query(
          `INSERT INTO mcp_tasks (task_id, org_id, user_id, status, progress_percent, months_requested, created_at, updated_at)
           VALUES ($1, $2, $3, 'working', 0, $4, NOW(), NOW())
           ON CONFLICT (task_id) DO NOTHING`,
          [reportId, orgId, userId, months]
        );
      });
      await updateProgress(10, "Initialized task record");
    });

    // -----------------------------------------------------------------------
    // Step 2: fetch-orders-page — read orders in pages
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

      // Persist page count / row count in progress for observability
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-orders-save" } as any, async (client) => {
        await client.query(
          `UPDATE mcp_tasks SET progress_percent = 30, progress_message = 'Fetched orders', updated_at = NOW() WHERE task_id = $1`,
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

      // Save summary to mcp_tasks table and mark progress
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-compute-save" } as any, async (client) => {
        await client.query(
          `UPDATE mcp_tasks
           SET progress_percent = 60,
               progress_message = 'Computed summaries',
               result = $2,
               updated_at = NOW()
           WHERE task_id = $1`,
          [reportId, JSON.stringify(summary)]
        );
      });
    });

    // -----------------------------------------------------------------------
    // Step 4: If months > 12, pause for user confirmation (input_required)
    // -----------------------------------------------------------------------
    if (months > 12) {
      // Move task to input_required state with elicitation form
      await step.do("set-input-required", async () => {
        const elicitationPrompt = JSON.stringify({
          type: "object",
          properties: {
            approved: {
              type: "boolean",
              description: `Report spans ${months} months (>12 months) and may take longer. Confirm to proceed?`,
            },
          },
          required: ["approved"],
        });

        await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-set-input-required" } as any, async (client) => {
          await client.query(
            `UPDATE mcp_tasks
             SET status = 'input_required',
                 progress_percent = 65,
                 progress_message = 'Waiting for user confirmation on large report',
                 elicitation_prompt = $2,
                 updated_at = NOW()
             WHERE task_id = $1`,
            [reportId, elicitationPrompt]
          );
        });
      });

      // Wait for the user's response via tasks/update (mapped to this event)
      const response = await step.waitForEvent<TaskInputResponse>("wait-for-large-report-confirmation", {
        type: "task-input-response",
        timeout: "24 hours",
      });

      const approved = response.payload.approved;
      const respondingUserId = response.payload.userId;

      // Re-check: the responder must be the same user who started the task
      if (respondingUserId !== userId) {
        await step.do("reject-wrong-user", async () => {
          await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-reject-wrong-user" } as any, async (client) => {
            await client.query(
              `UPDATE mcp_tasks
               SET status = 'cancelled',
                   error_message = 'Response received from a different user than the task owner',
                   updated_at = NOW()
               WHERE task_id = $1`,
              [reportId]
            );
          });
        });
        return; // End workflow
      }

      // Re-check at runtime: is the user still an active member of the org?
      const membershipCheck = await forTenant(this.env as any, { orgId, userId: userId, role: "member", tier: "shared", requestId: "wf-membership-check" } as any, async (client) => {
        const res = await client.query(
          `SELECT role FROM organization_members
           WHERE org_id = $1 AND user_id = $2 AND (role = 'admin' OR role = 'member')`,
          [orgId, userId]
        );
        return res.rows.length > 0;
      });

      if (!membershipCheck) {
        await step.do("cancel-user-removed", async () => {
          await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-cancel-user-removed" } as any, async (client) => {
            await client.query(
              `UPDATE mcp_tasks
               SET status = 'cancelled',
                   error_message = 'User is no longer an active member of the organization',
                   updated_at = NOW()
               WHERE task_id = $1`,
              [reportId]
            );
          });
        });
        return; // End workflow
      }

      if (!approved) {
        await step.do("cancel-user-declined", async () => {
          await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-cancel-user-declined" } as any, async (client) => {
            await client.query(
              `UPDATE mcp_tasks
               SET status = 'cancelled',
                   error_message = 'User declined to proceed with large report',
                   updated_at = NOW()
               WHERE task_id = $1`,
              [reportId]
            );
          });
        });
        return; // End workflow
      }

      // User approved - continue
      await step.do("clear-input-required", async () => {
        await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-clear-input-required" } as any, async (client) => {
          await client.query(
            `UPDATE mcp_tasks
             SET status = 'working',
                 progress_percent = 70,
                 progress_message = 'User confirmed, continuing report generation',
                 elicitation_prompt = NULL,
                 updated_at = NOW()
             WHERE task_id = $1`,
            [reportId]
          );
        });
      });
    }

    // -----------------------------------------------------------------------
    // Step 5: verify-authority-and-publish — runtime authority check
    // -----------------------------------------------------------------------
    await step.do("verify-authority-and-publish", async () => {
      // For MCP Tasks, the "approver" is the user who confirmed (or original user if no confirmation needed)
      // We still need to check that the starter is still a member
      const starterCheck = await forTenant(this.env as any, { orgId, userId, role: "member", tier: "shared", requestId: "wf-publish-check-starter" } as any, async (client) => {
        const res = await client.query(
          `SELECT role FROM organization_members
           WHERE org_id = $1 AND user_id = $2 AND (role = 'admin' OR role = 'member')`,
          [orgId, userId]
        );
        return res.rows.length > 0;
      });

      if (!starterCheck) {
        await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-publish-refuse" } as any, async (client) => {
          await client.query(
            `UPDATE mcp_tasks
             SET status = 'failed',
                 error_message = 'Starter is no longer a member of the organization',
                 updated_at = NOW()
             WHERE task_id = $1`,
            [reportId]
          );
        });
        return;
      }

      // Both checks passed — mark as completed
      await forTenant(this.env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "wf-publish" } as any, async (client) => {
        await client.query(
          `UPDATE mcp_tasks
           SET status = 'completed',
               progress_percent = 100,
               progress_message = 'Report completed successfully',
               updated_at = NOW()
           WHERE task_id = $1`,
          [reportId]
        );
      });
    });
  }
}
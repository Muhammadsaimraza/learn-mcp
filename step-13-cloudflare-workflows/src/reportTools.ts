/**
 * Sales Report Tools (Step 13)
 *
 * These tools drive the workflow for generating and managing sales reports.
 */

import { GenerateSalesReportWorkflow } from "./workflows/salesReportWorkflow.js";
import { forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";

// ---------------------------------------------------------------------------
// start_sales_report - starts a Workflow instance
// ---------------------------------------------------------------------------

export async function start_sales_report(
  env: any,
  ctx: TenantContext,
  params: { year?: number } = {}
): Promise<{ runId: string; status: "running" }> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Use the current year if not specified
  const year = params.year ?? 2025;

  const reportId = `REPORT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Start the Workflow instance via the env binding
  await env.SALES_REPORT_WORKFLOW.create({
    id: reportId,
    params: {
      orgId: cleanOrgId,
      userId: ctx.userId,
      reportId,
      year,
    },
  });

  // Record initial state in reports table
  await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "wf-start" } as any, async (client) => {
    await client.query(
      `INSERT INTO reports (id, org_id, user_id, year, status, created_at)
       VALUES ($1, $2, $3, $4, 'running', NOW())
       ON CONFLICT (id) DO NOTHING`,
      [reportId, cleanOrgId, ctx.userId, year]
    );
  });

  return { runId: reportId, status: "running" };
}

// ---------------------------------------------------------------------------
// get_report_status - checks report status
// ---------------------------------------------------------------------------

export async function get_report_status(
  env: any,
  ctx: TenantContext,
  params: { runId: string }
): Promise<{
  runId: string;
  status: string;
  currentStep: string | null;
  error: string | null;
  summary: string | null;
  approvedBy: string | null;
  refusalReason: string | null;
}> {
  const { runId } = params;
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Check if report exists and belongs to this org
  const reportRes = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "wf-report-status" } as any, async (client) => {
    const res = await client.query(
      `SELECT status, current_step, error_message, summary, approved_by, refusal_reason
       FROM reports
       WHERE id = $1 AND org_id = $2`,
      [runId, cleanOrgId]
    );
    return res.rows[0];
  });

  if (!reportRes) {
    return {
      runId,
      status: "not_found",
      currentStep: null,
      error: "Report not found",
      summary: null,
      approvedBy: null,
      refusalReason: null,
    };
  }

  return {
    runId,
    status: reportRes.status || "unknown",
    currentStep: reportRes.current_step,
    error: reportRes.error_message || null,
    summary: reportRes.summary,
    approvedBy: reportRes.approved_by,
    refusalReason: reportRes.refusal_reason,
  };
}

// ---------------------------------------------------------------------------
// approve_report - sends approval event to Workflow
// ---------------------------------------------------------------------------

export async function approve_report(
  env: any,
  ctx: TenantContext,
  params: { runId: string }
): Promise<{ runId: string; approved: true; status: "publishing" }> {
  const { runId } = params;
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Check that caller is admin of orgId
  const orgCheck = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "wf-approve" } as any, async (client) => {
    const res = await client.query(
      `SELECT role FROM organization_members
       WHERE org_id = $1 AND user_id = $2 AND role = 'admin'`,
      [cleanOrgId, ctx.userId]
    );
    return res.rows.length > 0;
  });

  if (!orgCheck) {
    throw new Error("403 Forbidden: Only organization admins can approve reports");
  }

  // Send approval event via the Workflow binding
  const workflowInstance = await env.SALES_REPORT_WORKFLOW.getInstance(runId);

  if (!workflowInstance) {
    throw new Error("Workflow instance not found");
  }

  await workflowInstance.sendEvent({
    type: "report-approval",
    payload: { approverUserId: ctx.userId },
  });

  return { runId, approved: true, status: "publishing" };
}
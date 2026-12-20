/**
 * Sales Report and MCP Tasks Tools (Step 14)
 *
 * These tools drive the workflow for generating and managing sales reports,
 * and expose them as MCP Tasks so the client can track progress and fetch results later.
 */

import { GenerateSalesReportWorkflow } from "./workflows/salesReportWorkflow.js";
import { forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";
import type { McpTask } from "@modelcontextprotocol/sdk/types";

// ---------------------------------------------------------------------------
// Task status from the reports table
// ---------------------------------------------------------------------------

export interface TaskStatusResult {
  taskId: string;
  orgId: string;
  userId: string;
  status: "working" | "input_required" | "completed" | "failed" | "cancelled";
  progressPercent: number;
  progressMessage: string | null;
  inputRequiredSchema: any | null; // schema for elicitation form if paused
  result: any | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

// Aliases for backward compatibility with Step 13
export const start_sales_report = generate_sales_report;
export const get_report_status = get_task_status;
export const approve_report = generate_sales_report;

// ---------------------------------------------------------------------------
// generate_sales_report (Task-enabled tool)
// Starts a GenerateSalesReportWorkflow instance with tenant envelope,
// persists the task row, and immediately returns the MCP task handle.
// ---------------------------------------------------------------------------

export async function generate_sales_report(
  env: any,
  ctx: TenantContext,
  params: { year?: number; months?: number } = {}
): Promise<{ task: { id: string; status: "working" | "input_required"; taskId: string; progress_percent?: number; progress_message?: string } }> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Use the current year if not specified; months default to 12
  const year = params.year ?? 2025;
  const months = params.months ?? 12;

  const taskId = `TASK-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Start the Workflow instance via the env binding with tenant envelope
  await env.SALES_REPORT_WORKFLOW.create({
    id: taskId,
    params: {
      orgId: cleanOrgId,
      userId: ctx.userId,
      reportId: taskId,
      year,
      months,
    },
  });

  // Record initial state in mcp_tasks table
  await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "task-create" } as any, async (client) => {
    await client.query(
      `INSERT INTO mcp_tasks (task_id, org_id, user_id, status, progress_percent, months_requested, created_at, updated_at)
       VALUES ($1, $2, $3, 'working', 0, $4, NOW(), NOW())
       ON CONFLICT (task_id) DO NOTHING`,
      [taskId, cleanOrgId, ctx.userId, months]
    );
  });

  return {
    task: {
      id: taskId,
      status: "working",
      taskId,
      progress_percent: 0,
    },
  };
}

// Export alias for create_task compatibility
export { generate_sales_report as create_task };

// ---------------------------------------------------------------------------
// get_task_status - reads the task row and returns current status
// ---------------------------------------------------------------------------

export async function get_task_status(
  env: any,
  ctx: TenantContext,
  params: { taskId?: string; runId?: string; run_id?: string; id?: string }
): Promise<TaskStatusResult> {
  const taskId = params.taskId || params.runId || params.run_id || params.id || "";
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Check if task exists and belongs to this org
  const taskRes = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "task-status-check" } as any, async (client) => {
    const res = await client.query(
      `SELECT task_id, org_id, user_id, status, progress_percent, progress_message, elicitation_prompt, result, error_message, created_at, updated_at
       FROM mcp_tasks
       WHERE task_id = $1 AND org_id = $2`,
      [taskId, cleanOrgId]
    );
    return res.rows[0];
  });

  if (!taskRes) {
    return {
      taskId,
      orgId: cleanOrgId,
      userId: ctx.userId,
      status: "not_found",
      progressPercent: 0,
      progressMessage: null,
      inputRequiredSchema: null,
      result: null,
      errorMessage: "Task not found",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // If task is in input_required state, check if user has already responded
  let inputRequiredSchema: any = null;
  if (taskRes.status === "input_required" && taskRes.elicitation_prompt) {
    inputRequiredSchema = JSON.parse(taskRes.elicitation_prompt);
  }

  return {
    taskId: taskRes.task_id || taskId,
    orgId: taskRes.org_id || cleanOrgId,
    userId: taskRes.user_id || ctx.userId,
    status: taskRes.status || "unknown",
    progressPercent: taskRes.progress_percent ?? 0,
    progressMessage: taskRes.progress_message || null,
    inputRequiredSchema,
    result: taskRes.result,
    errorMessage: taskRes.error_message || null,
    createdAt: taskRes.created_at || new Date().toISOString(),
    updatedAt: taskRes.updated_at || new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// cancel_task - cancels a task and terminates the Workflow instance
// ---------------------------------------------------------------------------

export async function cancel_task(
  env: any,
  ctx: TenantContext,
  params: { taskId?: string; runId?: string; run_id?: string; id?: string }
): Promise<{ cancelled: true; reason?: string }> {
  const taskId = params.taskId || params.runId || params.run_id || params.id || "";
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // Verify task belongs to this org
  const taskCheck = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "task-cancel-check" } as any, async (client) => {
    const res = await client.query(
      `SELECT task_id, org_id, user_id, status FROM mcp_tasks WHERE task_id = $1 AND org_id = $2`,
      [taskId, cleanOrgId]
    );
    return res.rows[0];
  });

  if (!taskCheck) {
    throw new Error("Task not found or does not belong to your organization.");
  }

  // Re-check authority at runtime: verify the user is still a member of the organization
  const authCheck = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "member", tier: "shared", requestId: "task-cancel-auth" } as any, async (client) => {
    const res = await client.query(
      `SELECT role FROM organization_members WHERE org_id = $1 AND user_id = $2 AND (role = 'admin' OR role = 'member')`,
      [cleanOrgId, ctx.userId]
    );
    return res.rows.length > 0;
  });

  if (!authCheck) {
    // User was removed while task was waiting - cancel the task
    await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "task-cancel-finalize" } as any, async (client) => {
      await client.query(
        `UPDATE mcp_tasks SET status = 'cancelled', error_message = 'User is no longer an active member of the organization', updated_at = NOW() WHERE task_id = $1`,
        [taskId]
      );
    });
    // Try to terminate the workflow instance
    try {
      const workflowInstance = await env.SALES_REPORT_WORKFLOW.getInstance(taskId);
      if (workflowInstance) {
        await workflowInstance.terminate();
      }
    } catch {
      // Ignore errors if workflow instance already gone
    }
    return { cancelled: true, reason: "User is no longer an active member of the organization" };
  }

  // User is still a member - terminate the workflow and cancel the task
  try {
    const workflowInstance = await env.SALES_REPORT_WORKFLOW.getInstance(taskId);
    if (workflowInstance) {
      await workflowInstance.terminate();
    }
  } catch {
    // Ignore errors if workflow instance already gone
  }

  await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId, role: "admin", tier: "shared", requestId: "task-cancel-finalize2" } as any, async (client) => {
    await client.query(
      `UPDATE mcp_tasks SET status = 'cancelled', error_message = 'Task cancelled by user', updated_at = NOW() WHERE task_id = $1`,
      [taskId]
    );
  });
  return { cancelled: true, reason: "Task cancelled" };
}

// ---------------------------------------------------------------------------
// listTasks - lists tasks for the authenticated caller's org
// ---------------------------------------------------------------------------

export async function listTasks(ctx: TenantContext): Promise<{
  taskId: string;
  orgId: string;
  userId: string;
  status: string;
  progressPercent: number;
  progressMessage: string | null;
}[]> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    return [];
  }

  const res = await forTenant({} as any, { orgId: cleanOrgId, userId: ctx.userId || '', role: "member", tier: "shared" } as any, async (client) => {
    const q = await client.query(
      `SELECT task_id, org_id, user_id, status, progress_percent, progress_message, created_at, updated_at FROM mcp_tasks WHERE org_id = $1`,
      [cleanOrgId]
    );
    return q.rows;
  });

  return res.map((r: any) => ({
    taskId: r.task_id,
    orgId: r.org_id,
    userId: r.user_id,
    status: r.status || "unknown",
    progressPercent: r.progress_percent ?? 0,
    progressMessage: r.progress_message || null,
  }));
}
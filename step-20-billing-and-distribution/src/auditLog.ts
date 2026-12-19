/**
 * Security Audit Log - records every tool call for audit purposes.
 * Never logs secrets, tokens, or full PII.
 */

import { forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";

export type AuditStatus = "success" | "failure" | "error";

export interface AuditLogEntry {
  orgId: string;
  userId: string;
  toolName: string;
  status: AuditStatus;
  reason?: string;
}

/**
 * Record an audit log entry for a tool call.
 * Does not throw - failures are logged but don't interrupt the tool.
 */
export async function recordAuditLog(
  env: any,
  ctx: TenantContext,
  toolName: string,
  status: AuditStatus,
  reason?: string,
): Promise<void> {
  try {
    await forTenant(env as any, ctx, async (client) => {
      await client.query(
        `INSERT INTO security_audit_log (org_id, user_id, tool_name, status, reason, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [ctx.orgId, ctx.userId, toolName, status, reason || null],
      );
    });
  } catch (err) {
    // Log audit failure but don't interrupt the tool
    console.error("Failed to record audit log", {
      toolName,
      status,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Wrapper to execute a tool with audit logging.
 * Logs success/failure and catches errors.
 */
export async function withAuditLog<T>(
  env: any,
  ctx: TenantContext,
  toolName: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const result = await fn();
    await recordAuditLog(env, ctx, toolName, "success");
    return result;
  } catch (err) {
    const error = err as Error;
    await recordAuditLog(env, ctx, toolName, "failure", error.message?.slice(0, 500));
    throw err;
  }
}
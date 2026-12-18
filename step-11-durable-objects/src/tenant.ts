export interface TenantContext {
  orgId: string;
  userId: string;
  role: string;
  tier: 'shared' | 'enterprise';
  requestId: string;
}

/**
 * Generate a KV key for the given context and parts.
 * @param ctx - The tenant context containing orgId, userId, etc.
 * @param parts - Array of string parts to append to the base key
 * @returns A string key like "org:123:settings"
 */
export function tenantKey(ctx: TenantContext, ...parts: string[]): string {
  if (!ctx.orgId) {
    throw new Error("orgId is required to generate tenant keys");
  }
  return `org:${ctx.orgId}:${parts.join(":")}`;
}

/**
 * Generate a Durable Object name for the given context and name.
 * @param ctx - The tenant context containing orgId and userId
 * @param name - The base name for the object (e.g., "settings", "rate-limit")
 * @returns A string like "org:123:user:456:settings"
 */
export function tenantObjectName(ctx: TenantContext, name: string): string {
  if (!ctx.orgId) {
    throw new Error("orgId is required to generate tenant object names");
  }
  return `org:${ctx.orgId}:${ctx.userId ? `user:${ctx.userId}` : ""}:${name}`;
}

/**
 * Tenant Envelope type for background work (queues, workflows, tasks, events).
 * Contains the verified tenant context that must be checked before any operation.
 */
export type TenantEnvelope = {
  orgId: string;
  userId: string;
  requestId: string;
};

/**
 * Wrap a queue message payload with tenant envelope.
 * @param ctx - The tenant context with verified tenant info
 * @param payload - The original payload
 * @returns The payload wrapped with tenant context
 */
export function wrapWithTenantEnvelope(ctx: TenantContext, payload: any): any {
  return {
    ...payload,
    orgId: ctx.orgId,
    userId: ctx.userId,
    requestId: ctx.requestId,
  };
}

/**
 * Verify that a tenant envelope matches the current context.
 * @param ctx - The tenant context with verified tenant info
 * @param envelope - The tenant envelope to verify
 * @returns True if valid, false otherwise
 */
export function verifyTenantEnvelope(ctx: TenantContext, envelope: TenantEnvelope): boolean {
  return (
    envelope.orgId === ctx.orgId &&
    envelope.userId === ctx.userId &&
    envelope.requestId === ctx.requestId
  );
}
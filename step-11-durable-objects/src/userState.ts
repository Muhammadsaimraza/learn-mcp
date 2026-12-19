import { DurableObject } from "cloudflare:workers";
import type { TenantContext } from "./tenant.js";

/**
 * The state stored inside a UserState Durable Object instance.
 */
export interface UserStateData {
  /** Draft order being built over several tool calls; null when no draft */
  draft: {
    orderId: string;
    customerCode: string;
    items: Array<{
      productSku: string;
      quantity: number;
      unitPrice: number;
    }>;
    total: number;
    createdAt: string;
  } | null;
  /** Count of write-tool calls in the current minute window */
  writeCallCount: number;
  /** Window start timestamp (ISO string) for rate-limit resets */
  writeCallWindowStart: string;
}

/**
 * Get the Durable Object name for the signed-in user.
 * Name format: org:<orgId>:user:<userId>:userState
 * The name is derived from verified tenant context, never from tool input.
 */
export function getUserStateObjectName(ctx: TenantContext): string {
  if (!ctx.orgId || !ctx.userId) {
    throw new Error("orgId and userId are required to get UserState object name");
  }
  return `org:${ctx.orgId}:user:${ctx.userId}:userState`;
}

/**
 * UserState Durable Object class.
 * One instance per signed-in user (org + user combination).
 * Holds draft order state and rate-limit counter.
 * Sets an alarm to clear stale drafts after 24 hours of inactivity.
 */
export class UserState extends DurableObject<any> {
  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env);
    // Schedule alarm on first construction
    void this.scheduleAlarm();
  }

  /**
   * Schedule an alarm to clear stale drafts after 24 hours of inactivity.
   */
  private async scheduleAlarm(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + 86_400_000);
  }

  /**
   * Alarm handler - called when the alarm fires after 24 hours of inactivity.
   * Clears the draft order and reschedules the alarm.
   */
  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.put("state", {
      draft: null,
      writeCallCount: 0,
      writeCallWindowStart: new Date().toISOString(),
    });
    await this.scheduleAlarm();
  }

  /**
   * Get the current state, initializing if needed.
   */
  private async open(): Promise<UserStateData> {
    const existing = await this.ctx.storage.get<UserStateData>("state");
    if (existing) {
      return existing;
    }

    const initial: UserStateData = {
      draft: null,
      writeCallCount: 0,
      writeCallWindowStart: new Date().toISOString(),
    };

    await this.ctx.storage.put("state", initial);
    return initial;
  }

  /**
   * Add an item to the draft order.
   * Creates the draft if it doesn't exist yet.
   */
  async addToDraft(
    productSku: string,
    quantity: number,
    unitPrice: number
  ): Promise<{ ok: boolean; draftOrderId: string; item: any; draftTotal: number }> {
    const data = await this.open();

    // Initialize draft if it doesn't exist
    if (!data.draft) {
      data.draft = {
        orderId: `ORD-${Date.now()}`,
        customerCode: "",
        items: [],
        total: 0,
        createdAt: new Date().toISOString(),
      };
    }

    // Add item to draft
    data.draft.items.push({
      productSku,
      quantity,
      unitPrice,
    });

    // Update total
    data.draft.total = (data.draft.total || 0) + quantity * unitPrice;

    // Save updated state
    await this.ctx.storage.put("state", data);

    // Reset alarm on activity
    await this.scheduleAlarm();

    return {
      ok: true,
      draftOrderId: data.draft.orderId,
      item: { productSku, quantity, unitPrice },
      draftTotal: data.draft.total,
    };
  }

  /**
   * View the current draft order.
   */
  async viewDraft(): Promise<{ ok: boolean; draft: UserStateData["draft"] }> {
    const data = await this.open();

    if (!data?.draft) {
      return { ok: true, draft: null };
    }

    return {
      ok: true,
      draft: {
        orderId: data.draft.orderId,
        customerCode: data.draft.customerCode,
        items: data.draft.items,
        total: data.draft.total,
        createdAt: data.draft.createdAt,
      },
    };
  }

  /**
   * Clear the draft order.
   */
  async clearDraft(): Promise<{ ok: boolean }> {
    const data = await this.open();

    // Clear the draft
    data.draft = null;
    await this.ctx.storage.put("state", data);

    // Reset alarm on activity
    await this.scheduleAlarm();

    return { ok: true };
  }

  /**
   * Check and increment rate limit.
   * Returns { allowed, remaining }.
   */
  async checkRateLimit(): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
    const data = await this.open();

    const now = new Date();
    const windowStart = new Date(data.writeCallWindowStart);

    // Reset the window if a minute has passed
    if (now.getTime() - windowStart.getTime() >= 60_000) {
      data.writeCallCount = 0;
      data.writeCallWindowStart = now.toISOString();
    }

    data.writeCallCount++;

    const remaining = Math.max(0, 20 - data.writeCallCount);
    const allowed = data.writeCallCount <= 20;

    // Save updated state
    await this.ctx.storage.put("state", data);

    // Reset alarm on activity
    await this.scheduleAlarm();

    return { allowed, remaining, resetAt: new Date(new Date(data.writeCallWindowStart).getTime() + 60_000).toISOString() };
  }

  /**
   * Get the current rate limit status without incrementing.
   */
  async getRateLimitStatus(): Promise<{ count: number; remaining: number; resetAt: string }> {
    const data = await this.open();

    const now = new Date();
    const windowStart = new Date(data.writeCallWindowStart);
    const elapsed = now.getTime() - windowStart.getTime();
    const remaining = elapsed >= 60_000 ? 20 : Math.max(0, 20 - data.writeCallCount);

    return {
      count: data.writeCallCount,
      remaining,
      resetAt: new Date(windowStart.getTime() + 60_000).toISOString(),
    };
  }
}
export default UserState;


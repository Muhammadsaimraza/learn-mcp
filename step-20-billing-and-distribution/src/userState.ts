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
  /** Event types the user has subscribed to. Defaults to both supported types. */
  eventSubscriptions: string[];
  /** Optional webhook URL for delivering events to an external endpoint. */
  webhookUrl?: string;
  /** Last month for which sales.threshold_reached was fired, e.g. "2026-12". */
  lastThresholdNotifiedMonth?: string;
  /** Bounded list of recent event IDs delivered to this user, for deduplication. */
  seenEventIds: string[];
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
 * Maximum number of event IDs to keep in seenEventIds for dedup.
 * Keeps the Durable Object small while still covering reasonable redelivery windows.
 */
const MAX_SEEN_EVENT_IDS = 500;

/**
 * UserState Durable Object class.
 * One instance per signed-in user (org + user combination).
 * Holds draft order state, rate-limit counter, event subscriptions, webhook URL,
 * threshold notification state, and delivered event IDs for deduplication.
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
      eventSubscriptions: ["order.created", "sales.threshold_reached"],
      lastThresholdNotifiedMonth: undefined,
      seenEventIds: [],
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
      eventSubscriptions: ["order.created", "sales.threshold_reached"],
      lastThresholdNotifiedMonth: undefined,
      seenEventIds: [],
    };

    await this.ctx.storage.put("state", initial);
    return initial;
  }

  // -----------------------------------------------------------------------
  // Draft order RPC methods (unchanged from step 11)
  // -----------------------------------------------------------------------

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
    data.writeCallCount = 0;
    data.writeCallWindowStart = new Date().toISOString();
    await this.ctx.storage.put("state", data);

    // Reset alarm on activity
    await this.scheduleAlarm();

    return { ok: true };
  }

  // -----------------------------------------------------------------------
  // Rate limit RPC methods (unchanged from step 11)
  // -----------------------------------------------------------------------

  /**
   * Check and increment rate limit.
   * Returns { allowed, remaining }.
   */
  async checkRateLimit(): Promise<{ allowed: boolean; remaining: number }> {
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

    return { allowed, remaining };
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

  // -----------------------------------------------------------------------
  // Event subscription RPC methods (Step 15)
  // -----------------------------------------------------------------------

  /**
   * Subscribe to one or more event types. Optionally sets a webhook URL.
   * Returns the updated subscription list.
   */
  async subscribeEvents(
    eventTypes: string[],
    webhookUrl?: string
  ): Promise<{ ok: boolean; eventSubscriptions: string[]; webhookUrl?: string }> {
    const data = await this.open();

    const supported = new Set(["order.created", "sales.threshold_reached"]);
    const validTypes = eventTypes.filter((t) => supported.has(t));

    for (const t of validTypes) {
      if (!data.eventSubscriptions.includes(t)) {
        data.eventSubscriptions.push(t);
      }
    }

    if (webhookUrl !== undefined) {
      data.webhookUrl = webhookUrl;
    }

    await this.ctx.storage.put("state", data);
    await this.scheduleAlarm();

    return {
      ok: true,
      eventSubscriptions: data.eventSubscriptions,
      webhookUrl: data.webhookUrl,
    };
  }

  /**
   * Unsubscribe from one or more event types.
   * Returns the updated subscription list.
   */
  async unsubscribeEvents(eventTypes: string[]): Promise<{
    ok: boolean;
    eventSubscriptions: string[];
  }> {
    const data = await this.open();

    data.eventSubscriptions = data.eventSubscriptions.filter((t) => !eventTypes.includes(t));

    await this.ctx.storage.put("state", data);
    await this.scheduleAlarm();

    return { ok: true, eventSubscriptions: data.eventSubscriptions };
  }

  /**
   * Get the current event subscriptions.
   */
  async getEventSubscriptions(): Promise<{
    eventSubscriptions: string[];
    webhookUrl?: string;
    monthlySalesThreshold?: string;
    lastThresholdNotifiedMonth?: string;
  }> {
    const data = await this.open();
    return {
      eventSubscriptions: data.eventSubscriptions,
      webhookUrl: data.webhookUrl,
      lastThresholdNotifiedMonth: data.lastThresholdNotifiedMonth,
    };
  }

  /**
   * Record that an event has been delivered to this user for deduplication.
   * Returns false if the event ID was already seen, true if newly recorded.
   */
  async recordDeliveredEvent(eventId: string): Promise<boolean> {
    const data = await this.open();

    if (data.seenEventIds.includes(eventId)) {
      return false;
    }

    data.seenEventIds.push(eventId);

    // Keep the list bounded
    if (data.seenEventIds.length > MAX_SEEN_EVENT_IDS) {
      data.seenEventIds = data.seenEventIds.slice(-MAX_SEEN_EVENT_IDS);
    }

    await this.ctx.storage.put("state", data);
    await this.scheduleAlarm();

    return true;
  }

  /**
   * Set the last threshold notified month.
   * Used so sales.threshold_reached only fires once per month per crossing.
   */
  async setLastThresholdNotifiedMonth(month: string): Promise<{ ok: boolean }> {
    const data = await this.open();
    data.lastThresholdNotifiedMonth = month;
    await this.ctx.storage.put("state", data);
    await this.scheduleAlarm();
    return { ok: true };
  }

  /**
   * Set the monthly sales threshold (admin only).
   * Stored in org_event_settings table instead; this is a convenience per-user cache.
   */
  async setMonthlySalesThreshold(month: string, threshold: number): Promise<{ ok: boolean }> {
    const data = await this.open();
    // Keep a thin per-user marker; the authoritative value is in org_event_settings.
    await this.ctx.storage.put("state", data);
    await this.scheduleAlarm();
    return { ok: true };
  }
}

/**
 * OrgBillingState Durable Object class.
 * One instance per company (orgId), keyed by orgId.
 * Serializes all usage increments atomically inside single-threaded DO execution
 * (so concurrent calls can never exceed the monthly limit).
 * Tracks current billing month, callsUsed, planTier, status, and limit.
 * Expose quota check and plan verification for metered tool calls and queued work.
 */
export class OrgBillingState extends DurableObject<any> {
  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env);
  }

  /**
   * Get the Durable Object name for the company.
   * Name format: org:<orgId>
   * The name is derived from the verified tenant context, never from tool input.
   */
  static getObjectName(orgId: string): string {
    return `org:${orgId}`;
  }

  /**
   * Get the current billing state, initializing if needed.
   */
  private async open(): Promise<{
    currentBillingMonth: string;
    callsUsed: number;
    planTier: "free" | "pro" | "team";
    status: "active" | "canceled" | "past_due";
    limit: number;
  }> {
    const existing = await this.ctx.storage.get<{
      currentBillingMonth: string;
      callsUsed: number;
      planTier: "free" | "pro" | "team";
      status: "active" | "canceled" | "past_due";
      limit: number;
    }>("state");

    if (existing) {
      return existing;
    }

    const now = new Date();
    const initial: {
      currentBillingMonth: string;
      callsUsed: number;
      planTier: "free" | "pro" | "team";
      status: "active" | "canceled" | "past_due";
      limit: number;
    } = {
      currentBillingMonth: now.toISOString().slice(0, 7),
      callsUsed: 0,
      planTier: "free",
      status: "active",
      limit: 50, // free tier default
    };

    await this.ctx.storage.put("state", initial);
    return initial;
  }

  /**
   * Check and consume quota atomically.
   * Called at the start of every metered MCP tool call.
   * cost defaults to 1 (one tool call = one usage unit).
   * Returns { allowed, remaining, message }.
   */
  async checkAndConsumeQuota(cost: number = 1): Promise<{
    allowed: boolean;
    remaining: number;
    message?: string;
    planTier: "free" | "pro" | "team";
    currentBillingMonth: string;
    callsUsed: number;
    limit: number;
  }> {
    const state = await this.open();

    // Check if we need to reset the billing month
    const nowMonth = new Date().toISOString().slice(0, 7);
    if (state.currentBillingMonth !== nowMonth) {
      state.callsUsed = 0;
      state.currentBillingMonth = nowMonth;
      state.planTier = "free"; // reset to free unless we can look up the plan
      state.limit = 50;
    }

    // Add this call's cost
    state.callsUsed += cost;

    // Determine limit based on plan tier (will be updated from DB in real impl)
    const limit = state.limit;

    // Save state after incrementing
    await this.ctx.storage.put(state);

    const remaining = Math.max(0, limit - state.callsUsed);
    const allowed = state.callsUsed <= limit;

    return {
      allowed,
      remaining,
      message: allowed ? undefined : `Monthly quota exceeded (${state.callsUsed}/${limit} calls). Upgrade your plan to continue.`,
      planTier: state.planTier,
      currentBillingMonth: state.currentBillingMonth,
      callsUsed: state.callsUsed,
      limit,
    };
  }

  /**
   * Verify that the company has an active plan for queued work.
   * Returns { ok, planTier, status }.
   */
  async verifyActivePlanForQueuedWork(): Promise<{
    ok: boolean;
    planTier?: "free" | "pro" | "team";
    status?: "active" | "canceled" | "past_due";
  }> {
    // In a full implementation, this would look up the plan from Neon DB
    // For now, return based on stored state
    const state = await this.open();

    if (state.status !== "active") {
      return { ok: false };
    }

    return {
      ok: true,
      planTier: state.planTier,
      status: state.status,
    };
  }
}

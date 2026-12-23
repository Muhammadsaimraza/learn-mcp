import { queue as queueCore } from "./queue.js";
import { wrapWithTenantEnvelope, verifyTenantEnvelope } from "./tenant.js";
import type { TenantContext, TenantEnvelope } from "./tenant.js";
import type { UserStateData } from "./userState.js";
import type { Client } from "pg";
import { forTenant } from "./tenantContext.js";

/**
 * Envelope of tenant context attached to queue messages.
 * Contains orgId, userId, and requestId verified at the producer side.
 */
export interface EventMessageEnvelope {
  orgId: string;
  userId: string;
  requestId: string;
  eventId: string;
  eventType: string;
}

/**
 * Create an event payload for order.created
 */
export function createOrderCreatedEvent(eventId: string, orderId: string, total: number, customerName: string): {
  eventId: string;
  type: string;
  timestamp: string;
  data: { orderId: string; total: number; customerName: string };
} {
  return {
    eventId,
    type: "order.created",
    timestamp: new Date().toISOString(),
    data: { orderId, total, customerName },
  };
}

/**
 * Create an event payload for sales.threshold_reached
 */
export function createSalesThresholdReachedEvent(eventId: string, month: string, total: number, threshold: number): {
  eventId: string;
  type: string;
  timestamp: string;
  data: { month: string; total: number; threshold: number };
} {
  return {
    eventId,
    type: "sales.threshold_reached",
    timestamp: new Date().toISOString(),
    data: { month, total, threshold },
  };
}

/**
 * Queue payload for domain events.
 * Contains the event payload wrapped with the tenant envelope for isolation.
 */
export interface EventQueuePayload {
  orgId: string;
  userId: string;
  requestId: string;
  event: {
    eventId: string;
    type: string;
    timestamp: string;
    data: any;
  };
}

/**
 * Enqueue an order.created event.
 * Publishes non-blocking to the DOMAIN_EVENTS_QUEUE with the tenant envelope.
 */
export async function emitOrderCreatedEvent(
  env: any,
  ctx: TenantContext,
  eventId: string,
  orderId: string,
  total: number,
  customerName: string
): Promise<void> {
  const eventPayload = createOrderCreatedEvent(eventId, orderId, total, customerName);

  await env.DOMAIN_EVENTS_QUEUE.send({
    body: JSON.stringify({
      ...wrapWithTenantEnvelope(ctx, {
        eventId,
        eventType: "order.created",
        data: eventPayload,
      }),
    }),
    // The queue handler will verify orgId and deliver to subscribers
  });
}

/**
 * Enqueue a sales.threshold_reached event.
 * Checks UserState subscriptions and deduplication before emitting.
 */
export async function emitSalesThresholdReachedEvent(
  env: any,
  ctx: TenantContext,
  eventId: string,
  month: string,
  total: number,
  threshold: number
): Promise<void> {
  // First check if this threshold was already notified for this month
  // by looking at UserState's lastThresholdNotifiedMonth
  const userStateName = `org:${ctx.orgId}:user:${ctx.userId}:userState`;

  // Check UserState for the last notified month
  const userStateRecord = await (env as any).DO_USER_STATE?.get<{
    lastThresholdNotifiedMonth?: string;
    eventSubscriptions: string[];
    seenEventIds: string[];
  }>(userStateName);

  // If user has already been notified for this month, skip
  if (userStateRecord?.lastThresholdNotifiedMonth === month) {
    return; // Already fired for this month
  }

  const eventPayload = createSalesThresholdReachedEvent(eventId, month, total, threshold);

  await env.DOMAIN_EVENTS_QUEUE.send({
    body: JSON.stringify({
      ...wrapWithTenantEnvelope(ctx, {
        eventId,
        eventType: "sales.threshold_reached",
        data: eventPayload,
      }),
    }),
  });
}

/**
 * Queue consumer for domain events.
 * Verifies orgId from tenant envelope, persists event idempotently,
 * checks UserState subscriptions and deduplication, delivers only
 * to subscribers in the same company, and triggers webhook if configured.
 */
export async function queueDomainEvents(
  batch: { messages: { body: string }[]; envelope: EventMessageEnvelope },
  env: any,
  ctx: any
): Promise<void> {
  // Extract tenant context from batch envelope
  const { orgId, userId, requestId } = batch.envelope;

  if (!orgId || !userId || !requestId) {
    console.error("Missing tenant envelope in queue batch", { envelope: batch.envelope });
    return;
  }

  // 1. Verify the event belongs to this org (RLS should handle this, but explicit check)
  for await (const message of batch.messages) {
    try {
      const payload = JSON.parse(message.body) as any;

      // 2. Verify tenant envelope matches current context
      if (!verifyTenantEnvelope(ctx, payload.orgId, payload.userId, payload.requestId)) {
        console.error("Tenant envelope mismatch for event", { payload });
        continue;
      }

      const eventType = payload.eventType;
      const eventId = payload.eventId;
      const eventData = payload.event;

      // 3. Persist event idempotently to domain_events table (ON CONFLICT DO NOTHING)
      await forTenant(env as any, { orgId, userId, role: "admin", tier: "shared", requestId: "event-persist" } as any, async (client) => {
        await client.query(
          `INSERT INTO domain_events (id, org_id, user_id, event_type, payload, dedup_key, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (org_id, dedup_key) DO NOTHING`,
          [eventId, orgId, userId, eventType, JSON.stringify(eventData), eventData.data?.orderId || eventData.data?.month || eventId]
        );
      });

      // 4. Check UserState subscriptions for this user and deliver to subscribers only
      await forTenant(env as any, { orgId, userId, role: "member", tier: "shared", requestId: "event-deliver" } as any, async (client) => {
        // Look up UserState
        const userStateName = `org:${orgId}:user:${userId}:userState`;
        let userState: UserStateData;

        try {
          userState = await env.USER_STATE?.get(userStateName);
        } catch {
          // Initialize new UserState if it doesn't exist
          userState = {
            draft: null,
            writeCallCount: 0,
            writeCallWindowStart: new Date().toISOString(),
            eventSubscriptions: ["order.created", "sales.threshold_reached"],
            webhookUrl: undefined,
            lastThresholdNotifiedMonth: undefined,
            seenEventIds: [],
          };
        }

        // Check if user is subscribed to this event type
        const isSubscribed = userState.eventSubscriptions.includes(eventType);

        if (!isSubscribed) {
          // Not subscribed, skip delivery
          return;
        }

        // Check deduplication
        if (userState.seenEventIds.includes(eventId)) {
          // Already delivered, skip
          return;
        }

        // Record the delivered event ID for dedup
        userState.seenEventIds.push(eventId);
        if (userState.seenEventIds.length > 500) {
          userState.seenEventIds = userState.seenEventIds.slice(-500);
        }

        // For sales.threshold_reached, check monthly dedup
        if (eventType === "sales.threshold_reached" && userState.lastThresholdNotifiedMonth) {
          // Extract month from eventData.data.month
          const eventMonth = eventData.data?.month;
          if (eventMonth && userState.lastThresholdNotifiedMonth === eventMonth) {
            // Already notified this month, skip
            return;
          }
        }

        // Deliver to subscribers
        // Deliver via webhook if configured
        if (userState.webhookUrl) {
          await deliverViaWebhook(env, userState.webhookUrl, eventType, eventData, orgId);
        }

        // Fire and forget - update UserState via binding
        await env.USER_STATE?.put(userStateName, userState);
      });
    } catch (err) {
      console.error("Error processing domain event", { error: err.message, envelope: batch.envelope });
    }
  }
}

/**
 * Deliver an event via webhook POST.
 */
async function deliverViaWebhook(
  env: any,
  webhookUrl: string,
  eventType: string,
  eventData: any,
  orgId: string
): Promise<void> {
  try {
    const eventId = eventData.eventId || crypto.randomUUID();
    await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Event-Id": eventId,
        "X-Event-Type": eventType,
        "X--Org-Id": orgId,
      },
      body: JSON.stringify({
        eventId,
        type: eventType,
        timestamp: eventData.timestamp,
        data: eventData.data,
      }),
    });
  } catch (err) {
    console.error("Webhook delivery failed", { error: err.message, webhookUrl });
  }
}

/**
 * Subscribe/unsubscribe to events via tools.
 * Lets a user configure event subscriptions and webhook URL.
 */
export async function configureEventSubscription(
  env: any,
  ctx: TenantContext,
  eventTypes?: string[],
  action?: "subscribe" | "unsubscribe",
  webhookUrl?: string
): Promise<{ ok: boolean; eventSubscriptions: string[]; webhookUrl?: string; monthlyThreshold?: number }> {
  // We'll use UserState for per-user subscriptions
  if (!ctx.userId) {
    throw new Error("userId is required for event subscription");
  }

  const userStateName = `org:${ctx.orgId}:user:${ctx.userId}:userState`;

  // Get current UserState
  const userState: UserStateData = await (async () => {
    try {
      const result: any = await env.USER_STATE?.get(userStateName);
      if (result) return result;
    } catch {
      // Ignore, fall through to create new
    }
    // Initialize new UserState
    return {
      draft: null,
      writeCallCount: 0,
      writeCallWindowStart: new Date().toISOString(),
      eventSubscriptions: [],
      webhookUrl: undefined,
      lastThresholdNotifiedMonth: undefined,
      seenEventIds: [],
    };
  })();

  if (action === "subscribe") {
    if (eventTypes && eventTypes.length > 0) {
      const supported = new Set(["order.created", "sales.threshold_reached"]);
      for (const t of eventTypes) {
        if (supported.has(t) && !userState.eventSubscriptions.includes(t)) {
          userState.eventSubscriptions.push(t);
        }
      }
    }
  } else if (action === "unsubscribe") {
    if (eventTypes && eventTypes.length > 0) {
      userState.eventSubscriptions = userState.eventSubscriptions.filter((t) => !eventTypes.includes(t));
    }
  }

  if (webhookUrl !== undefined) {
    userState.webhookUrl = webhookUrl;
  }

  // Save UserState
  try {
    await env.USER_STATE?.put(userStateName, userState);
  } catch (err) {
    console.error("Failed to save UserState", { error: err.message });
  }

  return {
    ok: true,
    eventSubscriptions: userState.eventSubscriptions,
    webhookUrl: userState.webhookUrl,
    monthlyThreshold: undefined,
  };
}

/**
 * Configure monthly sales threshold (admin only).
 * Updates the org_event_settings table.
 */
export async function configureEventThreshold(
  env: any,
  ctx: TenantContext,
  threshold: number
): Promise<{ ok: boolean; monthlyThreshold: number }> {
  if (ctx.role !== "admin") {
    throw new Error("Only organization admins can configure event thresholds.");
  }

  await forTenant(env as any, { orgId: ctx.orgId, userId: ctx.userId || "", role: "admin", tier: ctx.tier, requestId: "event-threshold" } as any, async (client) => {
    await client.query(
      `INSERT INTO org_event_settings (org_id, monthly_sales_threshold, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (org_id) DO UPDATE SET monthly_sales_threshold = $2, updated_at = NOW()`,
      [ctx.orgId, threshold]
    );
  });

  return { ok: true, monthlyThreshold: threshold };
}

/**
 * List all domain events for the authenticated org, used by the Events Table widget.
 * Tenant-scoped via RLS through the verified tenant context.
 */
export async function listDomainEvents(
  env: any,
  ctx: TenantContext,
  eventType?: string,
  limit: number = 20
): Promise<{
  events: Array<{
    eventId: string;
    type: string;
    timestamp: string;
    data: any;
    orgId: string;
    userId?: string;
  }>;
  orgId: string;
}> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  const params: unknown[] = [cleanOrgId];
  const conditions: string[] = ["org_id = $1"];
  let paramIndex = 1;

  if (eventType) {
    paramIndex++;
    conditions.push(`event_type = $${paramIndex}`);
    params.push(eventType);
  }

  paramIndex++;
  conditions.push(`created_at >= NOW() - INTERVAL '30 days'`);
  params.push(limit + 1);

  const sql = `
    SELECT id, org_id, user_id, event_type, payload, dedup_key, delivered_at, created_at
    FROM domain_events
    WHERE ${conditions.join(" AND ")}
    ORDER BY created_at DESC
    LIMIT $${paramIndex}
  `;

  const rows: any[] = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId || "", role: "member", tier: ctx.tier, requestId: "event-list-domain" } as any, async (client) => {
    const res = await client.query<Record<string, unknown>>(sql, params);
    return res.rows;
  });

  const events = rows.map((r: any) => {
    let payload = {};
    try {
      payload = r.payload || {};
    } catch {
      payload = {};
    }
    return {
      eventId: r.id,
      type: r.event_type,
      timestamp: r.created_at,
      data: payload,
      orgId: r.org_id,
      userId: r.user_id,
    };
  });

  // Truncate if we fetched one extra
  const hasMore = events.length > limit;
  const page = hasMore ? events.slice(0, limit) : events;

  return {
    events: page,
    orgId: cleanOrgId,
  };
}

/**
 * List recent events for the authenticated org (fallback tool for clients without Events extension).
 */
export async function listRecentEvents(
  env: any,
  ctx: TenantContext,
  eventType?: string,
  limit: number = 20
): Promise<{
  events: Array<{
    eventId: string;
    type: string;
    timestamp: string;
    data: any;
    orgId: string;
  }>;
  orgId: string;
}> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  const params: unknown[] = [cleanOrgId];
  const conditions: string[] = ["org_id = $1"];
  let paramIndex = 1;

  if (eventType) {
    paramIndex++;
    conditions.push(`event_type = $${paramIndex}`);
    params.push(eventType);
  }

  paramIndex++;
  conditions.push(`created_at >= NOW() - INTERVAL '7 days'`);
  params.push(limit + 1);

  const sql = `
    SELECT id, org_id, user_id, event_type, payload, dedup_key, delivered_at, created_at
    FROM domain_events
    WHERE ${conditions.join(" AND ")}
    ORDER BY created_at DESC
    LIMIT $${paramIndex}
  `;

  const rows: any[] = await forTenant(env as any, { orgId: cleanOrgId, userId: ctx.userId || "", role: "member", tier: ctx.tier, requestId: "event-list" } as any, async (client) => {
    const res = await client.query<Record<string, unknown>>(sql, params);
    return res.rows;
  });

  const events = rows.map((r: any) => {
    let payload = {};
    try {
      payload = r.payload || {};
    } catch {
      payload = {};
    }
    return {
      eventId: r.id,
      type: r.event_type,
      timestamp: r.created_at,
      data: payload,
      orgId: r.org_id,
    };
  });

  // Truncate if we fetched one extra
  const hasMore = events.length > limit;
  const page = hasMore ? events.slice(0, limit) : events;

  return {
    events: page,
    orgId: cleanOrgId,
  };
}
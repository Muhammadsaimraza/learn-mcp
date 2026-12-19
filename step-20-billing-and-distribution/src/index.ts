import * as _zodInit from "zod"; void _zodInit;
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./createServer.js";
import { authenticateMcpRequest, handleAuthAndOAuthRoutes } from "./auth.js";
import { verifyStripeSignature } from "./stripeBilling.js";
import type { TenantContext } from "./tenant.js";
import { GenerateSalesReportWorkflow } from "./workflows/salesReportWorkflow.js";
import { OrgBillingState } from "./userState.js";
import { UserState } from "./userState.js";
import { queueDomainEvents } from "./eventTools.js";

async function resolveTenantTier(env: any, orgId: string): Promise<"shared" | "enterprise"> {
  if (!orgId) return "shared";

  try {
    const cached = await env?.TENANT_KV?.get(`org:${orgId}:tier`);
    if (cached === "enterprise" || cached === "shared") {
      return cached;
    }
  } catch {
    // Ignore KV lookup errors and fall back to D1/default
  }

  try {
    const db = env?.learn_mcp_step_07_auth;
    if (db) {
      const row = (await db
        .prepare("SELECT tier FROM organization WHERE id = ? LIMIT 1")
        .bind(orgId)
        .first()) as { tier?: string } | null;
      if (row?.tier === "enterprise" || row?.tier === "shared") {
        return row.tier;
      }
    }
  } catch {
    // Column or table may not have a tier column; default to shared
  }

  const enterpriseOrgs = (env?.ENTERPRISE_ORG_IDS ?? "")
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  return enterpriseOrgs.includes(orgId) ? "enterprise" : "shared";
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(
        JSON.stringify({ ok: true, service: "learn-mcp-step-20" }),
        { headers: { "content-type": "application/json" } },
      );
    }

    if (url.pathname === "/mcp") {
      try {
        const authResult = await authenticateMcpRequest(request, env);
        if (!authResult.ok) {
          return authResult.response;
        }

        const role: TenantContext["role"] =
          authResult.auth.role === "admin" || authResult.auth.role === "member"
            ? authResult.auth.role
            : "member";

        const tier = await resolveTenantTier(env, authResult.auth.orgId);

        const ctx: TenantContext = {
          orgId: authResult.auth.orgId,
          userId: authResult.auth.userId,
          role,
          tier,
          requestId: crypto.randomUUID(),
        };

        const server = createServer({
          env,
          auth: ctx,
        });

        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });

        await server.connect(transport);
        return await transport.handleRequest(request);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Request failed";
        const status = message.startsWith("Unauthorized:") ? 401 : 500;
        return new Response(
          JSON.stringify({ error: message }),
          { status, headers: { "content-type": "application/json" } },
        );
      }
    }

    if (url.pathname === "/webhooks/stripe") {
      return handleStripeWebhook(request, env);
    }

    const authResponse = await handleAuthAndOAuthRoutes(request, env);
    if (authResponse) return authResponse;

    return new Response(
      JSON.stringify({ error: "Not found" }),
      { status: 404, headers: { "content-type": "application/json" } },
    );
  },

  async queue(batch: any, env: any, ctx: any) {
    // Import the queue consumer function for domain events
    await queueDomainEvents(batch, env, ctx);
  },
};

/**
 * Handle Stripe webhook POST.
 * Verifies signature, checks for duplicate events, and updates company plan state.
 */
async function handleStripeWebhook(request: Request, env: any): Promise<Response> {
  const signature = request.headers.get("Stripe-Signature");
  const payload = await request.arrayBuffer();

  const verifiedEvent = verifyStripeSignature(payload, signature);
  if (!verifiedEvent) {
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Check if this event has already been processed (idempotency)
  const db = env?.learn_mcp_step_07_auth;
  if (db) {
    const alreadyProcessed = await db.prepare(
      "SELECT event_id FROM stripe_processed_events WHERE event_id = $1"
    ).bind(verifiedEvent.id).first<{ event_id: string }>();

    if (alreadyProcessed) {
      // Already processed - return 200 OK immediately
      return new Response(JSON.stringify({ ok: true, alreadyProcessed: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Record that we're processing this event
    await db.prepare(
      `INSERT INTO stripe_processed_events (event_id, event_type, event_created, processed_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (event_id) DO NOTHING`,
    ).bind(verifiedEvent.id, verifiedEvent.type, verifiedEvent.created).run();
  }

  // Route based on event type
  let result: any;

  if (verifiedEvent.type === "checkout.session.completed") {
    // Find the session from Stripe
    const session = await stripe.checkout.sessions.retrieve(verifiedEvent.id);

    // Resolve org_id from metadata
    const orgId = session.metadata?.orgId;
    const targetPlan = session.metadata?.targetPlan;

    if (!orgId) {
      return new Response(JSON.stringify({ error: "Checkout session missing orgId metadata" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Update company_plans with the new plan
    if (db) {
      // Check if org already has a plan record
      const existingPlan = await db.prepare(
        "SELECT org_id, plan_tier, stripe_customer_id, stripe_subscription_id, status FROM company_plans WHERE org_id = $1"
      ).bind(orgId).first<{ org_id: string; plan_tier: string; stripe_customer_id: string; stripe_subscription_id: string; status: string }>();

      if (existingPlan) {
        // Update existing plan
        await db.prepare(
          `UPDATE company_plans
           SET plan_tier = $1,
               stripe_customer_id = $2,
               stripe_subscription_id = $3,
               status = 'active',
               last_event_created = $4,
               updated_at = NOW()
           WHERE org_id = $5`,
          [targetPlan, session.customer, session.subscription, Math.floor(Date.now() / 1000), orgId]
        ).run();
      } else {
        // Insert new plan record
        await db.prepare(
          `INSERT INTO company_plans (org_id, plan_tier, stripe_customer_id, stripe_subscription_id, status, last_event_created, updated_at)
           VALUES ($1, $2, $3, $4, 'active', $5, NOW())
           ON CONFLICT (org_id) DO UPDATE SET
             plan_tier = EXCLUDED.plan_tier,
             stripe_customer_id = EXCLUDED.stripe_customer_id,
             stripe_subscription_id = EXCLUDED.stripe_subscription_id,
             status = EXCLUDED.status,
             last_event_created = EXCLUDED.last_event_created,
             updated_at = NOW()`,
          [targetPlan, session.customer, session.subscription, Math.floor(Date.now() / 1000), orgId]
        ).run();
      }

      // Also update stripe_checkout_sessions
      await db.prepare(
        `INSERT INTO stripe_checkout_sessions (session_id, org_id, target_plan, created_by_user_id, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (session_id) DO NOTHING`,
      ).bind(session.id, orgId, targetPlan, session.metadata?.userId).run();
    }

    result = { ok: true, eventType: "checkout.session.completed", session };

  } else if (verifiedEvent.type === "customer.subscription.updated") {
    const subscription = await stripe.subscriptions.retrieve(verifiedEvent.id);

    // Find the company that owns this subscription by stripe_subscription_id
    if (db) {
      const plan = await db.prepare(
        "SELECT org_id, plan_tier, stripe_customer_id FROM company_plans WHERE stripe_subscription_id = $1"
      ).bind(subscription.id).first<{ org_id: string; plan_tier: string; stripe_customer_id: string }>();

      if (plan) {
        const newStatus = subscription.status === "active" ? "active" :
                         subscription.status === "past_due" ? "past_due" :
                         subscription.status === "canceled" ? "canceled" : "active";

        await db.prepare(
          `UPDATE company_plans
           SET status = $1,
               last_event_created = $2,
               updated_at = NOW()
           WHERE org_id = $3`,
          [newStatus, Math.floor(Date.now() / 1000), plan.org_id]
        ).run();
      }
    }

    result = { ok: true, eventType: "customer.subscription.updated", subscription };

  } else if (verifiedEvent.type === "customer.subscription.deleted") {
    const subscription = await stripe.subscriptions.retrieve(verifiedEvent.id);

    // Mark the company's plan as canceled
    if (db) {
      await db.prepare(
        `UPDATE company_plans
         SET status = 'canceled',
             last_event_created = $1,
             updated_at = NOW()
         WHERE stripe_subscription_id = $2`,
        [Math.floor(Date.now() / 1000), subscription.id]
      ).run();
    }

    result = { ok: true, eventType: "customer.subscription.deleted", subscription };

  } else {
    // Unknown event type - just acknowledge
    result = { ok: true, eventType: verifiedEvent.type };
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export { GenerateSalesReportWorkflow, UserState, OrgBillingState };

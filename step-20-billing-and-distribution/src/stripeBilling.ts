import Stripe from "stripe";

// ============================================================
// Stripe client
// ============================================================

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-09-30",
});

// ============================================================
// Stripe webhook signature verification
// ============================================================

export interface StripeWebhookEvent {
  id: string;
  type: string;
  created: number;
  data: any;
}

/**
 * Verify Stripe webhook signature using STRIPE_WEBHOOK_SECRET.
 * Returns the parsed event on success, throws on invalid signature.
 */
export function verifyStripeSignature(
  payload: string | Buffer,
  signature: string | null
): StripeWebhookEvent | null {
  if (!signature) return null;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return null;

  try {
    const event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
    return {
      id: event.id,
      type: event.type,
      created: event.created,
      data: event.data.object,
    } as StripeWebhookEvent;
  } catch (err) {
    console.error("Stripe signature verification failed:", (err as Error).message);
    return null;
  }
}
/**
 * Stripe Webhook Handler
 *
 * POST /api/webhooks/stripe
 *
 * Handles Stripe webhook events for subscription lifecycle management.
 * Processes: checkout completion, subscription updates/cancellations, payment failures.
 *
 * IMPORTANT: This endpoint must NOT use body parsing middleware.
 * The raw body is required for webhook signature verification.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import Stripe from "stripe";
import { withPgClient } from "@/lib/server/db";
import {
  constructWebhookEvent,
  isStripeConfigured,
  recordWebhookEvent,
  syncInvoiceToDb,
  syncSubscriptionToDb,
  wasEventProcessed,
  PLAN_TO_TIER,
} from "@/lib/stripe/client";

// Disable body parsing - we need raw body for signature verification
export const config = {
  api: {
    bodyParser: false,
  },
};

// Helper to get raw body
async function getRawBody(req: NextApiRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Check if Stripe is configured
  if (!isStripeConfigured()) {
    console.warn("[stripe-webhook] Stripe not configured, skipping");
    return res.status(200).json({ received: true, processed: false });
  }

  // Get signature header
  const signature = req.headers["stripe-signature"];
  if (!signature || typeof signature !== "string") {
    console.error("[stripe-webhook] Missing stripe-signature header");
    return res.status(400).json({ error: "Missing signature" });
  }

  // Get raw body for verification
  let rawBody: Buffer;
  try {
    rawBody = await getRawBody(req);
  } catch (error) {
    console.error("[stripe-webhook] Failed to read body:", error);
    return res.status(400).json({ error: "Failed to read body" });
  }

  // Verify and construct event
  let event: Stripe.Event;
  try {
    event = constructWebhookEvent(rawBody, signature);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[stripe-webhook] Signature verification failed:", message);
    return res.status(400).json({ error: `Webhook signature verification failed: ${message}` });
  }

  // Check idempotency - was this event already processed?
  const alreadyProcessed = await wasEventProcessed(event.id);
  if (alreadyProcessed) {
    console.log(`[stripe-webhook] Event ${event.id} already processed, skipping`);
    return res.status(200).json({ received: true, duplicate: true });
  }

  // Process the event
  console.log(`[stripe-webhook] Processing ${event.type} (${event.id})`);

  try {
    switch (event.type) {
      // ========================================================================
      // Checkout completed - new subscription created
      // ========================================================================
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        if (session.mode === "subscription" && session.subscription) {
          await handleCheckoutCompleted(session);
        }
        break;
      }

      // ========================================================================
      // Subscription lifecycle events
      // ========================================================================
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncSubscriptionToDb(subscription);
        console.log(
          `[stripe-webhook] Synced subscription ${subscription.id} (${subscription.status})`
        );
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await handleSubscriptionCanceled(subscription);
        break;
      }

      // ========================================================================
      // Invoice events
      // ========================================================================
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        await syncInvoiceToDb(invoice);
        console.log(`[stripe-webhook] Recorded paid invoice ${invoice.id}`);
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        await handlePaymentFailed(invoice);
        break;
      }

      case "invoice.finalized": {
        const invoice = event.data.object as Stripe.Invoice;
        await syncInvoiceToDb(invoice);
        break;
      }

      // ========================================================================
      // Unhandled events (log but don't fail)
      // ========================================================================
      default:
        console.log(`[stripe-webhook] Unhandled event type: ${event.type}`);
    }

    // Record successful processing
    await recordWebhookEvent(event);

    return res.status(200).json({ received: true, processed: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`[stripe-webhook] Error processing ${event.type}:`, error);

    // Record failed processing
    await recordWebhookEvent(event, message);

    // Return 200 to prevent Stripe retries for non-retryable errors
    // Only return 500 for transient errors that should be retried
    return res.status(200).json({ received: true, error: message });
  }
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle checkout.session.completed - new subscription created
 */
async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<void> {
  const orgId = session.metadata?.org_id;
  const planId = session.metadata?.plan_id;
  const upgradeEventId = session.metadata?.upgrade_event_id;

  if (!orgId || !planId) {
    console.warn("[stripe-webhook] Checkout missing metadata:", session.id);
    return;
  }

  const tier = PLAN_TO_TIER[planId] || "free";

  await withPgClient(async client => {
    // Update org subscription tier
    await client.query(
      `UPDATE orgs
       SET subscription_tier = $1,
           stripe_customer_id = COALESCE($2, stripe_customer_id),
           stripe_subscription_id = COALESCE($3, stripe_subscription_id)
       WHERE org_id = $4`,
      [tier, session.customer, session.subscription, orgId]
    );

    // Update upgrade event if tracked
    if (upgradeEventId) {
      await client.query(
        `UPDATE upgrade_events
         SET checkout_completed_at = NOW(), to_tier = $1
         WHERE id = $2`,
        [tier, upgradeEventId]
      );
    }
  });

  console.log(
    `[stripe-webhook] Checkout completed for org ${orgId}: ${planId} (${tier})`
  );
}

/**
 * Handle customer.subscription.deleted - subscription canceled
 */
async function handleSubscriptionCanceled(
  subscription: Stripe.Subscription
): Promise<void> {
  const orgId = subscription.metadata.org_id;

  if (!orgId) {
    // Try to find org by customer ID
    const foundOrgId = await withPgClient(async client => {
      const result = await client.query<{ org_id: string }>(
        "SELECT org_id FROM orgs WHERE stripe_customer_id = $1",
        [subscription.customer as string]
      );
      return result.rows[0]?.org_id;
    });

    if (!foundOrgId) {
      console.warn(
        "[stripe-webhook] No org found for canceled subscription:",
        subscription.id
      );
      return;
    }
  }

  const targetOrgId = orgId || (await findOrgByCustomer(subscription.customer as string));

  if (!targetOrgId) return;

  await withPgClient(async client => {
    // Downgrade to free tier
    await client.query(
      `UPDATE orgs
       SET subscription_tier = 'free',
           stripe_subscription_id = NULL
       WHERE org_id = $1`,
      [targetOrgId]
    );

    // Update subscription record
    await client.query(
      `UPDATE org_subscriptions
       SET status = 'canceled', updated_at = NOW()
       WHERE stripe_subscription_id = $1`,
      [subscription.id]
    );
  });

  console.log(`[stripe-webhook] Subscription canceled for org ${targetOrgId}`);
}

/**
 * Handle invoice.payment_failed - notify about failed payment
 */
async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const orgId = await findOrgByCustomer(invoice.customer as string);

  if (!orgId) {
    console.warn(
      "[stripe-webhook] No org found for failed payment:",
      invoice.customer
    );
    return;
  }

  await withPgClient(async client => {
    // Update subscription to past_due if this was a subscription invoice
    // In Stripe SDK v20+, subscription is in parent.subscription_details
    const subscriptionRef =
      invoice.parent?.subscription_details?.subscription;
    if (subscriptionRef) {
      const subscriptionId =
        typeof subscriptionRef === "string"
          ? subscriptionRef
          : subscriptionRef.id;
      await client.query(
        `UPDATE org_subscriptions
         SET status = 'past_due', updated_at = NOW()
         WHERE stripe_subscription_id = $1`,
        [subscriptionId]
      );
    }

    // Store failed invoice
    await syncInvoiceToDb(invoice);
  });

  console.log(
    `[stripe-webhook] Payment failed for org ${orgId} (invoice: ${invoice.id})`
  );

  // TODO: Send notification email about payment failure
  // This would integrate with the existing email system
}

// ============================================================================
// Helper Functions
// ============================================================================

async function findOrgByCustomer(customerId: string): Promise<string | null> {
  return await withPgClient(async client => {
    const result = await client.query<{ org_id: string }>(
      "SELECT org_id FROM orgs WHERE stripe_customer_id = $1",
      [customerId]
    );
    return result.rows[0]?.org_id || null;
  });
}

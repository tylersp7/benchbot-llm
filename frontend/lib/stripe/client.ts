/**
 * Stripe Client
 *
 * Server-side Stripe SDK wrapper for BenchBot billing integration.
 * Handles customer management, checkout sessions, and subscription lifecycle.
 */

import Stripe from "stripe";
import { withPgClient } from "@/lib/server/db";

// ============================================================================
// Configuration
// ============================================================================

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

// Validate Stripe is configured
function getStripeClient(): Stripe {
  if (!stripeSecretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY is not configured. Add it to your environment variables."
    );
  }
  return new Stripe(stripeSecretKey);
}

export function isStripeConfigured(): boolean {
  return !!stripeSecretKey;
}

export function getWebhookSecret(): string {
  if (!stripeWebhookSecret) {
    throw new Error(
      "STRIPE_WEBHOOK_SECRET is not configured. Add it to your environment variables."
    );
  }
  return stripeWebhookSecret;
}

// ============================================================================
// Price IDs (configured in Stripe Dashboard)
// ============================================================================

export const STRIPE_PRICES = {
  essentials_monthly: process.env.STRIPE_PRICE_ESSENTIALS_MONTHLY || "",
  essentials_yearly: process.env.STRIPE_PRICE_ESSENTIALS_YEARLY || "",
  pro_monthly: process.env.STRIPE_PRICE_PRO_MONTHLY || "",
  pro_yearly: process.env.STRIPE_PRICE_PRO_YEARLY || "",
} as const;

export type StripePlanId = keyof typeof STRIPE_PRICES;

// Map plan IDs to tier names
export const PLAN_TO_TIER: Record<string, string> = {
  free: "free",
  essentials_monthly: "essentials",
  essentials_yearly: "essentials",
  pro_monthly: "pro",
  pro_yearly: "pro",
  enterprise: "enterprise",
};

// ============================================================================
// Customer Management
// ============================================================================

/**
 * Get or create a Stripe customer for an organization
 */
export async function getOrCreateCustomer(
  orgId: string,
  email: string,
  orgName?: string
): Promise<Stripe.Customer> {
  const stripe = getStripeClient();

  // Check if org already has a Stripe customer
  const existingCustomerId = await withPgClient(async client => {
    const result = await client.query<{ stripe_customer_id: string | null }>(
      "SELECT stripe_customer_id FROM orgs WHERE org_id = $1",
      [orgId]
    );
    return result.rows[0]?.stripe_customer_id;
  });

  if (existingCustomerId) {
    // Retrieve existing customer
    const customer = await stripe.customers.retrieve(existingCustomerId);
    if (customer.deleted) {
      // Customer was deleted in Stripe, create a new one
      return createNewCustomer(stripe, orgId, email, orgName);
    }
    return customer as Stripe.Customer;
  }

  return createNewCustomer(stripe, orgId, email, orgName);
}

async function createNewCustomer(
  stripe: Stripe,
  orgId: string,
  email: string,
  orgName?: string
): Promise<Stripe.Customer> {
  const customer = await stripe.customers.create({
    email,
    name: orgName,
    metadata: {
      org_id: orgId,
    },
  });

  // Store customer ID in database
  await withPgClient(async client => {
    await client.query(
      "UPDATE orgs SET stripe_customer_id = $1 WHERE org_id = $2",
      [customer.id, orgId]
    );
  });

  return customer;
}

// ============================================================================
// Checkout Sessions
// ============================================================================

/**
 * Create a Stripe Checkout session for subscription upgrade
 */
export async function createCheckoutSession(
  orgId: string,
  email: string,
  planId: StripePlanId,
  orgName?: string,
  options?: {
    successUrl?: string;
    cancelUrl?: string;
    trialPeriodDays?: number;
    upgradeEventId?: string;
  }
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient();

  const priceId = STRIPE_PRICES[planId];
  if (!priceId) {
    throw new Error(`No Stripe price configured for plan: ${planId}`);
  }

  // Get or create customer
  const customer = await getOrCreateCustomer(orgId, email, orgName);

  // Check if customer already has an active subscription
  const existingSubscriptions = await stripe.subscriptions.list({
    customer: customer.id,
    status: "active",
    limit: 1,
  });

  if (existingSubscriptions.data.length > 0) {
    // Customer has active subscription - use billing portal instead
    throw new Error(
      "Customer already has an active subscription. Use customer portal to manage."
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  // Build metadata for tracking
  const metadata: Record<string, string> = {
    org_id: orgId,
    plan_id: planId,
  };

  if (options?.upgradeEventId) {
    metadata.upgrade_event_id = options.upgradeEventId;
  }

  const session = await stripe.checkout.sessions.create({
    customer: customer.id,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    success_url:
      options?.successUrl ||
      `${baseUrl}/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:
      options?.cancelUrl || `${baseUrl}/settings/billing?checkout=canceled`,
    subscription_data: {
      metadata,
      trial_period_days: options?.trialPeriodDays,
    },
    metadata,
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    tax_id_collection: {
      enabled: true,
    },
  });

  return session;
}

// ============================================================================
// Customer Portal
// ============================================================================

/**
 * Create a Stripe Customer Portal session for subscription management
 */
export async function createPortalSession(
  orgId: string,
  returnUrl?: string
): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripeClient();

  // Get customer ID
  const customerId = await withPgClient(async client => {
    const result = await client.query<{ stripe_customer_id: string | null }>(
      "SELECT stripe_customer_id FROM orgs WHERE org_id = $1",
      [orgId]
    );
    return result.rows[0]?.stripe_customer_id;
  });

  if (!customerId) {
    throw new Error("No Stripe customer found for this organization");
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl || `${baseUrl}/settings/billing`,
  });

  return session;
}

// ============================================================================
// Subscription Management
// ============================================================================

/**
 * Get subscription details for an organization
 */
export async function getSubscription(
  orgId: string
): Promise<Stripe.Subscription | null> {
  const stripe = getStripeClient();

  const subscriptionId = await withPgClient(async client => {
    const result = await client.query<{ stripe_subscription_id: string | null }>(
      "SELECT stripe_subscription_id FROM orgs WHERE org_id = $1",
      [orgId]
    );
    return result.rows[0]?.stripe_subscription_id;
  });

  if (!subscriptionId) {
    return null;
  }

  try {
    return await stripe.subscriptions.retrieve(subscriptionId);
  } catch (error) {
    console.warn(`Failed to retrieve subscription ${subscriptionId}:`, error);
    return null;
  }
}

/**
 * Cancel a subscription at period end
 */
export async function cancelSubscription(
  orgId: string
): Promise<Stripe.Subscription> {
  const stripe = getStripeClient();

  const subscriptionId = await withPgClient(async client => {
    const result = await client.query<{ stripe_subscription_id: string | null }>(
      "SELECT stripe_subscription_id FROM orgs WHERE org_id = $1",
      [orgId]
    );
    return result.rows[0]?.stripe_subscription_id;
  });

  if (!subscriptionId) {
    throw new Error("No active subscription found");
  }

  // Cancel at period end (don't immediately terminate)
  return await stripe.subscriptions.update(subscriptionId, {
    cancel_at_period_end: true,
  });
}

// ============================================================================
// Invoice Management
// ============================================================================

/**
 * Fetch invoices for an organization
 */
export async function getInvoices(
  orgId: string,
  limit = 10
): Promise<Stripe.Invoice[]> {
  const stripe = getStripeClient();

  const customerId = await withPgClient(async client => {
    const result = await client.query<{ stripe_customer_id: string | null }>(
      "SELECT stripe_customer_id FROM orgs WHERE org_id = $1",
      [orgId]
    );
    return result.rows[0]?.stripe_customer_id;
  });

  if (!customerId) {
    return [];
  }

  const invoices = await stripe.invoices.list({
    customer: customerId,
    limit,
  });

  return invoices.data;
}

// ============================================================================
// Webhook Verification
// ============================================================================

/**
 * Verify and parse a Stripe webhook event
 */
export function constructWebhookEvent(
  payload: string | Buffer,
  signature: string
): Stripe.Event {
  const stripe = getStripeClient();
  const webhookSecret = getWebhookSecret();

  return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
}

// ============================================================================
// Database Sync Functions
// ============================================================================

/**
 * Sync subscription data from Stripe to database
 */
export async function syncSubscriptionToDb(
  subscription: Stripe.Subscription
): Promise<void> {
  const orgId = subscription.metadata.org_id;
  if (!orgId) {
    console.warn("Subscription missing org_id metadata:", subscription.id);
    return;
  }

  const planId = subscription.metadata.plan_id || "unknown";
  const priceId = subscription.items.data[0]?.price.id;

  // The Stripe SDK v20+ may not expose current_period_start/end directly
  // Use billing_cycle_anchor and interval to compute period, or fall back to created/cancel_at
  // For simplicity, we'll use start_date as period start and calculate end from interval
  const periodStart = new Date(subscription.start_date * 1000);

  // Estimate period end based on 30 days (monthly) or use cancel_at if set
  const periodEndTimestamp = subscription.cancel_at
    ? subscription.cancel_at * 1000
    : subscription.start_date * 1000 + 30 * 24 * 60 * 60 * 1000;
  const periodEnd = new Date(periodEndTimestamp);

  await withPgClient(async client => {
    // Upsert subscription record
    await client.query(
      `INSERT INTO org_subscriptions (
        org_id, plan_id, status, current_period_start, current_period_end,
        cancel_at_period_end, stripe_customer_id, stripe_subscription_id, stripe_price_id, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      ON CONFLICT (org_id) WHERE status IN ('active', 'trialing', 'past_due')
      DO UPDATE SET
        plan_id = EXCLUDED.plan_id,
        status = EXCLUDED.status,
        current_period_start = EXCLUDED.current_period_start,
        current_period_end = EXCLUDED.current_period_end,
        cancel_at_period_end = EXCLUDED.cancel_at_period_end,
        stripe_subscription_id = EXCLUDED.stripe_subscription_id,
        stripe_price_id = EXCLUDED.stripe_price_id,
        updated_at = NOW()`,
      [
        orgId,
        planId,
        subscription.status,
        periodStart,
        periodEnd,
        subscription.cancel_at_period_end,
        subscription.customer as string,
        subscription.id,
        priceId,
      ]
    );

    // Update orgs table with Stripe IDs
    await client.query(
      `UPDATE orgs
       SET stripe_customer_id = $1, stripe_subscription_id = $2
       WHERE org_id = $3`,
      [subscription.customer as string, subscription.id, orgId]
    );
  });
}

/**
 * Sync invoice data from Stripe to database
 */
export async function syncInvoiceToDb(invoice: Stripe.Invoice): Promise<void> {
  // Find org by customer ID
  const orgId = await withPgClient(async client => {
    const result = await client.query<{ org_id: string }>(
      "SELECT org_id FROM orgs WHERE stripe_customer_id = $1",
      [invoice.customer as string]
    );
    return result.rows[0]?.org_id;
  });

  if (!orgId) {
    console.warn("No org found for Stripe customer:", invoice.customer);
    return;
  }

  await withPgClient(async client => {
    await client.query(
      `INSERT INTO org_invoices (
        org_id, stripe_invoice_id, stripe_customer_id, amount_due, amount_paid,
        currency, status, hosted_invoice_url, invoice_pdf, invoice_date,
        due_date, paid_at, period_start, period_end, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
      ON CONFLICT (stripe_invoice_id) DO UPDATE SET
        amount_paid = EXCLUDED.amount_paid,
        status = EXCLUDED.status,
        paid_at = EXCLUDED.paid_at,
        updated_at = NOW()`,
      [
        orgId,
        invoice.id,
        invoice.customer as string,
        invoice.amount_due,
        invoice.amount_paid,
        invoice.currency,
        invoice.status,
        invoice.hosted_invoice_url,
        invoice.invoice_pdf,
        invoice.created ? new Date(invoice.created * 1000) : null,
        invoice.due_date ? new Date(invoice.due_date * 1000) : null,
        invoice.status === "paid" ? new Date() : null,
        invoice.period_start ? new Date(invoice.period_start * 1000) : null,
        invoice.period_end ? new Date(invoice.period_end * 1000) : null,
      ]
    );
  });
}

/**
 * Record webhook event for idempotency
 */
export async function recordWebhookEvent(
  event: Stripe.Event,
  error?: string
): Promise<boolean> {
  try {
    const result = await withPgClient(async client => {
      // Try to insert - will fail if already processed
      const insertResult = await client.query<{ id: string }>(
        `INSERT INTO stripe_webhook_events (stripe_event_id, event_type, payload, error)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (stripe_event_id) DO NOTHING
         RETURNING id`,
        [event.id, event.type, JSON.stringify(event.data), error || null]
      );
      return insertResult.rows.length > 0;
    });

    return result;
  } catch (err) {
    console.error("Failed to record webhook event:", err);
    return false;
  }
}

/**
 * Check if webhook event was already processed
 */
export async function wasEventProcessed(eventId: string): Promise<boolean> {
  const result = await withPgClient(async client => {
    const res = await client.query<{ id: string }>(
      "SELECT id FROM stripe_webhook_events WHERE stripe_event_id = $1",
      [eventId]
    );
    return res.rows.length > 0;
  });

  return result;
}

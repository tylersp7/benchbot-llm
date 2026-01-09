/**
 * Billing API
 *
 * GET: Fetch billing information (plan, usage, invoices)
 * POST: Create checkout session for plan change
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireRole } from "@/lib/server/auth";
import { handleOrgContextError } from "@/lib/server/tenancy";
import { withPgClient } from "@/lib/server/db";
import {
  createCheckoutSession,
  createPortalSession,
  getInvoices,
  isStripeConfigured,
  type StripePlanId,
} from "@/lib/stripe/client";

interface PlanDetails {
  id: string;
  name: string;
  tier: "free" | "essentials" | "pro" | "enterprise";
  price: number;
  interval: "month" | "year";
  features: string[];
}

const PLANS: PlanDetails[] = [
  {
    id: "free",
    name: "Free",
    tier: "free",
    price: 0,
    interval: "month",
    features: [
      "1 data source connection",
      "Basic dashboard",
      "7-day data retention",
      "Community support",
    ],
  },
  {
    id: "essentials_monthly",
    name: "Essentials",
    tier: "essentials",
    price: 99,
    interval: "month",
    features: [
      "5 data source connections",
      "AI-powered insights",
      "30-day forecasting",
      "Email support",
      "Basic reports",
    ],
  },
  {
    id: "essentials_yearly",
    name: "Essentials (Annual)",
    tier: "essentials",
    price: 79,
    interval: "year",
    features: [
      "5 data source connections",
      "AI-powered insights",
      "30-day forecasting",
      "Email support",
      "Basic reports",
      "2 months free",
    ],
  },
  {
    id: "pro_monthly",
    name: "Pro",
    tier: "pro",
    price: 299,
    interval: "month",
    features: [
      "Unlimited data sources",
      "Advanced AI analyst",
      "90-day forecasting",
      "Custom reports & white-labeling",
      "Priority support",
      "Team collaboration",
      "API access",
    ],
  },
  {
    id: "pro_yearly",
    name: "Pro (Annual)",
    tier: "pro",
    price: 249,
    interval: "year",
    features: [
      "Unlimited data sources",
      "Advanced AI analyst",
      "90-day forecasting",
      "Custom reports & white-labeling",
      "Priority support",
      "Team collaboration",
      "API access",
      "2 months free",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tier: "enterprise",
    price: 0, // Custom pricing
    interval: "month",
    features: [
      "Everything in Pro",
      "Dedicated account manager",
      "Custom integrations",
      "SLA guarantees",
      "On-premise deployment option",
      "SSO/SAML",
      "Audit logs",
    ],
  },
];

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Require admin/owner role for billing access
  let orgId: string;
  try {
    const ctx = await requireRole(req, ["ADMIN", "OWNER"]);
    orgId = ctx.orgId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  if (req.method === "GET") {
    try {
      const billing = await withPgClient(async client => {
        // Get current subscription
        const subResult = await client.query<{
          plan_id: string;
          status: string;
          current_period_start: Date;
          current_period_end: Date;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
        }>(
          `SELECT plan_id, status, current_period_start, current_period_end,
                  stripe_customer_id, stripe_subscription_id
           FROM org_subscriptions
           WHERE org_id = $1
           ORDER BY created_at DESC
           LIMIT 1`,
          [orgId]
        );

        const subscription = subResult.rows[0] || {
          plan_id: "free",
          status: "active",
          current_period_start: new Date(),
          current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          stripe_customer_id: null,
          stripe_subscription_id: null,
        };

        // Get usage metrics
        const usageResult = await client.query<{
          data_sources: string;
          team_members: string;
          reports_generated: string;
          api_calls: string;
        }>(
          `SELECT
            (SELECT COUNT(DISTINCT provider_id) FROM org_provider_connections WHERE org_id = $1 AND status = 'connected') as data_sources,
            (SELECT COUNT(*) FROM org_members WHERE org_id = $1) as team_members,
            (SELECT COUNT(*) FROM report_history WHERE org_id = $1 AND created_at >= CURRENT_DATE - INTERVAL '30 days') as reports_generated,
            (SELECT COUNT(*) FROM api_usage_logs WHERE org_id = $1 AND created_at >= CURRENT_DATE - INTERVAL '30 days') as api_calls`,
          [orgId]
        );

        const usage = usageResult.rows[0] || {
          data_sources: "0",
          team_members: "1",
          reports_generated: "0",
          api_calls: "0",
        };

        // Get recent invoices from Stripe (or empty if not configured)
        let invoices: {
          id: string;
          amount: number;
          status: string;
          date: string;
          pdfUrl?: string;
        }[] = [];

        if (subscription.stripe_customer_id && isStripeConfigured()) {
          try {
            const stripeInvoices = await getInvoices(orgId, 10);
            invoices = stripeInvoices.map(inv => ({
              id: inv.id,
              amount: inv.amount_due / 100, // Convert cents to dollars
              status: inv.status || "unknown",
              date: inv.created
                ? new Date(inv.created * 1000).toISOString()
                : new Date().toISOString(),
              pdfUrl: inv.invoice_pdf || undefined,
            }));
          } catch (error) {
            console.warn("[billing] Failed to fetch invoices:", error);
          }
        }

        return {
          subscription: {
            planId: subscription.plan_id,
            status: subscription.status,
            currentPeriodStart: subscription.current_period_start,
            currentPeriodEnd: subscription.current_period_end,
            hasStripe: !!subscription.stripe_customer_id,
          },
          usage: {
            dataSources: parseInt(usage.data_sources, 10),
            teamMembers: parseInt(usage.team_members, 10),
            reportsGenerated: parseInt(usage.reports_generated, 10),
            apiCalls: parseInt(usage.api_calls, 10),
          },
          invoices,
        };
      });

      const currentPlan =
        PLANS.find(p => p.id === billing.subscription.planId) || PLANS[0];

      return res.status(200).json({
        success: true,
        data: {
          ...billing,
          currentPlan,
          availablePlans: PLANS,
        },
      });
    } catch (error) {
      console.error("Failed to fetch billing info:", error);
      return res
        .status(500)
        .json({ error: "Failed to fetch billing information" });
    }
  }

  if (req.method === "POST") {
    const { action, planId, email, orgName, upgradeEventId } = req.body;

    // Check Stripe configuration
    if (!isStripeConfigured()) {
      return res.status(503).json({
        error: "Billing not configured",
        message:
          "Stripe is not configured. Please contact support to enable billing.",
      });
    }

    if (action === "create_checkout") {
      if (!planId || !email) {
        return res
          .status(400)
          .json({ error: "Missing required fields: planId, email" });
      }

      try {
        const session = await createCheckoutSession(
          orgId,
          email,
          planId as StripePlanId,
          orgName,
          { upgradeEventId }
        );

        return res.status(200).json({
          success: true,
          checkoutUrl: session.url,
          sessionId: session.id,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[billing] Failed to create checkout:", error);

        // Handle specific error cases
        if (message.includes("already has an active subscription")) {
          return res.status(400).json({
            error: "Active subscription exists",
            message:
              "You already have an active subscription. Use the billing portal to manage it.",
            usePortal: true,
          });
        }

        if (message.includes("No Stripe price configured")) {
          return res.status(400).json({
            error: "Invalid plan",
            message: "The selected plan is not available.",
          });
        }

        return res
          .status(500)
          .json({ error: "Failed to create checkout session" });
      }
    }

    if (action === "create_portal") {
      try {
        const session = await createPortalSession(orgId);
        return res.status(200).json({
          success: true,
          portalUrl: session.url,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error";
        console.error("[billing] Failed to create portal:", error);

        if (message.includes("No Stripe customer found")) {
          return res.status(400).json({
            error: "No billing account",
            message:
              "No billing account found. Please upgrade to create a billing account.",
          });
        }

        return res
          .status(500)
          .json({ error: "Failed to create billing portal" });
      }
    }

    return res.status(400).json({ error: "Invalid action" });
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}


"use client";

import React, { useState, useEffect } from "react";
import { useOrganization } from "@clerk/nextjs";

interface PlanDetails {
  id: string;
  name: string;
  tier: "free" | "essentials" | "pro" | "enterprise";
  price: number;
  interval: "month" | "year";
  features: string[];
}

interface Subscription {
  planId: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  hasStripe: boolean;
}

interface Usage {
  dataSources: number;
  teamMembers: number;
  reportsGenerated: number;
  apiCalls: number;
}

interface Invoice {
  id: string;
  amount: number;
  status: string;
  date: string;
  pdfUrl?: string;
}

interface BillingData {
  subscription: Subscription;
  usage: Usage;
  invoices: Invoice[];
  currentPlan: PlanDetails;
  availablePlans: PlanDetails[];
}

const PlanCard = ({
  plan,
  isCurrentPlan,
  onSelect,
  isPopular,
}: {
  plan: PlanDetails;
  isCurrentPlan: boolean;
  onSelect: () => void;
  isPopular?: boolean;
}) => {
  const priceDisplay =
    plan.tier === "enterprise"
      ? "Custom"
      : plan.price === 0
        ? "Free"
        : `$${plan.price}`;

  return (
    <div
      className={`relative rounded-lg border p-6 ${
        isCurrentPlan
          ? "border-blue-500 bg-blue-50"
          : isPopular
            ? "border-purple-500"
            : "border-gray-200"
      }`}
    >
      {isPopular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="rounded-full bg-purple-500 px-3 py-1 text-xs text-white">
            Most Popular
          </span>
        </div>
      )}
      {isCurrentPlan && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="rounded-full bg-blue-500 px-3 py-1 text-xs text-white">
            Current Plan
          </span>
        </div>
      )}

      <div className="mb-4 text-center">
        <h3 className="text-lg font-semibold text-gray-900">{plan.name}</h3>
        <div className="mt-2">
          <span className="text-3xl font-bold text-gray-900">
            {priceDisplay}
          </span>
          {plan.price > 0 && (
            <span className="text-gray-500">/{plan.interval}</span>
          )}
        </div>
      </div>

      <ul className="mb-6 space-y-2">
        {plan.features.map((feature, idx) => (
          <li key={idx} className="flex items-start gap-2 text-sm">
            <span className="mt-0.5 text-green-500">*</span>
            <span className="text-gray-600">{feature}</span>
          </li>
        ))}
      </ul>

      <button
        onClick={onSelect}
        disabled={isCurrentPlan}
        className={`w-full rounded-lg py-2 font-medium ${
          isCurrentPlan
            ? "cursor-not-allowed bg-gray-100 text-gray-500"
            : plan.tier === "enterprise"
              ? "bg-gray-900 text-white hover:bg-gray-800"
              : "bg-blue-600 text-white hover:bg-blue-700"
        }`}
      >
        {isCurrentPlan
          ? "Current Plan"
          : plan.tier === "enterprise"
            ? "Contact Sales"
            : "Upgrade"}
      </button>
    </div>
  );
};

const UsageCard = ({
  label,
  value,
  limit,
  unit,
}: {
  label: string;
  value: number;
  limit?: number;
  unit?: string;
}) => {
  const percentage = limit ? Math.min(100, (value / limit) * 100) : null;
  const isNearLimit = percentage && percentage > 80;

  return (
    <div className="rounded-lg border bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-gray-900">
          {value.toLocaleString()}
        </span>
        {limit && (
          <span className="text-sm text-gray-500">
            / {limit.toLocaleString()}
          </span>
        )}
        {unit && <span className="text-sm text-gray-500">{unit}</span>}
      </div>
      {percentage !== null && (
        <div className="mt-2">
          <div className="h-2 overflow-hidden rounded-full bg-gray-200">
            <div
              className={`h-full rounded-full ${
                isNearLimit ? "bg-amber-500" : "bg-blue-500"
              }`}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const BillingDashboard = () => {
  const { organization } = useOrganization();
  const [billingData, setBillingData] = useState<BillingData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPlans, setShowPlans] = useState(false);

  useEffect(() => {
    if (organization?.id) {
      fetchBillingData();
    }
  }, [organization?.id]);

  const fetchBillingData = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/billing");
      if (!response.ok) throw new Error("Failed to load billing data");
      const data = await response.json();
      setBillingData(data.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlanSelect = async (planId: string) => {
    if (planId === "enterprise") {
      window.location.href =
        "mailto:sales@funnellift.ai?subject=Enterprise%20Plan%20Inquiry";
      return;
    }

    try {
      const response = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_checkout", planId }),
      });

      if (!response.ok) throw new Error("Failed to start checkout");

      const data = await response.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    }
  };

  const handleManageBilling = async () => {
    try {
      const response = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_portal" }),
      });

      if (!response.ok) throw new Error("Failed to open billing portal");

      const data = await response.json();
      if (data.portalUrl) {
        window.location.href = data.portalUrl;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    }
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-1/4 rounded bg-gray-200"></div>
          <div className="h-40 rounded bg-gray-200"></div>
          <div className="grid grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 rounded bg-gray-200"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!billingData) {
    return (
      <div className="p-6 text-center text-gray-500">
        Unable to load billing information.
      </div>
    );
  }

  const { subscription, usage, currentPlan, availablePlans, invoices } =
    billingData;

  // Calculate usage limits based on plan
  const limits: Record<string, { dataSources: number; teamMembers: number }> = {
    free: { dataSources: 1, teamMembers: 1 },
    essentials: { dataSources: 5, teamMembers: 5 },
    pro: { dataSources: Infinity, teamMembers: Infinity },
    enterprise: { dataSources: Infinity, teamMembers: Infinity },
  };

  const currentLimits = limits[currentPlan.tier] || limits.free;

  return (
    <div className="space-y-6">
      {/* Current Plan */}
      <div className="rounded-lg border bg-white">
        <div className="border-b p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Current Plan: {currentPlan.name}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {subscription.status === "active" ? (
                  <>
                    Your plan renews on{" "}
                    {new Date(
                      subscription.currentPeriodEnd
                    ).toLocaleDateString()}
                  </>
                ) : (
                  <span className="text-amber-600">
                    Status: {subscription.status}
                  </span>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              {subscription.hasStripe && (
                <button
                  onClick={handleManageBilling}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
                >
                  Manage Billing
                </button>
              )}
              <button
                onClick={() => setShowPlans(!showPlans)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
              >
                {showPlans ? "Hide Plans" : "Change Plan"}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
            <button
              onClick={() => setError(null)}
              className="ml-2 text-red-500 hover:text-red-700"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Plan Details */}
        <div className="p-6">
          <div className="flex items-center gap-8">
            <div>
              <p className="text-sm text-gray-500">Monthly Price</p>
              <p className="text-2xl font-bold text-gray-900">
                {currentPlan.price === 0 ? "Free" : `$${currentPlan.price}`}
                {currentPlan.price > 0 && (
                  <span className="text-sm font-normal text-gray-500">
                    /{currentPlan.interval}
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Billing Period</p>
              <p className="text-lg font-medium capitalize text-gray-900">
                {currentPlan.interval}ly
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Status</p>
              <span
                className={`rounded px-2 py-1 text-sm font-medium ${
                  subscription.status === "active"
                    ? "bg-green-100 text-green-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {subscription.status}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Usage */}
      <div>
        <h3 className="mb-4 text-lg font-semibold text-gray-900">
          Current Usage
        </h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <UsageCard
            label="Data Sources"
            value={usage.dataSources}
            limit={
              currentLimits.dataSources === Infinity
                ? undefined
                : currentLimits.dataSources
            }
          />
          <UsageCard
            label="Team Members"
            value={usage.teamMembers}
            limit={
              currentLimits.teamMembers === Infinity
                ? undefined
                : currentLimits.teamMembers
            }
          />
          <UsageCard label="Reports (30d)" value={usage.reportsGenerated} />
          <UsageCard label="API Calls (30d)" value={usage.apiCalls} />
        </div>
      </div>

      {/* Available Plans */}
      {showPlans && (
        <div>
          <h3 className="mb-4 text-lg font-semibold text-gray-900">
            Available Plans
          </h3>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {availablePlans
              .filter(p => p.interval === "month" || p.id === "enterprise")
              .map(plan => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  isCurrentPlan={plan.id === currentPlan.id}
                  isPopular={plan.tier === "pro"}
                  onSelect={() => handlePlanSelect(plan.id)}
                />
              ))}
          </div>
          <p className="mt-4 text-center text-sm text-gray-500">
            Annual plans available with 2 months free. Contact us for custom
            enterprise pricing.
          </p>
        </div>
      )}

      {/* Invoices */}
      {invoices.length > 0 && (
        <div className="rounded-lg border bg-white">
          <div className="border-b p-6">
            <h3 className="text-lg font-semibold text-gray-900">
              Invoice History
            </h3>
          </div>
          <div className="divide-y">
            {invoices.map(invoice => (
              <div
                key={invoice.id}
                className="flex items-center justify-between px-6 py-4"
              >
                <div>
                  <p className="font-medium text-gray-900">
                    ${(invoice.amount / 100).toFixed(2)}
                  </p>
                  <p className="text-sm text-gray-500">
                    {new Date(invoice.date).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`rounded px-2 py-1 text-xs font-medium ${
                      invoice.status === "paid"
                        ? "bg-green-100 text-green-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {invoice.status}
                  </span>
                  {invoice.pdfUrl && (
                    <a
                      href={invoice.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:text-blue-800"
                    >
                      Download
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {invoices.length === 0 && subscription.hasStripe && (
        <div className="rounded-lg bg-gray-50 p-6 text-center">
          <p className="text-gray-500">No invoices yet.</p>
        </div>
      )}

      {/* Help */}
      <div className="rounded-lg bg-gray-50 p-6">
        <h3 className="mb-2 font-medium text-gray-900">Need Help?</h3>
        <p className="mb-4 text-sm text-gray-600">
          Have questions about billing or need to make changes to your
          subscription?
        </p>
        <div className="flex gap-4">
          <a
            href="mailto:billing@funnellift.ai"
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Contact Billing Support
          </a>
          <a
            href="/docs/billing"
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Billing FAQ
          </a>
        </div>
      </div>
    </div>
  );
};

export default BillingDashboard;

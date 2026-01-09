import React, { useState, useEffect, useCallback } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { UserButton } from "@clerk/nextjs";
import {
  PROVIDER_CATEGORIES,
  PROVIDERS,
  type ProviderDescriptor,
} from "@/lib/providers-registry";

/**
 * Provider-specific "What you get" descriptions
 */
const PROVIDER_BENEFITS: Record<string, string[]> = {
  google_ads: ["Spend & budget tracking", "Conversions & CPA", "ROAS metrics", "Campaign performance"],
  ga4: ["Landing page performance", "Traffic sources", "Conversion paths", "User behavior"],
  gsc: ["Search rankings", "Click-through rates", "Keyword visibility", "Indexing status"],
  meta_ads: ["Ad spend & reach", "Conversions", "Audience insights", "Creative performance"],
  linkedin_ads: ["B2B lead costs", "Engagement metrics", "Company targeting", "Professional reach"],
  shopify: ["Sales & revenue", "Product performance", "Customer data", "Order trends"],
  hubspot: ["Lead pipeline", "Deal stages", "Contact engagement", "Marketing attribution"],
  mailchimp: ["Email opens & clicks", "List growth", "Campaign ROI", "Subscriber engagement"],
};

type ConnectionStatus = "connected" | "pending" | "error" | "disconnected" | null;

interface SourceStatus {
  sourceType: string;
  status: ConnectionStatus;
  lastSyncAt?: string | null;
  lastErrorMessage?: string | null;
  retryHint?: string | null;
}

/**
 * Connection error codes and user-friendly messages
 */
const ERROR_MESSAGES: Record<string, { title: string; action: string }> = {
  oauth_popup_blocked: {
    title: "Popup blocked",
    action: "Allow popups for this site and try again",
  },
  missing_permissions: {
    title: "Missing permissions",
    action: "Re-authorize with required permissions",
  },
  no_accounts_found: {
    title: "No accounts found",
    action: "Ensure you have access to at least one account",
  },
  invalid_refresh_token: {
    title: "Session expired",
    action: "Reconnect to refresh your authorization",
  },
  api_quota: {
    title: "API rate limit",
    action: "Wait a few minutes and try again",
  },
};

interface ConnectorCardProps {
  provider: ProviderDescriptor;
  status: SourceStatus | null;
  recommended?: boolean;
  onConnect: (code: string) => void;
  onDisconnect: (code: string) => void;
  isDisconnecting: boolean;
}

const ConnectorCard = ({
  provider,
  status,
  recommended,
  onConnect,
  onDisconnect,
  isDisconnecting,
}: ConnectorCardProps) => {
  const isConnected = status?.status === "connected";
  const isPending = status?.status === "pending";
  const hasError = status?.status === "error";
  const benefits = PROVIDER_BENEFITS[provider.code] ?? [];

  // Parse error for better display
  const errorInfo = status?.lastErrorMessage
    ? ERROR_MESSAGES[status.lastErrorMessage] ?? {
        title: "Connection issue",
        action: status.retryHint ?? "Try reconnecting",
      }
    : null;

  // Format last sync time
  const formatSyncTime = (dateStr: string | null | undefined) => {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 1) return "Synced just now";
    if (diffHours < 24) return `Synced ${diffHours}h ago`;
    if (diffDays < 7) return `Synced ${diffDays}d ago`;
    return `Synced ${date.toLocaleDateString()}`;
  };

  const borderColor = isConnected
    ? "border-green-200"
    : hasError
      ? "border-red-200"
      : isPending
        ? "border-yellow-200"
        : "border-gray-200";

  const bgColor = isConnected
    ? "bg-green-50/50"
    : hasError
      ? "bg-red-50/50"
      : isPending
        ? "bg-yellow-50/50"
        : "bg-white";

  return (
    <div
      className={`flex flex-col rounded-xl border-2 ${borderColor} ${bgColor} p-5 shadow-sm transition-all hover:shadow-md`}
      data-testid={`connector-${provider.code}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100">
            <span className="text-lg font-bold text-gray-500">
              {provider.name.charAt(0)}
            </span>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">{provider.name}</h3>
            {/* Status badge */}
            {isConnected && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                Connected
              </span>
            )}
            {isPending && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-yellow-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-yellow-500" />
                Pending setup
              </span>
            )}
            {hasError && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Needs attention
              </span>
            )}
          </div>
        </div>
        {recommended && !isConnected && (
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            Recommended
          </span>
        )}
      </div>

      {/* What you get */}
      {benefits.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium text-gray-500">What you get:</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {benefits.map(benefit => (
              <li
                key={benefit}
                className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
              >
                {benefit}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Error message */}
      {hasError && errorInfo && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm font-medium text-red-800">{errorInfo.title}</p>
          <p className="mt-0.5 text-xs text-red-600">{errorInfo.action}</p>
        </div>
      )}

      {/* Last sync time */}
      {isConnected && status?.lastSyncAt && (
        <p className="mt-3 text-xs text-gray-500">
          {formatSyncTime(status.lastSyncAt)}
        </p>
      )}

      {/* Actions - larger tap targets on mobile */}
      <div className="mt-4 flex items-center gap-2">
        {provider.comingSoon ? (
          <span className="flex-1 rounded-lg border border-gray-200 bg-gray-50 py-3 text-center text-sm font-medium text-gray-400">
            Coming soon
          </span>
        ) : isConnected || isPending ? (
          <>
            <button
              onClick={() => onConnect(provider.code)}
              className="min-h-[44px] flex-1 rounded-lg border border-gray-200 bg-white py-2.5 text-center text-sm font-medium text-gray-700 transition hover:bg-gray-50 active:bg-gray-100"
            >
              {hasError ? "Reconnect" : "Refresh"}
            </button>
            <button
              onClick={() => onDisconnect(provider.code)}
              disabled={isDisconnecting}
              className="min-h-[44px] rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 active:bg-red-100 disabled:opacity-50"
            >
              {isDisconnecting ? "..." : "Disconnect"}
            </button>
          </>
        ) : (
          <button
            onClick={() => onConnect(provider.code)}
            className="min-h-[44px] flex-1 rounded-lg bg-blue-600 py-3 text-center text-sm font-semibold text-white transition hover:bg-blue-700 active:bg-blue-800"
          >
            Connect {provider.name}
          </button>
        )}
      </div>

      {/* Troubleshoot link for errors */}
      {hasError && (
        <a
          href="/help/troubleshoot-connections"
          className="mt-2 text-center text-xs text-blue-600 hover:underline"
        >
          Need help troubleshooting?
        </a>
      )}
    </div>
  );
};

// OAuth connect URL mapping
const getConnectUrl = (source: string, shopDomain?: string): string | null => {
  switch (source) {
    case "google_ads":
      return "/api/connect/google/authorize?source=google_ads";
    case "ga4":
      return "/api/connect/google/authorize?source=ga4";
    case "gsc":
      return "/api/connect/google/authorize?source=gsc";
    case "meta_ads":
      return "/api/connect/meta/authorize";
    case "linkedin_ads":
      return "/api/connect/linkedin/authorize";
    case "shopify":
      return shopDomain
        ? `/api/connect/shopify/authorize?shop=${encodeURIComponent(shopDomain)}`
        : null;
    case "hubspot":
      return "/api/connect/hubspot/authorize";
    case "mailchimp":
      return "/api/connect/mailchimp/authorize";
    default:
      return null;
  }
};

export default function ConnectorsPage() {
  const router = useRouter();
  const industry = (router.query.industry as string | undefined)?.toLowerCase();
  const goals = (
    (router.query.goals as string | undefined)?.split(",") ?? []
  ).map(g => g.toLowerCase());

  const [sourceStatuses, setSourceStatuses] = useState<SourceStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [shopifyModal, setShopifyModal] = useState<{ open: boolean; shopDomain: string }>({
    open: false,
    shopDomain: "",
  });

  // Fetch connection statuses on mount
  useEffect(() => {
    const fetchStatuses = async () => {
      try {
        const res = await fetch("/api/data-sources/status");
        if (res.ok) {
          const data = await res.json();
          // Map summaries to SourceStatus format
          const statuses: SourceStatus[] = (data.summaries ?? []).map(
            (s: { source: string; status: string; lastSyncAt?: string; lastErrorMessage?: string; retryHint?: string }) => ({
              sourceType: s.source,
              status: s.status as ConnectionStatus,
              lastSyncAt: s.lastSyncAt,
              lastErrorMessage: s.lastErrorMessage,
              retryHint: s.retryHint,
            })
          );
          setSourceStatuses(statuses);
        }
      } catch (err) {
        console.error("Failed to fetch data source status:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchStatuses();
  }, []);

  const getStatusForProvider = (code: string): SourceStatus | null => {
    return sourceStatuses.find(s => s.sourceType === code) ?? null;
  };

  const handleConnect = useCallback((code: string) => {
    if (code === "shopify") {
      setShopifyModal({ open: true, shopDomain: "" });
      return;
    }
    const url = getConnectUrl(code);
    if (url) {
      window.location.href = url;
    }
  }, []);

  const handleShopifyConnect = useCallback(() => {
    const domain = shopifyModal.shopDomain.trim();
    if (!domain) return;
    const normalized = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const url = getConnectUrl("shopify", normalized);
    if (url) {
      window.location.href = url;
    }
  }, [shopifyModal.shopDomain]);

  const handleDisconnect = useCallback(async (code: string) => {
    if (!confirm(`Disconnect ${code}? You can reconnect later.`)) return;

    setDisconnecting(code);
    try {
      const res = await fetch("/api/data-sources/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: code }),
      });
      if (res.ok) {
        setSourceStatuses(prev =>
          prev.map(s =>
            s.sourceType === code ? { ...s, status: "disconnected" } : s
          )
        );
      }
    } catch (err) {
      console.error("Failed to disconnect:", err);
    } finally {
      setDisconnecting(null);
    }
  }, []);

  const recommendedProviders = React.useMemo(() => {
    const recs = new Set<string>();
    // Always recommend core integrations
    ["google_ads", "ga4", "gsc"].forEach(code => recs.add(code));

    if (industry === "ecommerce") {
      ["shopify", "meta_ads"].forEach(code => recs.add(code));
    }
    if (industry === "home_services" || industry === "professional_services") {
      ["meta_ads", "hubspot"].forEach(code => recs.add(code));
    }
    if (goals.includes("leads")) {
      ["hubspot", "linkedin_ads"].forEach(code => recs.add(code));
    }
    if (goals.includes("revenue") || goals.includes("roas")) {
      ["shopify", "meta_ads"].forEach(code => recs.add(code));
    }
    if (goals.includes("email")) {
      ["mailchimp"].forEach(code => recs.add(code));
    }
    return recs;
  }, [industry, goals]);

  // Sort providers: connected first, then recommended, then alphabetically
  const sortProviders = (providers: ProviderDescriptor[]) =>
    [...providers].sort((a, b) => {
      const aStatus = getStatusForProvider(a.code);
      const bStatus = getStatusForProvider(b.code);
      const aConnected = aStatus?.status === "connected" ? 0 : 1;
      const bConnected = bStatus?.status === "connected" ? 0 : 1;
      if (aConnected !== bConnected) return aConnected - bConnected;

      const aRec = recommendedProviders.has(a.code) ? 0 : 1;
      const bRec = recommendedProviders.has(b.code) ? 0 : 1;
      if (aRec !== bRec) return aRec - bRec;
      return a.name.localeCompare(b.name);
    });

  // Count connected sources
  const connectedCount = sourceStatuses.filter(s => s.status === "connected").length;
  const errorCount = sourceStatuses.filter(s => s.status === "error").length;

  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>Connect Data Sources | FunnelLIFT</title>
      </Head>

      {/* Header */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600" />
            <span className="text-lg font-semibold text-gray-900">FunnelLIFT AI</span>
          </div>
          <nav className="flex items-center gap-4">
            <Link href="/dashboard" className="text-sm font-medium text-gray-700 hover:text-indigo-600">
              Dashboard
            </Link>
            <Link href="/connectors" className="text-sm font-medium text-indigo-600">
              Connect Data
            </Link>
            <UserButton afterSignOutUrl="/" />
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* Page header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Connect Your Data Sources</h1>
            <p className="mt-1 text-gray-600">
              Link your ad accounts and analytics to unlock personalized insights.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </Link>
        </div>

        {/* Connection summary */}
        <div className="flex items-center gap-6 rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 text-sm font-bold text-green-700">
              {connectedCount}
            </span>
            <span className="text-sm text-gray-600">Connected</span>
          </div>
          {errorCount > 0 && (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-100 text-sm font-bold text-red-700">
                {errorCount}
              </span>
              <span className="text-sm text-gray-600">Need attention</span>
            </div>
          )}
          {isLoading && (
            <div className="flex items-center gap-2 text-gray-500">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
              <span className="text-sm">Loading...</span>
            </div>
          )}
        </div>

        {/* Getting started tip */}
        {connectedCount === 0 && !isLoading && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100">
                <svg className="h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="font-medium text-blue-900">Get started in under 60 seconds</p>
                <p className="mt-0.5 text-sm text-blue-700">
                  Connect Google Ads or Meta Ads to see your first insights. You'll be redirected to approve access securely.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Provider categories */}
        <div className="space-y-8">
          {PROVIDER_CATEGORIES.map(category => {
            const categoryProviders = sortProviders(
              PROVIDERS.filter(p => p.category === category.key)
            );
            if (categoryProviders.length === 0) return null;

            return (
              <div key={category.key} className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-900">{category.label}</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {categoryProviders.map(provider => (
                    <ConnectorCard
                      key={provider.code}
                      provider={provider}
                      status={getStatusForProvider(provider.code)}
                      recommended={recommendedProviders.has(provider.code)}
                      onConnect={handleConnect}
                      onDisconnect={handleDisconnect}
                      isDisconnecting={disconnecting === provider.code}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shopify modal */}
      {shopifyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl sm:p-6">
            <h3 className="text-lg font-semibold text-gray-900">Connect Shopify</h3>
            <p className="mt-1 text-sm text-gray-600">Enter your Shopify store domain to connect.</p>
            <input
              type="text"
              value={shopifyModal.shopDomain}
              onChange={e => setShopifyModal(prev => ({ ...prev, shopDomain: e.target.value }))}
              placeholder="your-store.myshopify.com"
              className="mt-4 w-full rounded-lg border border-gray-300 px-3 py-3 text-base focus:border-blue-500 focus:ring-1 focus:ring-blue-500 sm:py-2 sm:text-sm"
            />
            {/* Full-width stacked buttons on mobile */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <button
                onClick={handleShopifyConnect}
                className="min-h-[48px] rounded-lg bg-blue-600 px-4 py-3 text-base font-medium text-white transition hover:bg-blue-700 active:bg-blue-800 sm:order-2 sm:min-h-0 sm:py-2 sm:text-sm"
              >
                Connect
              </button>
              <button
                onClick={() => setShopifyModal({ open: false, shopDomain: "" })}
                className="min-h-[48px] rounded-lg border border-gray-200 px-4 py-3 text-base font-medium text-gray-700 transition hover:bg-gray-50 active:bg-gray-100 sm:order-1 sm:min-h-0 sm:py-2 sm:text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

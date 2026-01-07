import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useIsMobile } from "../hooks/useMediaQuery";
import { PROVIDER_REGISTRY, type ProviderCategory } from "../lib/provider-registry";
import { logErrorIfUnexpected } from "@/lib/errors";

interface ProviderWithStatus {
  id: string;
  name: string;
  category: ProviderCategory;
  icon: string;
  description: string;
  oauthPath: string;
  dataSourceType: string;
  isConnected: boolean;
  status: "active" | "error" | "pending" | "disconnected";
  lastSyncAt: string | null;
  errorMessage?: string | null;
}

interface CategoryGroup {
  category: ProviderCategory;
  label: string;
  providers: ProviderWithStatus[];
}

interface ProvidersResponse {
  grouped: CategoryGroup[];
  summary: {
    total: number;
    connected: number;
    errors: number;
  };
}

interface IntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function IntegrationsModal({
  isOpen,
  onClose,
}: IntegrationsModalProps) {
  const isMobile = useIsMobile();
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [summary, setSummary] = useState({ total: 0, connected: 0, errors: 0 });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<
    Set<ProviderCategory>
  >(new Set(["advertising"]));

  const fetchProviders = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await fetch("/api/integrations/providers");
      if (!res.ok) throw new Error("Failed to fetch providers");
      const data: ProvidersResponse = await res.json();
      setGroups(data.grouped);
      setSummary(data.summary);
    } catch (err) {
      // Suppress expected errors during new user sign-in (no org yet)
      logErrorIfUnexpected("[IntegrationsModal] Failed to fetch providers:", err);
      setLoadError("We couldn't load provider status. Try the quick connects below.");
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchProviders();
    }
  }, [isOpen, fetchProviders]);

  const toggleCategory = (category: ProviderCategory) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const handleConnect = async (provider: ProviderWithStatus) => {
    setConnecting(provider.id);
    try {
      // Redirect to OAuth flow
      const url = new URL(
        `/api/connect/${provider.oauthPath}/authorize`,
        window.location.origin
      );
      url.searchParams.set("callback", window.location.href);
      if (provider.oauthPath === "google") {
        url.searchParams.set("source", provider.dataSourceType);
      }
      window.location.href = url.toString();
    } catch (err) {
      console.error("Failed to initiate connection:", err);
      setConnecting(null);
    }
  };

  const handleDisconnect = async (provider: ProviderWithStatus) => {
    if (!confirm(`Disconnect ${provider.name}? This will stop data syncing.`))
      return;

    setConnecting(provider.id);
    try {
      const res = await fetch("/api/integrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: provider.dataSourceType }),
      });
      if (!res.ok) throw new Error("Failed to disconnect");
      await fetchProviders();
    } catch (err) {
      console.error("Failed to disconnect:", err);
      alert("Failed to disconnect. Please try again.");
    } finally {
      setConnecting(null);
    }
  };

  const formatLastSync = (timestamp: string | null) => {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 1) return "Just now";
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const formatProviderError = (message?: string | null) => {
    if (!message) return "Connection failed";
    if (message.toLowerCase().includes("missing env")) {
      return "Coming soon";
    }
    return message;
  };

  const quickConnectProviders = useMemo(
    () =>
      PROVIDER_REGISTRY.filter(provider =>
        ["google_ads", "meta_ads", "linkedin_ads", "tiktok_ads"].includes(
          provider.id
        )
      ),
    []
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 ${
        isMobile ? "" : "flex items-center justify-center"
      } bg-black bg-opacity-50`}
    >
      <div
        className={`bg-white shadow-xl ${
          isMobile
            ? "animate-slide-up flex h-full w-full flex-col"
            : "flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg"
        }`}
      >
        {/* Header */}
        <div
          className={`flex shrink-0 items-center justify-between ${
            isMobile
              ? "border-b border-gray-200 p-4"
              : "border-b border-gray-200 p-6"
          }`}
        >
          <div>
            <h2 className={`font-bold ${isMobile ? "text-lg" : "text-xl"}`}>
              Connect Data Sources
            </h2>
            {summary.connected > 0 && (
              <p className="mt-1 text-sm text-gray-500">
                {summary.connected} of {summary.total} connected
                {summary.errors > 0 && (
                  <span className="ml-2 text-amber-600">
                    ({summary.errors} with errors)
                  </span>
                )}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className={`text-gray-500 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isMobile ? "-mr-2 p-2" : ""}`}
            aria-label="Close"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className={`flex-1 overflow-y-auto ${isMobile ? "p-4" : "p-6"}`}>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm font-medium text-blue-900">
                  Quick connect your main ad platforms
                </p>
                <p className="mt-1 text-xs text-blue-700">
                  Prefer the full list?{" "}
                  <Link
                    href="/connectors"
                    className="font-semibold text-blue-700 underline"
                  >
                    View all connectors
                  </Link>
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {quickConnectProviders.map(provider => (
                    <button
                      key={provider.id}
                      onClick={() =>
                        handleConnect({
                          id: provider.id,
                          name: provider.name,
                          category: provider.category,
                          icon: provider.icon,
                          description: provider.description,
                          oauthPath: provider.oauthPath,
                          dataSourceType: provider.dataSourceType,
                          isConnected: false,
                          status: "disconnected",
                          lastSyncAt: null,
                        })
                      }
                      className="flex flex-col items-center justify-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-2 text-xs font-medium text-blue-900 hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <span className="text-lg">{provider.icon}</span>
                      {provider.name}
                    </button>
                  ))}
                </div>
              </div>

              {loadError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  {loadError}
                </div>
              )}

              {groups.map(group => (
                <div
                  key={group.category}
                  className="overflow-hidden rounded-lg border border-gray-200"
                >
                  {/* Category Header */}
                  <button
                    onClick={() => toggleCategory(group.category)}
                    className="flex w-full items-center justify-between bg-gray-50 px-4 py-3 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">
                        {group.label}
                      </span>
                      <span className="text-sm text-gray-500">
                        ({group.providers.filter(p => p.isConnected).length}/
                        {group.providers.length})
                      </span>
                    </div>
                    <svg
                      className={`h-5 w-5 text-gray-500 transition-transform ${
                        expandedCategories.has(group.category)
                          ? "rotate-180"
                          : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {/* Provider List */}
                  {expandedCategories.has(group.category) && (
                    <div className="divide-y divide-gray-100">
                      {group.providers.map(provider => (
                        <div
                          key={provider.id}
                          className={`flex items-center justify-between p-4 ${
                            isMobile ? "min-h-[72px]" : ""
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="shrink-0 text-2xl">
                              {provider.icon}
                            </span>
                            <div className="min-w-0">
                              <h3 className="font-medium text-gray-900">
                                {provider.name}
                              </h3>
                              {provider.isConnected ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" />
                                  <span className="text-xs text-green-600">
                                    Active
                                    {provider.lastSyncAt && (
                                      <span className="ml-1 text-gray-500">
                                        · Synced{" "}
                                        {formatLastSync(provider.lastSyncAt)}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ) : provider.status === "error" ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                                  <span className="truncate text-xs text-amber-600">
                                    Error: {formatProviderError(provider.errorMessage)}
                                  </span>
                                </div>
                              ) : (
                                <p className="truncate text-xs text-gray-500">
                                  {provider.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              provider.isConnected
                                ? handleDisconnect(provider)
                                : handleConnect(provider)
                            }
                            disabled={connecting === provider.id}
                            className={`ml-3 shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              isMobile ? "min-h-[44px] min-w-[100px]" : ""
                            } ${
                              provider.isConnected
                                ? "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                                : "bg-blue-600 text-white hover:bg-blue-700"
                            } ${connecting === provider.id ? "cursor-not-allowed opacity-50" : ""}`}
                          >
                            {connecting === provider.id ? (
                              <span className="flex items-center gap-1.5">
                                <svg
                                  className="h-4 w-4 animate-spin"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                >
                                  <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                  />
                                  <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                  />
                                </svg>
                                <span>
                                  {provider.isConnected
                                    ? "Disconnecting"
                                    : "Connecting"}
                                </span>
                              </span>
                            ) : provider.isConnected ? (
                              "Disconnect"
                            ) : (
                              "Connect"
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex shrink-0 justify-end ${
            isMobile
              ? "pb-safe border-t border-gray-200 p-4"
              : "border-t border-gray-200 p-6"
          }`}
        >
          <button
            onClick={onClose}
            className={`rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isMobile ? "min-h-[44px] w-full" : ""
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

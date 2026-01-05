/**
 * Pro Sidebar Component
 *
 * Multi-org management sidebar for Pro/Enterprise users.
 * Shows all organizations the user belongs to with quick stats and easy switching.
 *
 * Per FunnelLift_Pro_UI_Spec_FLA.md:
 * - Switch clients/orgs
 * - Add/remove client accounts
 * - Quick view: spend, ROI, growth trend
 */

import React, { useState, useEffect, useCallback } from "react";
import { useOrganization, useOrganizationList, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { track } from "@/lib/analytics";
import { useTierAccess } from "@/hooks/useTierAccess";

interface OrgQuickStats {
  orgId: string;
  spend: number;
  roi: number;
  growthTrend: "up" | "down" | "flat";
  growthPercent: number;
}

interface ProSidebarProps {
  /** Whether the sidebar is collapsed */
  collapsed?: boolean;
  /** Callback when collapse state changes */
  onCollapseChange?: (collapsed: boolean) => void;
  /** Current active page for highlighting */
  activePage?: string;
}

export function ProSidebar({
  collapsed = false,
  onCollapseChange,
  activePage,
}: ProSidebarProps) {
  const { user } = useUser();
  const { isTierAtLeast, ready: tierReady } = useTierAccess();
  const canUseBatchTools = tierReady && isTierAtLeast("pro");
  const { organization: currentOrg, isLoaded: orgLoaded } = useOrganization();
  const {
    userMemberships,
    setActive,
    isLoaded: membershipsLoaded,
  } = useOrganizationList({
    userMemberships: { infinite: true },
  });

  const [orgStats, setOrgStats] = useState<Map<string, OrgQuickStats>>(
    new Map()
  );
  const [_loadingStats, setLoadingStats] = useState(false);
  const [_showCreateOrgModal, setShowCreateOrgModal] = useState(false);

  // Fetch quick stats for all orgs
  const fetchOrgStats = useCallback(async () => {
    if (!userMemberships?.data?.length) return;

    setLoadingStats(true);
    const statsMap = new Map<string, OrgQuickStats>();

    // For now, generate placeholder stats - in production this would fetch from API
    for (const membership of userMemberships.data) {
      const orgId = membership.organization.id;
      // TODO: Replace with actual API call to /api/org/[orgId]/quick-stats
      statsMap.set(orgId, {
        orgId,
        spend: Math.round(Math.random() * 50000 + 5000),
        roi: Number((Math.random() * 4 + 1).toFixed(2)),
        growthTrend:
          Math.random() > 0.5 ? "up" : Math.random() > 0.5 ? "down" : "flat",
        growthPercent: Number((Math.random() * 30 - 10).toFixed(1)),
      });
    }

    setOrgStats(statsMap);
    setLoadingStats(false);
  }, [userMemberships?.data]);

  useEffect(() => {
    if (membershipsLoaded && userMemberships?.data?.length) {
      fetchOrgStats();
    }
  }, [membershipsLoaded, userMemberships?.data?.length, fetchOrgStats]);

  const handleOrgSwitch = async (orgId: string) => {
    if (!setActive) return;

    track("pro_sidebar_org_switched", { toOrgId: orgId });
    await setActive({ organization: orgId });
  };

  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
  };

  const getTrendIcon = (trend: "up" | "down" | "flat") => {
    switch (trend) {
      case "up":
        return (
          <svg
            className="h-4 w-4 text-green-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 10l7-7m0 0l7 7m-7-7v18"
            />
          </svg>
        );
      case "down":
        return (
          <svg
            className="h-4 w-4 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 14l-7 7m0 0l-7-7m7 7V3"
            />
          </svg>
        );
      default:
        return (
          <svg
            className="h-4 w-4 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 12h14"
            />
          </svg>
        );
    }
  };

  if (!orgLoaded || !membershipsLoaded) {
    return (
      <aside
        className={`h-screen bg-gray-900 text-white transition-all duration-300 ${collapsed ? "w-16" : "w-64"}`}
      >
        <div className="animate-pulse p-4">
          <div className="mb-4 h-8 rounded bg-gray-700"></div>
          <div className="mb-2 h-20 rounded bg-gray-700"></div>
          <div className="mb-2 h-20 rounded bg-gray-700"></div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={`flex h-screen flex-col bg-gray-900 text-white transition-all duration-300 ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-700 p-4">
        {!collapsed && (
          <div>
            <h1 className="text-lg font-bold text-white">FunnelLIFT</h1>
            <span className="text-xs font-medium text-indigo-400">PRO</span>
          </div>
        )}
        <button
          onClick={() => onCollapseChange?.(!collapsed)}
          className="rounded-lg p-2 transition-colors hover:bg-gray-700"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <svg
            className={`h-5 w-5 text-gray-400 transition-transform ${collapsed ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
            />
          </svg>
        </button>
      </div>

      {/* Organizations Section */}
      <div className="flex-1 overflow-y-auto">
        {!collapsed && (
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Organizations
              </h2>
              <button
                onClick={() => setShowCreateOrgModal(true)}
                className="text-indigo-400 transition-colors hover:text-indigo-300"
                aria-label="Add organization"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 4v16m8-8H4"
                  />
                </svg>
              </button>
            </div>

            <div className="space-y-2">
              {userMemberships?.data?.map(membership => {
                const org = membership.organization;
                const stats = orgStats.get(org.id);
                const isActive = currentOrg?.id === org.id;

                return (
                  <button
                    key={org.id}
                    onClick={() => handleOrgSwitch(org.id)}
                    className={`w-full rounded-lg p-3 text-left transition-all ${
                      isActive
                        ? "bg-indigo-600 ring-2 ring-indigo-400"
                        : "bg-gray-800 hover:bg-gray-700"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {org.name}
                        </p>
                        {stats && (
                          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <p className="text-gray-400">Spend</p>
                              <p className="font-medium">
                                {formatCurrency(stats.spend)}
                              </p>
                            </div>
                            <div>
                              <p className="text-gray-400">ROI</p>
                              <p className="font-medium">{stats.roi}x</p>
                            </div>
                          </div>
                        )}
                      </div>
                      {stats && (
                        <div className="ml-2 flex items-center">
                          {getTrendIcon(stats.growthTrend)}
                          <span
                            className={`ml-1 text-xs ${
                              stats.growthTrend === "up"
                                ? "text-green-400"
                                : stats.growthTrend === "down"
                                  ? "text-red-400"
                                  : "text-gray-400"
                            }`}
                          >
                            {stats.growthPercent > 0 ? "+" : ""}
                            {stats.growthPercent}%
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsed state - just show org avatars */}
        {collapsed && (
          <div className="space-y-2 p-2">
            {userMemberships?.data?.map(membership => {
              const org = membership.organization;
              const isActive = currentOrg?.id === org.id;

              return (
                <button
                  key={org.id}
                  onClick={() => handleOrgSwitch(org.id)}
                  className={`flex w-full items-center justify-center rounded-lg p-2 transition-all ${
                    isActive
                      ? "bg-indigo-600 ring-2 ring-indigo-400"
                      : "bg-gray-800 hover:bg-gray-700"
                  }`}
                  title={org.name}
                >
                  <span className="text-lg font-bold">
                    {org.name.charAt(0).toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Navigation Links */}
        {!collapsed && (
          <nav className="border-t border-gray-700 p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Pro Tools
            </h2>
            <div className="space-y-1">
              <Link
                href="/"
                className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                  activePage === "dashboard"
                    ? "bg-gray-700 text-white"
                    : "text-gray-300 hover:bg-gray-700 hover:text-white"
                }`}
              >
                <svg
                  className="mr-3 h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                  />
                </svg>
                Dashboard
              </Link>
              <Link
                href="/pro/sandbox"
                className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                  activePage === "sandbox"
                    ? "bg-gray-700 text-white"
                    : "text-gray-300 hover:bg-gray-700 hover:text-white"
                }`}
              >
                <svg
                  className="mr-3 h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                  />
                </svg>
                Modeling Sandbox
              </Link>
              <Link
                href="/pro/reports"
                className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                  activePage === "reports"
                    ? "bg-gray-700 text-white"
                    : "text-gray-300 hover:bg-gray-700 hover:text-white"
                }`}
              >
                <svg
                  className="mr-3 h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                Report Builder
              </Link>
              <Link
                href="/connectors"
                className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                  activePage === "connectors"
                    ? "bg-gray-700 text-white"
                    : "text-gray-300 hover:bg-gray-700 hover:text-white"
                }`}
              >
                <svg
                  className="mr-3 h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                  />
                </svg>
                Data Sources
              </Link>
              {canUseBatchTools && (
                <Link
                  href="/mappings"
                  className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                    activePage === "mappings"
                      ? "bg-gray-700 text-white"
                      : "text-gray-300 hover:bg-gray-700 hover:text-white"
                  }`}
                  title="Column Mappings (Pro tier)"
                >
                  <svg
                    className="mr-3 h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4"
                    />
                  </svg>
                  Column Mappings
                </Link>
              )}
              <Link
                href={
                  currentOrg ? `/org/${currentOrg.id}/accuracy` : "/dashboard"
                }
                className={`flex items-center rounded-lg px-3 py-2 text-sm transition-colors ${
                  activePage === "accuracy"
                    ? "bg-gray-700 text-white"
                    : "text-gray-300 hover:bg-gray-700 hover:text-white"
                }`}
              >
                <svg
                  className="mr-3 h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
                </svg>
                Forecast Accuracy
              </Link>
            </div>
          </nav>
        )}
      </div>

      {/* User Info Footer */}
      {!collapsed && user && (
        <div className="border-t border-gray-700 p-4">
          <div className="flex items-center">
            {user.imageUrl && (
              <img
                src={user.imageUrl}
                alt={user.fullName || "User"}
                className="mr-3 h-8 w-8 rounded-full"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.fullName}</p>
              <p className="truncate text-xs text-gray-400">
                {user.primaryEmailAddress?.emailAddress}
              </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

export default ProSidebar;

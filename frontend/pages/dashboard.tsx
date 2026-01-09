import React, { useState, useEffect } from "react";
import Head from "next/head";
import { useUser, useOrganization, SignInButton, UserButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/router";
import { useBatchToolsAccess } from "@/hooks/useBatchToolsAccess";
import { prefetchDashboardData } from "@/hooks/useDashboardData";
import { useMaxWidth } from "@/hooks/useMediaQuery";
import { MobileLayout } from "@/components/mobile/MobileLayout";
import type { TabId } from "@/components/mobile/BottomTabBar";
import type { DashboardState } from "./api/org/profile";

type PlanTier = "essentials" | "pro" | null;

const EssentialsOnboarding = dynamic(
  () =>
    import("@/components/simplified/EssentialsOnboarding").then(
      module => module.EssentialsOnboarding
    ),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);

const SimplifiedDashboard = dynamic(
  () =>
    import("@/components/SimplifiedDashboard").then(
      module => module.SimplifiedDashboard
    ),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);
const ProDashboard = dynamic(
  () => import("@/components/ProDashboard").then(module => module.ProDashboard),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);

const DemoDashboard = dynamic(
  () => import("@/components/demo/DemoDashboard").then(module => module.DemoDashboard),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);

const DashboardPage = () => {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const { eligible: canUseBatchTools, loading: batchToolsLoading } =
    useBatchToolsAccess();
  // Use mobile/tablet layout for touch devices (< 1024px / lg breakpoint)
  const isTouchDevice = useMaxWidth("lg");
  const bypassAuth = process.env.NEXT_PUBLIC_E2E_BYPASS_AUTH === "true";
  const effectiveSignedIn = bypassAuth || isSignedIn;
  const effectiveUserLoaded = bypassAuth || userLoaded;
  const effectiveOrgLoaded = bypassAuth || orgLoaded;
  const effectiveOrganization =
    bypassAuth && !organization
      ? { id: "org_e2e", name: "E2E Org" }
      : organization;
  const [planTier, setPlanTier] = useState<PlanTier>(null);
  const [dashboardState, setDashboardState] = useState<DashboardState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [alertCount] = useState(0); // TODO: Fetch from alerts API
  const router = useRouter();

  // Fetch org profile once auth is ready
  useEffect(() => {
    // Only fetch if user is signed in and org is loaded
    if (!effectiveUserLoaded || !effectiveOrgLoaded || !effectiveSignedIn) {
      return;
    }

    const fetchOrgProfile = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/org/profile");
        if (!response.ok) {
          throw new Error("Failed to fetch organization profile");
        }
        const data = await response.json();
        setPlanTier(data.planTier);
        setDashboardState(data.dashboardState ?? "onboarding_incomplete");

        // Route based on dashboard state
        // Note: sync_in_progress shows dashboard with a banner, so no redirect needed
        if (data.dashboardState === "onboarding_incomplete") {
          // Show onboarding inline (existing behavior)
        }
        // For sources_unlinked, we now show demo mode instead of redirecting
        // For sync_in_progress and ready, show the dashboard
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    };

    // Run org profile fetch and dashboard prefetch in parallel
    // This warms the SWR cache so dashboard data is ready when SimplifiedDashboard mounts
    fetchOrgProfile();
    prefetchDashboardData().catch(() => {
      // Prefetch failure is non-critical - dashboard will fetch on mount
    });
  }, [effectiveUserLoaded, effectiveOrgLoaded, effectiveSignedIn, router]);

  // Show loading while Clerk loads
  if (!effectiveUserLoaded || !effectiveOrgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  // Show sign-in prompt if not authenticated
  if (!effectiveSignedIn) {
    return (
      <>
        <Head>
          <title>Sign In Required | BenchBot</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Sign In Required
            </h1>
            <p className="mb-6 text-gray-600">
              Please sign in to access your dashboard.
            </p>
            <SignInButton mode="modal">
              <button className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700">
                Sign In to Continue
              </button>
            </SignInButton>
          </div>
        </div>
      </>
    );
  }

  // Require organization context
  if (!effectiveOrganization) {
    return (
      <>
        <Head>
          <title>Organization Required | BenchBot</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Organization Required
            </h1>
            <p className="mb-6 text-gray-600">
              Please complete onboarding to create an organization and access
              your dashboard.
            </p>
            <Link
              href="/onboarding"
              className="inline-block rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Complete Onboarding
            </Link>
          </div>
        </div>
      </>
    );
  }

  const showBatchUpgradeCta =
    !batchToolsLoading && !canUseBatchTools && planTier === "essentials";

  const dashboardHeader = (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600" />
          <span className="text-lg font-semibold text-gray-900">
            BenchBot AI
          </span>
        </div>
        <nav className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="text-sm font-medium text-indigo-600"
          >
            Dashboard
          </Link>
          <Link
            href="/recommendations"
            className="text-sm font-medium text-gray-700 hover:text-indigo-600"
          >
            Recommendations
          </Link>
          <Link
            href="/connectors"
            className="text-sm font-medium text-gray-700 hover:text-indigo-600"
          >
            Connect Data
          </Link>
          {canUseBatchTools && (
            <>
              <Link
                href="/batch"
                className="text-sm font-medium text-gray-700 hover:text-indigo-600"
                title="Batch Mode — process multiple CSVs at once."
              >
                Batch Mode
              </Link>
              <Link
                href="/mappings"
                className="text-sm font-medium text-gray-700 hover:text-indigo-600"
                title="Column Mappings — save reusable CSV mappings."
              >
                Column Mappings
              </Link>
            </>
          )}
          {showBatchUpgradeCta && effectiveOrganization && (
            <Link
              href={`/org/${effectiveOrganization.id}/settings/billing`}
              className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700"
            >
              Upgrade for Batch Tools
            </Link>
          )}
          <UserButton afterSignOutUrl="/" />
        </nav>
      </div>
    </header>
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
            <p className="text-gray-600">Loading dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <div className="flex items-center justify-center py-16">
          <p className="text-red-500">Error: {error}</p>
        </div>
      </div>
    );
  }

  // Show onboarding if user hasn't completed it yet
  if (dashboardState === "onboarding_incomplete") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <div className="mx-auto max-w-4xl px-4 py-8">
          <EssentialsOnboarding
            onComplete={(_response) => {
              // Refresh the page to reload dashboard with new config
              window.location.reload();
            }}
          />
        </div>
      </div>
    );
  }

  // Show demo dashboard when no data sources are connected
  // This helps users understand the value before connecting their real data
  if (dashboardState === "sources_unlinked") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <DemoDashboard />
      </div>
    );
  }

  // Syncing banner component
  const SyncingBanner = () => (
    <div className="border-b border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-3">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100">
            <svg className="h-5 w-5 animate-spin text-blue-600" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-blue-900">Syncing your data...</p>
            <p className="text-xs text-blue-700">Your dashboard will show real insights once the initial sync completes (usually within an hour).</p>
          </div>
        </div>
        <Link href="/connectors" className="text-sm font-medium text-blue-600 hover:text-blue-800">
          View status
        </Link>
      </div>
    </div>
  );

  // Mobile tab content renderer
  const renderMobileTabContent = () => {
    switch (activeTab) {
      case "dashboard":
        return planTier === "pro" ? <ProDashboard /> : <SimplifiedDashboard />;
      case "alerts":
        return (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-4 rounded-full bg-blue-100 p-4">
              <svg className="h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
              </svg>
            </div>
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Alerts</h2>
            <p className="text-sm text-gray-600">Your alerts will appear here</p>
          </div>
        );
      case "insights":
        return (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-4 rounded-full bg-purple-100 p-4">
              <svg className="h-8 w-8 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
              </svg>
            </div>
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Insights</h2>
            <p className="text-sm text-gray-600">Performance insights coming soon</p>
          </div>
        );
      case "settings":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Settings</h2>
            <div className="space-y-2">
              <Link
                href="/connectors"
                className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
              >
                <span className="font-medium text-gray-700">Connect Data Sources</span>
                <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
              {effectiveOrganization && (
                <Link
                  href={`/org/${effectiveOrganization.id}/settings`}
                  className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <span className="font-medium text-gray-700">Organization Settings</span>
                  <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              )}
            </div>
            <div className="pt-4">
              <UserButton afterSignOutUrl="/" />
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  // Mobile/Tablet layout (touch devices < 1024px)
  if (isTouchDevice) {
    return (
      <>
        <Head>
          <title>Dashboard | BenchBot</title>
        </Head>
        <MobileLayout
          activeTab={activeTab}
          onTabChange={setActiveTab}
          alertCount={alertCount}
          headerTitle={activeTab === "dashboard" ? "BenchBot AI" : undefined}
          headerRightAction={
            activeTab === "dashboard" ? (
              <UserButton afterSignOutUrl="/" />
            ) : undefined
          }
        >
          {dashboardState === "sync_in_progress" && activeTab === "dashboard" && (
            <div className="mb-4 rounded-lg border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-3">
              <div className="flex items-center gap-2">
                <svg className="h-4 w-4 animate-spin text-blue-600" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <p className="text-sm font-medium text-blue-900">Syncing your data...</p>
              </div>
            </div>
          )}
          {renderMobileTabContent()}
        </MobileLayout>
      </>
    );
  }

  // Desktop layout
  if (planTier === "essentials") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        {dashboardState === "sync_in_progress" && <SyncingBanner />}
        <SimplifiedDashboard />
      </div>
    );
  }

  if (planTier === "pro") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        {dashboardState === "sync_in_progress" && <SyncingBanner />}
        <ProDashboard />
      </div>
    );
  }

  // Fallback or default view if planTier is not set
  return (
    <div className="min-h-screen bg-gray-50">
      {dashboardHeader}
      {dashboardState === "sync_in_progress" && <SyncingBanner />}
      <SimplifiedDashboard />
    </div>
  );
};

export default DashboardPage;

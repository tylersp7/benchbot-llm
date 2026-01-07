import React, { useState, useEffect } from "react";
import Head from "next/head";
import { useUser, useOrganization, SignInButton, UserButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useBatchToolsAccess } from "@/hooks/useBatchToolsAccess";
import { prefetchDashboardData } from "@/hooks/useDashboardData";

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

const DashboardPage = () => {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const { eligible: canUseBatchTools, loading: batchToolsLoading } =
    useBatchToolsAccess();
  const bypassAuth = process.env.NEXT_PUBLIC_E2E_BYPASS_AUTH === "true";
  const effectiveSignedIn = bypassAuth || isSignedIn;
  const effectiveUserLoaded = bypassAuth || userLoaded;
  const effectiveOrgLoaded = bypassAuth || orgLoaded;
  const effectiveOrganization =
    bypassAuth && !organization
      ? { id: "org_e2e", name: "E2E Org" }
      : organization;
  const [planTier, setPlanTier] = useState<PlanTier>(null);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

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
        setOnboardingComplete(data.onboardingComplete ?? false);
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
  }, [effectiveUserLoaded, effectiveOrgLoaded, effectiveSignedIn]);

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
          <title>Sign In Required | FunnelLIFT</title>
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
          <title>Organization Required | FunnelLIFT</title>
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
            FunnelLIFT AI
          </span>
        </div>
        <nav className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="text-sm font-medium text-gray-700 hover:text-indigo-600"
          >
            Dashboard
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
  if (onboardingComplete === false) {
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

  if (planTier === "essentials") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <SimplifiedDashboard />
      </div>
    );
  }

  if (planTier === "pro") {
    return (
      <div className="min-h-screen bg-gray-50">
        {dashboardHeader}
        <ProDashboard />
      </div>
    );
  }

  // Fallback or default view if planTier is not set
  return (
    <div className="min-h-screen bg-gray-50">
      {dashboardHeader}
      <SimplifiedDashboard />
    </div>
  );
};

export default DashboardPage;

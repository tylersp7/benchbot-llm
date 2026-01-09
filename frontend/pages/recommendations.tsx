import React, { useState, useEffect } from "react";
import Head from "next/head";
import {
  useUser,
  useOrganization,
  SignInButton,
  UserButton,
} from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSimplifiedData } from "@/hooks/useDashboardData";
import { useMaxWidth } from "@/hooks/useMediaQuery";
import { MobileLayout } from "@/components/mobile/MobileLayout";
import type { TabId } from "@/components/mobile/BottomTabBar";

// Dynamic imports for code splitting
const Recommendations = dynamic(
  () =>
    import("@/components/simplified/Recommendations").then(
      module => module.Recommendations
    ),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);

const TurboRecommendation = dynamic(
  () =>
    import("@/components/simplified/TurboRecommendation").then(
      module => module.TurboRecommendation
    ),
  {
    loading: () => (
      <div className="h-48 animate-pulse rounded-lg bg-gray-100" />
    ),
  }
);

const RecommendationsPage = () => {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const { data, isLoading, error, refresh } = useSimplifiedData();
  const isTouchDevice = useMaxWidth("lg");
  const bypassAuth = process.env.NEXT_PUBLIC_E2E_BYPASS_AUTH === "true";
  const effectiveSignedIn = bypassAuth || isSignedIn;
  const effectiveUserLoaded = bypassAuth || userLoaded;
  const effectiveOrgLoaded = bypassAuth || orgLoaded;
  const effectiveOrganization =
    bypassAuth && !organization
      ? { id: "org_e2e", name: "E2E Org" }
      : organization;

  const [activeTab, setActiveTab] = useState<TabId>("insights");
  const [turboRecommendation, setTurboRecommendation] = useState(
    data?.turboRecommendation ?? null
  );

  // Sync turbo recommendation when data changes
  useEffect(() => {
    if (data?.turboRecommendation) {
      setTurboRecommendation(data.turboRecommendation);
    }
  }, [data?.turboRecommendation]);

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
              Please sign in to view your recommendations.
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
              Please complete onboarding to create an organization and view
              recommendations.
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

  const pageHeader = (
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
            href="/recommendations"
            className="text-sm font-medium text-indigo-600"
          >
            Recommendations
          </Link>
          <Link
            href="/connectors"
            className="text-sm font-medium text-gray-700 hover:text-indigo-600"
          >
            Connect Data
          </Link>
          <UserButton afterSignOutUrl="/" />
        </nav>
      </div>
    </header>
  );

  const handleTurboDismiss = () => {
    setTurboRecommendation(null);
  };

  // Main recommendations content
  const recommendationsContent = (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recommendations</h1>
          <p className="mt-1 text-sm text-gray-600">
            AI-powered suggestions to improve your marketing performance
          </p>
        </div>
        <button
          onClick={() => refresh()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <svg
            className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Turbo recommendation (hero banner) */}
      {turboRecommendation && (
        <TurboRecommendation
          recommendation={turboRecommendation}
          onDismiss={handleTurboDismiss}
        />
      )}

      {/* All recommendations with filters */}
      {data?.recommendations && data.recommendations.length > 0 ? (
        <Recommendations
          data={data.recommendations}
          layout="cards"
          showFilters={true}
          showTitle={false}
        />
      ) : !isLoading ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
            <svg
              className="h-6 w-6 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
              />
            </svg>
          </div>
          <h3 className="mb-2 text-lg font-semibold text-gray-900">
            No recommendations yet
          </h3>
          <p className="mb-4 text-sm text-gray-600">
            Connect your data sources and we&apos;ll analyze your performance to
            generate personalized recommendations.
          </p>
          <Link
            href="/connectors"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Connect Data Sources
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </Link>
        </div>
      ) : null}

      {/* Weekly tips section */}
      {data?.weeklyTips && data.weeklyTips.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Quick Tips
          </h2>
          <div className="space-y-3">
            {data.weeklyTips.map(tip => (
              <div
                key={tip.id}
                className="flex items-start gap-3 rounded-lg bg-gray-50 p-3"
              >
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-600">
                  {tip.category?.[0]?.toUpperCase() || "T"}
                </span>
                <div className="flex-1">
                  <p className="text-sm text-gray-700">{tip.text}</p>
                  {tip.reason && (
                    <p className="mt-1 text-xs text-gray-500">{tip.reason}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // Loading state
  if (isLoading && !data) {
    return (
      <div className="min-h-screen bg-gray-50">
        {pageHeader}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="space-y-6">
            <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
            <div className="h-48 animate-pulse rounded-lg bg-gray-200" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="h-40 animate-pulse rounded-lg bg-gray-200" />
              <div className="h-40 animate-pulse rounded-lg bg-gray-200" />
              <div className="h-40 animate-pulse rounded-lg bg-gray-200" />
              <div className="h-40 animate-pulse rounded-lg bg-gray-200" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        {pageHeader}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
            <h2 className="mb-2 text-lg font-semibold text-red-800">
              Error Loading Recommendations
            </h2>
            <p className="mb-4 text-sm text-red-600">{error}</p>
            <button
              onClick={() => refresh()}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Mobile/Tablet layout
  if (isTouchDevice) {
    return (
      <>
        <Head>
          <title>Recommendations | FunnelLIFT</title>
        </Head>
        <MobileLayout
          activeTab={activeTab}
          onTabChange={setActiveTab}
          alertCount={0}
          headerTitle="Recommendations"
          headerRightAction={<UserButton afterSignOutUrl="/" />}
        >
          <div className="p-4">{recommendationsContent}</div>
        </MobileLayout>
      </>
    );
  }

  // Desktop layout
  return (
    <>
      <Head>
        <title>Recommendations | FunnelLIFT</title>
      </Head>
      <div className="min-h-screen bg-gray-50">
        {pageHeader}
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          {recommendationsContent}
        </main>
      </div>
    </>
  );
};

export default RecommendationsPage;

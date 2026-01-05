import React, { useState, useEffect } from "react";
import Head from "next/head";
import { useUser, useOrganization, SignInButton } from "@clerk/nextjs";
import { SimplifiedDashboard } from "@/components/SimplifiedDashboard";
import { ProDashboard } from "@/components/ProDashboard";
import Link from "next/link";

type PlanTier = "essentials" | "pro" | null;

const DashboardPage = () => {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const [planTier, setPlanTier] = useState<PlanTier>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch org profile once auth is ready
  useEffect(() => {
    // Only fetch if user is signed in and org is loaded
    if (!userLoaded || !orgLoaded || !isSignedIn) {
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
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred"
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrgProfile();
  }, [userLoaded, orgLoaded, isSignedIn]);

  // Show loading while Clerk loads
  if (!userLoaded || !orgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  // Show sign-in prompt if not authenticated
  if (!isSignedIn) {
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
  if (!organization) {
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

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-red-500">Error: {error}</p>
      </div>
    );
  }

  if (planTier === "essentials") {
    return <SimplifiedDashboard />;
  }

  if (planTier === "pro") {
    return <ProDashboard />;
  }

  // Fallback or default view if planTier is not set
  return <SimplifiedDashboard />;
};

export default DashboardPage;

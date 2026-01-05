/**
 * Pro Modeling Sandbox Page
 *
 * Scenario planning for Pro/Enterprise users.
 */

import Head from "next/head";
import Link from "next/link";
import { useUser, useOrganization, SignInButton } from "@clerk/nextjs";
import { ProSidebar } from "@/components/pro/ProSidebar";
import { ModelingSandbox } from "@/components/pro/ModelingSandbox";
import { useState } from "react";

export default function SandboxPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Loading state
  if (!userLoaded || !orgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  // Auth required
  if (!isSignedIn) {
    return (
      <>
        <Head>
          <title>Sign In Required | FunnelLIFT Pro</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Sign In Required
            </h1>
            <p className="mb-6 text-gray-600">
              Please sign in to access the Modeling Sandbox.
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

  // Org required
  if (!organization) {
    return (
      <>
        <Head>
          <title>Organization Required | FunnelLIFT Pro</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Organization Required
            </h1>
            <p className="mb-6 text-gray-600">
              Please select or create an organization to use the Modeling
              Sandbox.
            </p>
            <Link
              href="/onboarding"
              className="inline-block rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Go to Onboarding
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Modeling Sandbox | FunnelLIFT Pro</title>
      </Head>

      <div className="flex min-h-screen bg-gray-100">
        <ProSidebar
          collapsed={sidebarCollapsed}
          onCollapseChange={setSidebarCollapsed}
          activePage="sandbox"
        />

        <main className="flex-1 overflow-auto">
          <div className="p-6 lg:p-8">
            {/* Page Header */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900">
                Modeling Sandbox
              </h1>
              <p className="mt-1 text-gray-600">
                Experiment with different scenarios to see how changes affect
                your projections.
              </p>
            </div>

            {/* Sandbox Component */}
            <ModelingSandbox
              baseMetrics={{
                spend: 15000,
                impressions: 750000,
                clicks: 22500,
                conversions: 450,
                revenue: 67500,
                cpc: 0.67,
                cpa: 33.33,
                roas: 4.5,
              }}
            />

            {/* Help Section */}
            <div className="mt-8 rounded-xl border border-blue-200 bg-blue-50 p-5">
              <h3 className="mb-2 font-semibold text-blue-800">
                How to Use the Sandbox
              </h3>
              <ul className="space-y-1 text-sm text-blue-700">
                <li>1. Adjust the sliders to model different scenarios</li>
                <li>2. See real-time projections for key metrics</li>
                <li>3. Save scenarios to compare later</li>
                <li>4. Export your analysis as JSON or CSV</li>
              </ul>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}

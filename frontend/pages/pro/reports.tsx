/**
 * Pro Report Builder Page
 *
 * Custom report generation for Pro/Enterprise users.
 */

import Head from "next/head";
import Link from "next/link";
import { useUser, useOrganization, SignInButton } from "@clerk/nextjs";
import { ProSidebar } from "@/components/pro/ProSidebar";
import { ReportBuilder } from "@/components/pro/ReportBuilder";
import { useState } from "react";

export default function ReportsPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Loading state
  if (!userLoaded || !orgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"></div>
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
              Please sign in to access the Report Builder.
            </p>
            <SignInButton mode="modal">
              <button className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700">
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
              Please select or create an organization to use the Report Builder.
            </p>
            <Link
              href="/onboarding"
              className="inline-block rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700"
            >
              Go to Onboarding
            </Link>
          </div>
        </div>
      </>
    );
  }

  const handleExport = (format: "pdf" | "xlsx" | "json", config: any) => {
    console.log("Exporting report:", format, config);
    // In production, this would call an API to generate the actual report
    alert(
      `Report export initiated (${format.toUpperCase()}). This feature will generate the actual report in production.`
    );
  };

  return (
    <>
      <Head>
        <title>Report Builder | FunnelLIFT Pro</title>
      </Head>

      <div className="flex min-h-screen bg-gray-100">
        <ProSidebar
          collapsed={sidebarCollapsed}
          onCollapseChange={setSidebarCollapsed}
          activePage="reports"
        />

        <main className="flex-1 overflow-auto">
          <div className="p-6 lg:p-8">
            {/* Page Header */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900">
                Report Builder
              </h1>
              <p className="mt-1 text-gray-600">
                Create custom white-label reports for your clients.
              </p>
            </div>

            {/* Report Builder Component */}
            <ReportBuilder
              orgName={organization.name}
              onExport={handleExport}
            />

            {/* Help Section */}
            <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
              <h3 className="mb-2 font-semibold text-emerald-800">
                Building Great Reports
              </h3>
              <ul className="space-y-1 text-sm text-emerald-700">
                <li>1. Upload your client's logo for white-label branding</li>
                <li>2. Drag sections to reorder the report layout</li>
                <li>3. Toggle sections on/off based on client needs</li>
                <li>
                  4. Export as PDF for presentations, Excel for data, or JSON
                  for integrations
                </li>
              </ul>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}

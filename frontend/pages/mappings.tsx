import { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useUser, useOrganization, SignInButton } from "@clerk/nextjs";
import { ColumnMappingInterface } from "@/components/ColumnMappingInterface";
import { MappingManager } from "@/components/MappingManager";

type TabType = "create" | "manage";

export default function MappingsPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const [activeTab, setActiveTab] = useState<TabType>("manage");
  const [refreshKey, setRefreshKey] = useState(0);

  // Show loading state while Clerk loads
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
              Please sign in to manage column mappings.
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
              Please select or create an organization to manage column mappings.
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

  const orgId = organization.id;

  const handleMappingSaved = () => {
    setRefreshKey(prev => prev + 1);
    setActiveTab("manage");
  };

  const handleCancel = () => {
    setActiveTab("manage");
  };

  const handleEditMapping = (_mapping: any) => {
    // For now, switch to create tab - in the future we could pre-populate the form
    setActiveTab("create");
  };

  return (
    <>
      <Head>
        <title>Column Mappings | FunnelLIFT</title>
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100">
        <div className="mx-auto max-w-4xl px-4 py-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">
              Column Mappings
            </h1>
            <p className="mt-2 text-gray-600">
              Map your CSV columns to FunnelLIFT AI's standard metrics for
              accurate data analysis.
            </p>
          </div>

          {/* Tabs */}
          <div className="mb-6 border-b border-gray-200">
            <nav className="-mb-px flex space-x-8" aria-label="Tabs">
              <button
                onClick={() => setActiveTab("manage")}
                className={`whitespace-nowrap border-b-2 px-1 py-4 text-sm font-medium ${
                  activeTab === "manage"
                    ? "border-indigo-500 text-indigo-600"
                    : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                }`}
              >
                Manage Mappings
              </button>
              <button
                onClick={() => setActiveTab("create")}
                className={`whitespace-nowrap border-b-2 px-1 py-4 text-sm font-medium ${
                  activeTab === "create"
                    ? "border-indigo-500 text-indigo-600"
                    : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                }`}
              >
                Create New Mapping
              </button>
            </nav>
          </div>

          {/* Tab Content */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            {activeTab === "manage" ? (
              <div key={refreshKey}>
                <MappingManager
                  orgId={orgId}
                  onEditMapping={handleEditMapping}
                />
                <div className="mt-6 border-t border-gray-200 pt-4">
                  <button
                    onClick={() => setActiveTab("create")}
                    className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                  >
                    <svg
                      className="-ml-1 mr-2 h-5 w-5"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                        clipRule="evenodd"
                      />
                    </svg>
                    Create New Mapping
                  </button>
                </div>
              </div>
            ) : (
              <ColumnMappingInterface
                orgId={orgId}
                onMappingSaved={handleMappingSaved}
                onCancel={handleCancel}
              />
            )}
          </div>

          {/* Help Section */}
          <div className="mt-8 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h3 className="mb-2 text-sm font-semibold text-blue-800">
              How Column Mappings Work
            </h3>
            <ul className="space-y-1 text-sm text-blue-700">
              <li>1. Upload a CSV file with your data</li>
              <li>
                2. Map each column to a FunnelLIFT AI metric (Spend,
                Impressions, Clicks, etc.)
              </li>
              <li>
                3. Save the mapping for future uploads from the same source
              </li>
              <li>
                4. When you upload data using a saved mapping, columns are
                automatically mapped
              </li>
            </ul>
          </div>

          {/* Back to Dashboard Link */}
          <div className="mt-6 text-center">
            <Link
              href="/"
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              &larr; Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

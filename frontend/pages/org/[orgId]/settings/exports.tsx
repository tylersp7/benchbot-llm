import React, { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useOrganization } from "@clerk/nextjs";
import { ScheduleManagement } from "@/components/settings/ScheduleManagement";
import { ExportHistory } from "@/components/settings/ExportHistory";
import AccuracySparkline from "@/components/analytics/AccuracySparkline";

type TabType = "schedules" | "history";

export default function ExportsSettingsPage() {
  const router = useRouter();
  const { organization, isLoaded } = useOrganization();
  const [activeTab, setActiveTab] = useState<TabType>("schedules");

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!organization) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-gray-900">
            No organization selected
          </h1>
          <p className="mt-2 text-gray-500">
            Please select an organization to continue.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Exports & Schedules | {organization.name}</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <header className="border-b bg-white">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Link
                  href="/dashboard"
                  className="text-gray-500 hover:text-gray-700"
                >
                  &larr; Back to Dashboard
                </Link>
                <span className="text-gray-300">|</span>
                <h1 className="text-xl font-semibold text-gray-900">
                  Settings
                </h1>
              </div>
              <div className="flex items-center gap-4">
                {/* Forecast Accuracy - shows model performance for scheduled reports */}
                <div
                  className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5"
                  title="Forecast accuracy for scheduled reports"
                >
                  <span className="text-xs text-gray-500">Accuracy:</span>
                  <AccuracySparkline
                    metric="leads"
                    window={8}
                    showBadge={true}
                    showMetrics={false}
                  />
                </div>
                <div className="text-sm text-gray-500">{organization.name}</div>
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex gap-8">
            {/* Sidebar Navigation */}
            <nav className="w-48 flex-shrink-0">
              <ul className="space-y-1">
                <li>
                  <Link
                    href={`/org/${organization.id}/settings/branding`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("branding")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Branding
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/org/${organization.id}/settings/seasonality`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("seasonality")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Seasonality
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/org/${organization.id}/settings/exports`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("exports")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Exports
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/org/${organization.id}/accuracy`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("accuracy")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Accuracy Reports
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/org/${organization.id}/settings/team`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("team")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Team
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/org/${organization.id}/settings/billing`}
                    className={`block rounded px-3 py-2 text-sm ${
                      router.pathname.includes("billing")
                        ? "bg-blue-50 text-blue-700"
                        : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Billing
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Main Content */}
            <div className="flex-1 space-y-6">
              {/* Tab Navigation */}
              <div className="flex gap-4 border-b">
                <button
                  onClick={() => setActiveTab("schedules")}
                  className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                    activeTab === "schedules"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  Scheduled Reports
                </button>
                <button
                  onClick={() => setActiveTab("history")}
                  className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                    activeTab === "history"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  Export History
                </button>
              </div>

              {/* Tab Content */}
              {activeTab === "schedules" && <ScheduleManagement />}
              {activeTab === "history" && <ExportHistory />}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

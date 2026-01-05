import Head from "next/head";
import dynamic from "next/dynamic";
import { useState } from "react";

const AdminJobsCard = dynamic(
  () => import("../../components/admin/AdminJobsCard"),
  {
    ssr: false,
  }
);

const AlertNotificationCenter = dynamic(
  () => import("../../components/admin/AlertNotificationCenter"),
  { ssr: false }
);

const ForecastTelemetryDashboard = dynamic(
  () => import("../../components/analytics/ForecastTelemetryDashboard"),
  { ssr: false }
);

const AlertSettingsCard = dynamic(
  () => import("../../components/admin/AlertSettingsCard"),
  { ssr: false }
);

const AlertVolumeMonitor = dynamic(
  () => import("../../components/admin/AlertVolumeMonitor"),
  { ssr: false }
);

const SyncStatusCard = dynamic(
  () => import("../../components/admin/SyncStatusCard"),
  { ssr: false }
);

const BackfillCard = dynamic(
  () => import("../../components/admin/BackfillCard"),
  { ssr: false }
);

type TabType = "jobs" | "alerts" | "telemetry" | "datasources";

const AdminDashboardPage = () => {
  const [activeTab, setActiveTab] = useState<TabType>("alerts");

  const tabs: { id: TabType; label: string; icon: string }[] = [
    {
      id: "alerts",
      label: "Alerts",
      icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
    },
    {
      id: "datasources",
      label: "Data Sources",
      icon: "M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4",
    },
    {
      id: "telemetry",
      label: "Telemetry",
      icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
    },
    {
      id: "jobs",
      label: "Jobs",
      icon: "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
    },
  ];

  return (
    <>
      <Head>
        <title>FunnelLIFT Admin - Operations Console</title>
      </Head>
      <main className="mx-auto max-w-7xl space-y-6 p-6">
        {/* Header */}
        <header>
          <h1 className="text-2xl font-bold text-gray-900">
            Operations Console
          </h1>
          <p className="text-sm text-gray-600">
            Monitor forecast accuracy, system telemetry, and background jobs.
            Admin or owner access required.
          </p>
        </header>

        {/* Tab Navigation */}
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`group inline-flex items-center border-b-2 px-1 py-4 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                }`}
              >
                <svg
                  className={`-ml-0.5 mr-2 h-5 w-5 ${
                    activeTab === tab.id
                      ? "text-blue-500"
                      : "text-gray-400 group-hover:text-gray-500"
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d={tab.icon}
                  />
                </svg>
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="pt-4">
          {activeTab === "alerts" && (
            <div className="space-y-6">
              <AlertVolumeMonitor />
              <AlertNotificationCenter />
              <AlertSettingsCard />
            </div>
          )}
          {activeTab === "datasources" && (
            <div className="space-y-6">
              <SyncStatusCard />
              <BackfillCard />
            </div>
          )}
          {activeTab === "telemetry" && (
            <ForecastTelemetryDashboard daysBack={30} />
          )}
          {activeTab === "jobs" && <AdminJobsCard />}
        </div>
      </main>
    </>
  );
};

export default AdminDashboardPage;

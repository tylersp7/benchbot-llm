/**
 * Settings View (Mobile)
 *
 * Tab view for integrations, widget gallery, and preferences.
 * Touch-optimized settings interface.
 */

import React, { useState, useEffect } from "react";
import { CollapsibleSection } from "../CollapsibleSection";
import { useTierAccess } from "@/hooks/useTierAccess";

interface SettingsViewProps {
  onOpenIntegrations: () => void;
  onOpenCSVUpload: () => void;
  onOpenWidgetGallery: () => void;
}

/**
 * Settings menu item
 */
interface SettingsItem {
  id: string;
  icon: React.ReactNode;
  label: string;
  description?: string;
  onClick: () => void;
  badge?: string;
  chevron?: boolean;
}

const SettingsMenuItem: React.FC<SettingsItem> = ({
  icon,
  label,
  description,
  onClick,
  badge,
  chevron = true,
}) => (
  <button
    onClick={onClick}
    className="flex w-full items-center gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm transition-colors active:bg-gray-50"
  >
    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
      {icon}
    </div>
    <div className="min-w-0 flex-1 text-left">
      <div className="flex items-center gap-2">
        <span className="font-medium text-gray-900">{label}</span>
        {badge && (
          <span className="rounded-full bg-primary-brand/10 px-2 py-0.5 text-xs font-medium text-primary-brand">
            {badge}
          </span>
        )}
      </div>
      {description && (
        <p className="truncate text-sm text-gray-500">{description}</p>
      )}
    </div>
    {chevron && (
      <svg
        className="h-5 w-5 flex-shrink-0 text-gray-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8.25 4.5l7.5 7.5-7.5 7.5"
        />
      </svg>
    )}
  </button>
);

/**
 * Data source status
 */
interface DataSource {
  id: string;
  name: string;
  status: "connected" | "disconnected" | "error";
  lastSync?: string;
}

const DataSourceItem: React.FC<{ source: DataSource }> = ({ source }) => {
  const statusColors = {
    connected: "bg-green-500",
    disconnected: "bg-gray-400",
    error: "bg-red-500",
  };

  const statusLabels = {
    connected: "Connected",
    disconnected: "Not connected",
    error: "Error",
  };

  return (
    <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
      <div className="flex items-center gap-3">
        <div
          className={`h-2 w-2 rounded-full ${statusColors[source.status]}`}
        />
        <span className="text-sm font-medium text-gray-900">{source.name}</span>
      </div>
      <div className="text-right">
        <span className="text-xs text-gray-500">
          {statusLabels[source.status]}
        </span>
        {source.lastSync && (
          <p className="text-xs text-gray-400">Last sync: {source.lastSync}</p>
        )}
      </div>
    </div>
  );
};

/**
 * Icons
 */
const IntegrationsIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
    />
  </svg>
);

const UploadIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
    />
  </svg>
);

const WidgetsIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
    />
  </svg>
);

const ExportIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
    />
  </svg>
);

const ScheduleIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  </svg>
);

const HistoryIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z"
    />
  </svg>
);

const HelpIcon = () => (
  <svg
    className="h-5 w-5"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={1.5}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z"
    />
  </svg>
);

/**
 * Settings View Component
 */
export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenIntegrations,
  onOpenCSVUpload,
  onOpenWidgetGallery,
}) => {
  const { isTierAtLeast, ready: tierReady } = useTierAccess();
  const canUseBatchTools = tierReady && isTierAtLeast("pro");
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchDataSources = async () => {
      try {
        const response = await fetch("/api/data-sources/status");
        if (response.ok) {
          const data = await response.json();
          setDataSources(
            (data.sources || []).map((s: any) => ({
              id: s.id,
              name: s.name,
              status: s.connected ? "connected" : "disconnected",
              lastSync: s.lastSync,
            }))
          );
        }
      } catch (err) {
        console.error("Failed to fetch data sources:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDataSources();
  }, []);

  const connectedCount = dataSources.filter(
    s => s.status === "connected"
  ).length;

  return (
    <div className="space-y-6">
      {/* Data & Integrations */}
      <CollapsibleSection title="Data & Integrations" defaultExpanded>
        <div className="space-y-3">
          <SettingsMenuItem
            id="integrations"
            icon={<IntegrationsIcon />}
            label="Connect Platforms"
            description="Google Ads, Meta, LinkedIn"
            onClick={onOpenIntegrations}
            badge={
              connectedCount > 0 ? `${connectedCount} connected` : undefined
            }
          />
          <SettingsMenuItem
            id="csv-upload"
            icon={<UploadIcon />}
            label="Upload CSV"
            description="Import your own data"
            onClick={onOpenCSVUpload}
          />
        </div>
      </CollapsibleSection>

      {/* Connected Sources Status */}
      {dataSources.length > 0 && (
        <CollapsibleSection
          title="Data Sources"
          itemCount={connectedCount}
          defaultExpanded={false}
        >
          <div className="space-y-2">
            {isLoading ? (
              <div className="animate-pulse space-y-2">
                <div className="h-12 rounded-lg bg-gray-100" />
                <div className="h-12 rounded-lg bg-gray-100" />
              </div>
            ) : (
              dataSources.map(source => (
                <DataSourceItem key={source.id} source={source} />
              ))
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Customize Dashboard */}
      <CollapsibleSection title="Customize" defaultExpanded>
        <div className="space-y-3">
          <SettingsMenuItem
            id="widgets"
            icon={<WidgetsIcon />}
            label="Widget Gallery"
            description="Add or remove dashboard widgets"
            onClick={onOpenWidgetGallery}
          />
        </div>
      </CollapsibleSection>

      {/* Scheduled Reports */}
      <CollapsibleSection title="Scheduled Reports" defaultExpanded={false}>
        <div className="space-y-3">
          <SettingsMenuItem
            id="schedules"
            icon={<ScheduleIcon />}
            label="Manage Schedules"
            description="Set up automated report delivery"
            onClick={() => (window.location.href = "/settings/exports")}
          />
          <SettingsMenuItem
            id="history"
            icon={<HistoryIcon />}
            label="Export History"
            description="View past report exports"
            onClick={() =>
              (window.location.href = "/settings/exports?tab=history")
            }
          />
        </div>
      </CollapsibleSection>

      {/* Export & Help */}
      <CollapsibleSection title="More" defaultExpanded={false}>
        <div className="space-y-3">
          {canUseBatchTools && (
            <SettingsMenuItem
              id="export"
              icon={<ExportIcon />}
              label="Export Report"
              description="Download your data as PDF"
              onClick={() => (window.location.href = "/batch")}
            />
          )}
          <SettingsMenuItem
            id="help"
            icon={<HelpIcon />}
            label="Help & Support"
            description="Get help with the dashboard"
            onClick={() => window.open("mailto:support@example.com", "_blank")}
          />
        </div>
      </CollapsibleSection>

      {/* App Info */}
      <div className="py-6 text-center text-xs text-gray-400">
        <p>FunnelLIFT AI Dashboard</p>
        <p className="mt-1">Version 2.0</p>
      </div>
    </div>
  );
};

export default SettingsView;

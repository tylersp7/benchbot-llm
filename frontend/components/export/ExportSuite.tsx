import React, { useState, useCallback } from "react";
import { useTierAccess } from "@/hooks/useTierAccess";
import { UpgradeCTA } from "@/components/UpgradeCTA";

interface ExportFormat {
  id: string;
  name: string;
  description: string;
  icon: string;
  endpoint: string;
  mimeType: string;
  extension: string;
}

const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: "pptx",
    name: "PowerPoint",
    description: "Professional presentation with charts and KPIs",
    icon: "📊",
    endpoint: "/api/generate-report-pptx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: ".pptx",
  },
  {
    id: "xlsx",
    name: "Excel",
    description: "Detailed spreadsheet with raw data",
    icon: "📈",
    endpoint: "/api/generate-report-xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: ".xlsx",
  },
  {
    id: "csv",
    name: "CSV",
    description: "Simple comma-separated values",
    icon: "📄",
    endpoint: "/api/generate-report-csv",
    mimeType: "text/csv",
    extension: ".csv",
  },
  {
    id: "json",
    name: "JSON",
    description: "Raw JSON data for developers",
    icon: "🔧",
    endpoint: "/api/generate-report-json",
    mimeType: "application/json",
    extension: ".json",
  },
];

interface ExportSuiteProps {
  report: Record<string, unknown>;
  clientName?: string;
  onExportStart?: () => void;
  onExportComplete?: (format: string) => void;
  onExportError?: (format: string, error: string) => void;
}

export function ExportSuite({
  report,
  clientName = "FunnelLIFT AI",
  onExportStart,
  onExportComplete,
  onExportError,
}: ExportSuiteProps) {
  const [exporting, setExporting] = useState<string | null>(null);
  const [recentExports, setRecentExports] = useState<
    { format: string; time: Date }[]
  >([]);
  const {
    canExportReports,
    getUpgradeCTA,
    loading: tierLoading,
  } = useTierAccess();

  // Hook must be defined before any conditional returns (Rules of Hooks)
  const handleExport = useCallback(
    async (format: ExportFormat) => {
      setExporting(format.id);
      onExportStart?.();

      try {
        const response = await fetch(format.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ report }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || "Export failed");
        }

        // Get the blob and download
        const blob = await response.blob();
        const filename = `${clientName}_${new Date().toISOString().split("T")[0]}_Report${format.extension}`;

        // Create download link
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        // Track export
        setRecentExports(prev => [
          { format: format.name, time: new Date() },
          ...prev.slice(0, 4),
        ]);

        onExportComplete?.(format.id);
      } catch (error) {
        console.error(`Export to ${format.name} failed:`, error);
        onExportError?.(format.id, (error as Error).message);
      } finally {
        setExporting(null);
      }
    },
    [report, clientName, onExportStart, onExportComplete, onExportError]
  );

  // Tier gate: show upgrade CTA if user cannot export reports
  if (tierLoading) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex animate-pulse flex-col items-center py-8">
          <div className="mb-4 h-8 w-8 rounded-full bg-gray-200 dark:bg-gray-700" />
          <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-700" />
        </div>
      </div>
    );
  }

  if (!canExportReports) {
    const cta = getUpgradeCTA("reports");
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
        <div className="py-8 text-center">
          <span className="mb-4 block text-4xl">📥</span>
          <h3 className="mb-2 text-lg font-semibold text-gray-900 dark:text-white">
            Export Reports
          </h3>
          <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
            Download your reports in PowerPoint, Excel, CSV, and JSON formats
          </p>
          {cta && (
            <UpgradeCTA
              feature="reports"
              title={cta.title}
              description={cta.description}
              targetTier={cta.targetTier}
              variant="card"
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          Export Report
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Download your report in various formats
        </p>
      </div>

      {/* Export Options Grid */}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {EXPORT_FORMATS.map(format => (
          <button
            key={format.id}
            onClick={() => handleExport(format)}
            disabled={exporting !== null}
            className={`rounded-lg border p-4 text-left transition-all ${
              exporting === format.id
                ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                : "border-gray-200 hover:border-blue-500 dark:border-gray-700 dark:hover:border-blue-400"
            } ${exporting !== null && exporting !== format.id ? "opacity-50" : ""}`}
          >
            <div className="mb-2 text-2xl">{format.icon}</div>
            <div className="font-medium text-gray-900 dark:text-white">
              {format.name}
            </div>
            <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {format.description}
            </div>
            {exporting === format.id && (
              <div className="mt-2 flex items-center text-xs text-blue-500">
                <div className="mr-2 h-3 w-3 animate-spin rounded-full border-b-2 border-blue-500" />
                Generating...
              </div>
            )}
          </button>
        ))}
      </div>

      {/* PowerPoint Preview Info */}
      <div className="mb-6 rounded-lg bg-blue-50 p-4 dark:bg-blue-900/20">
        <h4 className="mb-2 text-sm font-medium text-blue-900 dark:text-blue-100">
          📊 PowerPoint Presentation Includes:
        </h4>
        <ul className="space-y-1 text-sm text-blue-700 dark:text-blue-300">
          <li>• Title slide with client name and date range</li>
          <li>• Executive summary with AI-generated insights</li>
          <li>• KPI overview table with trends</li>
          <li>• Forecast charts with confidence intervals</li>
          <li>• Strategic recommendations with action items</li>
        </ul>
      </div>

      {/* Recent Exports */}
      {recentExports.length > 0 && (
        <div className="border-t border-gray-200 pt-4 dark:border-gray-700">
          <h4 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
            Recent Exports
          </h4>
          <div className="space-y-2">
            {recentExports.map((exp, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400"
              >
                <span>{exp.format}</span>
                <span>{exp.time.toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

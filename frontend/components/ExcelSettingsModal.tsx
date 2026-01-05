import React, { useState, useEffect, useCallback } from "react";
import {
  ExcelConfig,
  ExcelColumnConfig,
  ExcelBrandedHeader,
  ExcelBrandedFooter,
} from "../lib/report-dto";

// Default column configurations for each sheet
const DEFAULT_KPI_COLUMNS: ExcelColumnConfig[] = [
  { key: "report_id", visible: true },
  { key: "metric", visible: true },
  { key: "current_value", visible: true },
  { key: "previous_value", visible: true },
  { key: "change_fraction", visible: true },
  { key: "trend", visible: true },
  { key: "trend_arrow", visible: true },
  { key: "confidence_score", visible: true },
  { key: "confidence_level", visible: true },
  { key: "factors_volume", visible: false },
  { key: "factors_stability", visible: false },
  { key: "factors_recency", visible: false },
  { key: "factors_anomalies", visible: false },
  { key: "factors_backtest_quality", visible: false },
  { key: "factors_forecast_agreement", visible: false },
  { key: "reliability_flag", visible: true },
  { key: "reliability_codes", visible: false },
  { key: "reliability_levels", visible: false },
  { key: "reliability_note", visible: false },
];

const DEFAULT_FORECAST_COLUMNS: ExcelColumnConfig[] = [
  { key: "report_id", visible: true },
  { key: "metric", visible: true },
  { key: "horizon_days", visible: true },
  { key: "date", visible: true },
  { key: "q10", visible: true },
  { key: "q50", visible: true },
  { key: "q90", visible: true },
  { key: "backtest_sMAPE", visible: false },
  { key: "backtest_mae", visible: false },
  { key: "coverage_p90", visible: false },
  { key: "change_point", visible: false },
  { key: "anomaly", visible: false },
  { key: "reliability_flag", visible: true },
  { key: "reliability_codes", visible: false },
  { key: "reliability_levels", visible: false },
];

const DEFAULT_REC_COLUMNS: ExcelColumnConfig[] = [
  { key: "report_id", visible: true },
  { key: "horizon", visible: true },
  { key: "title", visible: true },
  { key: "actions", visible: true },
  { key: "success_metric", visible: true },
  { key: "confidence_score", visible: true },
  { key: "confidence_level", visible: true },
];

const COLUMN_LABELS: Record<string, string> = {
  report_id: "Report ID",
  metric: "Metric",
  current_value: "Current Value",
  previous_value: "Previous Value",
  change_fraction: "Change %",
  trend: "Trend",
  trend_arrow: "Trend Arrow",
  confidence_score: "Confidence Score",
  confidence_level: "Confidence Level",
  factors_volume: "Volume Factor",
  factors_stability: "Stability Factor",
  factors_recency: "Recency Factor",
  factors_anomalies: "Anomaly Penalty",
  factors_backtest_quality: "Backtest Quality",
  factors_forecast_agreement: "Forecast Agreement",
  reliability_flag: "Reliability Flag",
  reliability_codes: "Reliability Codes",
  reliability_levels: "Reliability Levels",
  reliability_note: "Reliability Note",
  horizon_days: "Horizon (Days)",
  date: "Date",
  q10: "Q10 (Low)",
  q50: "Q50 (Median)",
  q90: "Q90 (High)",
  backtest_sMAPE: "Backtest sMAPE",
  backtest_mae: "Backtest MAE",
  coverage_p90: "Coverage P90",
  change_point: "Change Point",
  anomaly: "Anomaly",
  horizon: "Horizon",
  title: "Title",
  actions: "Actions",
  success_metric: "Success Metric",
};

interface ExcelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ExcelSettingsModal({
  isOpen,
  onClose,
}: ExcelSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<
    "general" | "columns" | "branding"
  >("general");
  const [config, setConfig] = useState<ExcelConfig>({
    themeColor: "#EFF6FF",
    sections: {
      meta: true,
      kpis: true,
      forecasts: true,
      recommendations: true,
      quality: true,
    },
    columnConfig: {
      kpis: DEFAULT_KPI_COLUMNS,
      forecasts: DEFAULT_FORECAST_COLUMNS,
      recommendations: DEFAULT_REC_COLUMNS,
    },
    brandedHeader: {
      showLogo: false,
      showDate: true,
    },
    brandedFooter: {
      tagline: "Powered by FunnelLift",
      showPageNumbers: true,
      confidential: false,
    },
  });
  const [loading, setLoading] = useState(false);
  const [selectedSheet, setSelectedSheet] = useState<
    "kpis" | "forecasts" | "recommendations"
  >("kpis");

  useEffect(() => {
    if (isOpen) {
      fetch("/api/org/settings")
        .then(res => res.json())
        .then(data => {
          if (data.settings?.excel_config) {
            const savedConfig = data.settings.excel_config;
            setConfig(prev => ({
              ...prev,
              ...savedConfig,
              sections: { ...prev.sections, ...savedConfig.sections },
              columnConfig: {
                ...prev.columnConfig,
                ...savedConfig.columnConfig,
              },
              brandedHeader: {
                ...prev.brandedHeader,
                ...savedConfig.brandedHeader,
              },
              brandedFooter: {
                ...prev.brandedFooter,
                ...savedConfig.brandedFooter,
              },
            }));
          }
        })
        .catch(err => console.error("Failed to load settings", err));
    }
  }, [isOpen]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await fetch("/api/org/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ excel_config: config }),
      });
      onClose();
    } catch {
      alert("Failed to save settings");
    } finally {
      setLoading(false);
    }
  };

  const toggleColumn = useCallback(
    (sheet: "kpis" | "forecasts" | "recommendations", key: string) => {
      setConfig(prev => {
        const columns = prev.columnConfig?.[sheet] || [];
        const updatedColumns = columns.map(col =>
          col.key === key ? { ...col, visible: !col.visible } : col
        );
        return {
          ...prev,
          columnConfig: {
            ...prev.columnConfig,
            [sheet]: updatedColumns,
          },
        };
      });
    },
    []
  );

  const moveColumn = useCallback(
    (
      sheet: "kpis" | "forecasts" | "recommendations",
      fromIdx: number,
      toIdx: number
    ) => {
      setConfig(prev => {
        const columns = [...(prev.columnConfig?.[sheet] || [])];
        const [removed] = columns.splice(fromIdx, 1);
        columns.splice(toIdx, 0, removed);
        return {
          ...prev,
          columnConfig: {
            ...prev.columnConfig,
            [sheet]: columns,
          },
        };
      });
    },
    []
  );

  if (!isOpen) return null;

  const currentColumns = config.columnConfig?.[selectedSheet] || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-xl font-bold">Excel Export Settings</h2>

        {/* Tab Navigation */}
        <div className="mb-4 flex border-b">
          {(["general", "columns", "branding"] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium capitalize ${
                activeTab === tab
                  ? "border-b-2 border-blue-600 text-blue-600"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* General Tab */}
        {activeTab === "general" && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Header Theme Color
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="color"
                  value={config.themeColor || "#EFF6FF"}
                  onChange={e =>
                    setConfig({ ...config, themeColor: e.target.value })
                  }
                  className="h-10 w-20 rounded border p-1"
                />
                <span className="text-sm text-gray-500">
                  {config.themeColor}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Include Sections
              </label>
              <div className="space-y-2">
                {[
                  "meta",
                  "kpis",
                  "forecasts",
                  "recommendations",
                  "quality",
                ].map(section => (
                  <label key={section} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={
                        config.sections?.[
                          section as keyof typeof config.sections
                        ] !== false
                      }
                      onChange={e =>
                        setConfig({
                          ...config,
                          sections: {
                            ...config.sections,
                            [section]: e.target.checked,
                          },
                        })
                      }
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span className="text-sm capitalize text-gray-700">
                      {section === "meta"
                        ? "Report Metadata"
                        : section === "kpis"
                          ? "KPIs"
                          : section === "quality"
                            ? "Quality & Methodology"
                            : section}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Columns Tab */}
        {activeTab === "columns" && (
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Select Sheet
              </label>
              <select
                value={selectedSheet}
                onChange={e =>
                  setSelectedSheet(
                    e.target.value as "kpis" | "forecasts" | "recommendations"
                  )
                }
                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="kpis">KPIs</option>
                <option value="forecasts">Forecasts</option>
                <option value="recommendations">Recommendations</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Column Visibility & Order
              </label>
              <p className="mb-2 text-xs text-gray-500">
                Check to include column. Use arrows to reorder.
              </p>
              <div className="max-h-64 divide-y overflow-y-auto rounded border">
                {currentColumns.map((col, idx) => (
                  <div
                    key={col.key}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      checked={col.visible}
                      onChange={() => toggleColumn(selectedSheet, col.key)}
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span className="flex-1 text-sm text-gray-700">
                      {COLUMN_LABELS[col.key] || col.key}
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() =>
                          idx > 0 && moveColumn(selectedSheet, idx, idx - 1)
                        }
                        disabled={idx === 0}
                        className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                        title="Move up"
                      >
                        <span className="text-xs">^</span>
                      </button>
                      <button
                        onClick={() =>
                          idx < currentColumns.length - 1 &&
                          moveColumn(selectedSheet, idx, idx + 1)
                        }
                        disabled={idx === currentColumns.length - 1}
                        className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                        title="Move down"
                      >
                        <span className="text-xs">v</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Branding Tab */}
        {activeTab === "branding" && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-sm font-medium text-gray-700">
                Header Settings
              </h3>
              <div className="space-y-2 pl-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.brandedHeader?.showLogo ?? false}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedHeader: {
                          ...config.brandedHeader,
                          showLogo: e.target.checked,
                        },
                      })
                    }
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="text-sm text-gray-700">
                    Show organization logo
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.brandedHeader?.showDate ?? true}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedHeader: {
                          ...config.brandedHeader,
                          showDate: e.target.checked,
                        },
                      })
                    }
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="text-sm text-gray-700">
                    Show generation date
                  </span>
                </label>
                <div>
                  <label className="mb-1 block text-xs text-gray-500">
                    Custom Title (optional)
                  </label>
                  <input
                    type="text"
                    value={config.brandedHeader?.title || ""}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedHeader: {
                          ...config.brandedHeader,
                          title: e.target.value || undefined,
                        },
                      })
                    }
                    placeholder="Report - {client_name}"
                    className="w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-medium text-gray-700">
                Footer Settings
              </h3>
              <div className="space-y-2 pl-2">
                <div>
                  <label className="mb-1 block text-xs text-gray-500">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={config.brandedFooter?.tagline || ""}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedFooter: {
                          ...config.brandedFooter,
                          tagline: e.target.value || undefined,
                        },
                      })
                    }
                    placeholder="Powered by FunnelLift"
                    className="w-full rounded border border-gray-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.brandedFooter?.showPageNumbers ?? true}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedFooter: {
                          ...config.brandedFooter,
                          showPageNumbers: e.target.checked,
                        },
                      })
                    }
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="text-sm text-gray-700">
                    Show page numbers when printed
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.brandedFooter?.confidential ?? false}
                    onChange={e =>
                      setConfig({
                        ...config,
                        brandedFooter: {
                          ...config.brandedFooter,
                          confidential: e.target.checked,
                        },
                      })
                    }
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="text-sm text-gray-700">
                    Add confidentiality notice
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={loading}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}

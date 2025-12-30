import React from "react";

interface DataWarning {
  type?: string;
  severity?: string;
  message: string;
  affected_metrics?: string[];
}

interface DataWarningsProps {
  warnings: DataWarning[];
}

export default function DataWarnings({ warnings }: DataWarningsProps) {
  if (!warnings || warnings.length === 0) return null;

  const getSeverityIcon = (severity?: string): string => {
    switch (severity) {
      case "high":
        return "🔴";
      case "medium":
        return "🟡";
      case "low":
        return "🟢";
      default:
        return "⚪";
    }
  };

  const getSeverityColor = (severity?: string): string => {
    switch (severity) {
      case "high":
        return "bg-red-50 border-red-200 text-red-800";
      case "medium":
        return "bg-yellow-50 border-yellow-200 text-yellow-800";
      case "low":
        return "bg-blue-50 border-blue-200 text-blue-800";
      default:
        return "bg-gray-50 border-gray-200 text-gray-800";
    }
  };

  const getTypeLabel = (type?: string): string => {
    switch (type) {
      case "low_sample":
        return "Low Sample Size";
      case "anomaly":
        return "Data Anomaly";
      case "tracking_issue":
        return "Tracking Issue";
      default:
        return "Warning";
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
        <span>⚠️</span>
        Data Quality Warnings
      </h3>

      <div className="space-y-2">
        {warnings.map((warning, index) => (
          <div
            key={index}
            className={`rounded-lg border p-4 ${getSeverityColor(warning.severity)}`}
          >
            <div className="flex items-start gap-3">
              <span
                className="flex-shrink-0 text-xl"
                aria-label={warning.severity ?? "info"}
              >
                {getSeverityIcon(warning.severity)}
              </span>

              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide">
                    {getTypeLabel(warning.type)}
                  </span>
                  {warning.severity && (
                    <span className="text-xs opacity-75">
                      ({warning.severity} priority)
                    </span>
                  )}
                </div>

                <p className="font-medium">{warning.message}</p>

                {(() => {
                  const affected = warning.affected_metrics;
                  if (!affected || affected.length === 0) return null;
                  return (
                    <div className="mt-2 text-sm opacity-90">
                      <span className="font-semibold">Affects:</span>{" "}
                      {affected.map((metric, i) => (
                        <span key={i}>
                          <code className="rounded bg-white bg-opacity-50 px-1 py-0.5">
                            {metric}
                          </code>
                          {i < affected.length - 1 && ", "}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

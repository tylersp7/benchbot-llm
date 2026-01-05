import React from "react";

interface QualityFlag {
  scope: string;
  metric?: string | null;
  severity: string;
  reason: string;
}

interface QualityFlagsProps {
  flags?: QualityFlag[];
}

const severityLabel: Record<string, string> = {
  block: "Critical",
  warn: "Warning",
  info: "Info",
};

const severityColor: Record<string, string> = {
  block: "bg-red-100 text-red-800 border-red-200",
  warn: "bg-yellow-100 text-yellow-800 border-yellow-200",
  info: "bg-blue-100 text-blue-800 border-blue-200",
};

const QualityFlags: React.FC<QualityFlagsProps> = ({ flags }) => {
  if (!flags || flags.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3" data-pdf-exclude>
      <h3 className="text-sm font-semibold text-red-900">Data Quality Flags</h3>
      <ul className="space-y-2 text-sm">
        {flags.map((flag, index) => {
          const badgeClass =
            severityColor[flag.severity] ??
            "bg-gray-100 text-gray-700 border-gray-200";
          return (
            <li
              key={`dq-flag-${index}`}
              className="flex flex-col rounded-lg border border-red-200 bg-red-50 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                >
                  {severityLabel[flag.severity] ?? flag.severity}
                </span>
                <span className="text-xs text-red-700">
                  Scope: {flag.scope}
                  {flag.metric ? ` · Metric: ${flag.metric}` : ""}
                </span>
              </div>
              <p className="mt-1 text-sm text-red-800">{flag.reason}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default QualityFlags;

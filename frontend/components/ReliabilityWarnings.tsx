import React from "react";
import type { ReliabilityWarning } from "../lib/report-dto";

const LEVEL_META: Record<
  ReliabilityWarning["level"],
  { icon: string; classes: string }
> = {
  info: { icon: "ℹ️", classes: "border-blue-200 bg-blue-50 text-blue-900" },
  caution: {
    icon: "⚠️",
    classes: "border-amber-200 bg-amber-50 text-amber-900",
  },
  critical: { icon: "⛔", classes: "border-red-200 bg-red-50 text-red-900" },
};

interface ReliabilityWarningsProps {
  warnings: ReliabilityWarning[];
}

export default function ReliabilityWarnings({
  warnings,
}: ReliabilityWarningsProps) {
  if (!warnings || warnings.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-2 text-lg font-semibold text-amber-900">
        <span>🛡️</span>
        Data Reliability Notices
      </h3>

      <div className="space-y-2">
        {warnings.map((warning, index) => {
          const meta = LEVEL_META[warning.level] ?? LEVEL_META.caution;
          const details =
            warning.details && Object.keys(warning.details).length > 0
              ? Object.entries(warning.details)
                  .map(([key, value]) => `${key}: ${String(value)}`)
                  .join(" • ")
              : null;

          return (
            <div
              key={`${warning.code}-${index}`}
              className={`rounded-lg border p-3 text-sm ${meta.classes}`}
            >
              <div className="flex items-start gap-3">
                <span className="text-xl">{meta.icon}</span>
                <div className="space-y-1">
                  <div className="font-semibold">{warning.message}</div>
                  {details && (
                    <div className="text-xs opacity-80">{details}</div>
                  )}
                  <div className="text-xs uppercase tracking-wide text-amber-700">
                    Code: {warning.code}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

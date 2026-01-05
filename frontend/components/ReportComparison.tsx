import React from "react";
import { ClientReportV2, formatMetricValue } from "../lib/report-dto";

interface ReportComparisonProps {
  reportA: ClientReportV2; // Older report (baseline)
  reportB: ClientReportV2; // Newer report (current)
  onClose: () => void;
}

export default function ReportComparison({
  reportA,
  reportB,
  onClose,
}: ReportComparisonProps) {
  // Align metrics
  const metricsA = new Map(reportA.high_level.map(m => [m.label, m]));
  const metricsB = new Map(reportB.high_level.map(m => [m.label, m]));

  const allLabels = Array.from(
    new Set([...metricsA.keys(), ...metricsB.keys()])
  );

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">Report Comparison</h2>
        <button
          onClick={onClose}
          className="text-sm text-gray-600 hover:text-gray-900"
        >
          Close Comparison
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-gray-700">
          <thead className="bg-gray-50 text-xs uppercase text-gray-700">
            <tr>
              <th className="px-4 py-3">Metric</th>
              <th className="px-4 py-3">
                {reportA.period_label}
                <div className="text-xs font-normal text-gray-500">
                  {reportA.period_dates.current}
                </div>
              </th>
              <th className="px-4 py-3">
                {reportB.period_label}
                <div className="text-xs font-normal text-gray-500">
                  {reportB.period_dates.current}
                </div>
              </th>
              <th className="px-4 py-3">Delta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {allLabels.map(label => {
              const mA = metricsA.get(label);
              const mB = metricsB.get(label);

              const valA = mA?.current ?? null;
              const valB = mB?.current ?? null;

              let delta = null;
              let deltaPct = null;

              if (valA !== null && valB !== null) {
                delta = valB - valA;
                if (valA !== 0) {
                  deltaPct = (delta / Math.abs(valA)) * 100;
                }
              }

              const isPositive = deltaPct !== null && deltaPct > 0;
              const isNegative = deltaPct !== null && deltaPct < 0;

              // Simplistic sentiment: usually up is green, but for CPA/CPL down is green.
              // We'll stick to mathematical delta for now or use generic colors.
              const deltaColor = isPositive
                ? "text-green-600"
                : isNegative
                  ? "text-red-600"
                  : "text-gray-600";

              return (
                <tr key={label} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{label}</td>
                  <td className="px-4 py-3">
                    {formatMetricValue(label, valA)}
                  </td>
                  <td className="px-4 py-3 font-semibold">
                    {formatMetricValue(label, valB)}
                  </td>
                  <td className={`px-4 py-3 ${deltaColor}`}>
                    {deltaPct !== null ? (
                      <>
                        {isPositive ? "+" : ""}
                        {deltaPct.toFixed(1)}%
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

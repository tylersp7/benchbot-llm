import React from "react";

interface ColumnMappingRowProps {
  csvHeader: string;
  sampleValue: string;
  availableMetrics: string[];
  selectedMetric: string;
  onMetricChange: (csvHeader: string, selectedMetric: string) => void;
}

export const ColumnMappingRow: React.FC<ColumnMappingRowProps> = ({
  csvHeader,
  sampleValue,
  availableMetrics,
  selectedMetric,
  onMetricChange,
}) => {
  return (
    <div className="grid grid-cols-3 items-center gap-4 border-b border-gray-100 py-2 last:border-b-0">
      <div className="font-medium text-gray-700">{csvHeader}</div>
      <div className="truncate text-gray-500">{sampleValue}</div>
      <select
        className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
        value={selectedMetric}
        onChange={e => onMetricChange(csvHeader, e.target.value)}
      >
        <option value="">-- Select Metric --</option>
        {availableMetrics.map(metric => (
          <option key={metric} value={metric}>
            {metric.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
          </option>
        ))}
      </select>
    </div>
  );
};

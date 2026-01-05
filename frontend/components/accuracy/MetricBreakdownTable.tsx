/**
 * MetricBreakdownTable
 *
 * Displays detailed accuracy metrics in a sortable, paginated table.
 */

import React, { useState, useMemo } from "react";
import type { AccuracyMetricPoint } from "@/types/accuracy-report";

interface MetricBreakdownTableProps {
  dataPoints: AccuracyMetricPoint[];
  className?: string;
}

type SortField = "date" | "smape" | "mape" | "intervalCoverage" | "sampleCount";
type SortDirection = "asc" | "desc";

const ROWS_PER_PAGE = 10;

/**
 * Get badge color based on sMAPE value
 */
function getSmapeBadge(smape: number): { color: string; label: string } {
  if (smape < 20)
    return { color: "bg-green-100 text-green-800", label: "Good" };
  if (smape < 40)
    return { color: "bg-yellow-100 text-yellow-800", label: "Fair" };
  return { color: "bg-red-100 text-red-800", label: "Poor" };
}

/**
 * Get badge color based on coverage value
 */
function getCoverageBadge(coverage: number): string {
  if (coverage >= 70 && coverage <= 95) return "text-green-600";
  if (coverage >= 60) return "text-yellow-600";
  return "text-red-600";
}

export function MetricBreakdownTable({
  dataPoints,
  className = "",
}: MetricBreakdownTableProps) {
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [currentPage, setCurrentPage] = useState(1);

  // Sort data
  const sortedData = useMemo(() => {
    const sorted = [...dataPoints].sort((a, b) => {
      let aVal: number | string = a[sortField];
      let bVal: number | string = b[sortField];

      if (sortField === "date") {
        aVal = new Date(a.date).getTime();
        bVal = new Date(b.date).getTime();
      }

      if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [dataPoints, sortField, sortDirection]);

  // Paginate
  const totalPages = Math.ceil(sortedData.length / ROWS_PER_PAGE);
  const paginatedData = sortedData.slice(
    (currentPage - 1) * ROWS_PER_PAGE,
    currentPage * ROWS_PER_PAGE
  );

  // Handle sort click
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
    setCurrentPage(1);
  };

  // Sort indicator
  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <span className="ml-1 text-gray-300">&#8597;</span>;
    }
    return (
      <span className="ml-1 text-blue-600">
        {sortDirection === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  if (!dataPoints || dataPoints.length === 0) {
    return (
      <div
        className={`rounded-lg bg-gray-50 py-12 text-center text-gray-500 ${className}`}
      >
        No accuracy data available
      </div>
    );
  }

  return (
    <div className={`rounded-lg border border-gray-200 bg-white ${className}`}>
      <div className="border-b border-gray-200 px-6 py-4">
        <h4 className="text-md font-medium text-gray-900">Detailed Metrics</h4>
        <p className="mt-1 text-sm text-gray-500">
          Click column headers to sort
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                scope="col"
                className="cursor-pointer px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                onClick={() => handleSort("date")}
              >
                Date <SortIcon field="date" />
              </th>
              <th
                scope="col"
                className="cursor-pointer px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                onClick={() => handleSort("smape")}
              >
                sMAPE <SortIcon field="smape" />
              </th>
              <th
                scope="col"
                className="cursor-pointer px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                onClick={() => handleSort("mape")}
              >
                MAPE <SortIcon field="mape" />
              </th>
              <th
                scope="col"
                className="cursor-pointer px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                onClick={() => handleSort("intervalCoverage")}
              >
                Coverage <SortIcon field="intervalCoverage" />
              </th>
              <th
                scope="col"
                className="cursor-pointer px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:bg-gray-100"
                onClick={() => handleSort("sampleCount")}
              >
                Samples <SortIcon field="sampleCount" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {paginatedData.map((point, idx) => {
              const smapeBadge = getSmapeBadge(point.smape);
              return (
                <tr key={`${point.date}-${idx}`} className="hover:bg-gray-50">
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900">
                    {new Date(point.date).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${smapeBadge.color}`}
                    >
                      {point.smape.toFixed(1)}%
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                    {point.mape.toFixed(1)}%
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm">
                    <span className={getCoverageBadge(point.intervalCoverage)}>
                      {point.intervalCoverage.toFixed(1)}%
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                    {point.sampleCount.toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-gray-200 px-6 py-4">
          <div className="text-sm text-gray-500">
            Showing {(currentPage - 1) * ROWS_PER_PAGE + 1} to{" "}
            {Math.min(currentPage * ROWS_PER_PAGE, sortedData.length)} of{" "}
            {sortedData.length} results
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="rounded-md border px-3 py-1 text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span className="px-3 py-1 text-sm text-gray-600">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="rounded-md border px-3 py-1 text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default MetricBreakdownTable;

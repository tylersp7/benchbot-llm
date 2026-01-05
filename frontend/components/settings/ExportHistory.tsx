"use client";

import React, { useState, useEffect, useCallback } from "react";
import type {
  ExportHistoryRecord,
  ExportFormat,
  ExportStatus,
} from "@/types/schedules";

// Status badge component
const StatusBadge = ({ status }: { status: ExportStatus }) => {
  const config: Record<ExportStatus, { label: string; color: string }> = {
    pending: { label: "Pending", color: "bg-yellow-100 text-yellow-700" },
    generating: { label: "Generating", color: "bg-blue-100 text-blue-700" },
    sent: { label: "Sent", color: "bg-green-100 text-green-700" },
    failed: { label: "Failed", color: "bg-red-100 text-red-700" },
  };
  const { label, color } = config[status] || {
    label: status,
    color: "bg-gray-100 text-gray-700",
  };
  return (
    <span className={`rounded px-2 py-1 text-xs font-medium ${color}`}>
      {label}
    </span>
  );
};

// Format badge component
const FormatBadge = ({ format }: { format: ExportFormat }) => {
  const colors: Record<ExportFormat, string> = {
    pdf: "bg-red-100 text-red-700",
    xlsx: "bg-green-100 text-green-700",
    pptx: "bg-orange-100 text-orange-700",
    csv: "bg-blue-100 text-blue-700",
  };
  return (
    <span
      className={`rounded px-2 py-1 text-xs font-medium ${colors[format] || "bg-gray-100 text-gray-700"}`}
    >
      {format.toUpperCase()}
    </span>
  );
};

// Format file size
const formatFileSize = (bytes: number | null): string => {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Export row component
const ExportRow = ({ record }: { record: ExportHistoryRecord }) => {
  const [showError, setShowError] = useState(false);

  return (
    <>
      <tr className="hover:bg-gray-50">
        <td className="px-4 py-4">
          <div>
            <div className="font-medium text-gray-900">
              {record.schedule_name || "Manual Export"}
            </div>
            <div className="text-sm text-gray-500">
              {new Date(record.created_at).toLocaleString()}
            </div>
          </div>
        </td>
        <td className="px-4 py-4">
          <FormatBadge format={record.format as ExportFormat} />
        </td>
        <td className="px-4 py-4">
          <StatusBadge status={record.status} />
          {record.status === "failed" && record.error_message && (
            <button
              onClick={() => setShowError(!showError)}
              className="ml-2 text-xs text-red-500 hover:text-red-700"
            >
              {showError ? "Hide" : "View"} error
            </button>
          )}
        </td>
        <td className="px-4 py-4 text-sm text-gray-500">
          <div className="flex max-w-xs flex-wrap gap-1">
            {record.recipients.slice(0, 2).map((email, i) => (
              <span key={i} className="truncate">
                {email}
              </span>
            ))}
            {record.recipients.length > 2 && (
              <span className="text-gray-400">
                +{record.recipients.length - 2}
              </span>
            )}
          </div>
        </td>
        <td className="px-4 py-4 text-sm text-gray-500">
          {formatFileSize(record.file_size_bytes)}
        </td>
        <td className="px-4 py-4 text-sm text-gray-500">
          {record.sent_at ? new Date(record.sent_at).toLocaleString() : "-"}
        </td>
      </tr>
      {showError && record.error_message && (
        <tr className="bg-red-50">
          <td colSpan={6} className="px-4 py-3 text-sm text-red-700">
            <strong>Error:</strong> {record.error_message}
          </td>
        </tr>
      )}
    </>
  );
};

// Filter component
const Filters = ({
  filters,
  onChange,
}: {
  filters: { format?: ExportFormat; status?: ExportStatus };
  onChange: (filters: { format?: ExportFormat; status?: ExportStatus }) => void;
}) => {
  return (
    <div className="flex gap-4 border-b bg-gray-50 p-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-500">
          Format
        </label>
        <select
          value={filters.format || ""}
          onChange={e =>
            onChange({
              ...filters,
              format: (e.target.value || undefined) as ExportFormat,
            })
          }
          className="rounded border px-3 py-1.5 text-sm"
        >
          <option value="">All formats</option>
          <option value="pdf">PDF</option>
          <option value="xlsx">Excel</option>
          <option value="pptx">PowerPoint</option>
          <option value="csv">CSV</option>
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-500">
          Status
        </label>
        <select
          value={filters.status || ""}
          onChange={e =>
            onChange({
              ...filters,
              status: (e.target.value || undefined) as ExportStatus,
            })
          }
          className="rounded border px-3 py-1.5 text-sm"
        >
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="pending">Pending</option>
        </select>
      </div>
      {(filters.format || filters.status) && (
        <div className="flex items-end">
          <button
            onClick={() => onChange({})}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
};

// Pagination component
const Pagination = ({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) => {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between border-t px-4 py-3">
      <div className="text-sm text-gray-500">
        Showing {(page - 1) * pageSize + 1} - {Math.min(page * pageSize, total)}{" "}
        of {total}
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          className="rounded border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <button
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          className="rounded border px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
};

// Main component
export const ExportHistory = () => {
  const [exports, setExports] = useState<ExportHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<{
    format?: ExportFormat;
    status?: ExportStatus;
  }>({});
  const pageSize = 20;

  const fetchExports = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      if (filters.format) params.set("format", filters.format);
      if (filters.status) params.set("status", filters.status);

      const response = await fetch(`/api/export-history?${params}`);
      if (!response.ok) throw new Error("Failed to fetch export history");
      const data = await response.json();
      setExports(data.exports || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    fetchExports();
  }, [fetchExports]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [filters]);

  if (isLoading && exports.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <p className="mt-4 text-gray-500">Loading export history...</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-white">
      <div className="border-b p-6">
        <h2 className="text-xl font-semibold text-gray-900">Export History</h2>
        <p className="mt-1 text-sm text-gray-500">
          View past report exports and their delivery status.
        </p>
      </div>

      {error && (
        <div className="mx-6 mt-4 flex justify-between rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-700"
          >
            Dismiss
          </button>
        </div>
      )}

      <Filters filters={filters} onChange={setFilters} />

      {exports.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Export
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Format
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Recipients
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Size
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Sent At
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {exports.map(record => (
                  <ExportRow key={record.id} record={record} />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onChange={setPage}
          />
        </>
      ) : (
        <div className="p-8 text-center text-gray-500">
          <div className="mb-2 text-4xl">📋</div>
          <p>No export history yet.</p>
          <p className="mt-1 text-sm">
            {filters.format || filters.status
              ? "Try adjusting your filters."
              : "Exported reports will appear here."}
          </p>
        </div>
      )}
    </div>
  );
};

export default ExportHistory;

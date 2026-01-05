import { useState } from "react";
import useSWR from "swr";
import { getProviderByDataSourceType } from "@/lib/provider-registry";

interface SyncSummary {
  source: string;
  status: string;
  lastSyncAt: string | null;
  lastEvent: string | null;
  lastEventAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  retryHint: string | null;
}

interface SyncLog {
  org_provider_connection_id: string;
  event_type: string;
  details: Record<string, unknown> | null;
  timestamp: string;
}

interface StatusResponse {
  ok: boolean;
  summaries: SyncSummary[];
  logs: SyncLog[];
}

type FetchError = Error & { status?: number };

const fetcher = async (url: string): Promise<StatusResponse> => {
  const response = await fetch(url);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status})`
    ) as FetchError;
    error.status = response.status;
    throw error;
  }

  return payload as StatusResponse;
};

const formatRelativeTime = (timestamp: string | null): string => {
  if (!timestamp) return "Never";
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
};

const StatusBadge = ({ status }: { status: string }) => {
  const config: Record<string, { bg: string; text: string; label: string }> = {
    active: { bg: "bg-green-100", text: "text-green-700", label: "Active" },
    error: { bg: "bg-red-100", text: "text-red-700", label: "Error" },
    pending: { bg: "bg-yellow-100", text: "text-yellow-700", label: "Pending" },
    disconnected: {
      bg: "bg-gray-100",
      text: "text-gray-700",
      label: "Disconnected",
    },
  };
  const { bg, text, label } = config[status] || config.disconnected;

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${bg} ${text}`}
    >
      {label}
    </span>
  );
};

const SyncStatusCard = () => {
  const { data, error, isLoading, mutate } = useSWR<StatusResponse, FetchError>(
    "/api/data-sources/status",
    fetcher,
    { revalidateOnFocus: false }
  );
  const [syncing, setSyncing] = useState(false);
  const unauthorized = error?.status === 401 || error?.status === 403;

  const handleSyncAll = async () => {
    try {
      setSyncing(true);
      const response = await fetch("/api/data-sources/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : `Sync failed (${response.status})`
        );
      }
      await mutate();
    } catch (err) {
      console.error("[SyncStatusCard] Sync failed", err);
    } finally {
      setSyncing(false);
    }
  };

  if (unauthorized) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-500">
        Admin access required to view sync status.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border bg-white p-4">
        <div className="animate-pulse space-y-3">
          <div className="h-4 w-1/3 rounded bg-gray-200" />
          <div className="h-20 rounded bg-gray-100" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Failed to load sync status: {error.message}
      </div>
    );
  }

  const summaries = data?.summaries ?? [];
  const logs = data?.logs ?? [];

  // Get provider metadata for display
  const enrichedSummaries = summaries.map(s => {
    const provider = getProviderByDataSourceType(s.source);
    return {
      ...s,
      displayName: provider?.name || s.source,
      icon: provider?.icon || "📦",
    };
  });

  const activeCount = summaries.filter(s => s.status === "active").length;
  const errorCount = summaries.filter(s => s.status === "error").length;

  return (
    <div className="space-y-4">
      {/* Provider Status Grid */}
      <div className="rounded-xl border bg-white">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h3 className="text-base font-semibold">Data Source Sync Status</h3>
            <p className="text-xs text-gray-500">
              {activeCount} active
              {errorCount > 0 && `, ${errorCount} with errors`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => mutate()}
              className="text-sm text-blue-600 hover:underline"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncing || summaries.length === 0}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {syncing ? "Syncing..." : "Sync All"}
            </button>
          </div>
        </div>

        {summaries.length === 0 ? (
          <div className="p-4 text-center text-sm text-gray-500">
            No data sources connected yet.
          </div>
        ) : (
          <div className="divide-y">
            {enrichedSummaries.map(summary => (
              <div key={summary.source} className="px-4 py-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{summary.icon}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {summary.displayName}
                        </span>
                        <StatusBadge status={summary.status} />
                      </div>
                      <div className="text-xs text-gray-500">
                        Last sync: {formatRelativeTime(summary.lastSyncAt)}
                        {summary.lastSuccessAt &&
                          summary.lastSyncAt !== summary.lastSuccessAt && (
                            <span className="ml-2">
                              (Last success:{" "}
                              {formatRelativeTime(summary.lastSuccessAt)})
                            </span>
                          )}
                      </div>
                    </div>
                  </div>
                </div>

                {summary.status === "error" && summary.lastErrorMessage && (
                  <div className="ml-9 mt-2 rounded bg-red-50 px-3 py-2 text-xs text-red-700">
                    <span className="font-medium">Error:</span>{" "}
                    {summary.lastErrorMessage}
                    {summary.retryHint && (
                      <span className="ml-1 text-red-600">
                        ({summary.retryHint})
                      </span>
                    )}
                  </div>
                )}

                {summary.status === "pending" && summary.retryHint && (
                  <div className="ml-9 mt-2 rounded bg-yellow-50 px-3 py-2 text-xs text-yellow-700">
                    {summary.retryHint}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Sync Events */}
      <div className="rounded-xl border bg-white">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-base font-semibold">Recent Sync Events</h3>
          <span className="text-xs text-gray-500">{logs.length} events</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-4 text-center text-sm text-gray-500">
            No sync events recorded yet.
          </div>
        ) : (
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Event</th>
                  <th className="px-4 py-2 text-left font-medium">Time</th>
                  <th className="px-4 py-2 text-left font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.slice(0, 20).map((log, idx) => {
                  const eventConfig: Record<
                    string,
                    { icon: string; color: string }
                  > = {
                    sync_start: { icon: "🔄", color: "text-blue-600" },
                    sync_success: { icon: "✓", color: "text-green-600" },
                    sync_error: { icon: "✗", color: "text-red-600" },
                  };
                  const { icon, color } = eventConfig[log.event_type] || {
                    icon: "•",
                    color: "text-gray-600",
                  };
                  const details = log.details;
                  const detailText = details
                    ? (details.message as string) ||
                      (details.raw_rows_ingested
                        ? `${details.raw_rows_ingested} rows`
                        : "") ||
                      (details.error as string) ||
                      ""
                    : "";

                  return (
                    <tr
                      key={`${log.org_provider_connection_id}-${idx}`}
                      className="hover:bg-gray-50"
                    >
                      <td className={`px-4 py-2 ${color}`}>
                        <span className="mr-1">{icon}</span>
                        {log.event_type.replace("sync_", "")}
                      </td>
                      <td className="px-4 py-2 text-gray-500">
                        {formatRelativeTime(log.timestamp)}
                      </td>
                      <td
                        className="max-w-xs truncate px-4 py-2 text-gray-600"
                        title={detailText}
                      >
                        {detailText || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SyncStatusCard;

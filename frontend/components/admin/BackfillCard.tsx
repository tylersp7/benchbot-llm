import { useState, useCallback } from "react";
import useSWR from "swr";

interface BackfillJobPayload {
  provider: string;
  startDate: string;
  endDate: string;
  chunksTotal: number;
  chunksCompleted: number;
  rowsInserted: number;
  cancelled?: boolean;
}

interface BackfillJob {
  id: string;
  orgId: string;
  kind: string;
  status: "queued" | "running" | "success" | "error";
  payload: BackfillJobPayload;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BackfillableProvider {
  provider: string;
  name: string;
  icon: string;
  lastSyncAt: string | null;
}

interface BackfillResponse {
  ok: boolean;
  jobs: BackfillJob[];
  providers: BackfillableProvider[];
}

type FetchError = Error & { status?: number };

const fetcher = async (url: string): Promise<BackfillResponse> => {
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

  return payload as BackfillResponse;
};

const formatDate = (dateStr: string): string => {
  return new Date(dateStr).toLocaleDateString();
};

const formatRelativeTime = (timestamp: string): string => {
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

const ProgressBar = ({
  completed,
  total,
}: {
  completed: number;
  total: number;
}) => {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full bg-blue-600 transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-10 text-right text-xs text-gray-500">{percent}%</span>
    </div>
  );
};

const StatusBadge = ({ status }: { status: BackfillJob["status"] }) => {
  const config: Record<string, { bg: string; text: string; label: string }> = {
    queued: { bg: "bg-gray-100", text: "text-gray-700", label: "Queued" },
    running: { bg: "bg-blue-100", text: "text-blue-700", label: "Running" },
    success: { bg: "bg-green-100", text: "text-green-700", label: "Complete" },
    error: { bg: "bg-red-100", text: "text-red-700", label: "Failed" },
  };
  const { bg, text, label } = config[status] || config.error;

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${bg} ${text}`}
    >
      {label}
    </span>
  );
};

const BackfillCard = () => {
  const { data, error, isLoading, mutate } = useSWR<
    BackfillResponse,
    FetchError
  >(
    "/api/admin/backfill",
    fetcher,
    { revalidateOnFocus: false, refreshInterval: 10000 } // Refresh every 10s for progress
  );

  const [selectedProvider, setSelectedProvider] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const unauthorized = error?.status === 401 || error?.status === 403;

  const handleStartBackfill = useCallback(async () => {
    if (!selectedProvider || !startDate || !endDate) {
      setFormError("Please select a provider and date range");
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/admin/backfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: selectedProvider,
          startDate,
          endDate,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setFormError(result.error || "Failed to start backfill");
        return;
      }

      // Reset form and refresh
      setSelectedProvider("");
      setStartDate("");
      setEndDate("");
      await mutate();
    } catch (err) {
      setFormError("Failed to start backfill");
      console.error("[BackfillCard] Start failed", err);
    } finally {
      setSubmitting(false);
    }
  }, [selectedProvider, startDate, endDate, mutate]);

  const handleCancel = useCallback(
    async (jobId: string) => {
      setCancelling(jobId);

      try {
        const response = await fetch(`/api/admin/backfill/${jobId}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          const result = await response.json();
          console.error("[BackfillCard] Cancel failed", result.error);
        }

        await mutate();
      } catch (err) {
        console.error("[BackfillCard] Cancel failed", err);
      } finally {
        setCancelling(null);
      }
    },
    [mutate]
  );

  if (unauthorized) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-500">
        Admin access required to manage backfills.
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
        Failed to load backfill data: {error.message}
      </div>
    );
  }

  const providers = data?.providers ?? [];
  const jobs = data?.jobs ?? [];
  const activeJobs = jobs.filter(
    j => j.status === "queued" || j.status === "running"
  );
  const recentJobs = jobs
    .filter(j => j.status === "success" || j.status === "error")
    .slice(0, 10);

  // Default date range: last 6 months
  const defaultEndDate = new Date().toISOString().slice(0, 10);
  const defaultStartDate = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Start Backfill Form */}
      <div className="rounded-xl border bg-white">
        <div className="border-b px-4 py-3">
          <h3 className="text-base font-semibold">Historical Data Backfill</h3>
          <p className="text-xs text-gray-500">
            Import data beyond the default 30-day window
          </p>
        </div>

        <div className="space-y-4 p-4">
          {providers.length === 0 ? (
            <div className="py-4 text-center text-sm text-gray-500">
              No connected providers support backfill. Connect a data source
              first.
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Provider
                </label>
                <select
                  value={selectedProvider}
                  onChange={e => setSelectedProvider(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Select a provider...</option>
                  {providers.map(p => (
                    <option key={p.provider} value={p.provider}>
                      {p.icon} {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate || defaultStartDate}
                    onChange={e => setStartDate(e.target.value)}
                    max={endDate || defaultEndDate}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate || defaultEndDate}
                    onChange={e => setEndDate(e.target.value)}
                    min={startDate}
                    max={new Date().toISOString().slice(0, 10)}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <button
                type="button"
                onClick={handleStartBackfill}
                disabled={submitting || !selectedProvider}
                className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Starting..." : "Start Backfill"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active Backfills */}
      {activeJobs.length > 0 && (
        <div className="rounded-xl border bg-white">
          <div className="border-b px-4 py-3">
            <h3 className="text-base font-semibold">Active Backfills</h3>
          </div>
          <div className="divide-y">
            {activeJobs.map(job => {
              const provider = providers.find(
                p => p.provider === job.payload.provider
              );
              return (
                <div key={job.id} className="px-4 py-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{provider?.icon || "📦"}</span>
                      <span className="font-medium">
                        {provider?.name || job.payload.provider}
                      </span>
                      <StatusBadge status={job.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancel(job.id)}
                      disabled={cancelling === job.id}
                      className="rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                    >
                      {cancelling === job.id ? "Cancelling..." : "Cancel"}
                    </button>
                  </div>
                  <div className="mb-2 text-xs text-gray-500">
                    {formatDate(job.payload.startDate)} -{" "}
                    {formatDate(job.payload.endDate)}
                  </div>
                  <ProgressBar
                    completed={job.payload.chunksCompleted}
                    total={job.payload.chunksTotal}
                  />
                  <div className="mt-1 text-xs text-gray-500">
                    {job.payload.rowsInserted.toLocaleString()} rows imported
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Backfills */}
      {recentJobs.length > 0 && (
        <div className="rounded-xl border bg-white">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="text-base font-semibold">Recent Backfills</h3>
            <button
              type="button"
              onClick={() => mutate()}
              className="text-sm text-blue-600 hover:underline"
            >
              Refresh
            </button>
          </div>
          <div className="divide-y">
            {recentJobs.map(job => {
              const provider = providers.find(
                p => p.provider === job.payload.provider
              );
              return (
                <div key={job.id} className="px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span>{provider?.icon || "📦"}</span>
                      <span className="font-medium">
                        {provider?.name || job.payload.provider}
                      </span>
                      <StatusBadge status={job.status} />
                    </div>
                    <span className="text-xs text-gray-500">
                      {formatRelativeTime(job.updatedAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    {formatDate(job.payload.startDate)} -{" "}
                    {formatDate(job.payload.endDate)}
                    {job.status === "success" && (
                      <span className="ml-2 text-green-600">
                        {job.payload.rowsInserted.toLocaleString()} rows
                      </span>
                    )}
                  </div>
                  {job.status === "error" && job.errorMessage && (
                    <div className="mt-1 text-xs text-red-600">
                      {job.errorMessage}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default BackfillCard;

import { useState } from "react";
import useSWR from "swr";

type AdminJob = {
  id: string;
  kind: string;
  status: string;
  refId?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
};

type JobsResponse = {
  jobs: AdminJob[];
};

type FetchError = Error & { status?: number };

const fetcher = async (url: string): Promise<JobsResponse> => {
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

  return payload as JobsResponse;
};

const AdminJobsCard = () => {
  const { data, error, isLoading, mutate } = useSWR<JobsResponse, FetchError>(
    "/api/admin/jobs?limit=50",
    fetcher,
    {
      revalidateOnFocus: false,
    }
  );
  const [retrying, setRetrying] = useState<string | null>(null);
  const unauthorized = error?.status === 401 || error?.status === 403;

  if (unauthorized) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-500">
        Admin access required to view job ledger.
      </div>
    );
  }

  if (isLoading) {
    return <div className="rounded-xl border bg-white p-4">Loading jobs…</div>;
  }

  const jobs = data?.jobs ?? [];

  if (jobs.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-4 text-sm text-gray-500">
        No recent jobs.
      </div>
    );
  }

  const handleRetry = async (jobId: string) => {
    try {
      setRetrying(jobId);
      const response = await fetch(`/api/admin/jobs/${jobId}/retry`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ strategy: "requeue" }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : `Retry failed (${response.status})`
        );
      }
      await mutate();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("[AdminJobsCard] Retry failed", err);
    } finally {
      setRetrying(null);
    }
  };

  return (
    <div className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold">Recent Jobs</h3>
        <button
          type="button"
          onClick={() => mutate()}
          className="text-sm text-blue-600 hover:underline"
        >
          Refresh
        </button>
      </div>
      <div className="max-h-96 overflow-auto">
        {jobs.map(job => (
          <div
            key={job.id}
            className="flex items-start justify-between border-b py-2 text-sm last:border-b-0"
          >
            <div className="mr-3">
              <div className="font-medium capitalize">
                {job.kind} • {job.status}
              </div>
              <div className="text-gray-500">
                {job.refId ?? "—"} • {new Date(job.updatedAt).toLocaleString()}
              </div>
              {job.errorMessage && (
                <div className="text-red-600">{job.errorMessage}</div>
              )}
            </div>
            {job.status === "error" && (
              <button
                type="button"
                onClick={() => handleRetry(job.id)}
                disabled={retrying === job.id}
                className="rounded-md border px-3 py-1 text-xs hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {retrying === job.id ? "Retrying…" : "Retry"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminJobsCard;

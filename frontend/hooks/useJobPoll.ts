import useSWR from "swr";

type JobStatus = "queued" | "running" | "success" | "error";

export interface JobPollRecord {
  id: string;
  kind: string;
  status: JobStatus;
  refId?: string | null;
  errorMessage?: string | null;
  payload?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface JobPollResponse {
  job: JobPollRecord;
  artifacts?: Record<string, unknown> | null;
}

type FetchError = Error & { status?: number };

const fetcher = async (url: string): Promise<JobPollResponse> => {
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

  return payload as JobPollResponse;
};

export const useJobPoll = (jobId: string | null, intervalMs = 1500) => {
  const shouldFetch = Boolean(jobId);
  const response = useSWR<JobPollResponse, FetchError>(
    shouldFetch ? `/api/jobs/${jobId}` : null,
    fetcher,
    {
      refreshInterval: shouldFetch ? intervalMs : 0,
      revalidateOnFocus: false,
    }
  );

  const done =
    response.data?.job?.status &&
    (response.data.job.status === "success" ||
      response.data.job.status === "error");

  return {
    ...response,
    done,
    refetch: response.mutate,
  };
};

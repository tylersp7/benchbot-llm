import React from "react";

type JobStatus = "queued" | "running" | "success" | "error";

export type JobEntry = {
  id: string;
  kind: string;
  refId?: string | null;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  payload?: Record<string, unknown>;
  errorMessage?: string | null;
};

interface JobActivityProps {
  jobs: JobEntry[];
}

const statusBadge: Record<JobStatus, string> = {
  queued: "bg-gray-100 text-gray-700 border-gray-200",
  running: "bg-blue-100 text-blue-700 border-blue-200",
  success: "bg-green-100 text-green-700 border-green-200",
  error: "bg-red-100 text-red-700 border-red-200",
};

const JobActivity: React.FC<JobActivityProps> = ({ jobs }) => {
  if (!jobs || jobs.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3" data-pdf-exclude>
      <h3 className="text-sm font-semibold text-gray-900">Job Activity</h3>
      <ul className="space-y-2 text-xs">
        {jobs.map(job => (
          <li
            key={job.id}
            className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-800">{job.kind}</span>
              <span
                className={`rounded px-2 py-0.5 font-semibold ${statusBadge[job.status]}`}
              >
                {job.status.toUpperCase()}
              </span>
            </div>
            {job.refId && (
              <div className="mt-1 text-gray-500">Ref: {job.refId}</div>
            )}
            <div className="mt-1 text-gray-500">
              Updated {new Date(job.updatedAt).toLocaleString()}
            </div>
            {job.errorMessage && job.status === "error" && (
              <div className="mt-1 text-red-600">{job.errorMessage}</div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default JobActivity;

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest, type Role } from "@/lib/server/auth";
import { logAudit, requireAccess } from "@/lib/server/authz";
import {
  queryJobs,
  type JobQueryOptions,
  type JobStatus,
} from "@/lib/server/job-ledger";

const ADMIN_ROLES: Role[] = ["ADMIN", "OWNER"];

const parseStatuses = (
  raw: string | string[] | undefined
): JobStatus[] | undefined => {
  if (!raw) return undefined;

  const allowed: JobStatus[] = ["queued", "running", "success", "error"];
  const values = Array.isArray(raw) ? raw : raw.split(",");
  const normalized = values
    .map(value => value.trim().toLowerCase())
    .filter(value => allowed.includes(value as JobStatus)) as JobStatus[];

  return normalized.length > 0 ? Array.from(new Set(normalized)) : undefined;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let auth;
  try {
    auth = await authenticateApiRequest(req, ADMIN_ROLES);
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  try {
    await requireAccess(
      { orgId: auth.orgId, userId: auth.userId, role: auth.role },
      "admin.jobs",
      "read",
      { fallbackRoles: ADMIN_ROLES }
    );
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 403)
      .json({ error: err.message ?? "Forbidden" });
  }

  const { kind, status, limit } = req.query;
  const options: JobQueryOptions = {};

  if (typeof kind === "string" && kind.trim().length > 0) {
    options.kind = kind.trim();
  }

  const statuses = parseStatuses(status);
  if (statuses) {
    options.status = statuses.length === 1 ? statuses[0] : statuses;
  }

  if (typeof limit === "string") {
    const parsed = Number.parseInt(limit, 10);
    if (Number.isFinite(parsed)) {
      options.limit = parsed;
    }
  }

  try {
    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "admin.jobs.list",
      resource: "admin.jobs",
      meta: { filters: options },
    });

    const jobs = await queryJobs(auth.orgId, options);
    return res.status(200).json({ jobs });
  } catch (error) {
    console.error("[BenchBot] Failed to load admin jobs", error);
    return res.status(500).json({ error: "Failed to load jobs" });
  }
}

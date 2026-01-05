import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest, type Role } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { getJobById } from "@/lib/server/job-ledger";
import { withPgClient } from "@/lib/server/db";
import { alertOps } from "@/lib/logger";

const ADMIN_ROLES: Role[] = ["ADMIN", "OWNER"];
const ALLOWED_STATUSES = new Set(["error", "success"]);

const parseStrategy = (value: unknown): "requeue" | "clone" => {
  if (value === "clone") {
    return "clone";
  }
  return "requeue";
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let auth;
  try {
    auth = await authenticateApiRequest(req, ADMIN_ROLES);
    await requireAccess(auth, "admin.jobs", "retry", {
      fallbackRoles: ADMIN_ROLES,
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) {
    return res.status(400).json({ error: "Job id is required" });
  }

  const job = await getJobById(id);
  if (!job || job.orgId !== auth.orgId) {
    return res.status(404).json({ error: "Job not found" });
  }

  if (!ALLOWED_STATUSES.has(job.status)) {
    return res
      .status(409)
      .json({ error: `Cannot retry from status: ${job.status}` });
  }

  const body = req.body ?? {};
  const strategy = parseStrategy(
    typeof body === "object" && body
      ? (body as { strategy?: string }).strategy
      : undefined
  );

  const retriedAt = new Date().toISOString();
  const retryPatch = {
    retriedBy: auth.userId,
    retriedAt,
    retriedFrom: job.id,
    strategy,
  };

  try {
    if (strategy === "clone") {
      const result = await withPgClient(async client => {
        const clone = await client.query<{ id: string }>(
          `INSERT INTO job_ledger (org_id, kind, ref_id, status, payload)
           SELECT org_id, kind, ref_id, 'queued',
                  COALESCE(payload, '{}'::jsonb) || $2::jsonb
           FROM job_ledger
           WHERE id = $1 AND org_id = $3
           RETURNING id`,
          [job.id, JSON.stringify(retryPatch), auth.orgId]
        );

        if (clone.rowCount === 0) {
          throw new Error("Failed to clone job");
        }

        return clone.rows[0].id;
      });

      await logAudit({
        orgId: auth.orgId,
        userId: auth.userId,
        action: "job.retry",
        resource: "job",
        refId: result,
        meta: {
          strategy,
          sourceJobId: job.id,
        },
      });

      return res.status(200).json({ ok: true, jobId: result });
    }

    await withPgClient(async client => {
      await client.query(
        `UPDATE job_ledger
         SET status = 'queued',
             error_message = NULL,
             payload = COALESCE(payload, '{}'::jsonb) || $2::jsonb,
             updated_at = now()
         WHERE id = $1 AND org_id = $3`,
        [job.id, JSON.stringify(retryPatch), auth.orgId]
      );
    });

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "job.retry",
      resource: "job",
      refId: job.id,
      meta: { strategy },
    });

    return res.status(200).json({ ok: true, jobId: job.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    alertOps("Job retry failed", {
      jobId: job.id,
      orgId: auth.orgId,
      strategy,
      error: message,
    });
    console.error("[BenchBot] Failed to retry job", error);
    return res.status(500).json({ error: "Failed to retry job" });
  }
}

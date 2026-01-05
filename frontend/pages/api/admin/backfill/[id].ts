/**
 * Individual Backfill Job API
 *
 * Manages individual backfill job operations.
 *
 * GET /api/admin/backfill/[id] - Get backfill job status
 * DELETE /api/admin/backfill/[id] - Cancel a backfill job
 *
 * @module pages/api/admin/backfill/[id]
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import {
  getBackfillJob,
  cancelBackfillJob,
  type BackfillJobPayload,
} from "@/lib/server/backfill/manager";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);
    await requireAccess(auth, "connector", "sync", {
      fallbackRoles: ["OWNER", "ADMIN"],
    });

    const jobId = req.query.id as string;
    if (!jobId) {
      return res.status(400).json({ error: "Missing job ID" });
    }

    if (req.method === "GET") {
      const job = await getBackfillJob(jobId, auth.orgId);

      if (!job) {
        return res.status(404).json({ error: "Backfill job not found" });
      }

      return res.status(200).json({
        ok: true,
        job: {
          ...job,
          payload: job.payload as unknown as BackfillJobPayload,
        },
      });
    }

    if (req.method === "DELETE") {
      const job = await getBackfillJob(jobId, auth.orgId);

      if (!job) {
        return res.status(404).json({ error: "Backfill job not found" });
      }

      // Can only cancel queued or running jobs
      if (job.status !== "queued" && job.status !== "running") {
        return res.status(400).json({
          error: `Cannot cancel job with status: ${job.status}`,
        });
      }

      await cancelBackfillJob(jobId, auth.orgId);

      return res.status(200).json({
        ok: true,
        message: "Backfill job cancelled",
      });
    }

    res.setHeader("Allow", "GET, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("[admin/backfill/[id]] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if ((error as Error).message?.includes("Forbidden")) {
      return res.status(403).json({ error: "Admin access required" });
    }

    return res.status(500).json({ error: "Internal server error" });
  }
}

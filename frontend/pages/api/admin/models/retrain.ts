/**
 * Model Retraining API
 *
 * REASONING:
 * Triggers model retraining for a specific metric when accuracy degrades.
 * Queues background job to avoid blocking the API request.
 *
 * DESIGN DECISIONS:
 * - Requires ADMIN+ role authorization
 * - Creates background job in job ledger
 * - Org-scoped security
 * - Audit logging for compliance
 * - Returns immediately after queuing job
 *
 * ENDPOINT: POST /api/admin/models/retrain
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { createJob } from "@/lib/server/job-ledger";
import { createLogger } from "@/lib/logger";

const logger = createLogger();

interface RetrainRequest {
  metric: string;
  campaignId?: string;
}

interface RetrainResponse {
  ok: boolean;
  jobId?: string;
  message?: string;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<RetrainResponse>
) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  // Authenticate and authorize
  let auth;
  try {
    auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    await requireAccess(auth, "model", "write", {
      fallbackRoles: ["ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ ok: false, error: err.message ?? "Unauthorized" });
  }

  try {
    const { metric, campaignId } = req.body as RetrainRequest;

    if (!metric) {
      return res.status(400).json({
        ok: false,
        error: "Metric is required",
      });
    }

    // Validate metric name
    const validMetrics = [
      "Leads",
      "Conversions",
      "Spend",
      "Clicks",
      "Impressions",
    ];
    if (!validMetrics.includes(metric)) {
      return res.status(400).json({
        ok: false,
        error: `Invalid metric. Must be one of: ${validMetrics.join(", ")}`,
      });
    }

    // Create retraining job
    const jobRecord = await createJob({
      orgId: auth.orgId!,
      kind: "model_retraining", // Corrected from jobType
      payload: {
        // Corrected from params
        metric,
        campaignId: campaignId || null,
        triggeredBy: "alert_action",
        triggeredAt: new Date().toISOString(),
      },
    });
    const jobId = jobRecord.id;

    // Audit log
    await logAudit({
      userId: auth.userId,
      orgId: auth.orgId!,
      action: "model.retrain_queued",
      resource: "forecast_model", // Corrected from resourceId
      refId: metric,
      meta: {
        // Corrected from metadata
        jobId,
        metric,
        campaignId: campaignId || null,
        triggeredBy: "alert_action",
      },
    });

    logger.info("Model retraining job queued", {
      context: {
        jobId,
        metric,
        campaignId: campaignId || null,
        orgId: auth.orgId,
        userId: auth.userId,
      },
      tags: ["model-retraining", "job-queue"],
    });

    return res.status(200).json({
      ok: true,
      jobId,
      message: `Retraining job queued for ${metric}`,
    });
  } catch (error) {
    logger.error("Failed to queue retraining job", error as Error, {
      context: { metric: req.body?.metric, orgId: auth?.orgId },
      tags: ["model-retraining", "error"],
    });

    return res.status(500).json({
      ok: false,
      error: "Failed to queue retraining job",
    });
  }
}

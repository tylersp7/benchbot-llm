/**
 * API Endpoint: Train Global Model
 *
 * POST /api/admin/models/global/train
 *
 * SECURITY: Admin-only endpoint
 * REASONING: Long-running training job, returns job ID for tracking
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest, canManageModels } from "@/lib/server/auth";
import { GlobalModelTrainer } from "@/lib/server/transfer-learning";
import type { GlobalModelConfig } from "@/lib/server/transfer-learning";

interface TrainRequest {
  modelType?: "statistical_ensemble";
  metrics?: string[];
  minCampaignsPerOrg?: number;
  minDataPoints?: number;
  industryAggregation?: boolean;
  channelAggregation?: boolean;
}

interface TrainResponse {
  success: boolean;
  modelId?: string;
  message?: string;
  estimatedDurationSeconds?: number;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<TrainResponse>
) {
  if (req.method !== "POST") {
    return res
      .status(405)
      .json({ success: false, message: "Method not allowed" });
  }

  try {
    // Authenticate and check admin permission
    const authContext = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);

    if (!canManageModels(authContext.role!)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Requires admin role",
      });
    }

    // Parse request
    const body = req.body as TrainRequest;

    // Generate version based on timestamp
    const version = `v${new Date().toISOString().split("T")[0].replace(/-/g, ".")}`;

    // Build config with defaults
    const config: GlobalModelConfig = {
      modelType: body.modelType || "statistical_ensemble",
      version,
      metrics: body.metrics || [
        "spend",
        "impressions",
        "clicks",
        "leads",
        "conversions",
      ],
      minCampaignsPerOrg: body.minCampaignsPerOrg || 5,
      minDataPoints: body.minDataPoints || 14,
      industryAggregation: body.industryAggregation ?? true,
      channelAggregation: body.channelAggregation ?? true,
    };

    // Start training (async, but we'll wait for completion)
    const trainer = new GlobalModelTrainer();
    const modelId = await trainer.trainGlobalModel(config);

    return res.status(200).json({
      success: true,
      modelId,
      message: `Global model ${version} trained successfully`,
      estimatedDurationSeconds: 0, // Completed
    });
  } catch (error) {
    console.error("Global model training error:", error);
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Training failed",
    });
  }
}

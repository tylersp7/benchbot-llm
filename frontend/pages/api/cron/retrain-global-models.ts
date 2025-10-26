/**
 * API Endpoint: Retrain Global Models (Cron Job)
 *
 * POST /api/cron/retrain-global-models
 *
 * SECURITY: Cron token required
 * REASONING: Scheduled weekly retraining of global models
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { validateCronRequest } from "@/lib/cron-middleware";
import { GlobalModelTrainer } from "@/lib/server/transfer-learning";
import type { GlobalModelConfig } from "@/lib/server/transfer-learning";

interface RetrainResponse {
  success: boolean;
  modelId?: string;
  message?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<RetrainResponse>
) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  try {
    // Validate cron authentication
    if (!validateCronRequest(req)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid cron token",
      });
    }

    // Check if transfer learning is enabled
    if (process.env.FORECAST_TRANSFER_LEARNING !== "true") {
      return res.status(200).json({
        success: true,
        message: "Transfer learning disabled, skipping retrain",
      });
    }

    console.log("[Cron] Starting global model retraining...");

    // Generate version based on timestamp
    const version = `v${new Date().toISOString().split("T")[0].replace(/-/g, ".")}`;

    // Build config
    const config: GlobalModelConfig = {
      modelType: "statistical_ensemble",
      version,
      metrics: ["spend", "impressions", "clicks", "leads", "conversions"],
      minCampaignsPerOrg: 5,
      minDataPoints: 14,
      industryAggregation: true,
      channelAggregation: true,
    };

    // Start training
    const trainer = new GlobalModelTrainer();
    const modelId = await trainer.trainGlobalModel(config);

    console.log(`[Cron] Global model ${version} trained successfully: ${modelId}`);

    return res.status(200).json({
      success: true,
      modelId,
      message: `Global model ${version} trained and activated`,
    });
  } catch (error) {
    console.error("[Cron] Global model retraining error:", error);
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Retraining failed",
    });
  }
}

/**
 * API Endpoint: List Global Models
 *
 * GET /api/admin/models/global/list
 *
 * SECURITY: Admin-only endpoint
 * REASONING: View all trained global models and their metrics
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest, canViewModels } from "@/lib/server/auth";
import { listGlobalModels } from "@/lib/server/transfer-learning";
import type { GlobalModelInfo } from "@/lib/server/transfer-learning";

interface ListResponse {
  success: boolean;
  models?: GlobalModelInfo[];
  message?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ListResponse>
) {
  if (req.method !== "GET") {
    return res
      .status(405)
      .json({ success: false, message: "Method not allowed" });
  }

  try {
    // Authenticate and check admin permission
    const authContext = await authenticateApiRequest(req, [
      "ADMIN",
      "OWNER",
      "ANALYST",
    ]);

    if (!canViewModels(authContext.role!)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Requires analyst role or higher",
      });
    }

    // Get model type filter
    const modelType = req.query.modelType as string | undefined;

    // List models
    const models = await listGlobalModels(modelType);

    return res.status(200).json({
      success: true,
      models,
    });
  } catch (error) {
    console.error("List global models error:", error);
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Failed to list models",
    });
  }
}

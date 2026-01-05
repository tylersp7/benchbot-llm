/**
 * API Endpoint: Activate Global Model
 *
 * POST /api/admin/models/global/activate
 *
 * SECURITY: Admin-only endpoint
 * REASONING: Switch active global model version
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest, canManageModels } from "@/lib/server/auth";
import { activateGlobalModel } from "@/lib/server/transfer-learning";

interface ActivateRequest {
  modelId: string;
}

interface ActivateResponse {
  success: boolean;
  message?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ActivateResponse>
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
    const body = req.body as ActivateRequest;

    if (!body.modelId) {
      return res.status(400).json({
        success: false,
        message: "Missing required field: modelId",
      });
    }

    // Activate model
    await activateGlobalModel(body.modelId);

    return res.status(200).json({
      success: true,
      message: `Model ${body.modelId} activated successfully`,
    });
  } catch (error) {
    console.error("Activate global model error:", error);
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Activation failed",
    });
  }
}

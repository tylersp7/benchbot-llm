import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { SimplifyReportContent } from "@/lib/server/simplify-content";

interface RecommendationsRequest {
  metrics: Record<string, number | string>;
  context?: {
    industry?: string;
    goal?: string;
    platform?: string;
    platforms?: string[];
    budget?: number;
    userExperienceLevel?: "beginner" | "intermediate" | "advanced";
  };
}

interface RecommendationsResponse {
  success: boolean;
  data?: Array<{ recommendation: string; impact: string; emoji: string }>;
  error?: string;
}

/**
 * API endpoint for generating friendly recommendations
 *
 * POST /api/insights/recommendations
 *
 * Generates 2-3 specific, friendly recommendations for improving ads
 * based on current metrics and user context.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<RecommendationsResponse>
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  try {
    // Verify authentication
    const auth = getAuth(req);
    if (!auth.userId || !auth.orgId) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized",
      });
    }

    const { metrics, context } = req.body as RecommendationsRequest;

    if (!metrics || typeof metrics !== "object") {
      return res.status(400).json({
        success: false,
        error: "Invalid request: metrics object is required",
      });
    }

    // Call the recommendation service
    const service = new SimplifyReportContent();
    const recommendations = await service.generateFriendlyRecommendations(
      metrics,
      context
    );

    return res.status(200).json({
      success: true,
      data: recommendations,
    });
  } catch (error) {
    console.error("Error in recommendations endpoint:", error);
    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
}

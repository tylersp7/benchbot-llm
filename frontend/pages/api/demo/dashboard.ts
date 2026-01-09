import type { NextApiRequest, NextApiResponse } from "next";
import { demoDashboardData, demoDashboardConfig } from "@/lib/demo-data";

interface DemoDashboardResponse {
  success: boolean;
  data?: {
    config: typeof demoDashboardConfig;
    simplifiedData: typeof demoDashboardData;
  };
  error?: string;
}

/**
 * Public API endpoint serving demo dashboard data.
 * No authentication required - this is meant to show users
 * what they'll see when they connect their real data.
 */
export default function handler(
  req: NextApiRequest,
  res: NextApiResponse<DemoDashboardResponse>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  // Return demo data - no auth required
  return res.status(200).json({
    success: true,
    data: {
      config: demoDashboardConfig,
      simplifiedData: demoDashboardData,
    },
  });
}

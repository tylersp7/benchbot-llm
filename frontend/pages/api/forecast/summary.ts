import type { NextApiRequest, NextApiResponse } from "next";
import { buildForecastSummaries } from "../../../lib/forecast-summary";
import type { TrendProjection } from "../../../lib/forecasting";

interface ForecastSummaryResponse {
  summaries: ReturnType<typeof buildForecastSummaries>;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ForecastSummaryResponse | { error: string }>
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const projections = req.body?.projections as TrendProjection[] | undefined;

    if (
      !projections ||
      !Array.isArray(projections) ||
      projections.length === 0
    ) {
      return res.status(400).json({
        error: "Request body must include non-empty projections array.",
      });
    }

    const summaries = buildForecastSummaries(projections);
    return res.status(200).json({ summaries });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return res.status(500).json({ error: message });
  }
}

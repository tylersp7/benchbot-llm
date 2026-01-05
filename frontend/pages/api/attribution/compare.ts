/**
 * Attribution Model Comparison API
 *
 * Compare how different attribution models allocate credit across platforms.
 *
 * GET /api/attribution/compare - Compare models for a date range
 *
 * @module pages/api/attribution/compare
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  compareAttributionModels,
  getJourneyLengthDistribution,
  getOrgPlatformAttribution,
  type TouchAttributionModel,
} from "@/lib/server/journey-attribution";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({ ok: false, error: "Method not allowed" });
    }

    const { dateFrom, dateTo, model } = req.query;

    // Validate dates
    if (!dateFrom || !dateTo) {
      return res.status(400).json({
        ok: false,
        error: "dateFrom and dateTo are required",
      });
    }

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (
      !dateRegex.test(dateFrom as string) ||
      !dateRegex.test(dateTo as string)
    ) {
      return res.status(400).json({
        ok: false,
        error: "Invalid date format. Use YYYY-MM-DD.",
      });
    }

    // If specific model requested, return detailed breakdown
    if (model) {
      const validModels: TouchAttributionModel[] = [
        "first_touch",
        "last_touch",
        "linear",
        "time_decay",
        "position_based",
      ];

      if (!validModels.includes(model as TouchAttributionModel)) {
        return res.status(400).json({
          ok: false,
          error: `Invalid model. Valid options: ${validModels.join(", ")}`,
        });
      }

      const platformData = await getOrgPlatformAttribution(
        auth.orgId,
        model as TouchAttributionModel,
        dateFrom as string,
        dateTo as string
      );

      return res.status(200).json({
        ok: true,
        model,
        dateRange: { from: dateFrom, to: dateTo },
        platforms: platformData,
      });
    }

    // Compare all models
    const [modelComparison, journeyDistribution] = await Promise.all([
      compareAttributionModels(
        auth.orgId,
        dateFrom as string,
        dateTo as string
      ),
      getJourneyLengthDistribution(
        auth.orgId,
        dateFrom as string,
        dateTo as string
      ),
    ]);

    // Calculate summary statistics
    const totalJourneys = journeyDistribution.reduce(
      (sum, d) => sum + d.journeyCount,
      0
    );
    const avgTouchpoints =
      totalJourneys > 0
        ? journeyDistribution.reduce(
            (sum, d) => sum + d.touchpointCount * d.journeyCount,
            0
          ) / totalJourneys
        : 0;
    const avgDaysToConversion =
      totalJourneys > 0
        ? journeyDistribution.reduce(
            (sum, d) => sum + d.avgDaysToConversion * d.journeyCount,
            0
          ) / totalJourneys
        : 0;

    // Build comparison matrix (platform x model)
    const platforms = new Set<string>();
    for (const modelResult of modelComparison) {
      for (const p of modelResult.platformBreakdown) {
        platforms.add(p.platform);
      }
    }

    const comparisonMatrix: Array<{
      platform: string;
      models: Record<string, { creditShare: number; attributedValue: number }>;
      variance: number; // How much models disagree
    }> = [];

    for (const platform of platforms) {
      const models: Record<
        string,
        { creditShare: number; attributedValue: number }
      > = {};
      const shares: number[] = [];

      for (const modelResult of modelComparison) {
        const platformData = modelResult.platformBreakdown.find(
          p => p.platform === platform
        );
        models[modelResult.model] = {
          creditShare: platformData?.creditShare ?? 0,
          attributedValue: platformData?.attributedValue ?? 0,
        };
        shares.push(platformData?.creditShare ?? 0);
      }

      // Calculate variance in credit allocation
      const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
      const variance =
        shares.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) /
        shares.length;

      comparisonMatrix.push({
        platform,
        models,
        variance,
      });
    }

    // Sort by total credited value (average across models)
    comparisonMatrix.sort((a, b) => {
      const aAvg =
        Object.values(a.models).reduce((s, m) => s + m.attributedValue, 0) /
        Object.keys(a.models).length;
      const bAvg =
        Object.values(b.models).reduce((s, m) => s + m.attributedValue, 0) /
        Object.keys(b.models).length;
      return bAvg - aAvg;
    });

    return res.status(200).json({
      ok: true,
      dateRange: { from: dateFrom, to: dateTo },
      summary: {
        totalConvertedJourneys: totalJourneys,
        avgTouchpointsPerJourney: Math.round(avgTouchpoints * 10) / 10,
        avgDaysToConversion: Math.round(avgDaysToConversion * 10) / 10,
      },
      journeyDistribution,
      comparisonMatrix,
      modelDetails: modelComparison,
    });
  } catch (error) {
    console.error("[api/attribution/compare] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

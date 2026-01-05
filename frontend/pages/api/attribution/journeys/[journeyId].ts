/**
 * Single Journey Attribution API
 *
 * GET /api/attribution/journeys/[journeyId] - Get journey details with attribution
 * POST /api/attribution/journeys/[journeyId] - Calculate/recalculate attribution
 *
 * @module pages/api/attribution/journeys/[journeyId]
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import {
  loadJourney,
  calculateJourneyAttribution,
  calculateAllModels,
  persistAttribution,
  type TouchAttributionModel,
} from "@/lib/server/journey-attribution";

interface TouchpointRow {
  id: string;
  platform: string;
  campaign_id: string | null;
  campaign_name: string | null;
  ad_group_id: string | null;
  ad_group_name: string | null;
  touchpoint_type: string;
  occurred_at: Date;
  cost: string | null;
}

interface AttributionRow {
  id: string;
  touchpoint_id: string;
  model: string;
  credit_share: string;
  attributed_value: string | null;
  position_in_journey: number;
  total_journey_touchpoints: number;
  days_to_conversion: string | null;
  computed_at: Date;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);
    const { journeyId } = req.query;

    if (!journeyId || typeof journeyId !== "string") {
      return res
        .status(400)
        .json({ ok: false, error: "journeyId is required" });
    }

    // Verify journey belongs to org
    const journeyCheck = await withPgClient(async client => {
      return client.query<{ org_id: string }>(
        `SELECT org_id FROM customer_journeys WHERE id = $1`,
        [journeyId]
      );
    });

    if (journeyCheck.rows.length === 0) {
      return res.status(404).json({ ok: false, error: "Journey not found" });
    }

    if (journeyCheck.rows[0].org_id !== auth.orgId) {
      return res.status(403).json({ ok: false, error: "Forbidden" });
    }

    if (req.method === "GET") {
      return handleGetJourney(req, res, journeyId);
    }

    if (req.method === "POST") {
      return handleCalculateAttribution(req, res, journeyId);
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/attribution/journeys/[journeyId]] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

async function handleGetJourney(
  req: NextApiRequest,
  res: NextApiResponse,
  journeyId: string
) {
  const { includeAttribution = "true" } = req.query;

  // Load journey details
  const journey = await loadJourney(journeyId);

  if (!journey) {
    return res.status(404).json({ ok: false, error: "Journey not found" });
  }

  // Load touchpoints with more detail
  const touchpoints = await withPgClient(async client => {
    const result = await client.query<TouchpointRow>(
      `SELECT id, platform, campaign_id, campaign_name, ad_group_id, ad_group_name,
              touchpoint_type, occurred_at, cost
       FROM ad_touchpoints
       WHERE org_id = $1 AND visitor_id = $2
       ORDER BY occurred_at`,
      [journey.orgId, journey.visitorId]
    );
    return result.rows;
  });

  // Load existing attributions if requested
  let attributions: Array<{
    model: string;
    touchpoints: Array<{
      touchpointId: string;
      creditShare: number;
      attributedValue: number | null;
      position: number;
      daysToConversion: number | null;
    }>;
    computedAt: Date;
  }> = [];

  if (includeAttribution === "true") {
    const attrResult = await withPgClient(async client => {
      return client.query<AttributionRow>(
        `SELECT * FROM touch_attribution WHERE journey_id = $1 ORDER BY model, position_in_journey`,
        [journeyId]
      );
    });

    // Group by model
    const byModel = new Map<string, (typeof attributions)[0]>();

    for (const row of attrResult.rows) {
      let modelEntry = byModel.get(row.model);
      if (!modelEntry) {
        modelEntry = {
          model: row.model,
          touchpoints: [],
          computedAt: row.computed_at,
        };
        byModel.set(row.model, modelEntry);
      }

      modelEntry.touchpoints.push({
        touchpointId: row.touchpoint_id,
        creditShare: parseFloat(row.credit_share),
        attributedValue: row.attributed_value
          ? parseFloat(row.attributed_value)
          : null,
        position: row.position_in_journey,
        daysToConversion: row.days_to_conversion
          ? parseFloat(row.days_to_conversion)
          : null,
      });
    }

    attributions = Array.from(byModel.values());
  }

  return res.status(200).json({
    ok: true,
    journey: {
      id: journey.id,
      orgId: journey.orgId,
      visitorId: journey.visitorId,
      customerId: journey.customerId,
      firstTouchAt: journey.firstTouchAt,
      conversionAt: journey.conversionAt,
      conversionValue: journey.conversionValue,
      conversionType: journey.conversionType,
    },
    touchpoints: touchpoints.map(tp => ({
      id: tp.id,
      platform: tp.platform,
      campaignId: tp.campaign_id,
      campaignName: tp.campaign_name,
      adGroupId: tp.ad_group_id,
      adGroupName: tp.ad_group_name,
      touchpointType: tp.touchpoint_type,
      occurredAt: tp.occurred_at,
      cost: tp.cost ? parseFloat(tp.cost) : null,
    })),
    attributions,
  });
}

async function handleCalculateAttribution(
  req: NextApiRequest,
  res: NextApiResponse,
  journeyId: string
) {
  const { model, calculateAll = false } = req.body;

  // Load journey
  const journey = await loadJourney(journeyId);

  if (!journey) {
    return res.status(404).json({ ok: false, error: "Journey not found" });
  }

  if (journey.touchpoints.length === 0) {
    return res.status(400).json({
      ok: false,
      error: "Journey has no touchpoints",
    });
  }

  if (calculateAll) {
    // Calculate all models
    const allResults = calculateAllModels(journey);

    // Persist all
    await Promise.all(
      allResults.map(result => persistAttribution(journeyId, result))
    );

    return res.status(200).json({
      ok: true,
      results: allResults.map(r => ({
        model: r.model,
        totalValue: r.totalValue,
        platformBreakdown: r.platformBreakdown,
        touchpointCount: r.touchpoints.length,
      })),
    });
  }

  // Calculate single model
  const validModels: TouchAttributionModel[] = [
    "first_touch",
    "last_touch",
    "linear",
    "time_decay",
    "position_based",
    "data_driven",
  ];

  if (!model || !validModels.includes(model)) {
    return res.status(400).json({
      ok: false,
      error: `model is required. Valid options: ${validModels.join(", ")}`,
    });
  }

  const result = calculateJourneyAttribution(journey, model);
  await persistAttribution(journeyId, result);

  return res.status(200).json({
    ok: true,
    result: {
      journeyId: result.journeyId,
      model: result.model,
      totalValue: result.totalValue,
      platformBreakdown: result.platformBreakdown,
      touchpoints: result.touchpoints,
    },
  });
}

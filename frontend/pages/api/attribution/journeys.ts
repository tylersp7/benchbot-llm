/**
 * Customer Journeys API
 *
 * GET /api/attribution/journeys - List customer journeys with filtering
 * POST /api/attribution/journeys - Create or update a journey
 *
 * @module pages/api/attribution/journeys
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import {
  calculateJourneyAttribution,
  calculateAllModels,
  persistAttribution,
  type TouchAttributionModel,
} from "@/lib/server/journey-attribution";

interface JourneyRow {
  id: string;
  visitor_id: string;
  customer_id: string | null;
  first_touch_at: Date;
  conversion_at: Date | null;
  journey_duration_hours: string | null;
  total_touchpoints: number;
  total_sessions: number;
  platforms_involved: string[];
  conversion_type: string | null;
  conversion_value: string | null;
  status: string;
  journey_path: unknown[];
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method === "GET") {
      return handleGetJourneys(req, res, auth.orgId);
    }

    if (req.method === "POST") {
      return handleCreateJourney(req, res, auth.orgId);
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/attribution/journeys] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

async function handleGetJourneys(
  req: NextApiRequest,
  res: NextApiResponse,
  orgId: string
) {
  const {
    status,
    platform,
    dateFrom,
    dateTo,
    limit = "50",
    offset = "0",
  } = req.query;

  // Build query
  let query = `
    SELECT
      id, visitor_id, customer_id, first_touch_at, conversion_at,
      journey_duration_hours, total_touchpoints, total_sessions,
      platforms_involved, conversion_type, conversion_value, status, journey_path
    FROM customer_journeys
    WHERE org_id = $1
  `;
  const params: unknown[] = [orgId];
  let paramCount = 1;

  if (status) {
    paramCount++;
    query += ` AND status = $${paramCount}`;
    params.push(status);
  }

  if (platform) {
    paramCount++;
    query += ` AND $${paramCount} = ANY(platforms_involved)`;
    params.push(platform);
  }

  if (dateFrom) {
    paramCount++;
    query += ` AND first_touch_at >= $${paramCount}::date`;
    params.push(dateFrom);
  }

  if (dateTo) {
    paramCount++;
    query += ` AND first_touch_at < $${paramCount}::date + interval '1 day'`;
    params.push(dateTo);
  }

  query += ` ORDER BY first_touch_at DESC`;
  query += ` LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
  params.push(parseInt(limit as string, 10), parseInt(offset as string, 10));

  const result = await withPgClient(async client => {
    return client.query<JourneyRow>(query, params);
  });

  const journeys = result.rows.map(row => ({
    id: row.id,
    visitorId: row.visitor_id,
    customerId: row.customer_id,
    firstTouchAt: row.first_touch_at,
    conversionAt: row.conversion_at,
    journeyDurationHours: row.journey_duration_hours
      ? parseFloat(row.journey_duration_hours)
      : null,
    totalTouchpoints: row.total_touchpoints,
    totalSessions: row.total_sessions,
    platformsInvolved: row.platforms_involved,
    conversionType: row.conversion_type,
    conversionValue: row.conversion_value
      ? parseFloat(row.conversion_value)
      : null,
    status: row.status,
    journeyPath: row.journey_path,
  }));

  // Get total count
  const countResult = await withPgClient(async client => {
    return client.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM customer_journeys WHERE org_id = $1`,
      [orgId]
    );
  });

  return res.status(200).json({
    ok: true,
    journeys,
    total: parseInt(countResult.rows[0].count, 10),
    limit: parseInt(limit as string, 10),
    offset: parseInt(offset as string, 10),
  });
}

async function handleCreateJourney(
  req: NextApiRequest,
  res: NextApiResponse,
  orgId: string
) {
  const {
    visitorId,
    conversionType,
    conversionValue,
    status = "open",
  } = req.body;

  if (!visitorId) {
    return res.status(400).json({
      ok: false,
      error: "visitorId is required",
    });
  }

  // Use the database function to rebuild the journey
  const result = await withPgClient(async client => {
    // First check if there are touchpoints
    const touchpointCheck = await client.query(
      `SELECT COUNT(*) as count FROM ad_touchpoints WHERE org_id = $1 AND visitor_id = $2`,
      [orgId, visitorId]
    );

    if (parseInt(touchpointCheck.rows[0].count, 10) === 0) {
      return { error: "No touchpoints found for this visitor" };
    }

    // Rebuild the journey
    const journeyResult = await client.query<{
      rebuild_customer_journey: string;
    }>(`SELECT rebuild_customer_journey($1, $2)`, [orgId, visitorId]);

    const journeyId = journeyResult.rows[0].rebuild_customer_journey;

    // Update conversion info if provided
    if (conversionType || conversionValue || status === "converted") {
      await client.query(
        `UPDATE customer_journeys
         SET conversion_type = COALESCE($3, conversion_type),
             conversion_value = COALESCE($4, conversion_value),
             status = COALESCE($5, status),
             conversion_at = CASE WHEN $5 = 'converted' THEN now() ELSE conversion_at END,
             journey_duration_hours = CASE
               WHEN $5 = 'converted'
               THEN EXTRACT(EPOCH FROM (now() - first_touch_at)) / 3600
               ELSE journey_duration_hours
             END,
             updated_at = now()
         WHERE id = $1 AND org_id = $2`,
        [journeyId, orgId, conversionType, conversionValue, status]
      );
    }

    // Return the journey
    const finalResult = await client.query<JourneyRow>(
      `SELECT * FROM customer_journeys WHERE id = $1`,
      [journeyId]
    );

    return { journey: finalResult.rows[0] };
  });

  if ("error" in result) {
    return res.status(400).json({ ok: false, error: result.error });
  }

  const journey = result.journey;

  return res.status(201).json({
    ok: true,
    journey: {
      id: journey.id,
      visitorId: journey.visitor_id,
      customerId: journey.customer_id,
      firstTouchAt: journey.first_touch_at,
      conversionAt: journey.conversion_at,
      totalTouchpoints: journey.total_touchpoints,
      platformsInvolved: journey.platforms_involved,
      status: journey.status,
    },
  });
}

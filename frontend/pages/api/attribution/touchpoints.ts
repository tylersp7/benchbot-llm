/**
 * Touchpoints API
 *
 * Records ad touchpoints (impressions/clicks) for customer journey tracking.
 * Called from client-side tracking scripts or server-side integrations.
 *
 * POST /api/attribution/touchpoints - Record a new touchpoint
 * GET /api/attribution/touchpoints - List touchpoints for a visitor
 *
 * @module pages/api/attribution/touchpoints
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { addDays } from "date-fns";

interface TouchpointInput {
  visitorId: string;
  sessionId?: string;
  touchpointType: "impression" | "click" | "view_through";
  platform: string;
  campaignId?: string;
  campaignName?: string;
  adGroupId?: string;
  adGroupName?: string;
  adId?: string;
  adName?: string;
  keyword?: string;
  matchType?: string;
  cost?: number;
  clickId?: string;
  // Conversion window in days (default 30)
  conversionWindowDays?: number;
}

interface TouchpointRow {
  id: string;
  visitor_id: string;
  session_id: string | null;
  touchpoint_type: string;
  occurred_at: Date;
  platform: string;
  campaign_id: string | null;
  campaign_name: string | null;
  ad_group_id: string | null;
  ad_group_name: string | null;
  ad_id: string | null;
  ad_name: string | null;
  keyword: string | null;
  match_type: string | null;
  cost: string | null;
  click_id: string | null;
  expires_at: Date | null;
}

// Default conversion windows by platform (in days)
const DEFAULT_CONVERSION_WINDOWS: Record<string, number> = {
  google_ads: 30,
  meta_ads: 7,
  linkedin_ads: 30,
  tiktok_ads: 7,
  microsoft_ads: 30,
  default: 30,
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method === "POST") {
      return handleRecordTouchpoint(req, res, auth.orgId);
    }

    if (req.method === "GET") {
      return handleListTouchpoints(req, res, auth.orgId);
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (error) {
    console.error("[api/attribution/touchpoints] Error:", error);

    if ((error as Error).message?.includes("Unauthorized")) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

async function handleRecordTouchpoint(
  req: NextApiRequest,
  res: NextApiResponse,
  orgId: string
) {
  const input: TouchpointInput = req.body;

  // Validate required fields
  if (!input.visitorId) {
    return res.status(400).json({ ok: false, error: "visitorId is required" });
  }

  if (!input.platform) {
    return res.status(400).json({ ok: false, error: "platform is required" });
  }

  const validTypes = ["impression", "click", "view_through"];
  if (!input.touchpointType || !validTypes.includes(input.touchpointType)) {
    return res.status(400).json({
      ok: false,
      error: `touchpointType must be one of: ${validTypes.join(", ")}`,
    });
  }

  // Calculate expiration date
  const conversionWindowDays =
    input.conversionWindowDays ??
    DEFAULT_CONVERSION_WINDOWS[input.platform] ??
    DEFAULT_CONVERSION_WINDOWS.default;

  const expiresAt = addDays(new Date(), conversionWindowDays);

  // Insert touchpoint
  const result = await withPgClient(async client => {
    // First, find or create session if sessionId provided
    let sessionUuid: string | null = null;

    if (input.sessionId) {
      // Check if session exists
      const sessionResult = await client.query<{ id: string }>(
        `SELECT id FROM visitor_sessions
         WHERE org_id = $1 AND visitor_id = $2 AND session_id = $3`,
        [orgId, input.visitorId, input.sessionId]
      );

      if (sessionResult.rows.length > 0) {
        sessionUuid = sessionResult.rows[0].id;
      } else {
        // Create new session
        const newSession = await client.query<{ id: string }>(
          `INSERT INTO visitor_sessions (org_id, visitor_id, session_id, started_at)
           VALUES ($1, $2, $3, now())
           RETURNING id`,
          [orgId, input.visitorId, input.sessionId]
        );
        sessionUuid = newSession.rows[0].id;
      }
    }

    // Insert touchpoint
    const touchpointResult = await client.query<TouchpointRow>(
      `INSERT INTO ad_touchpoints (
         org_id, session_id, visitor_id, touchpoint_type, platform,
         campaign_id, campaign_name, ad_group_id, ad_group_name,
         ad_id, ad_name, keyword, match_type, cost, click_id, expires_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [
        orgId,
        sessionUuid,
        input.visitorId,
        input.touchpointType,
        input.platform,
        input.campaignId ?? null,
        input.campaignName ?? null,
        input.adGroupId ?? null,
        input.adGroupName ?? null,
        input.adId ?? null,
        input.adName ?? null,
        input.keyword ?? null,
        input.matchType ?? null,
        input.cost ?? null,
        input.clickId ?? null,
        expiresAt,
      ]
    );

    return touchpointResult.rows[0];
  });

  return res.status(201).json({
    ok: true,
    touchpoint: {
      id: result.id,
      visitorId: result.visitor_id,
      sessionId: result.session_id,
      touchpointType: result.touchpoint_type,
      occurredAt: result.occurred_at,
      platform: result.platform,
      campaignId: result.campaign_id,
      campaignName: result.campaign_name,
      expiresAt: result.expires_at,
    },
  });
}

async function handleListTouchpoints(
  req: NextApiRequest,
  res: NextApiResponse,
  orgId: string
) {
  const {
    visitorId,
    platform,
    dateFrom,
    dateTo,
    limit = "100",
    offset = "0",
  } = req.query;

  if (!visitorId) {
    return res.status(400).json({ ok: false, error: "visitorId is required" });
  }

  // Build query
  let query = `
    SELECT * FROM ad_touchpoints
    WHERE org_id = $1 AND visitor_id = $2
  `;
  const params: unknown[] = [orgId, visitorId];
  let paramCount = 2;

  if (platform) {
    paramCount++;
    query += ` AND platform = $${paramCount}`;
    params.push(platform);
  }

  if (dateFrom) {
    paramCount++;
    query += ` AND occurred_at >= $${paramCount}::date`;
    params.push(dateFrom);
  }

  if (dateTo) {
    paramCount++;
    query += ` AND occurred_at < $${paramCount}::date + interval '1 day'`;
    params.push(dateTo);
  }

  query += ` ORDER BY occurred_at DESC`;
  query += ` LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
  params.push(parseInt(limit as string, 10), parseInt(offset as string, 10));

  const result = await withPgClient(async client => {
    return client.query<TouchpointRow>(query, params);
  });

  const touchpoints = result.rows.map(row => ({
    id: row.id,
    visitorId: row.visitor_id,
    sessionId: row.session_id,
    touchpointType: row.touchpoint_type,
    occurredAt: row.occurred_at,
    platform: row.platform,
    campaignId: row.campaign_id,
    campaignName: row.campaign_name,
    adGroupId: row.ad_group_id,
    adGroupName: row.ad_group_name,
    adId: row.ad_id,
    adName: row.ad_name,
    keyword: row.keyword,
    matchType: row.match_type,
    cost: row.cost ? parseFloat(row.cost) : null,
    clickId: row.click_id,
    expiresAt: row.expires_at,
  }));

  return res.status(200).json({
    ok: true,
    touchpoints,
    count: touchpoints.length,
  });
}

/**
 * Track Upgrade API
 *
 * POST /api/billing/track-upgrade
 *
 * Records when users click upgrade CTAs, start checkout, or complete upgrades.
 * Used for attribution analysis to understand what drives conversions.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";
import { z } from "zod";

const TrackUpgradeSchema = z.object({
  // What triggered the upgrade
  triggerFeature: z.enum([
    "locked_recommendation",
    "data_source_limit",
    "team_member_limit",
    "forecast_limit",
    "simulator_locked",
    "reports_locked",
    "api_locked",
    "pricing_page",
    "settings_billing",
    "trial_ending",
    "usage_warning",
    "email_cta",
    "other",
  ]),
  triggerContext: z.record(z.unknown()).optional(),

  // Tier info
  fromTier: z.enum(["free", "essentials", "pro", "enterprise"]),
  toTier: z.enum(["free", "essentials", "pro", "enterprise"]).optional(),

  // Event type
  eventType: z.enum(["cta_click", "checkout_started", "checkout_completed"]),

  // Attribution metadata
  pageUrl: z.string().optional(),
  sessionId: z.string().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),

  // For updating existing events
  upgradeEventId: z.string().uuid().optional(),
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Parse and validate
  const parseResult = TrackUpgradeSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: "Invalid request body",
      details: parseResult.error.errors,
    });
  }

  const {
    triggerFeature,
    triggerContext,
    fromTier,
    toTier,
    eventType,
    pageUrl,
    sessionId,
    utmSource,
    utmMedium,
    utmCampaign,
    upgradeEventId,
  } = parseResult.data;

  try {
    const result = await withPgClient(async client => {
      if (eventType === "cta_click") {
        // Create new upgrade event
        const insertResult = await client.query<{ id: string }>(
          `INSERT INTO upgrade_events (
            org_id, trigger_feature, trigger_context, from_tier, to_tier,
            page_url, session_id, utm_source, utm_medium, utm_campaign
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING id`,
          [
            orgId,
            triggerFeature,
            triggerContext ? JSON.stringify(triggerContext) : null,
            fromTier,
            toTier ?? null,
            pageUrl ?? null,
            sessionId ?? null,
            utmSource ?? null,
            utmMedium ?? null,
            utmCampaign ?? null,
          ]
        );
        return { id: insertResult.rows[0].id, created: true };
      }

      if (eventType === "checkout_started" && upgradeEventId) {
        // Update existing event with checkout timestamp
        await client.query(
          `UPDATE upgrade_events
           SET checkout_started_at = NOW(), to_tier = COALESCE($2, to_tier)
           WHERE id = $1 AND org_id = $3`,
          [upgradeEventId, toTier, orgId]
        );
        return { id: upgradeEventId, updated: "checkout_started" };
      }

      if (eventType === "checkout_completed" && upgradeEventId) {
        // Update existing event with completion timestamp
        await client.query(
          `UPDATE upgrade_events
           SET checkout_completed_at = NOW(), to_tier = COALESCE($2, to_tier)
           WHERE id = $1 AND org_id = $3`,
          [upgradeEventId, toTier, orgId]
        );
        return { id: upgradeEventId, updated: "checkout_completed" };
      }

      // If no upgradeEventId for checkout events, create a new one
      if (eventType === "checkout_started" || eventType === "checkout_completed") {
        const insertResult = await client.query<{ id: string }>(
          `INSERT INTO upgrade_events (
            org_id, trigger_feature, trigger_context, from_tier, to_tier,
            page_url, session_id, utm_source, utm_medium, utm_campaign,
            checkout_started_at, checkout_completed_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          RETURNING id`,
          [
            orgId,
            triggerFeature,
            triggerContext ? JSON.stringify(triggerContext) : null,
            fromTier,
            toTier ?? null,
            pageUrl ?? null,
            sessionId ?? null,
            utmSource ?? null,
            utmMedium ?? null,
            utmCampaign ?? null,
            eventType === "checkout_started" || eventType === "checkout_completed" ? new Date() : null,
            eventType === "checkout_completed" ? new Date() : null,
          ]
        );
        return { id: insertResult.rows[0].id, created: true };
      }

      throw new Error("Invalid event type");
    });

    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error("[track-upgrade] Error:", error);
    return res.status(500).json({ error: "Failed to track upgrade event" });
  }
}

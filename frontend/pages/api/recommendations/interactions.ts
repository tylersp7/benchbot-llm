/**
 * Recommendation Interactions API
 *
 * POST /api/recommendations/interactions
 *
 * Records user interactions with recommendations to enable:
 * 1. Click-through rate tracking
 * 2. Action rate measurement
 * 3. Outcome-based effectiveness scoring
 *
 * This data feeds back into recommendation ranking to surface
 * the most historically effective recommendations.
 *
 * @module pages/api/recommendations/interactions
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";
import { z } from "zod";
import { recordActivationMilestone } from "@/lib/server/activation-tracking";

const InteractionSchema = z.object({
  recommendationId: z.string().min(1),
  recommendationType: z.string().min(1),
  recommendationCategory: z.string().optional(),
  platform: z.string().optional(),
  interactionType: z.enum(["viewed", "clicked", "dismissed", "acted_upon"]),
  contextMetrics: z.record(z.unknown()).optional(),
  recommendationDetails: z.record(z.unknown()).optional(),
});

const BatchInteractionSchema = z.object({
  interactions: z.array(InteractionSchema).min(1).max(50),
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

  // Parse body if it's a string (handles cases where Content-Type wasn't set correctly)
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  // Support both single and batch interactions
  const isBatch = body && typeof body === "object" && "interactions" in body;

  try {
    if (isBatch) {
      // Batch mode
      const parseResult = BatchInteractionSchema.safeParse(body);
      if (!parseResult.success) {
        return res.status(400).json({
          error: "Invalid request body",
          details: parseResult.error.errors,
        });
      }

      const { interactions } = parseResult.data;

      await withPgClient(async client => {
        const values = interactions
          .map((i, idx) => {
            const offset = idx * 8;
            return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8})`;
          })
          .join(", ");

        const params = interactions.flatMap(i => [
          orgId,
          i.recommendationId,
          i.recommendationType,
          i.recommendationCategory ?? null,
          i.platform ?? null,
          i.interactionType,
          i.contextMetrics ? JSON.stringify(i.contextMetrics) : null,
          i.recommendationDetails
            ? JSON.stringify(i.recommendationDetails)
            : null,
        ]);

        await client.query(
          `INSERT INTO recommendation_interactions (
            org_id, recommendation_id, recommendation_type, recommendation_category,
            platform, interaction_type, context_metrics, recommendation_details
          ) VALUES ${values}`,
          params
        );
      });

      // Record activation milestone if any "viewed" interactions (fire-and-forget)
      if (interactions.some(i => i.interactionType === "viewed")) {
        recordActivationMilestone(orgId, "recommendation_viewed").catch(() => {});
      }

      return res.status(200).json({ ok: true, recorded: interactions.length });
    } else {
      // Single interaction mode
      const parseResult = InteractionSchema.safeParse(body);
      if (!parseResult.success) {
        return res.status(400).json({
          error: "Invalid request body",
          details: parseResult.error.errors,
        });
      }

      const {
        recommendationId,
        recommendationType,
        recommendationCategory,
        platform,
        interactionType,
        contextMetrics,
        recommendationDetails,
      } = parseResult.data;

      const result = await withPgClient(async client => {
        const insertResult = await client.query<{ id: string }>(
          `INSERT INTO recommendation_interactions (
            org_id, recommendation_id, recommendation_type, recommendation_category,
            platform, interaction_type, context_metrics, recommendation_details
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id`,
          [
            orgId,
            recommendationId,
            recommendationType,
            recommendationCategory ?? null,
            platform ?? null,
            interactionType,
            contextMetrics ? JSON.stringify(contextMetrics) : null,
            recommendationDetails
              ? JSON.stringify(recommendationDetails)
              : null,
          ]
        );

        return insertResult.rows[0];
      });

      // Record activation milestone if "viewed" interaction (fire-and-forget)
      if (interactionType === "viewed") {
        recordActivationMilestone(orgId, "recommendation_viewed").catch(() => {});
      }

      return res.status(200).json({ ok: true, id: result.id });
    }
  } catch (error) {
    console.error("[api/recommendations/interactions] Error:", error);
    return res.status(500).json({ error: "Failed to record interaction" });
  }
}

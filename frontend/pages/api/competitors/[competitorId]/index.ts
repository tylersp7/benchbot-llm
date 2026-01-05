/**
 * Single Competitor API
 *
 * Get, update, or delete a specific competitor.
 *
 * @route GET /api/competitors/[competitorId] - Get competitor details
 * @route PATCH /api/competitors/[competitorId] - Update competitor
 * @route DELETE /api/competitors/[competitorId] - Delete competitor
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { getAuth } from "@clerk/nextjs/server";

interface CompetitorWithStats {
  id: number;
  orgId: string;
  domain: string;
  label?: string;
  metaPageId?: string;
  googleAdsAdvertiserId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  stats: {
    totalCreatives: number;
    fetchedCount: number;
    errorCount: number;
    staleCount: number;
    metaAdsCount: number;
    webPagesCount: number;
    lastFetchedAt?: string;
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    | { competitor: CompetitorWithStats }
    | { success: boolean }
    | { error: string }
  >
) {
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const competitorId = parseInt(req.query.competitorId as string, 10);

  if (isNaN(competitorId)) {
    return res.status(400).json({ error: "Invalid competitorId" });
  }

  if (req.method === "GET") {
    return handleGet(orgId, competitorId, res);
  }

  if (req.method === "PATCH") {
    return handlePatch(orgId, competitorId, req, res);
  }

  if (req.method === "DELETE") {
    return handleDelete(orgId, competitorId, res);
  }

  return res.status(405).json({ error: "Method not allowed" });
}

async function handleGet(
  orgId: string,
  competitorId: number,
  res: NextApiResponse<{ competitor: CompetitorWithStats } | { error: string }>
) {
  try {
    const competitor = await withPgClient(async client => {
      // Get competitor with stats from the view
      const result = await client.query<{
        id: number;
        org_id: string;
        domain: string;
        label?: string;
        meta_page_id?: string;
        google_ads_advertiser_id?: string;
        metadata?: Record<string, unknown>;
        created_at: string;
        total_creatives: string;
        fetched_count: string;
        error_count: string;
        stale_count: string;
        meta_ads_count: string;
        web_pages_count: string;
        last_fetched_at?: string;
      }>(
        `
        SELECT
          c.id, c.org_id, c.domain, c.label, c.meta_page_id,
          c.google_ads_advertiser_id, c.metadata, c.created_at,
          COALESCE(s.total_creatives, 0) as total_creatives,
          COALESCE(s.fetched_count, 0) as fetched_count,
          COALESCE(s.error_count, 0) as error_count,
          COALESCE(s.stale_count, 0) as stale_count,
          COALESCE(s.meta_ads_count, 0) as meta_ads_count,
          COALESCE(s.web_pages_count, 0) as web_pages_count,
          s.last_fetched_at
        FROM ext_competitors c
        LEFT JOIN v_competitor_creative_summary s
          ON c.id = s.competitor_id AND c.org_id = s.org_id
        WHERE c.org_id = $1 AND c.id = $2
      `,
        [orgId, competitorId]
      );

      const row = result.rows[0];
      if (!row) {
        return null;
      }

      return {
        id: row.id,
        orgId: row.org_id,
        domain: row.domain,
        label: row.label,
        metaPageId: row.meta_page_id,
        googleAdsAdvertiserId: row.google_ads_advertiser_id,
        metadata: row.metadata,
        createdAt: row.created_at,
        stats: {
          totalCreatives: parseInt(row.total_creatives, 10),
          fetchedCount: parseInt(row.fetched_count, 10),
          errorCount: parseInt(row.error_count, 10),
          staleCount: parseInt(row.stale_count, 10),
          metaAdsCount: parseInt(row.meta_ads_count, 10),
          webPagesCount: parseInt(row.web_pages_count, 10),
          lastFetchedAt: row.last_fetched_at,
        },
      };
    });

    if (!competitor) {
      return res.status(404).json({ error: "Competitor not found" });
    }

    return res.status(200).json({ competitor });
  } catch (error) {
    console.error("[api/competitors] Error getting competitor:", error);
    return res.status(500).json({ error: "Failed to get competitor" });
  }
}

async function handlePatch(
  orgId: string,
  competitorId: number,
  req: NextApiRequest,
  res: NextApiResponse<{ competitor: CompetitorWithStats } | { error: string }>
) {
  const { label, metaPageId, googleAdsAdvertiserId, metadata } = req.body;

  try {
    await withPgClient(async client => {
      const result = await client.query(
        `UPDATE ext_competitors
         SET label = COALESCE($3, label),
             meta_page_id = COALESCE($4, meta_page_id),
             google_ads_advertiser_id = COALESCE($5, google_ads_advertiser_id),
             metadata = COALESCE($6, metadata)
         WHERE org_id = $1 AND id = $2
         RETURNING id`,
        [
          orgId,
          competitorId,
          label !== undefined ? label : null,
          metaPageId !== undefined ? metaPageId : null,
          googleAdsAdvertiserId !== undefined ? googleAdsAdvertiserId : null,
          metadata !== undefined ? JSON.stringify(metadata) : null,
        ]
      );

      if (result.rowCount === 0) {
        throw new Error("Competitor not found");
      }
    });

    // Return updated competitor
    return handleGet(orgId, competitorId, res);
  } catch (error) {
    if (error instanceof Error && error.message === "Competitor not found") {
      return res.status(404).json({ error: "Competitor not found" });
    }
    console.error("[api/competitors] Error updating competitor:", error);
    return res.status(500).json({ error: "Failed to update competitor" });
  }
}

async function handleDelete(
  orgId: string,
  competitorId: number,
  res: NextApiResponse<{ success: boolean } | { error: string }>
) {
  try {
    await withPgClient(async client => {
      // Delete creatives first (cascade should handle this, but be explicit)
      await client.query(
        `DELETE FROM ext_competitor_creatives
         WHERE org_id = $1 AND competitor_id = $2`,
        [orgId, competitorId]
      );

      const result = await client.query(
        `DELETE FROM ext_competitors
         WHERE org_id = $1 AND id = $2`,
        [orgId, competitorId]
      );

      if (result.rowCount === 0) {
        throw new Error("Competitor not found");
      }
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Competitor not found") {
      return res.status(404).json({ error: "Competitor not found" });
    }
    console.error("[api/competitors] Error deleting competitor:", error);
    return res.status(500).json({ error: "Failed to delete competitor" });
  }
}

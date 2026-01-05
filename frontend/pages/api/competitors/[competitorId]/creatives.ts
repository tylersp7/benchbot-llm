/**
 * Competitor Creatives API
 *
 * List scraped creatives for a specific competitor.
 *
 * @route GET /api/competitors/[competitorId]/creatives - List creatives
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { getAuth } from "@clerk/nextjs/server";

interface Creative {
  id: number;
  competitorId: number;
  domain: string;
  url: string;
  title?: string;
  description?: string;
  source: string;
  meta?: {
    platform?: string;
    ad_format?: string;
    cta_text?: string;
    cta_url?: string;
    images?: string[];
    og_image?: string;
    [key: string]: unknown;
  };
  fetchedAt: string;
  status: "pending" | "fetched" | "error" | "stale";
  errorMessage?: string;
}

interface CreativesListResponse {
  creatives: Creative[];
  total: number;
  bySource: {
    web: number;
    meta: number;
    google: number;
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CreativesListResponse | { error: string }>
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const competitorId = parseInt(req.query.competitorId as string, 10);

  if (isNaN(competitorId)) {
    return res.status(400).json({ error: "Invalid competitorId" });
  }

  // Query params
  const source = req.query.source as string | undefined;
  const status = req.query.status as string | undefined;
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
  const offset = parseInt(req.query.offset as string) || 0;

  try {
    const result = await withPgClient(async client => {
      // Verify competitor belongs to org
      const competitorCheck = await client.query(
        `SELECT id FROM ext_competitors WHERE org_id = $1 AND id = $2`,
        [orgId, competitorId]
      );

      if (competitorCheck.rowCount === 0) {
        return null;
      }

      // Build query with filters
      let query = `
        SELECT id, competitor_id, domain, url, title, description, source, meta,
               fetched_at, status, error_message
        FROM ext_competitor_creatives
        WHERE org_id = $1 AND competitor_id = $2
      `;
      const params: unknown[] = [orgId, competitorId];

      if (source) {
        params.push(source);
        query += ` AND source = $${params.length}`;
      }

      if (status) {
        params.push(status);
        query += ` AND status = $${params.length}`;
      }

      query += ` ORDER BY fetched_at DESC`;

      params.push(limit);
      query += ` LIMIT $${params.length}`;

      params.push(offset);
      query += ` OFFSET $${params.length}`;

      const creativesResult = await client.query<{
        id: number;
        competitor_id: number;
        domain: string;
        url: string;
        title?: string;
        description?: string;
        source: string;
        meta?: Record<string, unknown>;
        fetched_at: string;
        status: "pending" | "fetched" | "error" | "stale";
        error_message?: string;
      }>(query, params);

      // Get counts by source
      const countsResult = await client.query<{
        source: string;
        count: string;
      }>(
        `
        SELECT COALESCE(source, 'web') as source, COUNT(*) as count
        FROM ext_competitor_creatives
        WHERE org_id = $1 AND competitor_id = $2
        GROUP BY source
      `,
        [orgId, competitorId]
      );

      const bySource = { web: 0, meta: 0, google: 0 };
      for (const row of countsResult.rows) {
        if (row.source === "web") bySource.web = parseInt(row.count, 10);
        else if (row.source === "meta") bySource.meta = parseInt(row.count, 10);
        else if (row.source === "google")
          bySource.google = parseInt(row.count, 10);
      }

      const total = bySource.web + bySource.meta + bySource.google;

      const creatives: Creative[] = creativesResult.rows.map(row => ({
        id: row.id,
        competitorId: row.competitor_id,
        domain: row.domain,
        url: row.url,
        title: row.title,
        description: row.description,
        source: row.source || "web",
        meta: row.meta as Creative["meta"],
        fetchedAt: row.fetched_at,
        status: row.status,
        errorMessage: row.error_message,
      }));

      return { creatives, total, bySource };
    });

    if (!result) {
      return res.status(404).json({ error: "Competitor not found" });
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error(
      "[api/competitors/creatives] Error listing creatives:",
      error
    );
    return res.status(500).json({ error: "Failed to list creatives" });
  }
}

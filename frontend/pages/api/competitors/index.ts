/**
 * Competitors API
 *
 * Manage competitor domains for creative monitoring.
 *
 * @route GET /api/competitors - List competitors for the org
 * @route POST /api/competitors - Add a new competitor
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { getAuth } from "@clerk/nextjs/server";

interface Competitor {
  id: number;
  orgId: string;
  domain: string;
  label?: string;
  metaPageId?: string;
  googleAdsAdvertiserId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface CompetitorListResponse {
  competitors: Competitor[];
  total: number;
}

interface CompetitorCreateResponse {
  competitor: Competitor;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    CompetitorListResponse | CompetitorCreateResponse | { error: string }
  >
) {
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method === "GET") {
    return handleGet(orgId, res);
  }

  if (req.method === "POST") {
    return handlePost(orgId, req, res);
  }

  return res.status(405).json({ error: "Method not allowed" });
}

async function handleGet(
  orgId: string,
  res: NextApiResponse<CompetitorListResponse | { error: string }>
) {
  try {
    const competitors = await withPgClient(async client => {
      const result = await client.query<{
        id: number;
        org_id: string;
        domain: string;
        label?: string;
        meta_page_id?: string;
        google_ads_advertiser_id?: string;
        metadata?: Record<string, unknown>;
        created_at: string;
      }>(
        `
        SELECT id, org_id, domain, label, meta_page_id, google_ads_advertiser_id,
               metadata, created_at
        FROM ext_competitors
        WHERE org_id = $1
        ORDER BY created_at DESC
      `,
        [orgId]
      );

      return result.rows.map(row => ({
        id: row.id,
        orgId: row.org_id,
        domain: row.domain,
        label: row.label,
        metaPageId: row.meta_page_id,
        googleAdsAdvertiserId: row.google_ads_advertiser_id,
        metadata: row.metadata,
        createdAt: row.created_at,
      }));
    });

    return res.status(200).json({
      competitors,
      total: competitors.length,
    });
  } catch (error) {
    console.error("[api/competitors] Error listing competitors:", error);
    return res.status(500).json({ error: "Failed to list competitors" });
  }
}

async function handlePost(
  orgId: string,
  req: NextApiRequest,
  res: NextApiResponse<CompetitorCreateResponse | { error: string }>
) {
  const { domain, label, metaPageId, googleAdsAdvertiserId, metadata } =
    req.body;

  if (!domain || typeof domain !== "string") {
    return res.status(400).json({ error: "domain is required" });
  }

  // Normalize domain (remove protocol, www, trailing slashes)
  const normalizedDomain = domain
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "")
    .toLowerCase();

  try {
    const competitor = await withPgClient(async client => {
      const result = await client.query<{
        id: number;
        org_id: string;
        domain: string;
        label?: string;
        meta_page_id?: string;
        google_ads_advertiser_id?: string;
        metadata?: Record<string, unknown>;
        created_at: string;
      }>(
        `
        INSERT INTO ext_competitors (org_id, domain, label, meta_page_id, google_ads_advertiser_id, metadata)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (org_id, domain) DO UPDATE
        SET label = COALESCE(EXCLUDED.label, ext_competitors.label),
            meta_page_id = COALESCE(EXCLUDED.meta_page_id, ext_competitors.meta_page_id),
            google_ads_advertiser_id = COALESCE(EXCLUDED.google_ads_advertiser_id, ext_competitors.google_ads_advertiser_id),
            metadata = COALESCE(EXCLUDED.metadata, ext_competitors.metadata)
        RETURNING id, org_id, domain, label, meta_page_id, google_ads_advertiser_id, metadata, created_at
      `,
        [
          orgId,
          normalizedDomain,
          label || null,
          metaPageId || null,
          googleAdsAdvertiserId || null,
          metadata ? JSON.stringify(metadata) : null,
        ]
      );

      const row = result.rows[0];
      if (!row) {
        throw new Error("Failed to create competitor");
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
      };
    });

    return res.status(201).json({ competitor });
  } catch (error) {
    console.error("[api/competitors] Error creating competitor:", error);
    return res.status(500).json({ error: "Failed to create competitor" });
  }
}

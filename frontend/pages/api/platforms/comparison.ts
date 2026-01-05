import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "@/lib/server/db";

/**
 * API Route: /api/platforms/comparison
 * Get platform comparison metrics and performance data
 *
 * GET: Fetch platform comparison data
 * Query params:
 * - startDate (optional): ISO date string
 * - endDate (optional): ISO date string
 * - platforms (optional): comma-separated platform names
 */

interface PlatformMetrics {
  platform: string;
  totalSpend: number;
  totalLeads: number;
  costPerLead: number;
  roas: number;
  impressions: number;
  clicks: number;
  conversions: number;
  status: "excellent" | "good" | "ok" | "needs_attention";
}

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  try {
    const { userId, orgId } = getAuth(req);

    // Verify authentication
    if (!userId || !orgId) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized: Missing authentication",
      });
    }

    if (req.method !== "GET") {
      return res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed. Use GET.`,
      });
    }

    const { startDate, endDate, platforms } = req.query;

    const pool = getPool();

    try {
      // Build WHERE clause based on filters
      const conditions = ["r.org_id = $1"];
      const params: any[] = [orgId];

      if (startDate) {
        conditions.push(`r.period_start >= $${params.length + 1}`);
        params.push(startDate);
      }

      if (endDate) {
        conditions.push(`r.period_end <= $${params.length + 1}`);
        params.push(endDate);
      }

      if (platforms) {
        const platformList = (platforms as string)
          .split(",")
          .map(p => p.trim());
        conditions.push(`ds.platform = ANY($${params.length + 1})`);
        params.push(platformList);
      }

      const whereClause = conditions.join(" AND ");

      // Query platform metrics from reports and data sources
      const result = await pool.query(
        `SELECT 
           ds.platform,
           SUM(CAST(r.summary_stats->>'total_spend' AS NUMERIC)) AS total_spend,
           SUM(CAST(r.summary_stats->>'total_leads' AS NUMERIC)) AS total_leads,
           AVG(CAST(r.summary_stats->>'cost_per_lead' AS NUMERIC)) AS cost_per_lead,
           AVG(CAST(r.summary_stats->>'roas' AS NUMERIC)) AS roas,
           SUM(CAST(r.summary_stats->>'impressions' AS NUMERIC)) AS impressions,
           SUM(CAST(r.summary_stats->>'clicks' AS NUMERIC)) AS clicks,
           SUM(CAST(r.summary_stats->>'conversions' AS NUMERIC)) AS conversions
         FROM reports r
         JOIN data_sources ds ON r.data_source_id = ds.id
         WHERE ${whereClause}
         GROUP BY ds.platform
         ORDER BY total_spend DESC`,
        params
      );

      // Calculate status for each platform based on performance
      const platformData: PlatformMetrics[] = result.rows.map(row => {
        const roas = parseFloat(row.roas) || 0;
        const cpl = parseFloat(row.cost_per_lead) || 0;

        let status: PlatformMetrics["status"] = "ok";
        if (roas > 3.0 && cpl < 50) {
          status = "excellent";
        } else if (roas > 2.0 && cpl < 100) {
          status = "good";
        } else if (roas < 1.0 || cpl > 200) {
          status = "needs_attention";
        }

        return {
          platform: row.platform,
          totalSpend: parseFloat(row.total_spend) || 0,
          totalLeads: parseInt(row.total_leads) || 0,
          costPerLead: cpl,
          roas: roas,
          impressions: parseInt(row.impressions) || 0,
          clicks: parseInt(row.clicks) || 0,
          conversions: parseInt(row.conversions) || 0,
          status,
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          platforms: platformData,
          totalPlatforms: platformData.length,
          dateRange: {
            start: startDate || "all",
            end: endDate || "all",
          },
        },
      });
    } catch (dbError) {
      console.error("Database error fetching platform comparison:", dbError);
      return res.status(500).json({
        success: false,
        error: "Failed to fetch platform comparison data",
      });
    }
  } catch (err) {
    console.error("Unexpected error in platform comparison API:", err);
    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
}

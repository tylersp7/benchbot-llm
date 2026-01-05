import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { getPool } from "@/lib/server/db";

interface GeoMetric {
  geo_level: "state" | "county" | "zip";
  geo_code: string;
  geo_name?: string;
  spend: number;
  clicks: number;
  conversions: number;
  roi?: number;
  conversion_rate?: number;
  data_points?: number;
  date: string;
}

// Minimal safe defaults when data is missing
const fallbackGeoMetrics: GeoMetric[] = [
  {
    geo_level: "state",
    geo_code: "ZZ",
    geo_name: "No data",
    spend: 0,
    clicks: 0,
    conversions: 0,
    roi: 0,
    conversion_rate: 0,
    data_points: 0,
    date: new Date().toISOString().slice(0, 10),
  },
];

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    // Authenticate the request
    const { orgId } = await authenticateApiRequest(req);
    const pool = getPool();

    const result = await pool.query(
      `SELECT geo_level, geo_code, geo_name, spend, clicks, conversions, roi, conversion_rate, data_points, date
         FROM geo_metrics
        WHERE org_id = $1
        ORDER BY date DESC, spend DESC
        LIMIT 200`,
      [orgId]
    );

    const rows = result.rows as GeoMetric[];
    res
      .status(200)
      .json({ ok: true, data: rows.length ? rows : fallbackGeoMetrics });
  } catch (error) {
    console.error("Error fetching geo metrics:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;

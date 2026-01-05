import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";

interface ApiResponse {
  success: boolean;
  data?: { upserts: number };
  error?: string;
}

const seedBaselines = [
  {
    industry: "Retail",
    geo: "US",
    metric: "cpa",
    baseline: 45,
    topQuartile: 30,
    bottomQuartile: 70,
    unit: "$",
  },
  {
    industry: "Retail",
    geo: "US",
    metric: "roas",
    baseline: 3.2,
    topQuartile: 4.5,
    bottomQuartile: 2.1,
    unit: "x",
  },
  {
    industry: "SaaS",
    geo: "US",
    metric: "cpa",
    baseline: 120,
    topQuartile: 80,
    bottomQuartile: 180,
    unit: "$",
  },
  {
    industry: "SaaS",
    geo: "US",
    metric: "roas",
    baseline: 4.1,
    topQuartile: 5.5,
    bottomQuartile: 2.8,
    unit: "x",
  },
  {
    industry: "Ecommerce",
    geo: "US",
    metric: "ctr",
    baseline: 1.6,
    topQuartile: 2.3,
    bottomQuartile: 1.0,
    unit: "%",
  },
];

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ success: false, error: "Unauthorized" });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  const pool = getPool();
  let upserts = 0;

  try {
    for (const row of seedBaselines) {
      await pool.query(
        `INSERT INTO industry_baselines (industry, geo, metric, baseline_value, top_quartile, median_value, bottom_quartile, unit)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (industry, geo, metric)
         DO UPDATE SET baseline_value = EXCLUDED.baseline_value,
                       top_quartile = EXCLUDED.top_quartile,
                       median_value = EXCLUDED.median_value,
                       bottom_quartile = EXCLUDED.bottom_quartile,
                       unit = EXCLUDED.unit,
                       updated_at = now()`,
        [
          row.industry,
          row.geo,
          row.metric,
          row.baseline,
          row.topQuartile,
          row.baseline,
          row.bottomQuartile,
          row.unit,
        ]
      );
      upserts++;
    }

    return res.status(200).json({ success: true, data: { upserts } });
  } catch (error) {
    console.error("[benchmarks cron] error", error);
    return res
      .status(500)
      .json({ success: false, error: "Failed to seed benchmarks" });
  }
}

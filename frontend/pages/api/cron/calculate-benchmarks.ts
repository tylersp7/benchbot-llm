import { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

// Simple auth to prevent unauthorized access to the cron job
const a = (req: NextApiRequest): boolean => {
  const a = req.headers.authorization?.replace("Bearer ", "");
  const b = process.env.CRON_SECRET;
  return a !== undefined && b !== undefined && a === b;
};

const calculateBenchmarks = async () => {
  return withPgClient(async client => {
    // 1. Get the average metric value for each org over the last 30 days
    const orgAveragesQuery = `
      SELECT
        u.industry,
        COALESCE(u.geography->>'label', 'global') as geo,
        m.metric_type,
        m.org_id,
        AVG(m.metric_value) as avg_value
      FROM normalized_metrics_unified m
      JOIN user_onboarding_answers u ON m.org_id = u.org_id
      WHERE m.date >= NOW() - INTERVAL '30 days'
        AND u.industry IS NOT NULL
      GROUP BY u.industry, COALESCE(u.geography->>'label', 'global'), m.metric_type, m.org_id;
    `;

    const orgAveragesResult = await client.query(orgAveragesQuery);

    // 2. Group the results by industry, geo, and metric_type
    const groups = new Map<string, number[]>();
    for (const row of orgAveragesResult.rows) {
      const key = `${row.industry}||${row.geo}||${row.metric_type}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(row.avg_value);
    }

    // 3. Calculate percentiles for each group
    const benchmarks: any[] = [];
    for (const [key, values] of groups.entries()) {
      const [industry, geo, metric_type] = key.split("||");
      const sorted = values.sort((a, b) => a - b);
      const p25 = sorted[Math.floor(sorted.length * 0.25)];
      const p50 = sorted[Math.floor(sorted.length * 0.5)];
      const p75 = sorted[Math.floor(sorted.length * 0.75)];
      const p90 = sorted[Math.floor(sorted.length * 0.9)];
      const average = sorted.reduce((a, b) => a + b, 0) / sorted.length;

      benchmarks.push({
        industry,
        geo,
        metric_type,
        p25,
        p50,
        p75,
        p90,
        average,
        sample_size: sorted.length,
      });
    }

    // 4. Bulk insert into the industry_benchmarks table
    if (benchmarks.length > 0) {
      const values = benchmarks.flatMap(b => [
        b.industry,
        b.geo,
        b.metric_type,
        b.p25,
        b.p50,
        b.p75,
        b.p90,
        b.average,
        b.sample_size,
      ]);

      const placeholders = benchmarks
        .map(
          (_, i) =>
            `($${i * 9 + 1}, $${i * 9 + 2}, $${i * 9 + 3}, $${i * 9 + 4}, $${i * 9 + 5}, $${i * 9 + 6}, $${i * 9 + 7}, $${i * 9 + 8}, $${i * 9 + 9})`
        )
        .join(", ");

      const insertQuery = `
        INSERT INTO industry_benchmarks (industry, geo, metric_type, p25, p50, p75, p90, average, sample_size)
        VALUES ${placeholders}
        ON CONFLICT (industry, geo, metric_type) DO UPDATE SET
          p25 = EXCLUDED.p25,
          p50 = EXCLUDED.p50,
          p75 = EXCLUDED.p75,
          p90 = EXCLUDED.p90,
          average = EXCLUDED.average,
          sample_size = EXCLUDED.sample_size,
          updated_at = NOW();
      `;

      await client.query(insertQuery, values);
    }

    return { success: true, benchmarksCalculated: benchmarks.length };
  });
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (!a(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const result = await calculateBenchmarks();
    return res.status(200).json(result);
  } catch (error) {
    console.error("Benchmark calculation failed:", error);
    return res.status(500).json({ error: "Benchmark calculation failed" });
  }
}

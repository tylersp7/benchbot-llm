import { withPgClient } from "./db";

export type IndustryBaseline = {
  industry: string;
  geo?: string | null;
  metric: string;
  value: number;
  period_start?: string | null;
  period_end?: string | null;
  source?: string | null;
};

export async function upsertIndustryBaselines(
  rows: IndustryBaseline[]
): Promise<number> {
  if (!rows.length) return 0;
  return withPgClient(async client => {
    let inserted = 0;
    await client.query("BEGIN");
    try {
      for (const row of rows) {
        // Replace the latest record for this industry/geo/metric/period to avoid duplicates
        await client.query(
          `DELETE FROM industry_baselines
             WHERE industry = $1
               AND COALESCE(geo, '') = COALESCE($2, '')
               AND metric = $3
               AND COALESCE(period_start, '0001-01-01') = COALESCE($4::date, '0001-01-01')`,
          [row.industry, row.geo ?? null, row.metric, row.period_start ?? null]
        );

        await client.query(
          `INSERT INTO industry_baselines (industry, geo, metric, value, period_start, period_end, source)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            row.industry,
            row.geo ?? null,
            row.metric,
            row.value,
            row.period_start ?? null,
            row.period_end ?? null,
            row.source ?? null,
          ]
        );
        inserted += 1;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    return inserted;
  });
}

export async function getIndustryBaselines(
  industry: string,
  geo?: string,
  metrics: string[] = []
): Promise<IndustryBaseline[]> {
  return withPgClient(async client => {
    const conditions = ["industry = $1"];
    const params: Array<string | string[]> = [industry];
    if (geo) {
      params.push(geo);
      conditions.push(`(geo IS NULL OR geo = $${params.length})`);
    }
    if (metrics.length > 0) {
      params.push(metrics);
      conditions.push(`metric = ANY($${params.length})`);
    }
    const where = conditions.join(" AND ");
    const res = await client.query(
      `SELECT industry, geo, metric, value, period_start, period_end, source
         FROM industry_baselines
        WHERE ${where}
        ORDER BY created_at DESC
        LIMIT 100`,
      params
    );
    return res.rows.map(r => ({
      industry: r.industry,
      geo: r.geo,
      metric: r.metric,
      value: Number(r.value),
      period_start: r.period_start
        ? r.period_start.toISOString().slice(0, 10)
        : null,
      period_end: r.period_end ? r.period_end.toISOString().slice(0, 10) : null,
      source: r.source,
    }));
  });
}

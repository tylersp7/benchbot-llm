import type { NextApiRequest, NextApiResponse } from "next";
import { upsertIndustryBaselines } from "@/lib/server/industry-baselines";
import { httpRequest } from "@/lib/server/http-client";
import { withPgClient } from "@/lib/server/db";
import Papa from "papaparse";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const startedAt = Date.now();
    const now = new Date();
    const quarterStart = new Date(
      now.getFullYear(),
      Math.floor(now.getMonth() / 3) * 3,
      1
    );
    const quarterEnd = new Date(quarterStart);
    quarterEnd.setMonth(quarterStart.getMonth() + 3);
    quarterEnd.setDate(quarterEnd.getDate() - 1);
    const period_start = quarterStart.toISOString().slice(0, 10);
    const period_end = quarterEnd.toISOString().slice(0, 10);

    // Seed baselines derived from public benchmarks/research (expandable when live data is available)
    const baselineMatrix: Array<{
      industry: string;
      geo: string;
      metrics: Record<string, number>;
      source: string;
    }> = [
      {
        industry: "ecommerce",
        geo: "US",
        source: "public_seed_2025Q1",
        metrics: { ctr: 0.025, cvr: 0.032, cpa: 45, roas: 3.2, cpc: 1.25 },
      },
      {
        industry: "services",
        geo: "US",
        source: "public_seed_2025Q1",
        metrics: { ctr: 0.018, cvr: 0.02, cpa: 65, roas: 2.1, cpc: 1.6 },
      },
      {
        industry: "saas",
        geo: "US",
        source: "public_seed_2025Q1",
        metrics: { ctr: 0.02, cvr: 0.018, cpa: 120, roas: 4.0, cpc: 2.8 },
      },
      {
        industry: "b2b",
        geo: "US",
        source: "public_seed_2025Q1",
        metrics: { ctr: 0.017, cvr: 0.012, cpa: 140, roas: 3.5, cpc: 3.1 },
      },
      {
        industry: "local_service",
        geo: "US",
        source: "public_seed_2025Q1",
        metrics: { ctr: 0.022, cvr: 0.028, cpa: 75, roas: 2.6, cpc: 1.4 },
      },
    ];

    const rows = baselineMatrix.flatMap(entry =>
      Object.entries(entry.metrics).map(([metric, value]) => ({
        industry: entry.industry,
        geo: entry.geo,
        metric,
        value,
        period_start,
        period_end,
        source: entry.source,
      }))
    );

    // Derive aggregate baselines from recent facts_daily (last 90 days) to provide fresher comparisons.
    const derived = await withPgClient(async client => {
      const result = await client.query<{
        clicks: number;
        impressions: number;
        conversions: number;
        spend: number;
        revenue: number;
      }>(
        `SELECT
           SUM(clicks)::numeric AS clicks,
           SUM(impressions)::numeric AS impressions,
           SUM(conversions)::numeric AS conversions,
           SUM(spend)::numeric AS spend,
           SUM(revenue)::numeric AS revenue
         FROM facts_daily
        WHERE day >= CURRENT_DATE - INTERVAL '90 days'`
      );
      return result.rows[0];
    });

    if (derived) {
      const clicks = Number(derived.clicks ?? 0);
      const impressions = Number(derived.impressions ?? 0);
      const conversions = Number(derived.conversions ?? 0);
      const spend = Number(derived.spend ?? 0);
      const revenue = Number(derived.revenue ?? 0);
      const safeDivide = (num: number, den: number) =>
        den > 0 ? num / den : 0;

      // Only add derived baselines if sufficient volume to be meaningful.
      if (impressions > 0 && clicks > 100 && conversions > 10 && spend > 0) {
        rows.push(
          {
            industry: "aggregate",
            geo: "US",
            metric: "ctr",
            value: safeDivide(clicks, impressions),
            period_start,
            period_end,
            source: "facts_daily_90d",
          },
          {
            industry: "aggregate",
            geo: "US",
            metric: "cvr",
            value: safeDivide(conversions, clicks),
            period_start,
            period_end,
            source: "facts_daily_90d",
          },
          {
            industry: "aggregate",
            geo: "US",
            metric: "cpc",
            value: safeDivide(spend, clicks),
            period_start,
            period_end,
            source: "facts_daily_90d",
          },
          {
            industry: "aggregate",
            geo: "US",
            metric: "cpa",
            value: safeDivide(spend, conversions),
            period_start,
            period_end,
            source: "facts_daily_90d",
          },
          {
            industry: "aggregate",
            geo: "US",
            metric: "roas",
            value: safeDivide(revenue, spend),
            period_start,
            period_end,
            source: "facts_daily_90d",
          }
        );
      }
    }

    // Example FRED pull for CPI as macro baseline, if key provided
    if (process.env.FRED_API_KEY) {
      try {
        const fred = await httpRequest<{
          observations?: Array<{ value?: string }>;
        }>(
          `https://api.stlouisfed.org/fred/series/observations?series_id=CPIAUCSL&api_key=${process.env.FRED_API_KEY}&file_type=json&limit=1`
        );
        const obs = fred.data?.observations?.[0];
        if (obs?.value) {
          rows.push({
            industry: "macro",
            geo: "US",
            metric: "cpi",
            value: Number(obs.value),
            source: "FRED",
            period_start,
            period_end,
          });
        }
      } catch {
        // ignore
      }
    }

    // Optional: pull U.S. unemployment rate from BLS if key is provided
    if (process.env.BLS_API_KEY) {
      try {
        const bls = await httpRequest<{
          Results?: {
            series?: Array<{
              data?: Array<{ year: string; periodName: string; value: string }>;
            }>;
          };
        }>("https://api.bls.gov/publicAPI/v2/timeseries/data/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seriesid: ["LNS14000000"], // Unemployment rate
            startyear: `${now.getFullYear() - 1}`,
            endyear: `${now.getFullYear()}`,
            registrationkey: process.env.BLS_API_KEY,
          }),
        });
        const latestSeries = bls.data?.Results?.series?.[0]?.data ?? [];
        const latest = latestSeries[0];
        if (latest?.value) {
          rows.push({
            industry: "macro",
            geo: "US",
            metric: "unemployment_rate",
            value: Number(latest.value) / 100,
            source: "BLS",
            period_start,
            period_end,
          });
        }
      } catch (err) {
        console.error(
          "[cron/industry-baselines] BLS fetch failed",
          (err as Error).message
        );
      }
    }

    // Optional: ingest external baseline CSV/JSON via INDUSTRY_BASELINE_URL (columns: industry,geo,metric,value,source)
    if (process.env.INDUSTRY_BASELINE_URL) {
      try {
        const external = await httpRequest<string | Record<string, unknown>[]>(
          process.env.INDUSTRY_BASELINE_URL,
          {} // Empty object for options, as responseType is invalid
        );
        const payload = external.data;
        type ExternalBaselineRow = {
          metric?: string;
          Metric?: string;
          industry?: string;
          Industry?: string;
          geo?: string;
          country?: string;
          Geo?: string;
          value?: number | string;
          Value?: number | string;
          baseline?: number | string;
          source?: string;
        };

        let externalRows: ExternalBaselineRow[] = [];
        if (typeof payload === "string") {
          const parsed = Papa.parse<ExternalBaselineRow>(payload, {
            header: true,
          });
          externalRows = parsed.data;
        } else if (Array.isArray(payload)) {
          externalRows = payload as ExternalBaselineRow[];
        }

        externalRows.forEach(item => {
          const metric = (item.metric || item.Metric || "")
            .toString()
            .trim()
            .toLowerCase();
          const industry = (item.industry || item.Industry || "")
            .toString()
            .trim()
            .toLowerCase();
          const geo = item.geo || item.country || item.Geo || "US";
          const value = Number(item.value ?? item.Value ?? item.baseline ?? 0);
          if (metric && industry && Number.isFinite(value)) {
            rows.push({
              industry,
              geo,
              metric,
              value,
              period_start,
              period_end,
              source: item.source || "external_url",
            });
          }
        });
      } catch (err) {
        // Log and continue with seeds
        console.error(
          "[cron/industry-baselines] external baseline fetch failed",
          (err as Error).message
        );
      }
    }
    // Optional: pull Census retail sales YoY as a macro signal (requires CENSUS_API_KEY)
    if (process.env.CENSUS_API_KEY) {
      try {
        const census = await httpRequest<{
          BEARER_TOKEN?: string;
          data?: Array<Array<string | number>>;
        }>(
          `https://api.census.gov/data/timeseries/eits/mrtssales?get=cell_value,time,category_code&time=from+2023&seasonally_adj=yes&data_type_code=SM&key=${process.env.CENSUS_API_KEY}`
        );
        const rowsData = Array.isArray(census.data) ? census.data : [];
        const header = rowsData[0] ?? [];
        const rowsBody = rowsData.slice(1);
        const idxValue = header.indexOf("cell_value");
        const idxTime = header.indexOf("time");
        if (idxValue >= 0 && idxTime >= 0 && rowsBody.length > 0) {
          const latest = rowsBody[rowsBody.length - 1];
          const value = Number(latest[idxValue]);
          if (Number.isFinite(value)) {
            rows.push({
              industry: "macro",
              geo: "US",
              metric: "retail_sales_index",
              value,
              period_start,
              period_end,
              source: "Census",
            });
          }
        }
      } catch (err) {
        console.error(
          "[cron/industry-baselines] Census fetch failed",
          (err as Error).message
        );
      }
    }

    const inserted = await upsertIndustryBaselines(rows);
    const durationMs = Date.now() - startedAt;
    return res.status(200).json({
      ok: true,
      inserted,
      duration_ms: durationMs,
      period_start,
      period_end,
      sources: Array.from(new Set(rows.map(r => r.source))).filter(Boolean),
    });
  } catch (error) {
    console.error("[cron/industry-baselines] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

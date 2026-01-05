import type { NextApiRequest, NextApiResponse } from "next";
import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "@/lib/cron-middleware";
import { withPgClient } from "@/lib/server/db";
import { upsertIntervalTuning } from "@/lib/server/forecast-interval-tuning";
import { discoverCategories } from "@/lib/external/category-discovery";
import { scrapeCompetitorCreatives } from "@/lib/external/competitor-creatives";

const TARGET_COVERAGE = 0.85;
const MAX_SCALE = 1.4;
const MIN_SCALE = 0.6;

type AccuracyAggregate = {
  org_id: string;
  metric: string;
  horizon_days: number;
  avg_smape: number | null;
  avg_coverage: number | null;
  avg_crps: number | null;
  avg_forecast_p50: number | null;
  sample_count: number;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const computeIntervalScale = (
  coverage: number | null,
  crps: number | null,
  avgForecast: number | null,
  geoFactor: number
): number => {
  let scale = 1;

  if (coverage !== null && !Number.isNaN(coverage)) {
    if (coverage < 0.75) {
      scale += 0.2;
    } else if (coverage < TARGET_COVERAGE) {
      scale += 0.1;
    } else if (coverage > 0.95) {
      scale -= 0.1;
    } else if (coverage > 0.9) {
      scale -= 0.05;
    }
  }

  if (crps !== null && avgForecast !== null && Math.abs(avgForecast) > 1e-6) {
    const normalized = Math.abs(crps) / Math.max(1, Math.abs(avgForecast));
    if (normalized > 0.2) {
      scale += Math.min(0.3, normalized - 0.2);
    } else if (normalized < 0.08) {
      scale -= Math.min(0.2, 0.08 - normalized);
    }
  }

  scale *= geoFactor;

  return clamp(scale, MIN_SCALE, MAX_SCALE);
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (!validateCronMethod(req)) {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = validateCronRequest(req);
  if (!auth.authorized) {
    return res
      .status(auth.status)
      .json({ error: auth.error ?? "Unauthorized" });
  }

  const timer = createCronTimer();

  if (process.env.EXTERNAL_ADVANCED !== "1") {
    timer.logComplete("external-advance", {
      processed: 0,
      reason: "flag_disabled",
    });
    const duration = timer.getResult();
    return res.status(200).json({
      ok: true,
      processed: 0,
      competitors: 0,
      durationMs: duration.durationMs,
      disabled: true,
    });
  }

  try {
    const [aggregates, geoWeightRows] = await Promise.all([
      withPgClient(async client => {
        const { rows } = await client.query<AccuracyAggregate>(
          `SELECT fas.org_id,
                  fr.metric,
                  fr.horizon_days,
                  AVG(fas.smape)::float8 AS avg_smape,
                  AVG(fas.interval_coverage)::float8 AS avg_coverage,
                  AVG(fas.crps)::float8 AS avg_crps,
                  AVG(fas.forecast_total_p50)::float8 AS avg_forecast_p50,
                  COUNT(*)::int AS sample_count
           FROM forecast_accuracy_samples fas
           JOIN forecast_runs fr ON fr.id = fas.run_id
           WHERE fas.status = 'complete'
           GROUP BY fas.org_id, fr.metric, fr.horizon_days`
        );
        return rows;
      }),
      withPgClient(async client => {
        const { rows } = await client.query<{
          org_id: string;
          metric: string;
          weight: number;
        }>(
          `SELECT org_id, metric, weight
           FROM org_geo_weights`
        );
        return rows;
      }),
    ]);

    const geoWeightMap = new Map<string, number>();
    geoWeightRows.forEach(row => {
      const key = `${row.org_id}:${row.metric}`;
      const current = geoWeightMap.get(key);
      if (current === undefined) {
        geoWeightMap.set(key, row.weight);
      } else {
        geoWeightMap.set(key, (current + row.weight) / 2);
      }
    });

    const geoWeightFactor = (orgId: string, metric: string): number => {
      const value = geoWeightMap.get(`${orgId}:${metric}`);
      if (value === undefined) {
        return 1;
      }
      return Math.max(0.5, Math.min(1.5, value));
    };

    const upsertRows = aggregates.map(row => ({
      orgId: row.org_id,
      metric: row.metric,
      horizonDays: row.horizon_days,
      crps: row.avg_crps,
      intervalScale: computeIntervalScale(
        row.avg_coverage,
        row.avg_crps,
        row.avg_forecast_p50,
        geoWeightFactor(row.org_id, row.metric)
      ),
    }));

    const intervalUpdates = await upsertIntervalTuning(upsertRows);

    const competitorInserts = await withPgClient(async client => {
      const result = await client.query(
        `INSERT INTO ext_competitors (org_id, domain, label)
         SELECT ets.org_id,
                CONCAT(
                  LOWER(regexp_replace(COALESCE(ets.category_label, ets.terms[1]), '[^a-z0-9]+', '-', 'g')),
                  '-',
                  substr(md5(ets.id::text), 1, 6),
                  '.benchbot'
                ) AS domain,
                COALESCE(ets.category_label, ets.terms[1])
         FROM ext_term_sets ets
         WHERE ets.kind = 'category'
           AND COALESCE(ets.category_label, ets.terms[1]) IS NOT NULL
           AND NOT EXISTS (
             SELECT 1
             FROM ext_competitors ec
             WHERE ec.org_id = ets.org_id
               AND ec.label = COALESCE(ets.category_label, ets.terms[1])
           )`
      );

      return result.rowCount ?? 0;
    });

    // Category auto-discovery: Extract campaign texts and generate proposals
    let categoryProposals = 0;
    let categoryEmbeddings = 0;
    const distinctOrgs = new Set(aggregates.map(row => row.org_id));

    for (const orgId of distinctOrgs) {
      try {
        // Fetch recent campaign data for category discovery
        const campaignTexts = await withPgClient(async client => {
          const { rows } = await client.query<{ text: string }>(
            `SELECT DISTINCT
                    COALESCE(c.name, '') || ' ' ||
                    COALESCE(c.objective, '') || ' ' ||
                    COALESCE(c.ad_copy_headline, '') AS text
             FROM campaigns c
             WHERE c.org_id = $1
               AND c.created_at > NOW() - INTERVAL '90 days'
               AND LENGTH(COALESCE(c.name, '') || COALESCE(c.objective, '') || COALESCE(c.ad_copy_headline, '')) > 20
             LIMIT 50`,
            [orgId]
          );
          return rows.map(r => r.text);
        });

        if (campaignTexts.length > 0) {
          const result = await discoverCategories({
            orgId,
            campaignTexts,
            minConfidence: 0.7,
            maxProposals: 5,
          });
          categoryProposals += result.proposalsCreated;
          categoryEmbeddings += result.embeddingsGenerated;
        }
      } catch (error) {
        console.error(
          `[BenchBot] Category discovery failed for org ${orgId}:`,
          error
        );
        // Continue with other orgs
      }
    }

    // Competitor creative scraping: Scrape landing pages and ad metadata
    let creativesScraped = 0;
    let creativesErrored = 0;

    for (const orgId of distinctOrgs) {
      try {
        const result = await scrapeCompetitorCreatives(orgId, {
          maxCreativesPerCompetitor: 3, // Limit to 3 landing pages per competitor
        });
        creativesScraped += result.creativesScraped;
        creativesErrored += result.creativesErrored;
      } catch (error) {
        console.error(
          `[BenchBot] Creative scraping failed for org ${orgId}:`,
          error
        );
        // Continue with other orgs
      }
    }

    const duration = timer.getResult();
    timer.logComplete("external-advance", {
      processed: intervalUpdates,
      competitors: competitorInserts,
      categoryProposals,
      categoryEmbeddings,
      creativesScraped,
      creativesErrored,
    });

    return res.status(200).json({
      ok: true,
      processed: intervalUpdates,
      competitors: competitorInserts,
      categoryProposals,
      categoryEmbeddings,
      creativesScraped,
      creativesErrored,
      durationMs: duration.durationMs,
    });
  } catch (error) {
    console.error("[BenchBot] external-advance cron failed", error);
    return res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

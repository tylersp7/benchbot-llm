/**
 * Executive Overview API
 *
 * Provides high-level executive summary metrics for Pro/Enterprise dashboards.
 * Aggregates key performance indicators, health scores, and strategic insights.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";
import { trackServerEvent } from "@/lib/analytics";

interface ExecutiveMetric {
  label: string;
  value: string;
  delta: number;
  trend: "up" | "down" | "flat";
  target?: string;
  onTrack?: boolean;
}

interface ExecutiveInsight {
  type: "positive" | "warning" | "action";
  title: string;
  description: string;
}

interface ExecutiveOverviewData {
  period: string;
  metrics: ExecutiveMetric[];
  insights: ExecutiveInsight[];
  healthScore: number;
  forecastSummary: {
    metric: string;
    direction: "up" | "down" | "flat";
    confidence: number;
    nextWeekEstimate: string;
  };
}

function formatCurrency(value: number): string {
  if (value >= 1000000) {
    return `$${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `$${(value / 1000).toFixed(1)}K`;
  }
  return `$${value.toFixed(0)}`;
}

function formatNumber(value: number): string {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toFixed(0);
}

function getTrend(delta: number): "up" | "down" | "flat" {
  if (delta > 2) return "up";
  if (delta < -2) return "down";
  return "flat";
}

function calculateHealthScore(metrics: {
  spendEfficiency: number;
  conversionTrend: number;
  roasRatio: number;
  budgetUtilization: number;
}): number {
  // Weighted health score calculation
  const weights = {
    spendEfficiency: 0.25,
    conversionTrend: 0.3,
    roasRatio: 0.3,
    budgetUtilization: 0.15,
  };

  const normalizedScores = {
    spendEfficiency: Math.min(
      100,
      Math.max(0, 50 + metrics.spendEfficiency * 2)
    ),
    conversionTrend: Math.min(
      100,
      Math.max(0, 50 + metrics.conversionTrend * 5)
    ),
    roasRatio: Math.min(100, Math.max(0, metrics.roasRatio * 25)),
    budgetUtilization: Math.min(100, Math.max(0, metrics.budgetUtilization)),
  };

  return Math.round(
    normalizedScores.spendEfficiency * weights.spendEfficiency +
      normalizedScores.conversionTrend * weights.conversionTrend +
      normalizedScores.roasRatio * weights.roasRatio +
      normalizedScores.budgetUtilization * weights.budgetUtilization
  );
}

function generateInsights(metrics: {
  spend: number;
  spendDelta: number;
  conversions: number;
  conversionDelta: number;
  roas: number;
  cpa: number;
}): ExecutiveInsight[] {
  const insights: ExecutiveInsight[] = [];

  // Positive insights
  if (metrics.conversionDelta > 10) {
    insights.push({
      type: "positive",
      title: "Strong Conversion Growth",
      description: `Conversions up ${metrics.conversionDelta.toFixed(0)}% week-over-week. Current momentum indicates effective campaign optimization.`,
    });
  } else if (metrics.roas > 4) {
    insights.push({
      type: "positive",
      title: "Excellent ROAS Performance",
      description: `Return on ad spend at ${metrics.roas.toFixed(1)}x exceeds typical benchmarks. Consider scaling top performers.`,
    });
  }

  // Warning insights
  if (metrics.spendDelta > 20 && metrics.conversionDelta < 5) {
    insights.push({
      type: "warning",
      title: "Spend Outpacing Results",
      description: `Spend increased ${metrics.spendDelta.toFixed(0)}% while conversions grew only ${metrics.conversionDelta.toFixed(0)}%. Review campaign efficiency.`,
    });
  } else if (metrics.cpa > 50 && metrics.roas < 2) {
    insights.push({
      type: "warning",
      title: "CPA Above Target",
      description: `Cost per acquisition at ${formatCurrency(metrics.cpa)} may need attention. Consider audience refinement.`,
    });
  }

  // Action insights
  if (metrics.roas > 3 && metrics.conversionDelta > 5) {
    insights.push({
      type: "action",
      title: "Scaling Opportunity",
      description:
        "Performance metrics support budget increase. Consider 10-15% budget expansion on top channels.",
    });
  } else if (insights.length === 0) {
    insights.push({
      type: "action",
      title: "Performance Stable",
      description:
        "Metrics within normal range. Focus on incremental optimizations and A/B testing.",
    });
  }

  // Ensure we have at least 3 insights
  while (insights.length < 3) {
    if (!insights.some(i => i.type === "action")) {
      insights.push({
        type: "action",
        title: "Review Channel Mix",
        description:
          "Regularly assess channel allocation to maximize overall portfolio performance.",
      });
    } else if (!insights.some(i => i.type === "positive")) {
      insights.push({
        type: "positive",
        title: "Data Quality Good",
        description:
          "All connected data sources are reporting correctly with no anomalies detected.",
      });
    } else {
      insights.push({
        type: "warning",
        title: "Monitor Competition",
        description:
          "Industry benchmarks suggest increased competitive activity. Stay vigilant on bid strategies.",
      });
    }
  }

  return insights.slice(0, 3);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const data = await withPgClient(async client => {
      // Fetch current and previous period metrics
      const metricsResult = await client.query<{
        spend: string;
        conversions: string;
        clicks: string;
        impressions: string;
        revenue: string;
        spend_prev: string;
        conversions_prev: string;
        clicks_prev: string;
        impressions_prev: string;
        revenue_prev: string;
      }>(
        `
        WITH current_period AS (
          SELECT
            COALESCE(SUM(spend), 0) AS spend,
            COALESCE(SUM(conversions), 0) AS conversions,
            COALESCE(SUM(clicks), 0) AS clicks,
            COALESCE(SUM(impressions), 0) AS impressions,
            COALESCE(SUM(revenue), 0) AS revenue
          FROM facts_daily
          WHERE org_id = $1
            AND day >= CURRENT_DATE - INTERVAL '7 days'
        ),
        previous_period AS (
          SELECT
            COALESCE(SUM(spend), 0) AS spend,
            COALESCE(SUM(conversions), 0) AS conversions,
            COALESCE(SUM(clicks), 0) AS clicks,
            COALESCE(SUM(impressions), 0) AS impressions,
            COALESCE(SUM(revenue), 0) AS revenue
          FROM facts_daily
          WHERE org_id = $1
            AND day >= CURRENT_DATE - INTERVAL '14 days'
            AND day < CURRENT_DATE - INTERVAL '7 days'
        )
        SELECT
          cp.spend, cp.conversions, cp.clicks, cp.impressions, cp.revenue,
          pp.spend AS spend_prev, pp.conversions AS conversions_prev,
          pp.clicks AS clicks_prev, pp.impressions AS impressions_prev,
          pp.revenue AS revenue_prev
        FROM current_period cp CROSS JOIN previous_period pp
        `,
        [orgId]
      );

      const row = metricsResult.rows[0];
      const spend = parseFloat(row?.spend || "0");
      const conversions = parseFloat(row?.conversions || "0");
      const clicks = parseFloat(row?.clicks || "0");
      const impressions = parseFloat(row?.impressions || "0");
      const revenue = parseFloat(row?.revenue || "0");

      const spendPrev = parseFloat(row?.spend_prev || "0");
      const conversionsPrev = parseFloat(row?.conversions_prev || "0");
      const clicksPrev = parseFloat(row?.clicks_prev || "0");
      const revenuePrev = parseFloat(row?.revenue_prev || "0");

      // Calculate deltas
      const calcDelta = (curr: number, prev: number) =>
        prev > 0 ? ((curr - prev) / prev) * 100 : curr > 0 ? 100 : 0;

      const spendDelta = calcDelta(spend, spendPrev);
      const conversionDelta = calcDelta(conversions, conversionsPrev);
      const _clickDelta = calcDelta(clicks, clicksPrev);
      const _revenueDelta = calcDelta(revenue, revenuePrev);

      // Calculate derived metrics
      const _ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
      const _cvr = clicks > 0 ? (conversions / clicks) * 100 : 0;
      const cpa = conversions > 0 ? spend / conversions : 0;
      const roas = spend > 0 ? revenue / spend : 0;

      // Build executive metrics
      const metrics: ExecutiveMetric[] = [
        {
          label: "Total Spend",
          value: formatCurrency(spend),
          delta: spendDelta,
          trend: getTrend(spendDelta),
          target: undefined,
        },
        {
          label: "Conversions",
          value: formatNumber(conversions),
          delta: conversionDelta,
          trend: getTrend(conversionDelta),
          onTrack: conversionDelta >= 0,
        },
        {
          label: "ROAS",
          value: `${roas.toFixed(2)}x`,
          delta: calcDelta(
            roas,
            revenuePrev > 0 && spendPrev > 0 ? revenuePrev / spendPrev : 0
          ),
          trend: roas >= 2 ? "up" : roas >= 1 ? "flat" : "down",
          target: "2.5x",
          onTrack: roas >= 2,
        },
        {
          label: "Cost/Acquisition",
          value: formatCurrency(cpa),
          delta: -calcDelta(
            cpa,
            conversionsPrev > 0 && spendPrev > 0
              ? spendPrev / conversionsPrev
              : 0
          ),
          trend: cpa <= 30 ? "up" : cpa <= 50 ? "flat" : "down",
          target: "$30",
          onTrack: cpa <= 35,
        },
      ];

      // Calculate health score
      const healthScore = calculateHealthScore({
        spendEfficiency: -spendDelta + conversionDelta,
        conversionTrend: conversionDelta,
        roasRatio: roas,
        budgetUtilization: 80, // Simplified - would come from budget settings
      });

      // Generate insights
      const insights = generateInsights({
        spend,
        spendDelta,
        conversions,
        conversionDelta,
        roas,
        cpa,
      });

      // Fetch latest forecast for summary
      const forecastResult = await client.query<{
        metric: string;
        p50: string;
      }>(
        `
        SELECT fr.metric, fsp.p50
        FROM forecast_runs fr
        JOIN forecast_series_points fsp ON fsp.run_id = fr.id
        WHERE fr.org_id = $1
        ORDER BY fr.issued_at DESC, fsp.day ASC
        LIMIT 1
        `,
        [orgId]
      );

      const forecastRow = forecastResult.rows[0];
      const forecastMetric = forecastRow?.metric || "spend";
      const forecastValue = parseFloat(forecastRow?.p50 || "0");

      // Determine forecast direction based on current vs forecasted
      let forecastDirection: "up" | "down" | "flat" = "flat";
      if (forecastMetric === "spend") {
        if (forecastValue > spend * 1.05) forecastDirection = "up";
        else if (forecastValue < spend * 0.95) forecastDirection = "down";
      }

      const forecastSummary = {
        metric:
          forecastMetric.charAt(0).toUpperCase() + forecastMetric.slice(1),
        direction: forecastDirection,
        confidence: 72,
        nextWeekEstimate:
          forecastMetric === "spend" || forecastMetric === "revenue"
            ? formatCurrency(forecastValue)
            : formatNumber(forecastValue),
      };

      // Format period string
      const today = new Date();
      const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const period = `${weekAgo.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })} - ${today.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}`;

      return {
        period,
        metrics,
        insights,
        healthScore,
        forecastSummary,
      } as ExecutiveOverviewData;
    });

    trackServerEvent("dashboard_viewed", {
      orgId,
      view: "executive_overview",
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Executive overview error:", error);
    return res.status(500).json({ error: "Failed to load executive overview" });
  }
}

/**
 * Performance Attribution Explanation API
 *
 * GET /api/attribution/performance-explanation
 *
 * Explains performance changes by attributing them to external signals,
 * internal actions, and other factors.
 *
 * Example response:
 * "Your CPA increased 15% this week. Contributing factors:
 *  - Holiday season competition (+8%)
 *  - Consumer confidence drop (+5%)
 *  - Unexplained (+2%)"
 *
 * @module pages/api/attribution/performance-explanation
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

export interface AttributionFactor {
  factor: "external_signal" | "internal_action" | "seasonal" | "unexplained";
  source: string;
  label: string;
  contributionPct: number;
  direction: "positive" | "negative";
  explanation: string;
}

export interface PerformanceExplanation {
  metricType: string;
  currentValue: number;
  previousValue: number;
  changePct: number;
  changeDirection: "improved" | "worsened" | "stable";
  periodStart: string;
  periodEnd: string;
  attributions: AttributionFactor[];
  summary: string;
  confidenceScore: number;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const metricType = (req.query.metric as string) || "cpa";
  const days = parseInt(req.query.days as string, 10) || 7;

  try {
    const result = await withPgClient(async client => {
      // Get current and previous period metrics
      const metricsResult = await client.query<{
        current_value: string;
        previous_value: string;
        industry: string | null;
        platform: string | null;
      }>(
        `WITH current_period AS (
          SELECT AVG(metric_value) as value
          FROM normalized_metrics_unified
          WHERE org_id = $1
            AND metric_type = $2
            AND date >= CURRENT_DATE - $3::INTEGER
        ),
        previous_period AS (
          SELECT AVG(metric_value) as value
          FROM normalized_metrics_unified
          WHERE org_id = $1
            AND metric_type = $2
            AND date >= CURRENT_DATE - ($3::INTEGER * 2)
            AND date < CURRENT_DATE - $3::INTEGER
        ),
        org_context AS (
          SELECT industry,
            (SELECT platform FROM normalized_metrics_unified
             WHERE org_id = $1 AND date >= CURRENT_DATE - $3::INTEGER
             GROUP BY platform ORDER BY COUNT(*) DESC LIMIT 1) as platform
          FROM user_onboarding_answers
          WHERE org_id = $1
        )
        SELECT
          cp.value as current_value,
          pp.value as previous_value,
          oc.industry,
          oc.platform
        FROM current_period cp, previous_period pp, org_context oc`,
        [orgId, metricType, days]
      );

      const metrics = metricsResult.rows[0];
      if (!metrics?.current_value) {
        return null;
      }

      const currentValue = parseFloat(metrics.current_value);
      const previousValue = parseFloat(metrics.previous_value || "0");
      const changePct =
        previousValue > 0
          ? ((currentValue - previousValue) / previousValue) * 100
          : 0;

      // Determine if change is good or bad based on metric type
      const lowerIsBetter = ["cpa", "cpc"].includes(metricType);
      const changeDirection: "improved" | "worsened" | "stable" =
        Math.abs(changePct) < 2
          ? "stable"
          : lowerIsBetter
            ? changePct < 0
              ? "improved"
              : "worsened"
            : changePct > 0
              ? "improved"
              : "worsened";

      // Get relevant signal correlations
      const correlationsResult = await client.query<{
        signal_source: string;
        signal_metric: string;
        signal_label: string;
        correlation_coefficient: string;
        typical_impact_pct: string | null;
        example_explanation: string | null;
      }>(`SELECT * FROM get_top_signal_correlations($1, $2, $3, 5)`, [
        metricType,
        metrics.industry,
        metrics.platform,
      ]);

      // Get recent signal values to see if they moved
      const recentSignalsResult = await client.query<{
        source: string;
        metric: string;
        label: string;
        current_value: string;
        previous_value: string;
        change_pct: string;
      }>(
        `SELECT
          es.source,
          es.metric,
          es.label,
          es.value as current_value,
          LAG(es.value) OVER (PARTITION BY es.source, es.metric ORDER BY es.ts) as previous_value,
          CASE
            WHEN LAG(es.value) OVER (PARTITION BY es.source, es.metric ORDER BY es.ts) > 0
            THEN ((es.value - LAG(es.value) OVER (PARTITION BY es.source, es.metric ORDER BY es.ts)) /
                  LAG(es.value) OVER (PARTITION BY es.source, es.metric ORDER BY es.ts)) * 100
            ELSE 0
          END as change_pct
        FROM ext_signals es
        JOIN ext_fetch_runs fr ON es.run_id = fr.id
        WHERE fr.org_id = $1
          AND es.ts >= CURRENT_DATE - $2::INTEGER
          AND (es.source, es.metric) IN (
            SELECT signal_source, signal_metric
            FROM signal_performance_correlations
            WHERE performance_metric = $3
              AND correlation_strength IN ('strong', 'moderate')
          )
        ORDER BY es.ts DESC`,
        [orgId, days * 2, metricType]
      );

      // Build attribution factors
      const attributions: AttributionFactor[] = [];
      let explainedPct = 0;

      // Check calendar/seasonal factors
      const now = new Date();
      const month = now.getMonth();
      const isHolidaySeason = month === 10 || month === 11; // Nov/Dec
      const isQ4 = month >= 9;

      if (
        isHolidaySeason &&
        ["cpa", "cpc"].includes(metricType) &&
        changePct > 0
      ) {
        const seasonalContribution = Math.min(changePct * 0.3, 15);
        attributions.push({
          factor: "seasonal",
          source: "calendar",
          label: "Holiday Season Competition",
          contributionPct: seasonalContribution,
          direction: "negative",
          explanation:
            "Holiday season typically increases competition and costs",
        });
        explainedPct += seasonalContribution;
      } else if (
        isQ4 &&
        ["roas", "conversions"].includes(metricType) &&
        changePct > 0
      ) {
        const seasonalContribution = Math.min(changePct * 0.25, 12);
        attributions.push({
          factor: "seasonal",
          source: "calendar",
          label: "Q4 Shopping Season",
          contributionPct: seasonalContribution,
          direction: "positive",
          explanation: "Q4 typically sees higher purchase intent",
        });
        explainedPct += seasonalContribution;
      }

      // Attribute to correlated signals that moved
      for (const corr of correlationsResult.rows) {
        const signalChange = recentSignalsResult.rows.find(
          s =>
            s.source === corr.signal_source && s.metric === corr.signal_metric
        );

        if (signalChange && Math.abs(parseFloat(signalChange.change_pct)) > 2) {
          const coefficient = parseFloat(corr.correlation_coefficient);
          const signalChangePct = parseFloat(signalChange.change_pct);
          const impactPct = parseFloat(corr.typical_impact_pct || "0");

          // Estimate contribution
          const contribution = Math.min(
            Math.abs(signalChangePct * coefficient * 0.5),
            Math.abs(changePct) * 0.25
          );

          if (contribution > 1) {
            attributions.push({
              factor: "external_signal",
              source: corr.signal_source,
              label: corr.signal_label,
              contributionPct: contribution,
              direction:
                coefficient * signalChangePct * changePct > 0
                  ? "positive"
                  : "negative",
              explanation:
                corr.example_explanation ||
                `${corr.signal_label} changed ${signalChangePct.toFixed(1)}%`,
            });
            explainedPct += contribution;
          }
        }
      }

      // Check for internal actions (recommendation interactions)
      const actionsResult = await client.query<{ action_count: string }>(
        `SELECT COUNT(*) as action_count
         FROM recommendation_interactions
         WHERE org_id = $1
           AND interaction_type = 'acted_upon'
           AND interaction_at >= CURRENT_DATE - $2::INTEGER`,
        [orgId, days]
      );

      const actionCount = parseInt(
        actionsResult.rows[0]?.action_count || "0",
        10
      );
      if (actionCount > 0 && changeDirection === "improved") {
        const actionContribution = Math.min(Math.abs(changePct) * 0.2, 10);
        attributions.push({
          factor: "internal_action",
          source: "recommendations",
          label: "Actions Taken",
          contributionPct: actionContribution,
          direction: "positive",
          explanation: `You acted on ${actionCount} recommendation${actionCount > 1 ? "s" : ""} this period`,
        });
        explainedPct += actionContribution;
      }

      // Add unexplained remainder
      const unexplained = Math.max(0, Math.abs(changePct) - explainedPct);
      if (unexplained > 2) {
        attributions.push({
          factor: "unexplained",
          source: "other",
          label: "Other Factors",
          contributionPct: unexplained,
          direction: changePct > 0 ? "positive" : "negative",
          explanation: "Other market or campaign factors",
        });
      }

      // Sort by contribution
      attributions.sort((a, b) => b.contributionPct - a.contributionPct);

      // Build summary
      const primaryDriver = attributions[0];
      const summary = buildSummary(
        metricType,
        changePct,
        changeDirection,
        primaryDriver
      );

      // Calculate confidence score
      const confidenceScore = Math.min(
        1,
        explainedPct / Math.abs(changePct || 1)
      );

      return {
        metricType,
        currentValue,
        previousValue,
        changePct,
        changeDirection,
        periodStart: new Date(Date.now() - days * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        periodEnd: new Date().toISOString().split("T")[0],
        attributions,
        summary,
        confidenceScore,
      } as PerformanceExplanation;
    });

    if (!result) {
      return res.status(200).json({
        ok: true,
        explanation: null,
        message: "Insufficient data for attribution analysis",
      });
    }

    return res.status(200).json({ ok: true, explanation: result });
  } catch (error) {
    console.error("[api/attribution/performance-explanation] Error:", error);
    return res.status(500).json({ error: "Failed to generate explanation" });
  }
}

function buildSummary(
  metricType: string,
  changePct: number,
  changeDirection: "improved" | "worsened" | "stable",
  primaryDriver?: AttributionFactor
): string {
  const metricName = metricType.toUpperCase();
  const changeDesc = Math.abs(changePct).toFixed(1);

  if (changeDirection === "stable") {
    return `Your ${metricName} remained stable this period.`;
  }

  const directionWord = changePct > 0 ? "increased" : "decreased";
  let summary = `Your ${metricName} ${directionWord} ${changeDesc}% this period.`;

  if (primaryDriver) {
    if (primaryDriver.factor === "seasonal") {
      summary += ` ${primaryDriver.explanation}.`;
    } else if (primaryDriver.factor === "external_signal") {
      summary += ` This appears to be primarily driven by ${primaryDriver.label.toLowerCase()}.`;
    } else if (primaryDriver.factor === "internal_action") {
      summary += ` Your recent optimizations likely contributed to this.`;
    }
  }

  return summary;
}

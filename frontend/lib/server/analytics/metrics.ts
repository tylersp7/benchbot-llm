import type {
  DailyAggregatedRow,
  MetricDelta,
  MetricReliability,
  ConfidenceDetail,
  DataWarning,
  SpendChangeReason,
  ConfidenceBand,
} from "./types";
import { METRIC_DEFINITIONS, METRIC_METHODS, safeRatio } from "./constants";
import {
  assessMetricReadiness,
  DEFAULT_READINESS_CONFIG,
  type ReadinessConfig,
} from "../../data-readiness";

type KPIMap = Record<string, number>;

export function calculateKPIs(
  dataCur: DailyAggregatedRow[],
  dataPrev: DailyAggregatedRow[]
): [KPIMap, KPIMap] {
  /**
   * REASONING:
   * Enhanced KPI calculations including new CPC/CPM metrics from marketing partner feedback
   * Handles week-over-week comparison with derived metrics
   * Replaces pandas with pure JavaScript for better performance
   */

  const sumMetrics = (data: DailyAggregatedRow[]): KPIMap => {
    return data.reduce<KPIMap>(
      (acc, row) => {
        acc.Spend = (acc.Spend ?? 0) + row.Spend;
        acc.Impressions = (acc.Impressions ?? 0) + row.Impressions;
        acc.Clicks = (acc.Clicks ?? 0) + row.Clicks;
        acc.Leads = (acc.Leads ?? 0) + row.Leads;
        acc.Conversions = (acc.Conversions ?? 0) + row.Conversions;
        acc.Revenue = (acc.Revenue ?? 0) + row.Revenue;
        return acc;
      },
      {}
    );
  };

  const kCur = sumMetrics(dataCur);
  const kPrev = sumMetrics(dataPrev);

  for (const k of [kCur, kPrev]) {
    k.CTR = safeRatio(k.Clicks, k.Impressions);
    k.CVR = safeRatio(k.Conversions, k.Clicks);
    k.CPL = safeRatio(k.Spend, k.Leads);
    k.CPA = safeRatio(k.Spend, k.Conversions);
    k.CPC = safeRatio(k.Spend, k.Clicks); // NEW from marketing feedback
    k.CPM = k.Impressions > 0 ? safeRatio(k.Spend, k.Impressions / 1000) : 0; // NEW from marketing feedback
    k.ROAS = safeRatio(k.Revenue, k.Spend);
  }

  return [kCur, kPrev];
}

export function buildHighLevelMetrics(
  kCur: Record<string, number>,
  kPrev: Record<string, number>,
  confidenceDetails: Record<string, ConfidenceDetail>,
  reliabilityMap: Record<string, MetricReliability> = {},
  readinessConfig: ReadinessConfig = DEFAULT_READINESS_CONFIG
): MetricDelta[] {
  /**
   * REASONING:
   * Enhanced metric building with confidence levels, trend direction, and definitions
   * Implements marketing partner feedback for better data quality indicators
   *
   * SPEC #3 UPDATE:
   * Now includes data readiness assessment and metric suppression gates
   * to prevent misleading KPIs when denominators are zero or insufficient
   */

  const metrics = [
    "Spend",
    "Impressions",
    "Clicks",
    "Leads",
    "Conversions",
    "Revenue",
    "CPL",
    "CVR",
    "CPA",
    "CPC",
    "CPM",
    "CTR",
    "ROAS",
  ];

  return metrics.map(label => {
    const current = kCur[label] || 0;
    const previous = kPrev[label] || 0;

    // SPEC #3: Assess readiness for this metric
    const readinessResult = assessMetricReadiness(
      label,
      {
        leads: kCur.Leads,
        conversions: kCur.Conversions,
        clicks: kCur.Clicks,
        impressions: kCur.Impressions,
        spend: kCur.Spend,
      },
      readinessConfig
    );

    // Calculate percentage change
    const pct_change =
      previous > 0 ? ((current - previous) / previous) * 100 : null;

    // Determine confidence based on sample size (marketing partner feedback)
    let confidenceBand: ConfidenceBand = "high";
    const detail = confidenceDetails[label];
    if (detail) {
      confidenceBand = detail.band;
    } else if (["Conversions", "CVR", "CPA"].includes(label)) {
      if (current < 20) confidenceBand = "low";
      else if (current < 50) confidenceBand = "medium";
    }

    // Determine trend direction for visual indicators
    let trend_direction: "up" | "down" | "flat" = "flat";
    if (pct_change !== null) {
      if (pct_change > 5) trend_direction = "up";
      else if (pct_change < -5) trend_direction = "down";
    }

    const methodology = METRIC_METHODS[label];
    const factors = detail?.factors ? [...detail.factors] : [];
    let adjustedValue: number | undefined;

    if (label === "CVR") {
      const smoothedCurrent = safeRatio(kCur.Conversions + 1, kCur.Clicks + 21);
      adjustedValue = smoothedCurrent;
      factors.push(
        `Bayesian smoothing: ${(current * 100).toFixed(2)}% raw → ${(smoothedCurrent * 100).toFixed(
          2
        )}% smoothed`
      );
    }

    const metric: MetricDelta = {
      label,
      current,
      previous,
      pct_change,
      definition: METRIC_DEFINITIONS[label as keyof typeof METRIC_DEFINITIONS],
      confidence: confidenceBand,
      trend_direction,
      confidence_score: detail?.score,
      confidence_factors: factors.length > 0 ? factors : undefined,
      methodology,
      sample_size: detail?.sampleSize,
      adjusted_value: adjustedValue,
      stability_index: detail?.stability,
      recent_change: detail?.recentDelta,
      anomaly_count: detail?.anomalyCount,
      confidence_volume_factor: detail?.volumeFactor,
      confidence_stability_factor: detail?.stabilityFactor,
      confidence_recency_factor: detail?.recencyFactor,
      confidence_anomaly_penalty: detail?.anomalyPenalty,
      confidence_backtest_quality: detail?.backtestQuality,
      confidence_forecast_agreement: detail?.forecastAgreement,
      reliability: reliabilityMap[label],
      // SPEC #3: Add readiness fields
      readiness: readinessResult.readiness,
      suppressed: readinessResult.suppressed,
      suppressedReason: readinessResult.suppressedReason,
    };

    return metric;
  });
}

export function analyzeSpendChange(
  kCur: Record<string, number>,
  kPrev: Record<string, number>
): SpendChangeReason[] {
  /**
   * REASONING:
   * AI-powered spend change analysis from marketing partner feedback
   * Automatically detects likely causes of spend fluctuations for faster troubleshooting
   */

  const reasons: SpendChangeReason[] = [];
  const spendChange =
    kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;

  if (Math.abs(spendChange) < 5) return [];

  if (spendChange < -30) {
    reasons.push({
      reason: "Campaign paused or budget exhausted",
      likelihood: "likely",
      details: "Spend decreased by more than 30%",
    });
    reasons.push({
      reason: "Billing issue or payment failure",
      likelihood: "possible",
      details: "Check account billing status",
    });
  } else if (spendChange < -10) {
    reasons.push({
      reason: "Budget reduction or pacing adjustment",
      likelihood: "likely",
      details: `Spend decreased by ${Math.abs(spendChange).toFixed(1)}%`,
    });
  } else if (spendChange > 30) {
    reasons.push({
      reason: "Scaling campaign or increased budgets",
      likelihood: "likely",
      details: `Spend increased by ${spendChange.toFixed(1)}%`,
    });
  }

  return reasons;
}

export function detectAnomalies(
  kCur: Record<string, number>,
  kPrev: Record<string, number>
): DataWarning[] {
  /**
   * REASONING:
   * Anomaly detection system from marketing partner feedback
   * Automatically flags data quality issues and performance anomalies
   */

  const warnings: DataWarning[] = [];

  // Low sample size warning (marketing partner feedback)
  if (kCur.Conversions < 20) {
    warnings.push({
      type: "low_sample",
      severity: kCur.Conversions >= 10 ? "medium" : "high",
      message: `Only ${Math.floor(kCur.Conversions)} conversions - results may be unreliable`,
      affected_metrics: ["CVR", "CPA"],
    });
  }

  // CTR up but CVR down anomaly (marketing partner feedback)
  const ctrChange =
    kPrev.CTR > 0 ? ((kCur.CTR - kPrev.CTR) / kPrev.CTR) * 100 : 0;
  const cvrChange =
    kPrev.CVR > 0 ? ((kCur.CVR - kPrev.CVR) / kPrev.CVR) * 100 : 0;

  if (ctrChange > 10 && cvrChange < -10) {
    warnings.push({
      type: "anomaly",
      severity: "high",
      message:
        "CTR increased but conversion rate dropped - check ad-to-landing page alignment",
      affected_metrics: ["CTR", "CVR"],
    });
  }

  // Massive spend drop detection (marketing partner feedback)
  const spendChange =
    kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
  if (spendChange < -40) {
    warnings.push({
      type: "anomaly",
      severity: "high",
      message: `Spend dropped ${Math.abs(spendChange).toFixed(0)}% - check for paused campaigns or billing issues`,
      affected_metrics: ["Spend"],
    });
  }

  // Potential tracking issues
  if (kCur.Clicks > 0 && kCur.Conversions === 0) {
    warnings.push({
      type: "tracking_issue",
      severity: "medium",
      message: "No conversions recorded despite clicks - verify tracking pixel",
      affected_metrics: ["Conversions", "CVR", "CPA"],
    });
  }

  return warnings;
}

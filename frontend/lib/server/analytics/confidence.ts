import type {
  DailyAggregatedRow,
  PreprocessDiagnostics,
  DataWarning,
  ConfidenceDetail,
  ConfidenceSummary,
  MetricDelta,
  ConfidenceBand,
} from "./types";
import {
  METRIC_UNITS,
  METRIC_VOLUME_SOURCES,
  METRIC_VOLUME_THRESHOLDS,
  METRIC_ANOMALY_BASE,
} from "./constants";

export function formatVolumeDescriptor(label: string, value: number): string {
  const unit = METRIC_UNITS[label] || "";
  if (["Spend", "CPL", "CPA", "CPC", "CPM"].includes(label)) {
    return `$${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  }
  if (["CTR", "CVR"].includes(label)) {
    return `${(value * 100).toFixed(1)}%`;
  }
  return `${value.toLocaleString()} ${unit}`.trim();
}

export function calculateConfidenceDetails(
  daily: DailyAggregatedRow[],
  diagnostics: PreprocessDiagnostics,
  warnings: DataWarning[],
  kCur: Record<string, number>
): Record<string, ConfidenceDetail> {
  const confidenceMap: Record<string, ConfidenceDetail> = {};
  if (daily.length === 0) return confidenceMap;

  const recentWindow = daily.slice(-Math.min(daily.length, 28));

  const totals = recentWindow.reduce(
    (acc, day) => {
      acc.Spend += day.Spend;
      acc.Impressions += day.Impressions;
      acc.Clicks += day.Clicks;
      acc.Leads += day.Leads;
      acc.Conversions += day.Conversions;
      return acc;
    },
    { Spend: 0, Impressions: 0, Clicks: 0, Leads: 0, Conversions: 0 }
  );

  const warningCounts = new Map<string, number>();
  warnings.forEach(warning => {
    (warning.affected_metrics || []).forEach(metric => {
      warningCounts.set(metric, (warningCounts.get(metric) || 0) + 1);
    });
  });

  const metrics = [
    "Spend",
    "Impressions",
    "Clicks",
    "Leads",
    "Conversions",
    "CTR",
    "CVR",
    "CPL",
    "CPA",
    "CPC",
    "CPM",
  ];

  metrics.forEach(label => {
    const values = recentWindow
      .map(day => day[label as keyof DailyAggregatedRow] as number)
      .filter(value => Number.isFinite(value));

    if (values.length === 0) {
      return;
    }

    const volumeSource = METRIC_VOLUME_SOURCES[label];
    const rawVolume =
      volumeSource && typeof volumeSource === "function"
        ? volumeSource(totals)
        : totals[label as keyof typeof totals] || 0;
    const volumeValue = Math.max(0, rawVolume);
    const threshold =
      METRIC_VOLUME_THRESHOLDS[label] && METRIC_VOLUME_THRESHOLDS[label] > 0
        ? METRIC_VOLUME_THRESHOLDS[label]
        : 1;
    const volumeFactor = Math.max(0, Math.min(1, volumeValue / threshold));

    const mean =
      values.reduce((acc, value) => acc + value, 0) /
      Math.max(values.length, 1);
    const variance =
      values.reduce((acc, value) => acc + Math.pow(value - mean, 2), 0) /
      Math.max(values.length, 1);
    const stdDev = Math.sqrt(variance);
    const cv = mean !== 0 ? Math.min(Math.abs(stdDev / mean), 5) : 1;
    const stabilityFactor = Math.max(0, Math.min(1, 1 / (1 + cv * 3.5)));

    const recentCount = Math.min(values.length, 3);
    const recentValues = values.slice(-recentCount);
    const priorValues = values.slice(
      Math.max(0, values.length - 10),
      values.length - recentCount
    );
    const recentAvg =
      recentValues.reduce((acc, value) => acc + value, 0) /
      Math.max(recentValues.length, 1);
    const baselineAvg =
      priorValues.length > 0
        ? priorValues.reduce((acc, value) => acc + value, 0) /
          priorValues.length
        : recentAvg;

    let recencyChange = 0;
    if (baselineAvg !== 0) {
      recencyChange = (recentAvg - baselineAvg) / Math.abs(baselineAvg);
    }
    const recencyFactor = Math.max(
      0,
      Math.min(1, 1 - Math.min(Math.abs(recencyChange), 1))
    );

    const baseMetric = METRIC_ANOMALY_BASE[label] || label;
    const anomalyCount = (diagnostics.anomalyDates[baseMetric] || []).length;
    const warningCount = warningCounts.get(label) || 0;
    const anomalyPenalty = Math.min((anomalyCount + warningCount) / 5, 1);

    const score = Math.round(
      40 * volumeFactor +
        30 * stabilityFactor +
        20 * recencyFactor +
        10 * (1 - anomalyPenalty)
    );

    const band: ConfidenceBand =
      score >= 70 ? "high" : score >= 45 ? "medium" : "low";

    const factors: string[] = [];

    const baseForVolume = METRIC_ANOMALY_BASE[label] || label;
    const volumeDescriptor = formatVolumeDescriptor(baseForVolume, volumeValue);

    factors.push(
      `Volume factor: ${volumeDescriptor} observed in the last ${recentWindow.length} days (${Math.round(
        volumeFactor * 100
      )}/100)`
    );
    factors.push(
      `Stability factor: daily variability ≈ ${(cv * 100).toFixed(1)}% (${Math.round(
        stabilityFactor * 100
      )}/100)`
    );
    factors.push(
      `Recency factor: last ${recentCount} days vs prior window change ${recencyChange >= 0 ? "+" : ""}${(recencyChange * 100).toFixed(1)}% (${Math.round(recencyFactor * 100)}/100)`
    );
    if (anomalyCount + warningCount > 0) {
      factors.push(
        `Quality adjustments: ${anomalyCount} anomaly flags, ${warningCount} warnings (${Math.round(
          (1 - anomalyPenalty) * 100
        )}/100 impact)`
      );
    }

    let sampleSize: number | undefined;
    if (label === "CVR" || label === "CPC") {
      sampleSize = kCur.Clicks || 0;
    } else if (label === "CTR" || label === "CPM") {
      sampleSize = kCur.Impressions || 0;
    } else if (label === "CPL") {
      sampleSize = kCur.Leads || 0;
    } else if (label === "CPA") {
      sampleSize = kCur.Conversions || 0;
    } else if (
      ["Leads", "Conversions", "Clicks", "Impressions"].includes(label)
    ) {
      sampleSize = kCur[label] || 0;
    }

    confidenceMap[label] = {
      score,
      band,
      factors,
      sampleSize,
      stability: parseFloat((cv * 100).toFixed(2)),
      recentDelta: parseFloat((recencyChange * 100).toFixed(2)),
      anomalyCount: anomalyCount + warningCount,
      volumeDescriptor,
      volumeFactor: parseFloat(volumeFactor.toFixed(3)),
      stabilityFactor: parseFloat(stabilityFactor.toFixed(3)),
      recencyFactor: parseFloat(recencyFactor.toFixed(3)),
      anomalyPenalty: parseFloat(anomalyPenalty.toFixed(3)),
    };
  });

  return confidenceMap;
}

export function summarizeConfidence(
  metrics: MetricDelta[]
): ConfidenceSummary | undefined {
  const scoredMetrics = metrics.filter(
    metric =>
      typeof metric.confidence_score === "number" &&
      !Number.isNaN(metric.confidence_score)
  );

  if (scoredMetrics.length === 0) {
    return undefined;
  }

  const average =
    scoredMetrics.reduce(
      (acc, metric) => acc + (metric.confidence_score || 0),
      0
    ) / scoredMetrics.length;

  const methodologyNotes = metrics
    .filter(metric => metric.methodology?.adjustments)
    .map(metric => `${metric.label}: ${metric.methodology?.adjustments}`);

  return {
    average_score: Math.round(average),
    high_confidence_metrics: metrics
      .filter(metric => metric.confidence === "high")
      .map(metric => metric.label),
    medium_confidence_metrics: metrics
      .filter(metric => metric.confidence === "medium")
      .map(metric => metric.label),
    low_confidence_metrics: metrics
      .filter(metric => metric.confidence === "low")
      .map(metric => metric.label),
    methodology_notes: methodologyNotes,
    total_metrics: metrics.length,
  };
}

export function buildConfidenceNarrative(metrics: MetricDelta[]): string {
  if (metrics.length === 0) return "No confidence diagnostics available.";

  const summary = summarizeConfidence(metrics);
  const lines: string[] = [];

  if (summary?.average_score !== undefined) {
    lines.push(
      `Average confidence score: ${summary.average_score}/100 across ${summary.total_metrics} metrics.`
    );
  }

  if (summary && summary.high_confidence_metrics.length > 0) {
    lines.push(
      `High confidence metrics: ${summary.high_confidence_metrics.join(", ")}.`
    );
  }

  if (summary && summary.low_confidence_metrics.length > 0) {
    lines.push(
      `Low confidence metrics flagged for review: ${summary.low_confidence_metrics.join(", ")}.`
    );
  }

  metrics
    .filter(
      metric =>
        metric.confidence_factors && metric.confidence_factors.length > 0
    )
    .slice(0, 6)
    .forEach(metric => {
      const prefix = `${metric.label} (${metric.confidence_score ?? "n/a"})`;
      const details = metric.confidence_factors?.[0] || "";
      lines.push(`${prefix}: ${details}`);
    });

  return lines.join("\n");
}

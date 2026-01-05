import type {
  ReliabilityAssessment,
  MetricReliability,
  ReliabilityWarning,
  ReliabilityConfig,
  DataWarning,
  DailyAggregatedRow,
} from "./types";
import { calculateLookbackDays, countMissingDays } from "./preprocessing";

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function medianAbsoluteDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const med = median(values);
  const deviations = values.map(value => Math.abs(value - med));
  return median(deviations);
}

export function rollingStd(values: number[], windowSize: number): number[] {
  if (values.length < windowSize) return [];
  const stds: number[] = [];
  for (let end = windowSize; end <= values.length; end += 1) {
    const slice = values.slice(end - windowSize, end);
    const mean = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    const variance =
      slice.reduce((sum, value) => sum + (value - mean) ** 2, 0) / slice.length;
    stds.push(Math.sqrt(variance));
  }
  return stds;
}

export function detectOutlierVariance(series: number[]): boolean {
  const cleaned = series.filter(
    value => Number.isFinite(value) && !Number.isNaN(value)
  );
  if (cleaned.length < 5) return false;

  const mad = medianAbsoluteDeviation(cleaned);
  if (mad > 0) {
    const med = median(cleaned);
    const latest = cleaned[cleaned.length - 1];
    const deviation = Math.abs(latest - med);
    if (deviation > 3 * mad) {
      return true;
    }
  }

  const windowSize = Math.min(7, cleaned.length);
  const stds = rollingStd(cleaned, windowSize);
  if (stds.length >= 2) {
    const medStd = median(stds);
    const latestStd = stds[stds.length - 1];
    if (medStd > 0 && latestStd > medStd * 3) {
      return true;
    }
    if (medStd === 0 && latestStd > 0) {
      return true;
    }
  }

  return false;
}

export function createReliabilityWarning(
  code: ReliabilityWarning["code"],
  level: ReliabilityWarning["level"],
  message: string,
  details?: Record<string, unknown>
): ReliabilityWarning {
  const warning: ReliabilityWarning = { code, level, message };
  if (details && Object.keys(details).length > 0) {
    warning.details = details;
  }
  return warning;
}

export function dedupeWarnings(
  warnings: ReliabilityWarning[]
): ReliabilityWarning[] {
  const seen = new Set<string>();
  const result: ReliabilityWarning[] = [];
  warnings.forEach(warning => {
    const key = `${warning.code}:${warning.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(warning);
    }
  });
  return result;
}

export function assessReliability(
  totals: Record<string, number>,
  daily: DailyAggregatedRow[],
  dataWarnings: DataWarning[],
  config: ReliabilityConfig,
  externalEvents: string[] = []
): ReliabilityAssessment {
  const lookbackDays = calculateLookbackDays(daily);
  const missingDays = countMissingDays(daily);
  const clicks = totals.Clicks ?? 0;
  const conversions = totals.Conversions ?? 0;
  const leads = totals.Leads ?? 0;

  const ctrSeries = daily.map(row => row.CTR);
  const cvrSeries = daily.map(row => row.CVR);
  const ctrVariance = detectOutlierVariance(ctrSeries);
  const cvrVariance = detectOutlierVariance(cvrSeries);

  const hasTrackingSuspect = dataWarnings.some(
    warning => warning.type === "tracking_issue"
  );

  const baseWarnings: ReliabilityWarning[] = [];
  const globalWarnings: ReliabilityWarning[] = [];

  if (lookbackDays > 0 && lookbackDays < config.minWindowDays) {
    const warning = createReliabilityWarning(
      "SHORT_WINDOW",
      "info",
      "Short analysis window — results may be noisy.",
      { lookbackDays }
    );
    baseWarnings.push(warning);
    globalWarnings.push(warning);
  }

  if (missingDays > 1) {
    const warning = createReliabilityWarning(
      "DATA_GAP",
      "caution",
      `Missing ${missingDays} day(s) — trend may be distorted.`,
      { missingDays }
    );
    baseWarnings.push(warning);
    globalWarnings.push(warning);
  }

  if (externalEvents.length > 0) {
    const warning = createReliabilityWarning(
      "EXTERNAL_EVENT",
      "info",
      "Performance may be affected by external events this period.",
      { events: externalEvents }
    );
    baseWarnings.push(warning);
    globalWarnings.push(warning);
  }

  if (hasTrackingSuspect) {
    const warning = createReliabilityWarning(
      "TRACKING_SUSPECT",
      "critical",
      "Tracking anomaly detected — verify pixel/UTM setup."
    );
    baseWarnings.push(warning);
    globalWarnings.push(warning);
  }

  const metricsToAssess = [
    "CTR",
    "CVR",
    "CPL",
    "CPC",
    "CPM",
    "Leads",
    "Conversions",
    "Spend",
  ];
  const metrics: Record<string, MetricReliability> = {};

  metricsToAssess.forEach(metric => {
    const reasons: ReliabilityWarning[] = baseWarnings.map(warning => ({
      ...warning,
    }));
    let minSampleNote: string | undefined;

    if (["CTR", "CVR", "CPC"].includes(metric) && clicks < config.minClicks) {
      reasons.push(
        createReliabilityWarning(
          "LOW_CLICKS",
          "caution",
          `Only ${Math.round(clicks)} clicks — wait for ≥${config.minClicks} for reliable conversion data.`,
          { clicks, minClicks: config.minClicks }
        )
      );
      if (metric === "CVR") {
        minSampleNote = `Wait for ≥${config.minClicks} clicks for stable CVR.`;
      }
    }

    if (
      ["CVR", "CPL"].includes(metric) &&
      conversions < config.minConversions
    ) {
      reasons.push(
        createReliabilityWarning(
          "LOW_CONVERSIONS",
          "caution",
          `Too few conversions (<${config.minConversions}) to estimate CVR/CPL reliably.`,
          { conversions }
        )
      );
      if (!minSampleNote && metric === "CPL") {
        minSampleNote = `Need ≥${config.minConversions} conversions for dependable CPL.`;
      }
    }

    if (metric === "CPL" && leads === 0) {
      reasons.push(
        createReliabilityWarning(
          "NO_LEADS",
          "critical",
          "Gathering data — no leads recorded yet."
        )
      );
      minSampleNote = `Capture at least one lead to unlock CPL.`;
    }

    if (metric === "CTR" && ctrVariance) {
      reasons.push(
        createReliabilityWarning(
          "OUTLIER_VARIANCE",
          "caution",
          "Unusual fluctuation — possible tracking error or external factor."
        )
      );
    }

    if (metric === "CVR" && cvrVariance) {
      reasons.push(
        createReliabilityWarning(
          "OUTLIER_VARIANCE",
          "caution",
          "Unusual fluctuation — possible tracking error or external factor."
        )
      );
    }

    const uniqueReasons = dedupeWarnings(reasons);
    metrics[metric] = {
      isReliable: uniqueReasons.length === 0,
      reasons: uniqueReasons,
      ...(uniqueReasons.length > 0 && minSampleNote ? { minSampleNote } : {}),
    };
  });

  return {
    metrics,
    globalWarnings: dedupeWarnings(globalWarnings),
  };
}

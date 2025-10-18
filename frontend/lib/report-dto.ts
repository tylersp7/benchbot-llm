import { ForecastingResult, TrendProjection } from "./forecasting";
import { ForecastAccuracySummary, ConfidenceCalibration } from "./forecast-accuracy-types";

export type NumericBand = "high" | "medium" | "low";

/**
 * Data Readiness State (Spec #3: Zero-Lead Handling)
 *
 * REASONING:
 * Communicates data maturity to prevent misleading KPIs
 * when sample sizes are insufficient for reliable calculations.
 *
 * STATES:
 * - gathering: Insufficient samples; do not compute derived KPIs
 * - limited: Small samples; show with caution
 * - ready: Safe for business decisions
 */
export type DataReadiness = "gathering" | "limited" | "ready";

/**
 * Disclaimer Block for Messaging & Sales Readiness (Spec #4)
 *
 * REASONING:
 * Provides transparent messaging about forecast projections,
 * data readiness, confidence adjustments, and methodology.
 * Server decides which disclaimers to show based on report state.
 */
export type DisclaimerID =
  | 'forecasts_are_projections'
  | 'data_readiness'
  | 'confidence_adjusts'
  | 'external_factors'
  | 'methodology_summary';

export interface DisclaimerBlock {
  id: DisclaimerID;
  title: string;
  body: string;
  style?: 'info' | 'caution' | 'muted';
  show?: boolean;  // Server decides when to render
}

/**
 * Sales FAQ for objection handling (Spec #4)
 *
 * REASONING:
 * Ready-to-use answers for common sales objections.
 * Tagged for contextual filtering and organization.
 */
export interface SalesFAQ {
  q: string;
  a: string;
  tag?: 'forecast' | 'tracking' | 'confidence' | 'data' | 'method';
}

export interface MethodologyNote {
  title: string;
  description: string;
  reference?: string;
}

export interface ConfidenceExplanation {
  score: number;
  band: NumericBand;
  factors: string[];
  notes?: string;
}

export type ReliabilityCode =
  | "LOW_CLICKS"
  | "LOW_CONVERSIONS"
  | "NO_LEADS"
  | "DATA_GAP"
  | "OUTLIER_VARIANCE"
  | "EXTERNAL_EVENT"
  | "TRACKING_SUSPECT"
  | "SHORT_WINDOW";

export interface ReliabilityWarning {
  code: ReliabilityCode;
  level: "info" | "caution" | "critical";
  message: string;
  details?: Record<string, unknown>;
}

export interface MetricReliability {
  isReliable: boolean;
  reasons: ReliabilityWarning[];
  minSampleNote?: string;
}

export type ForecastInsightBlock = {
  title: string;
  summary?: string;
  bullets?: string[];
  table?: {
    headers: string[];
    rows: (string | number)[][];
    columnAlign?: Array<"left" | "right" | "center">;
  };
  chart?: {
    type: "band" | "line";
    series: Record<string, number[]>;
    notes?: string[];
  };
  caption?: string;
};

export interface ForecastDTO {
  metric: string;
  horizon_days: number;
  dates: string[];
  blocks: ForecastInsightBlock[];
  reliability?: MetricReliability;
  accuracySummary?: ForecastAccuracySummary;
  confidenceCal?: ConfidenceCalibration;
}

export interface MetricEntry {
  label: string;
  current: number;
  previous: number;
  pct_change?: number | null;
  confidence?: NumericBand;
  trend_direction?: "up" | "down" | "flat";
  definition?: string;
  confidence_score?: number;
  confidence_factors?: string[];
  methodology?: {
    formula?: string;
    adjustments?: string;
    why_it_matters?: string;
  };
  sample_size?: number;
  adjusted_value?: number;
  stability_index?: number;
  recent_change?: number;
  anomaly_count?: number;
  confidence_volume_factor?: number;
  confidence_stability_factor?: number;
  confidence_recency_factor?: number;
  confidence_anomaly_penalty?: number;
  confidence_backtest_quality?: number;
  confidence_forecast_agreement?: number;
  reliability?: MetricReliability;

  // Spec #3: Zero-Lead Handling fields
  readiness?: DataReadiness;
  suppressed?: boolean;              // Renderer hint (hide headline number)
  suppressedReason?: string;         // Tooltip/callout copy
}

export interface ClientReportV2 {
  report_id?: string;
  client_slug?: string;
  created_at?: string;
  client_name: string;
  period_label: string;
  period_dates: {
    current: string;
    previous: string;
  };
  timezone?: string;
  data_freshness?: string;
  high_level: MetricEntry[];
  interpretation?: string;
  spend_change_analysis?: Array<{
    reason: string;
    likelihood: string;
    details?: string;
  }>;
  data_warnings?: Array<{
    message: string;
    severity?: string;
    type?: string;
    affected_metrics?: string[];
  }>;
  analyst_notes?: string;
  insights?: string[];
  recommendations?: Array<{
    horizon?: string;
    title?: string;
    actions?: string[];
    success_metric?: string;
    confidence?: number;
  }>;
  methodology: MethodologyNote[];
  confidence: Record<string, ConfidenceExplanation>;
  forecasting_data?: ForecastingResult;
  forecasts?: ForecastDTO[];
  confidence_summary?: {
    average_score?: number;
    reasons?: string[];
    base_score?: number;
    adjusted_score?: number;
  };
  data_quality_flags?: Array<{
    scope: string;
    metric?: string | null;
    severity: string;
    reason: string;
  }>;
  pdf_meta?: {
    brandColor?: [number, number, number];
    footerTagline?: string;
    debug?: boolean;
  };
  ai?: {
    executive_summary?: {
      what_happened?: string[];
      efficiency?: string;
      interpretation?: string;
    };
  };
  globalWarnings?: ReliabilityWarning[];
  reliabilityConfig?: {
    minClicks: number;
    minConversions: number;
    minWindowDays: number;
  };
  accuracySummaries?: Record<string, ForecastAccuracySummary>;

  // Spec #3: Zero-Lead Handling
  globalReadiness?: DataReadiness;   // Overall banner state

  // Spec #4: Messaging & Sales Readiness
  disclaimers?: DisclaimerBlock[];   // Render near Forecast & Confidence
  salesFAQ?: SalesFAQ[];             // Optional section at end of PDF/web

  // External vendor context (cached for reproducibility)
  external?: {
    weekEnd: string;
    geo?: string;
    category?: string;
    brandTerms: string[];
    categoryTerms: string[];
    annotations: string[];
    signals: Array<{
      source: string;
      metric: string;
      label: string;
      value: number | null;
      changeWk?: number | null;
      changeYr?: number | null;
      reliability?: string;
    }>;
    runs?: Array<{
      source: string;
      runId: string;
      termSetId?: string | null;
    }>;
  };
}

export const DEFAULT_BRAND: [number, number, number] = [79, 70, 229];

const currencyMetrics = new Set(["Spend", "CPL", "CPA", "CPC", "CPM"]);
const percentMetrics = new Set(["CTR", "CVR"]);

function toClientSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "client";
}

export function formatMetricValue(label: string, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  if (currencyMetrics.has(label)) {
    return `$${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  if (percentMetrics.has(label)) {
    return `${(value * 100).toFixed(2)}%`;
  }

  return value.toLocaleString();
}

export function mapTrendProjectionToBlocks(
  projection: TrendProjection,
  insights: string[],
  dates: string[]
): ForecastInsightBlock[] {
  const horizon = parseInt(projection.period, 10) || projection.projected_values.length;
  const overviewBlock: ForecastInsightBlock = {
    title: `${projection.metric_name} Forecast (${projection.period.replace("_", " ")})`,
    summary: `Trend is ${projection.trend_direction} with projected growth of ${projection.growth_rate.toFixed(
      1
    )}% over the next ${horizon} days. Confidence score ${Math.round(
      projection.confidence * 100
    )}/100.`,
    bullets: [
      `Projected values (next ${projection.projected_values.length}): ${projection.projected_values
        .map(val => val.toFixed(2))
        .join(", ")}`,
    ],
  };

  const tableBlock: ForecastInsightBlock = {
    title: `${projection.metric_name} Forecast Table`,
    table: {
      headers: ["Step", "Projected"],
      rows: projection.projected_values.map((value, index) => [
        dates[index] ?? `Day ${index + 1}`,
        value.toFixed(2),
      ]),
      columnAlign: ["left", "right"],
    },
    caption: "Projected values based on recent trends.",
  };

  const driverBlock: ForecastInsightBlock = insights.length
    ? {
        title: "Drivers & Notes",
        bullets: insights,
      }
    : {
        title: "Drivers & Notes",
        bullets: ["No significant drivers detected for this metric."],
      };

  return [overviewBlock, driverBlock, tableBlock];
}

function defaultConfidenceEntry(): ConfidenceExplanation {
  return {
    score: 60,
    band: "medium",
    factors: ["Confidence data unavailable"],
  };
}

function deriveConfidenceBand(score: number | undefined): NumericBand {
  if (score === undefined) return "medium";
  if (score >= 80) return "high";
  if (score >= 50) return "medium";
  return "low";
}

export function adaptReportToV2(raw: any): ClientReportV2 {
  const metricReliabilityMap: Record<string, MetricReliability> =
    raw?.metric_reliability ??
    raw?.reliability?.metrics ??
    {};

  const highLevelSource: MetricEntry[] = Array.isArray(raw?.high_level)
    ? raw.high_level
    : Array.isArray(raw?.highLevel)
      ? raw.highLevel
      : [];

  const highLevel: MetricEntry[] = highLevelSource.map(metric => {
    const entry: MetricEntry = { ...metric };
    const label = entry.label || metric?.label;
    if (!entry.reliability && label && metricReliabilityMap[label]) {
      entry.reliability = metricReliabilityMap[label];
    }
    return entry;
  });

  const confidenceSummary = raw?.confidence_summary ?? {};
  const confidence: Record<string, ConfidenceExplanation> = {};

  (highLevel || []).forEach(metric => {
    const label = metric.label || "Metric";
    confidence[label] = {
      score: confidenceSummary?.average_score ?? (metric.confidence_score ?? 60),
      band: metric.confidence ?? deriveConfidenceBand(metric.confidence_score ?? confidenceSummary?.average_score),
      factors: metric.confidence_factors ?? [],
      notes: metric.methodology?.adjustments,
    };
  });

  const reportV2: ClientReportV2 = {
    report_id: raw?.report_id || raw?.reportId,
    client_slug:
      raw?.client_slug ||
      raw?.clientSlug ||
      toClientSlug(raw?.client_name || raw?.clientName || "client"),
    created_at: raw?.created_at || raw?.generated_at,
    client_name: raw?.client_name || raw?.clientName || "Client",
    period_label: raw?.period_label || raw?.periodLabel || "This Period vs Prior",
    period_dates: raw?.period_dates || raw?.periodDates || { current: "", previous: "" },
    timezone: raw?.timezone,
    data_freshness: raw?.data_freshness,
    high_level: highLevel,
    interpretation: raw?.interpretation,
    spend_change_analysis: raw?.spend_change_analysis || [],
    data_warnings: raw?.data_warnings || [],
    analyst_notes: raw?.analyst_notes,
    insights: raw?.insights || (raw?.aiInsights?.executive_summary?.what_happened ?? []),
    recommendations: raw?.recommendations || raw?.aiInsights?.recommendations,
    methodology: raw?.methodology || [],
    confidence,
    forecasting_data: raw?.forecasting_data,
    pdf_meta: raw?.pdf_meta || {},
    ai: raw?.aiInsights
      ? { executive_summary: raw.aiInsights.executive_summary }
      : undefined,
    globalWarnings:
      raw?.globalWarnings ??
      raw?.global_warnings ??
      raw?.reliability?.globalWarnings,
    reliabilityConfig:
      raw?.reliabilityConfig ??
      raw?.reliability_config ??
      raw?.reliability?.config,
  };

  if (raw?.forecasting_data) {
    const forecasting = raw.forecasting_data as ForecastingResult;
    const insightMap: Record<string, string[]> = {};

    forecasting.forecast_insights?.forEach(insight => {
      insight.metrics_involved.forEach(metric => {
        if (!insightMap[metric]) insightMap[metric] = [];
        insightMap[metric].push(insight.description);
      });
    });

    reportV2.forecasts = forecasting.trend_projections.map(projection => {
      const horizon = parseInt(projection.period, 10) || projection.projected_values.length;
      const dates = Array.from({ length: projection.projected_values.length }, (_, index) =>
        `Day ${index + 1}`
      );
      const blocks = mapTrendProjectionToBlocks(projection, insightMap[projection.metric_name] || [], dates);
      const label = projection.metric_name;
      return {
        metric: projection.metric_name,
        horizon_days: horizon,
        dates,
        blocks,
        reliability: metricReliabilityMap[label] ?? undefined,
      };
    });
  }

  return reportV2;
}

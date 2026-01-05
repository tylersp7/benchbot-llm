import { ForecastingResult, TrendProjection } from "./forecasting";
import {
  ForecastAccuracySummary,
  ConfidenceCalibration,
} from "./forecast-accuracy-types";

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
  | "forecasts_are_projections"
  | "data_readiness"
  | "confidence_adjusts"
  | "external_factors"
  | "methodology_summary";

export interface DisclaimerBlock {
  id: DisclaimerID;
  title: string;
  body: string;
  style?: "info" | "caution" | "muted";
  show?: boolean; // Server decides when to render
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
  tag?: "forecast" | "tracking" | "confidence" | "data" | "method";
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

export type ZeroLeadGuidanceVariant = "gathering" | "limited";

export interface ZeroLeadGuidance {
  headline: string;
  bullets: string[];
  actions: string[];
  /**
   * Data readiness state (renamed from 'variant' to avoid confusion with A/B experimentVariant)
   * - "gathering": No leads captured, actively collecting data
   * - "limited": Some leads but below threshold for reliable KPIs
   */
  readinessState: ZeroLeadGuidanceVariant;
  /** @deprecated Use readinessState instead. Kept for backwards compatibility. */
  variant?: ZeroLeadGuidanceVariant;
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
  baseline?: number | null;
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
  suppressed?: boolean; // Renderer hint (hide headline number)
  suppressedReason?: string; // Tooltip/callout copy
}

export interface BrandingSettings {
  logo_url: string | null;
  brand_primary_color: string | null;
}

/**
 * Column configuration for Excel sheets.
 * Allows users to specify which columns to include and in what order.
 */
export interface ExcelColumnConfig {
  /** Column key (matches the internal key in xlsx-export) */
  key: string;
  /** Whether to include this column */
  visible: boolean;
  /** Custom width override (in Excel units) */
  width?: number;
}

/**
 * Branded header configuration for Excel exports.
 */
export interface ExcelBrandedHeader {
  /** Show organization logo in header */
  showLogo?: boolean;
  /** Custom title text (defaults to "Report - {client_name}") */
  title?: string;
  /** Custom subtitle text (defaults to period label) */
  subtitle?: string;
  /** Show generation date in header */
  showDate?: boolean;
}

/**
 * Branded footer configuration for Excel exports.
 */
export interface ExcelBrandedFooter {
  /** Custom tagline (defaults to "Powered by FunnelLift") */
  tagline?: string;
  /** Show page numbers */
  showPageNumbers?: boolean;
  /** Include confidentiality notice */
  confidential?: boolean;
}

/**
 * Per-sheet column ordering configuration.
 */
export interface ExcelSheetColumnConfig {
  /** KPIs sheet column order and visibility */
  kpis?: ExcelColumnConfig[];
  /** Forecasts sheet column order and visibility */
  forecasts?: ExcelColumnConfig[];
  /** Recommendations sheet column order and visibility */
  recommendations?: ExcelColumnConfig[];
  /** Quality sheet column order and visibility */
  quality?: ExcelColumnConfig[];
}

export interface ExcelConfig {
  themeColor?: string;
  showLogo?: boolean;
  sections?: {
    meta?: boolean;
    kpis?: boolean;
    forecasts?: boolean;
    recommendations?: boolean;
    quality?: boolean;
  };
  /** Column ordering and visibility per sheet */
  columnConfig?: ExcelSheetColumnConfig;
  /** Branded header settings */
  brandedHeader?: ExcelBrandedHeader;
  /** Branded footer settings */
  brandedFooter?: ExcelBrandedFooter;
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
  excelConfig?: ExcelConfig;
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
  zeroLeadGuidance?: ZeroLeadGuidance | null;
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

  // Custom Branding
  branding?: BrandingSettings;

  // Spec #3: Zero-Lead Handling
  globalReadiness?: DataReadiness; // Overall banner state

  // Spec #4: Messaging & Sales Readiness
  disclaimers?: DisclaimerBlock[]; // Render near Forecast & Confidence
  salesFAQ?: SalesFAQ[]; // Optional section at end of PDF/web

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
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "client"
  );
}

export function formatMetricValue(
  label: string,
  value: number | null | undefined
): string {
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
  const horizon =
    parseInt(projection.period, 10) || projection.projected_values.length;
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

function deriveConfidenceBand(score: number | undefined): NumericBand {
  if (score === undefined) return "medium";
  if (score >= 80) return "high";
  if (score >= 50) return "medium";
  return "low";
}

type RawReportReliability = {
  metrics?: Record<string, MetricReliability>;
  globalWarnings?: ReliabilityWarning[];
  config?: ClientReportV2["reliabilityConfig"];
};

type RawReportInput = Partial<ClientReportV2> & {
  clientSlug?: string;
  periodDates?: ClientReportV2["period_dates"];
  highLevel?: MetricEntry[];
  confidence_summary?: {
    average_score?: number;
    reasons?: string[];
    base_score?: number;
    adjusted_score?: number;
  };
  aiInsights?: {
    executive_summary?: {
      what_happened?: string[];
      efficiency?: string;
      interpretation?: string;
    };
    recommendations?: string[];
  };
  reliability?: RawReportReliability;
  metric_reliability?: Record<string, MetricReliability>;
  reliability_config?: ClientReportV2["reliabilityConfig"];
  reliabilityConfig?: ClientReportV2["reliabilityConfig"];
  globalWarnings?: ReliabilityWarning[];
  global_warnings?: ReliabilityWarning[];
  forecasting_data?: ForecastingResult;
  zero_lead_guidance?: ZeroLeadGuidance | null;
  excelConfig?: ExcelConfig;
};

export function adaptReportToV2(
  raw: RawReportInput | null | undefined
): ClientReportV2 {
  const input: RawReportInput = raw ?? {};
  const rawObject = input as Record<string, unknown>;

  const getString = (key: string): string | undefined => {
    const value = rawObject[key];
    return typeof value === "string" && value.length > 0 ? value : undefined;
  };

  const getStringArray = (key: string): string[] | undefined => {
    const value = rawObject[key];
    if (!Array.isArray(value)) {
      return undefined;
    }
    return value.every(item => typeof item === "string")
      ? (value as string[])
      : undefined;
  };

  const metricReliabilityMap: Record<string, MetricReliability> =
    input.metric_reliability ?? input.reliability?.metrics ?? {};

  const rawGuidance =
    input.zeroLeadGuidance ?? input.zero_lead_guidance ?? null;

  // Normalize readinessState from variant (backwards compatibility)
  const inferredState: ZeroLeadGuidanceVariant =
    rawGuidance?.readinessState ??
    rawGuidance?.variant ??
    (rawGuidance?.headline?.toLowerCase().includes("limited")
      ? "limited"
      : "gathering");

  const normalizedGuidance: ZeroLeadGuidance | null = rawGuidance
    ? {
        ...rawGuidance,
        readinessState: inferredState,
        variant: inferredState, // Keep for backwards compatibility
      }
    : null;

  const highLevelSource: MetricEntry[] = Array.isArray(input.high_level)
    ? input.high_level
    : Array.isArray(input.highLevel)
      ? input.highLevel
      : [];

  const highLevel: MetricEntry[] = highLevelSource.map(metric => {
    const entry: MetricEntry = { ...metric };
    const label = entry.label || metric?.label;
    if (!entry.reliability && label && metricReliabilityMap[label]) {
      entry.reliability = metricReliabilityMap[label];
    }
    return entry;
  });

  const confidenceSummary = input.confidence_summary ?? {};
  const confidence: Record<string, ConfidenceExplanation> = {};

  (highLevel || []).forEach(metric => {
    const label = metric.label || "Metric";
    const score =
      metric.confidence_score ?? confidenceSummary?.average_score ?? 60;
    const band = metric.confidence ?? deriveConfidenceBand(score);
    const explanation: ConfidenceExplanation = {
      score,
      band,
      factors: metric.confidence_factors ?? [],
    };
    const adjustments = metric.methodology?.adjustments;
    if (adjustments) {
      explanation.notes = adjustments;
    }
    confidence[label] = explanation;
  });

  const periodDates = input.period_dates ??
    input.periodDates ?? { current: "", previous: "" };

  const reportV2: ClientReportV2 = {
    client_name: input.client_name ?? getString("clientName") ?? "Client",
    period_label:
      input.period_label ?? getString("periodLabel") ?? "This Period vs Prior",
    period_dates: periodDates,
    high_level: highLevel,
    methodology: input.methodology ?? [],
    confidence,
    excelConfig: input.excelConfig,
    branding: input.branding, // Populate branding settings
  };

  const reportId = input.report_id ?? getString("reportId");
  if (reportId) {
    reportV2.report_id = reportId;
  }

  const clientSlug =
    input.client_slug ??
    getString("clientSlug") ??
    toClientSlug(reportV2.client_name);
  reportV2.client_slug = clientSlug;

  const createdAt = input.created_at ?? getString("generated_at");
  if (createdAt) {
    reportV2.created_at = createdAt;
  }

  if (input.timezone) {
    reportV2.timezone = input.timezone;
  }

  if (input.data_freshness) {
    reportV2.data_freshness = input.data_freshness;
  }

  if (input.interpretation) {
    reportV2.interpretation = input.interpretation;
  }

  if (input.spend_change_analysis?.length) {
    reportV2.spend_change_analysis = input.spend_change_analysis;
  }

  reportV2.data_warnings = input.data_warnings ?? [];

  if (input.analyst_notes) {
    reportV2.analyst_notes = input.analyst_notes;
  }

  if (input.forecasting_data) {
    reportV2.forecasting_data = input.forecasting_data;
  }

  if (input.pdf_meta) {
    reportV2.pdf_meta = input.pdf_meta;
  }

  reportV2.zeroLeadGuidance = normalizedGuidance;

  const globalWarnings =
    input.globalWarnings ??
    input.global_warnings ??
    input.reliability?.globalWarnings;
  if (globalWarnings && globalWarnings.length > 0) {
    reportV2.globalWarnings = globalWarnings;
  }

  const reliabilityConfig =
    input.reliabilityConfig ??
    input.reliability_config ??
    input.reliability?.config;
  if (reliabilityConfig) {
    reportV2.reliabilityConfig = reliabilityConfig;
  }

  const aiRecommendations = Array.isArray(input.aiInsights?.recommendations)
    ? input.aiInsights!.recommendations!.filter(
        (item): item is string => typeof item === "string"
      )
    : undefined;

  const normalizedRecommendations = Array.isArray(input.recommendations)
    ? input.recommendations
    : aiRecommendations
      ? aiRecommendations.map(text => ({ title: text }))
      : undefined;

  if (normalizedRecommendations && normalizedRecommendations.length > 0) {
    reportV2.recommendations = normalizedRecommendations;
  }

  const directInsights = Array.isArray(input.insights)
    ? input.insights.filter((item): item is string => typeof item === "string")
    : undefined;
  const aiInsightFallback =
    input.aiInsights?.executive_summary?.what_happened ??
    getStringArray("insights");
  const normalizedInsights =
    directInsights ??
    (Array.isArray(aiInsightFallback)
      ? aiInsightFallback.filter(
          (item): item is string => typeof item === "string"
        )
      : undefined);
  if (normalizedInsights && normalizedInsights.length > 0) {
    reportV2.insights = normalizedInsights;
  }

  const executiveSummary = input.aiInsights?.executive_summary;
  if (
    executiveSummary &&
    (executiveSummary.what_happened?.length ||
      executiveSummary.efficiency ||
      executiveSummary.interpretation)
  ) {
    reportV2.ai = { executive_summary: executiveSummary };
  }

  if (input.forecasting_data) {
    const forecasting = input.forecasting_data;
    const insightMap: Record<string, string[]> = {};

    forecasting.forecast_insights?.forEach(insight => {
      insight.metrics_involved.forEach(metric => {
        if (!insightMap[metric]) insightMap[metric] = [];
        insightMap[metric].push(insight.description);
      });
    });

    reportV2.forecasts = forecasting.trend_projections.map(projection => {
      const horizonParsed = Number.parseInt(projection.period, 10);
      const horizon = Number.isFinite(horizonParsed)
        ? horizonParsed
        : projection.projected_values.length;
      const dates = Array.from(
        { length: projection.projected_values.length },
        (_, index) => `Day ${index + 1}`
      );
      const blocks = mapTrendProjectionToBlocks(
        projection,
        insightMap[projection.metric_name] || [],
        dates
      );
      const label = projection.metric_name;
      const forecastDto: ForecastDTO = {
        metric: projection.metric_name,
        horizon_days: horizon,
        dates,
        blocks,
      };
      const reliability = metricReliabilityMap[label];
      if (reliability) {
        forecastDto.reliability = reliability;
      }
      return forecastDto;
    });
  }

  return reportV2;
}

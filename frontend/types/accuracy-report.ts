/**
 * Types for User Accuracy Reports Feature
 *
 * These types support the accuracy report page, PDF export, and email delivery.
 */

/**
 * Supported forecast metrics
 */
export type AccuracyMetric = "leads" | "conversions" | "revenue";

/**
 * Individual accuracy data point for time-series visualization
 */
export interface AccuracyMetricPoint {
  /** Date the accuracy was computed (ISO string) */
  date: string;
  /** Symmetric Mean Absolute Percentage Error (0-200%, lower is better) */
  smape: number;
  /** Mean Absolute Percentage Error (0-100%+, lower is better) */
  mape: number;
  /** Prediction interval coverage (0-100%, target 80-90%) */
  intervalCoverage: number;
  /** Pinball loss for quantile forecasts (lower is better) */
  pinballLoss?: number;
  /** Number of forecast samples in this period */
  sampleCount: number;
}

/**
 * Trend direction based on recent accuracy changes
 */
export type AccuracyTrend = "improving" | "stable" | "declining";

/**
 * Accuracy badge classification
 */
export type AccuracyBadge = "good" | "fair" | "poor" | "unknown";

/**
 * Summary statistics for an accuracy report
 */
export interface AccuracySummary {
  /** Current sMAPE value (most recent) */
  currentSmape: number;
  /** Trend direction over the reporting period */
  trend: AccuracyTrend;
  /** Average interval coverage over the period */
  avgIntervalCoverage: number;
  /** Total number of forecast samples */
  sampleCount: number;
  /** Overall accuracy badge */
  badge: AccuracyBadge;
  /** Percentage change in sMAPE vs previous period */
  smapeChange?: number;
}

/**
 * Benchmark values for context
 */
export interface AccuracyBenchmarks {
  /** Industry average sMAPE (for comparison) */
  industryAvgSmape: number;
  /** Target sMAPE threshold for "good" performance */
  targetSmape: number;
  /** Target interval coverage range */
  targetCoverage: { min: number; max: number };
}

/**
 * Full accuracy report data structure
 */
export interface AccuracyReportData {
  /** Metric this report is for */
  metric: AccuracyMetric;
  /** Reporting period */
  period: {
    start: string;
    end: string;
  };
  /** Time-series data points */
  dataPoints: AccuracyMetricPoint[];
  /** Summary statistics */
  summary: AccuracySummary;
  /** Benchmark values for context */
  benchmarks: AccuracyBenchmarks;
}

/**
 * Configuration for accuracy report generation
 */
export interface AccuracyReportConfig {
  /** Metrics to include in the report */
  metrics: AccuracyMetric[];
  /** Time window in days (30, 60, 90) */
  windowDays: number;
  /** Whether to include methodology section */
  includeMethodology: boolean;
}

/**
 * API response for detailed accuracy endpoint
 */
export interface AccuracyDetailedResponse {
  success: boolean;
  data?: AccuracyReportData;
  error?: string;
}

/**
 * Request body for PDF export
 */
export interface AccuracyPdfRequest {
  orgId: string;
  metric: AccuracyMetric;
  windowDays: number;
  includeMethodology?: boolean;
}

/**
 * Request body for email delivery
 */
export interface AccuracyEmailRequest {
  orgId: string;
  recipients: string[];
  metric: AccuracyMetric;
  windowDays: number;
  includePdf?: boolean;
  subject?: string;
}

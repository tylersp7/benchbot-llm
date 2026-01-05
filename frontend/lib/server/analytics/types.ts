import type {
  MetricReliability,
  ReliabilityWarning,
  DataReadiness,
  ZeroLeadGuidance,
  DisclaimerBlock,
  SalesFAQ,
} from "../../report-dto";
import type { ForecastSummaryEntry } from "../../forecast-summary";
import type { ForecastingResult } from "../../forecasting";
import type { ExternalContextPack } from "../../external/buildContextPack";
import type { SimplifiedDashboardData } from "@/types/simplified-dashboard";
import type { SyncResult } from "@/lib/server/data-source-sync";

export interface BrandingSettings {
  logo_url?: string;
  brand_primary_color?: string;
}

// Re-export imported types for convenience if needed, or just use them
export type {
  MetricReliability,
  ReliabilityWarning,
  DataReadiness,
  ZeroLeadGuidance,
  SimplifiedDashboardData,
  DisclaimerBlock,
  SalesFAQ,
};

export type ConfidenceBand = "high" | "medium" | "low";

export interface MetricMethodology {
  formula: string;
  adjustments?: string;
  why_it_matters?: string;
}

export interface MetricDelta {
  label: string;
  current: number;
  previous: number;
  pct_change?: number | null; // Allow null for division by zero cases
  definition?: string;
  confidence?: ConfidenceBand;
  trend_direction?: "up" | "down" | "flat";
  confidence_score?: number;
  confidence_factors?: string[];
  methodology?: MetricMethodology;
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
  readiness?: DataReadiness;
  suppressed?: boolean;
  suppressedReason?: string;
}

export interface DataWarning {
  type: "low_sample" | "anomaly" | "tracking_issue";
  severity: "high" | "medium" | "low";
  message: string;
  affected_metrics?: string[];
}

export interface SpendChangeReason {
  reason: string;
  likelihood: "confirmed" | "likely" | "possible";
  details?: string;
}

export interface ForecastProjection {
  metric: string;
  current_value: number;
  projected_value: number;
  projection_period: string;
  confidence_level: number; // 0.0 to 1.0
  confidence_range?: { low: number; high: number };
  trend_direction: "up" | "down" | "stable";
  assumptions: string[];
}

export interface IndustryBenchmark {
  industry: string;
  metric: string;
  benchmark_value: number;
  percentile_position?: number; // Where client sits (0-100)
  comparison_text: string;
}

export interface GrowthOpportunity {
  opportunity_type:
    | "channel_expansion"
    | "audience_optimization"
    | "budget_reallocation";
  title: string;
  description: string;
  potential_impact: string;
  effort_level: "low" | "medium" | "high";
  time_to_implement: string;
  success_probability: number;
  specific_actions: string[];
}

export interface CompetitiveIntelligence {
  market_position: string;
  competitive_gaps: string[];
  channel_opportunities: string[];
  benchmark_summary: string;
}

export interface ConfidenceDetail {
  score: number;
  band: ConfidenceBand;
  factors: string[];
  sampleSize?: number;
  stability?: number;
  recentDelta?: number;
  anomalyCount?: number;
  volumeDescriptor?: string;
  volumeFactor?: number;
  stabilityFactor?: number;
  recencyFactor?: number;
  anomalyPenalty?: number;
  backtestQuality?: number;
  forecastAgreement?: number;
}

export interface ConfidenceSummary {
  average_score?: number;
  high_confidence_metrics: string[];
  medium_confidence_metrics: string[];
  low_confidence_metrics: string[];
  methodology_notes: string[];
  total_metrics: number;
  reasons?: string[];
  base_score?: number;
  adjusted_score?: number;
}

export interface DataQualityFlagSummary {
  scope: string;
  metric?: string | null;
  severity: string;
  reason: string;
}

// Simplified type for external context to avoid complex imports if possible
export interface LLMExternalContext {
  public_data?: Array<{
    key: string;
    name: string;
    value: number;
    date: string;
    geo_code: string;
    source: string;
  }>;
  [key: string]: unknown;
}

export interface ExecutiveSummary {
  what_happened?: string[] | string;
  efficiency?: string;
  interpretation?: string;
  [key: string]: unknown;
}

export interface Recommendation {
  horizon?: string;
  title?: string;
  actions?: string[];
  success_metric?: string;
  confidence?: number;
  [key: string]: unknown;
}

export interface MonitoringPlan {
  metrics: string[];
  alerts: string[];
  [key: string]: unknown;
}

export interface AIInsightsPayload {
  executive_summary: ExecutiveSummary;
  recommendations: Recommendation[];
  monitoring_plan: MonitoringPlan;
  [key: string]: unknown;
}

export type RawCSVCell = string | number | undefined;

export interface RawCSVRow {
  Date?: RawCSVCell;
  Spend?: RawCSVCell;
  Impressions?: RawCSVCell;
  Clicks?: RawCSVCell;
  Leads?: RawCSVCell;
  Conversions?: RawCSVCell;
  [key: string]: RawCSVCell;
}

export interface ClientReport {
  report_id: string;
  client_slug: string;
  created_at: string;
  client_name: string;
  period_label: string;
  period_dates: {
    current: string;
    previous: string;
  };
  timezone: string;
  data_freshness: string;
  high_level: MetricDelta[];
  interpretation: string;
  spend_change_analysis: SpendChangeReason[];
  data_warnings: DataWarning[];
  metric_reliability?: Record<string, MetricReliability>;
  global_warnings?: ReliabilityWarning[];
  reliability_config?: ReliabilityConfig;
  analyst_notes?: string;
  business_type?: string;
  forecasts?: ForecastProjection[];
  industry_benchmarks?: IndustryBenchmark[];
  growth_opportunities?: GrowthOpportunity[];
  competitive_intelligence?: CompetitiveIntelligence;
  predicted_warnings?: string[];
  forecasting_data?: ForecastingResult;
  forecast_summary?: ForecastSummaryEntry[];
  confidence_summary?: ConfidenceSummary;
  global_readiness?: DataReadiness;
  zero_lead_guidance?: ZeroLeadGuidance | null;
  disclaimers?: DisclaimerBlock[];
  salesFAQ?: SalesFAQ[];
  external?: ExternalContextPack;
  data_quality_flags?: DataQualityFlagSummary[];
  branding?: BrandingSettings;
}

export interface GenerateReportResponse {
  success: boolean;
  report: ClientReport;
  simplified_report?: SimplifiedDashboardData | null;
  rawData: RawCSVRow[];
  aiInsights: AIInsightsPayload;
  confidenceNarrative?: string;
  sync_status?: {
    attempted: boolean;
    results?: SyncResult[];
    error?: string;
  };
  message: string;
  jobId?: string | null;
}

export type DailyAggregatedRow = {
  Date: string;
  Spend: number;
  Impressions: number;
  Clicks: number;
  Leads: number;
  Conversions: number;
  Revenue: number;
  CTR: number;
  CVR: number;
  CPL: number;
  CPA: number;
  CPC: number;
  CPM: number;
  ROAS?: number;
};

export interface PreprocessDiagnostics {
  winsorBounds: Record<string, { lower: number; upper: number }>;
  anomalyDates: Record<string, string[]>;
}

export interface ReliabilityConfig {
  minClicks: number;
  minConversions: number;
  minWindowDays: number;
}

export interface ReliabilityAssessment {
  metrics: Record<string, MetricReliability>;
  globalWarnings: ReliabilityWarning[];
}

export const DEFAULT_RELIABILITY_CONFIG: ReliabilityConfig = {
  minClicks: 200,
  minConversions: 5,
  minWindowDays: 7,
};

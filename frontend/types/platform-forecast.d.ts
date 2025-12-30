// Type definitions for platform-level forecasting and recommendations
// Per FunnelLift Forecasting Recommendation Enhancements Spec

export type Platform =
  | 'google_ads'
  | 'meta_ads'
  | 'linkedin_ads'
  | 'tiktok_ads'
  | 'microsoft_ads'
  | 'amazon_ads'
  | 'pinterest_ads'
  | 'snapchat_ads'
  | 'reddit_ads';

export type ForecastMetric = 'spend' | 'conversions' | 'roas' | 'cpa' | 'ctr' | 'cpc';

export type RankingMetric = 'conversions' | 'roas' | 'efficiency';

export type Industry =
  | 'ecommerce'
  | 'b2b_saas'
  | 'real_estate'
  | 'healthcare'
  | 'professional_services'
  | 'home_services'
  | 'finance'
  | 'education'
  | 'travel'
  | 'automotive'
  | 'retail'
  | 'other';

export type BenchmarkMetric = 'cpa' | 'roas' | 'ctr' | 'cvr' | 'cpc' | 'cpm';

/**
 * Flag indicating data quality/source for a platform's forecast
 */
export type PlatformFlag =
  | 'validated'                   // Platform has >30 days data AND forecast accuracy MAPE <20%
  | 'industry_only'               // Platform has <30 days data, using industry benchmarks
  | 'insufficient_data'           // Platform has <7 days data, minimal guidance only
  | 'declining_despite_performance' // Forecast declining despite good current performance
  | 'external_signals_applied';     // External economic signals factored into forecast

/**
 * Input for running a per-platform forecast
 */
export interface PlatformForecastInput {
  orgId: string;
  platform: Platform;
  metric: ForecastMetric;
  horizonDays: 7 | 14 | 30 | 90;
  mode: 'essentials' | 'pro';
  industry?: Industry;
  geo?: string;
}

/**
 * Forecast explainability details
 */
export interface ForecastExplainability {
  window: { start: string; end: string; length: number };
  fallbackUsed: boolean;
  rationale: string;
  mode: 'essentials' | 'pro';
  volatility: number;
  historyDays: number;
  baseline?: number;
  externalSignalsApplied: boolean;
  signalAdjustmentFactor?: number;
}

/**
 * Output from running a per-platform forecast
 */
export interface PlatformForecastOutput {
  platform: Platform;
  metric: ForecastMetric;
  runId: string;
  modelUsed: string;
  /** Aggregate forecast values for quick access */
  forecast: {
    spend: number;
    conversions: number;
    roas: number;
  };
  /** Time series forecast points with confidence intervals */
  points: Array<{
    date: string;
    p10: number;
    p50: number;
    p90: number;
  }>;
  /** Confidence score 0-1 */
  confidence: number;
  /** Explainability details */
  explainability: ForecastExplainability;
}

/**
 * Industry benchmark data for a specific platform and metric
 */
export interface IndustryBenchmark {
  industry: Industry;
  geo: string;
  platform: Platform;
  metricType: BenchmarkMetric;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  sampleSize: number;
}

/**
 * Platform score for ranking and comparison
 */
export interface PlatformScore {
  platform: Platform;
  /** Weighted performance score 0-1 */
  score: number;
  /** Rank (1 = best) */
  rank: number;
  /** Human-readable reason for this ranking */
  reason: string;
  /** Aggregate forecast values */
  forecast: {
    conversions: number;
    roas: number;
    spend: number;
  };
  /** Confidence in this platform's forecast 0-1 */
  confidence: number;
  /** Performance vs industry benchmark ("+18%" or "-5%") */
  industryDelta: string;
  /** Data quality/source flags */
  flags: PlatformFlag[];
}

/**
 * Input for platform comparison
 */
export interface ComparatorInput {
  orgId: string;
  platformForecasts: PlatformForecastOutput[];
  industry: Industry;
  geo?: string;
}

/**
 * Suitability guidance when data is insufficient
 */
export interface SuitabilityGuidance {
  platform: Platform;
  /** Human-readable guidance message */
  guidance: string;
  /** Confidence level for this guidance (typically 0.3-0.5 since industry-based) */
  confidence: number;
  /** Source of the guidance */
  source: 'industry' | 'category' | 'default';
  /** Optional suggested action */
  suggestedAction?: string;
}

/**
 * Input for suitability advisor
 */
export interface AdvisorInput {
  orgId: string;
  platform: Platform;
  industry: Industry;
  dataPoints: number;
  conversionVolume: number;
}

/**
 * API request for forecast recommendations
 */
export interface ForecastRecommendationsRequest {
  org_id: string;
  date_range: {
    start: string;
    end: string;
  };
  industry_tag?: Industry;
  geo?: string;
  platforms?: Platform[];
}

/**
 * API response for forecast recommendations
 */
export interface ForecastRecommendationsResponse {
  platforms: Array<{
    name: Platform;
    score: number;
    originalScore?: number;
    forecast: {
      conversions: number;
      roas: number;
      spend: number;
    };
    confidence: number;
    industry_delta: string;
    reason: string;
    flags: PlatformFlag[];
    action?: string;
    actionStyle?: {
      verb: string;
      qualifier?: string;
      actionable: boolean;
    };
    forecastTrend?: 'increasing' | 'stable' | 'declining';
    trendMagnitude?: number;
    rank?: number;
  }>;
  methodology: string;
  generated_at: string;
  summary?: {
    summaryText: string;
    scaleCount: number;
    optimizeCount: number;
    monitorCount: number;
    reduceCount: number;
    topAction: {
      platform: Platform;
      action: string;
      reason: string;
    } | null;
  };
}

/**
 * Database row for platform_forecast_runs table
 */
export interface PlatformForecastRunRow {
  id: string;
  org_id: string;
  platform: Platform;
  metric: ForecastMetric;
  horizon_days: number;
  issued_at: string;
  target_start: string;
  target_end: string;
  model_used: string;
  confidence: number;
  forecast_json: {
    p10: number[];
    p50: number[];
    p90: number[];
  };
  explainability_json: ForecastExplainability;
  external_signals_applied: boolean;
  signal_adjustment_factor: number;
}

/**
 * Database row for platform_rankings table
 */
export interface PlatformRankingRow {
  id: string;
  org_id: string;
  metric: RankingMetric;
  issued_at: string;
  rankings_json: PlatformScore[];
  methodology: string;
  data_window_days: number;
}

/**
 * Database row for industry_benchmarks_by_platform table
 */
export interface IndustryBenchmarkByPlatformRow {
  id: number;
  industry: Industry;
  geo: string;
  platform: Platform;
  metric_type: BenchmarkMetric;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  sample_size: number;
  source: string;
  updated_at: string;
}

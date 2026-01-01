// Type definitions for the simplified dashboard feature

export interface SimplifiedPerformanceSummary {
  traffic: {
    value: string;
    change: string;
    changeType: 'increase' | 'decrease' | 'neutral';
  };
  costEfficiency: {
    status: string;
    details: string;
  };
  roiForecast: {
    value: string;
    period: string;
  };
  focusToday: string;
}

export interface ForecastProjection {
  metric: string;
  projection: string;
  trend: 'up' | 'down' | 'neutral';
  /** Raw numeric value for storage/comparison */
  value?: number;
  /** Confidence score 0-100 for this specific projection */
  confidence?: number;
}

export interface SimplifiedForecastBlock {
  sevenDay: ForecastProjection;
  thirtyDay: ForecastProjection;
  explanation: string;
  /** Overall confidence score 0-100 (average of projections) */
  confidence?: number;
  /** Whether we have enough data to make reliable forecasts (7+ days) */
  isReady: boolean;
  /** Message explaining data readiness status */
  readinessMessage?: string;
  /** Number of data points available */
  dataPointsAvailable?: number;
  /** Minimum data points required for reliable forecasting */
  minDataPointsRequired?: number;
}

export interface SimplifiedRecommendation {
  id: number;
  title: string;
  estimatedImpact: string;
  reason: string;
  /** Priority order (1 = highest priority) */
  priority?: number;
  /** Category for grouping (budget, targeting, creative, etc.) */
  category?: 'budget' | 'targeting' | 'creative' | 'bidding' | 'timing' | 'general';
  /** Industry relevance tags */
  industries?: string[];
  /** Explainability: detailed reasoning for this recommendation */
  explainability?: {
    /** The data signal that triggered this recommendation */
    dataSignal: string;
    /** How we calculated or derived this insight */
    methodology: string;
    /** Confidence level in this recommendation (0-100) */
    confidence: number;
    /** Related metrics that support this recommendation */
    supportingMetrics?: Array<{ name: string; value: string; trend: 'up' | 'down' | 'stable' }>;
    /** Link to learn more (optional) */
    learnMoreUrl?: string;
  };
  /** Action button configuration */
  action?: {
    label: string;
    type: 'link' | 'button';
    url?: string;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // V2 Fields (Phase 3: Enhanced Ranking & Locking)
  // ─────────────────────────────────────────────────────────────────────────

  /** Impact score 1-5 (5 = highest potential impact) */
  impactScore?: 1 | 2 | 3 | 4 | 5;
  /** Confidence score 1-5 (5 = highest confidence in recommendation) */
  confidenceScore?: 1 | 2 | 3 | 4 | 5;
  /** Urgency level for time-sensitive recommendations */
  urgency?: 'low' | 'medium' | 'high';
  /** Risk level of implementing this recommendation */
  riskLevel?: 'low' | 'medium' | 'high';
  /** Whether this recommendation's details are locked (free tier) */
  locked?: boolean;
  /** Evidence points supporting this recommendation */
  evidence?: string[];
  /** Expected outcome with quantified impact range */
  expectedOutcome?: {
    /** Which metric will be affected */
    metric: 'CPA' | 'ROAS' | 'Spend' | 'Conversions' | 'CTR';
    /** Direction of expected change */
    direction: 'improve' | 'reduce_waste' | 'increase' | 'decrease';
    /** Expected percentage change range [min, max] */
    rangePct: [number, number];
  };
  /** Computed rank score for sorting (impactScore * confidenceScore) */
  rankScore?: number;
  /** Target platform for this recommendation (e.g., 'google_ads', 'meta_ads') */
  platform?: string;
}

/** External context signal for display as chips */
export interface ContextSignal {
  type: 'seasonality' | 'economic' | 'trend' | 'event';
  label: string;
  impact: 'positive' | 'negative' | 'neutral';
  details?: string;
}

/** Weekly tip for the Essentials dashboard */
export interface WeeklyTip {
  id: string | number;
  text: string;
  category?: 'budget' | 'creative' | 'targeting' | 'timing' | 'bidding' | 'general';
  /** Optional action URL */
  actionUrl?: string;
  /** Why this tip is suggested */
  reason?: string;
}

export interface SimplifiedDashboardData {
  performanceSummary: SimplifiedPerformanceSummary;
  forecastBlock: SimplifiedForecastBlock;
  recommendations: SimplifiedRecommendation[];
  /** External context signals for context chips display */
  contextSignals?: ContextSignal[];
  /** Weekly tips for quick wins (2-3 suggestions) */
  weeklyTips?: WeeklyTip[];
  /** Top priority recommendation to show prominently as "turbo" card */
  turboRecommendation?: SimplifiedRecommendation;
}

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
}

export interface SimplifiedDashboardData {
  performanceSummary: SimplifiedPerformanceSummary;
  forecastBlock: SimplifiedForecastBlock;
  recommendations: SimplifiedRecommendation[];
}

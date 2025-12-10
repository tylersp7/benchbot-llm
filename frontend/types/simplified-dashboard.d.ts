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

export interface SimplifiedForecastBlock {
  sevenDay: {
    metric: string;
    projection: string;
    trend: 'up' | 'down' | 'neutral';
  };
  thirtyDay: {
    metric: string;
    projection: string;
    trend: 'up' | 'down' | 'neutral';
  };
  explanation: string;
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

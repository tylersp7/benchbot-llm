# benchbot_schema.py
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from datetime import datetime

class MetricDelta(BaseModel):
    label: str
    current: float
    previous: float
    pct_change: Optional[float] = None
    note: Optional[str] = None
    definition: Optional[str] = None  # Metric definition
    confidence: Optional[str] = None  # "high", "medium", "low"
    trend_direction: Optional[str] = None  # "up", "down", "flat"

class ChannelInsight(BaseModel):
    channel: str
    summary: str
    bullets: List[str] = Field(default_factory=list)

class Recommendation(BaseModel):
    horizon: str  # "immediate" | "short_term" | "mid_term"
    title: str
    actions: List[str] = Field(default_factory=list)
    success_metric: Optional[str] = None

class MonitoringPlan(BaseModel):
    daily: List[str] = Field(default_factory=list)
    alerts: List[str] = Field(default_factory=list)

class DataWarning(BaseModel):
    type: str  # "low_sample", "anomaly", "tracking_issue"
    severity: str  # "high", "medium", "low"
    message: str
    affected_metrics: List[str] = Field(default_factory=list)

class SpendChangeReason(BaseModel):
    reason: str
    likelihood: str  # "confirmed", "likely", "possible"
    details: Optional[str] = None

class TrendProjection(BaseModel):
    metric: str
    current_value: float
    projected_value: float
    projection_period: str  # "7d", "30d", "90d"
    confidence_interval: Dict[str, float]  # {"lower": 45.2, "upper": 52.8}
    trend_strength: str  # "strong", "moderate", "weak"
    projection_method: str  # "linear_regression", "moving_average", "seasonal"
    business_impact: Optional[str] = None  # Human-readable impact statement

class IndustryBenchmark(BaseModel):
    metric: str
    industry_average: float
    client_value: float
    percentile: int  # Client's percentile vs industry (0-100)
    benchmark_source: str
    sample_size: Optional[int] = None
    performance_category: str  # "underperforming", "average", "above_average", "top_performer"

class ForecastInsight(BaseModel):
    category: str  # "growth_opportunity", "warning_signal", "competitive_positioning"
    title: str
    description: str
    projected_impact: Optional[str] = None
    timeline: str  # "immediate", "7d", "30d"
    confidence: str  # "high", "medium", "low"
    specific_actions: List[str] = Field(default_factory=list)

class PredictiveReport(BaseModel):
    trend_projections: List[TrendProjection]
    industry_benchmarks: List[IndustryBenchmark] 
    forecast_insights: List[ForecastInsight]
    danger_zone_alerts: List[str]
    growth_opportunities: List[str]
    competitive_positioning: Optional[str] = None  # Overall positioning summary
    generated_at: datetime

class ClientReportV1(BaseModel):
    version: str = "client_v1"
    client_name: str
    period_label: str  # e.g., "This Week vs Prior Week"
    period_dates: Optional[Dict[str, str]] = None  # {"current": "2025-01-20 to 2025-01-26", "previous": "..."}
    timezone: Optional[str] = "UTC"
    data_freshness: Optional[str] = None  # "Last updated: 2025-01-26 09:40 AM UTC"
    high_level: List[MetricDelta]
    interpretation: str
    spend_change_analysis: Optional[List[SpendChangeReason]] = None
    data_warnings: Optional[List[DataWarning]] = None
    channels: List[ChannelInsight]
    recommendations: List[Recommendation]
    monitoring: MonitoringPlan
    analyst_notes: Optional[str] = None  # For manual context
    forecasting: Optional[PredictiveReport] = None  # NEW: Forecasting and predictive analytics


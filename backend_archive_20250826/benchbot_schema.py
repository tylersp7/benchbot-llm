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


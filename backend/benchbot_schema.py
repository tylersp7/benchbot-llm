# benchbot_schema.py
from pydantic import BaseModel, Field
from typing import List, Optional

class MetricDelta(BaseModel):
    label: str
    current: float
    previous: float
    pct_change: Optional[float] = None
    note: Optional[str] = None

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

class ClientReportV1(BaseModel):
    version: str = "client_v1"
    client_name: str
    period_label: str  # e.g., "This Week vs Prior Week"
    high_level: List[MetricDelta]
    interpretation: str
    channels: List[ChannelInsight]
    recommendations: List[Recommendation]
    monitoring: MonitoringPlan


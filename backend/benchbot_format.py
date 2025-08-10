# benchbot_format.py
import math
from typing import Dict, List
from benchbot_schema import (
    ClientReportV1, MetricDelta, ChannelInsight, Recommendation, MonitoringPlan
)

def pct(cur: float, prev: float):
    try:
        if prev == 0:
            return None
        return (cur - prev) / prev * 100.0
    except Exception:
        return None

def build_high_level(this_kpis: Dict[str, float], prev_kpis: Dict[str, float]) -> List[MetricDelta]:
    ordered = ["Spend","Impressions","Clicks","Leads","Conversions","CPL","CVR","CPA","CTR"]
    out = []
    for label in ordered:
        cur = float(this_kpis.get(label, 0) or 0)
        prv = float(prev_kpis.get(label, 0) or 0)
        out.append(MetricDelta(label=label, current=cur, previous=prv, pct_change=pct(cur, prv)))
    return out

def render_markdown(r: ClientReportV1) -> str:
    def f_delta(d): return (f"{d:+.1f}%" if d is not None else "n/a")
    lines = []
    lines.append(f"# BenchBot Report for **{r.client_name}**")
    lines.append(f"**Period:** {r.period_label}\n")
    lines.append("## 1. High-Level Summary")
    for m in r.high_level:
        lines.append(f"- **{m.label}:** {m.previous:,.0f} → {m.current:,.0f} ({f_delta(m.pct_change)})")
    lines.append(f"\n**Interpretation:** {r.interpretation}\n")
    lines.append("## 2. Channel Performance Summaries")
    for c in r.channels:
        lines.append(f"### {c.channel}")
        lines.append(c.summary)
        for b in c.bullets:
            lines.append(f"- {b}")
        lines.append("")
    lines.append("## 3. Consolidated Recommendations")
    label = {"immediate":"Immediate (0–48h)","short_term":"Short-Term (3–7d)","mid_term":"Mid-Term (7–14d)"}
    for rec in r.recommendations:
        lines.append(f"**{label.get(rec.horizon, rec.horizon)} — {rec.title}**")
        for a in rec.actions:
            lines.append(f"- {a}")
        if rec.success_metric:
            lines.append(f"_Success metric: {rec.success_metric}_")
        lines.append("")
    lines.append("## 4. Monitoring Plan")
    lines.append("**Daily:** " + ", ".join(r.monitoring.daily))
    lines.append("**Alerts:**")
    for a in r.monitoring.alerts:
        lines.append(f"- {a}")
    return "\n".join(lines)

def default_monitoring() -> MonitoringPlan:
    return MonitoringPlan(
        daily=["Spend","Impressions","Clicks","CTR","CVR","CPL","CPA"],
        alerts=[
            "CPL rises >20% vs baseline → pause scaling",
            "CVR drops >25% → audit targeting/landing"
        ]
    )

def to_report_from_ai_json(
    client_name: str,
    period_label: str,
    high_level: List[MetricDelta],
    ai_json: dict
) -> ClientReportV1:
    # AI returns interpretation, channels, recommendations; we supply high_level + monitoring
    channels = [ChannelInsight(**c) for c in ai_json.get("channels", [])]
    recs = [Recommendation(**r) for r in ai_json.get("recommendations", [])]
    interpretation = ai_json.get("interpretation", "")
    return ClientReportV1(
        client_name=client_name,
        period_label=period_label,
        high_level=high_level,
        interpretation=interpretation,
        channels=channels,
        recommendations=recs,
        monitoring=default_monitoring()
    )

def build_channel_rollup(weekly_df) -> List[str]:
    # unique channel names present in the current week slice
    chans = weekly_df["Channel"].dropna().unique().tolist() if "Channel" in weekly_df.columns else []
    return [str(c) for c in chans]


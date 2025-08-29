# benchbot_format.py
import math
from typing import Any, Dict, List, Optional
from benchbot_schema import (
    ClientReportV1, MetricDelta, ChannelInsight, Recommendation, MonitoringPlan
)

__all__ = [
    "render_markdown", "to_report_from_ai_json",
    "fmt_value", "fmt_delta"
]

# Optional map: label -> formatting rule
_CURRENCY_METRICS = {"Spend", "CPL", "CPA", "CPC", "CPM", "Cost", "Cost per Lead", "Cost per Acquisition", "Cost per Click", "Cost per Mille"}
_PERCENT_METRICS = {"CTR", "CVR", "Conversion Rate", "Click-Through Rate"}

# Metric definitions
METRIC_DEFINITIONS = {
    "Spend": "Total advertising spend",
    "Impressions": "Number of times ads were shown",
    "Clicks": "Number of clicks on ads",
    "Leads": "Number of leads generated",
    "Conversions": "Number of conversions/sales",
    "CTR": "Click-Through Rate (Clicks ÷ Impressions)",
    "CVR": "Conversion Rate (Conversions ÷ Clicks)",
    "CPL": "Cost Per Lead (Spend ÷ Leads)",
    "CPA": "Cost Per Acquisition (Spend ÷ Conversions)",
    "CPC": "Cost Per Click (Spend ÷ Clicks)",
    "CPM": "Cost Per Mille/Thousand Impressions (Spend ÷ Impressions × 1000)"
}

def pct(cur: float, prev: float):
    try:
        if prev == 0:
            return None
        return (cur - prev) / prev * 100.0
    except Exception:
        return None

def build_high_level(this_kpis: Dict[str, float], prev_kpis: Dict[str, float]) -> List[MetricDelta]:
    ordered = ["Spend","Impressions","Clicks","Leads","Conversions","CPL","CVR","CPA","CPC","CPM","CTR"]
    out = []
    for label in ordered:
        cur = float(this_kpis.get(label, 0) or 0)
        prv = float(prev_kpis.get(label, 0) or 0)
        pct_change = pct(cur, prv)
        
        # Determine confidence based on sample size (for conversion-based metrics)
        confidence = "high"
        if label in ["Conversions", "CVR", "CPA"]:
            if cur < 20:
                confidence = "low"
            elif cur < 50:
                confidence = "medium"
        
        # Determine trend direction
        trend_direction = "flat"
        if pct_change is not None:
            if pct_change > 5:
                trend_direction = "up"
            elif pct_change < -5:
                trend_direction = "down"
        
        out.append(MetricDelta(
            label=label, 
            current=cur, 
            previous=prv, 
            pct_change=pct_change,
            definition=METRIC_DEFINITIONS.get(label),
            confidence=confidence,
            trend_direction=trend_direction
        ))
    return out

def _fmt_num(x) -> str:
    """Format numbers nicely for tables; keep small decimals readable."""
    try:
        fx = float(x)
    except Exception:
        return str(x)
    # show 0–1 with 4 decimals (useful for rates), else 2 decimals
    if abs(fx) < 1:
        return f"{fx:.4f}"
    return f"{fx:,.2f}"

def _fmt_value(label: str, val: Any) -> str:
    """Format a numeric cell based on the metric's label."""
    try:
        x = float(val)
    except Exception:
        return str(val)

    # Currency-style
    if any(label.startswith(m) or label == m for m in _CURRENCY_METRICS):
        # show cents if < 1000, else commas
        return f"${x:,.2f}"

    # Percent-style (raw values expected as 0..1)
    if any(label.startswith(m) or label == m for m in _PERCENT_METRICS):
        return f"{x*100:.2f}%"

    # Generic number: show 4 decimals for small values, else 2 decimals with commas
    if abs(x) < 1:
        return f"{x:.4f}"
    return f"{x:,.2f}"

def _fmt_delta(pct_change: Any) -> str:
    if pct_change is None:
        return ""
    try:
        pc = float(pct_change)
    except Exception:
        return str(pct_change)
    sign = "+" if pc >= 0 else ""
    return f"{sign}{pc:.1f}%"
    
# Public aliases for reuse in other modules (PDF builder, etc.)
def fmt_value(label: str, val: Any) -> str:
    return _fmt_value(label, val)

def fmt_delta(pct_change: Any) -> str:
    return _fmt_delta(pct_change)

def render_markdown(report, include_charts: bool = True) -> str:
    """
    Render a ClientReportV1 into Markdown.
    - Skips the "Channel Performance" section if there are no channels.
    - Skips the "Performance Charts" section if include_charts is False.
    - Uses the MetricDelta fields (label/current/previous/pct_change/note).
    - Adds label-aware formatting for $ and % metrics.
    """
    lines: List[str] = []

    # Title
    lines.append(f"# BenchBot Report for {report.client_name}")
    lines.append("")
    lines.append(f"**Period:** {report.period_label}")
    
    # Add period dates and timezone if available
    if hasattr(report, 'period_dates') and report.period_dates:
        lines.append(f"**Current Period:** {report.period_dates.get('current', 'N/A')}")
        lines.append(f"**Previous Period:** {report.period_dates.get('previous', 'N/A')}")
    
    if hasattr(report, 'timezone') and report.timezone:
        lines.append(f"**Timezone:** {report.timezone}")
    
    if hasattr(report, 'data_freshness') and report.data_freshness:
        lines.append(f"*{report.data_freshness}*")
    
    lines.append("")

    # Data Warnings (if any)
    if hasattr(report, 'data_warnings') and report.data_warnings:
        lines.append("## ⚠️ Data Warnings")
        lines.append("")
        for warning in report.data_warnings:
            emoji = "🔴" if warning.severity == "high" else "🟡" if warning.severity == "medium" else "🟢"
            lines.append(f"{emoji} **{warning.message}**")
            if warning.affected_metrics:
                lines.append(f"   *Affects: {', '.join(warning.affected_metrics)}*")
        lines.append("")

    # KPI Summary (Current vs Prior)
    notes: List[str] = []
    if report.high_level:
        lines.append("## KPI Summary (Current vs Prior)")
        lines.append("")
        lines.append("| Metric | Definition | Current | Prior | Δ | Confidence |")
        lines.append("|--------|------------|---------|-------|---|------------|")
        for m in report.high_level:
            name = m.label
            definition = m.definition[:30] + "..." if m.definition and len(m.definition) > 30 else (m.definition or "")
            cur  = _fmt_value(name, m.current)
            prv  = _fmt_value(name, m.previous)
            delt = _fmt_delta(m.pct_change)
            
            # Add color and direction indicators
            if m.trend_direction == "up":
                # For cost metrics, up is bad (red), for volume metrics, up is good (green)
                if name in ["CPL", "CPA", "CPC", "CPM"]:
                    delt = f"↑ {delt}"  # Cost up is bad
                else:
                    delt = f"↑ {delt}"  # Volume up is good
            elif m.trend_direction == "down":
                if name in ["CPL", "CPA", "CPC", "CPM"]:
                    delt = f"↓ {delt}"  # Cost down is good
                else:
                    delt = f"↓ {delt}"  # Volume down is bad
                    
            confidence = m.confidence if hasattr(m, 'confidence') else "high"
            if confidence == "low":
                confidence = "⚠️ Low"
            elif confidence == "medium":
                confidence = "Medium"
            else:
                confidence = "High"
                
            lines.append(f"| {name} | {definition} | {cur} | {prv} | {delt} | {confidence} |")
            if m.note:
                notes.append(f"- **{name}**: {m.note}")
        lines.append("")
        if notes:
            lines.append("> **Notes:**")
            lines.extend(notes)
            lines.append("")

    # Why Spend Changed section
    if hasattr(report, 'spend_change_analysis') and report.spend_change_analysis:
        lines.append("## 💡 Why Spend Changed")
        lines.append("")
        for reason in report.spend_change_analysis:
            likelihood_emoji = "✅" if reason.likelihood == "confirmed" else "🔵" if reason.likelihood == "likely" else "⚪"
            lines.append(f"{likelihood_emoji} **{reason.reason}** ({reason.likelihood})")
            if reason.details:
                lines.append(f"   *{reason.details}*")
        lines.append("")
    
    # Executive Summary (parse and format subsections)
    if getattr(report, "interpretation", None):
        lines.append("## Executive Summary")
        lines.append("")
        
        # Parse the interpretation text for subsections
        interpretation_text = report.interpretation.strip()
        
        # Split on common patterns for subsections
        import re
        
        # Replace **Efficiency** and **Interpretation** with proper markdown headers
        interpretation_text = re.sub(r'\*\*Efficiency\*\*\s*', '\n### Efficiency\n\n', interpretation_text)
        interpretation_text = re.sub(r'\*\*Interpretation\*\*\s*', '\n### Interpretation\n\n', interpretation_text)
        
        # Also handle cases where they might not be bolded
        interpretation_text = re.sub(r'^Efficiency\s*(?=\w)', '\n### Efficiency\n\n', interpretation_text, flags=re.MULTILINE)
        interpretation_text = re.sub(r'^Interpretation\s*(?=\w)', '\n### Interpretation\n\n', interpretation_text, flags=re.MULTILINE)
        
        lines.append(interpretation_text.strip())
        lines.append("")

    # NEW: Forecasting & Predictive Analytics (if available)
    if hasattr(report, 'forecasting') and report.forecasting:
        forecasting = report.forecasting
        
        lines.append("## 🚀 Forecasting & Strategic Insights")
        lines.append("")
        
        # Market Position Summary
        if forecasting.competitive_positioning:
            lines.append("### 📊 Market Position")
            lines.append("")
            lines.append(forecasting.competitive_positioning)
            lines.append("")
        
        # 30-Day Projections (Key insights for frontend summary)
        thirty_day_projections = [p for p in forecasting.trend_projections if p.projection_period == "30d"]
        if thirty_day_projections:
            lines.append("### 📈 30-Day Projections")
            lines.append("")
            for proj in thirty_day_projections[:4]:  # Top 4 for summary
                change_pct = ((proj.projected_value - proj.current_value) / proj.current_value * 100) if proj.current_value != 0 else 0
                direction = "📈" if change_pct > 0 else "📉" if change_pct < 0 else "➡️"
                lines.append(f"**{proj.metric}**: {proj.current_value:.2f} → {proj.projected_value:.2f} {direction} ({change_pct:+.1f}%)")
                if proj.business_impact:
                    lines.append(f"*{proj.business_impact}*")
                lines.append("")
        
        # Industry Benchmarks (Top opportunities)
        underperforming = [b for b in forecasting.industry_benchmarks if b.percentile < 25]
        if underperforming:
            lines.append("### ⚡ Priority Improvements")
            lines.append("")
            for benchmark in underperforming[:3]:  # Top 3 priorities
                lines.append(f"**{benchmark.metric}**: {benchmark.percentile}th percentile (vs avg {benchmark.industry_average:.2f})")
            lines.append("")
        
        # Growth Opportunities (Key for frontend)
        if forecasting.growth_opportunities:
            lines.append("### 🎯 Growth Opportunities")
            lines.append("")
            for opportunity in forecasting.growth_opportunities[:3]:  # Top 3 for summary
                lines.append(f"• {opportunity}")
            lines.append("")
        
        # Warning Signals (Critical for immediate action)
        if forecasting.danger_zone_alerts:
            lines.append("### ⚠️ Warning Signals")
            lines.append("")
            for alert in forecasting.danger_zone_alerts:
                lines.append(f"🔴 {alert}")
            lines.append("")
    
    # Performance Charts placeholder (only if enabled)
    if include_charts:
        lines.append("## 📊 Performance Charts")
        lines.append("")
        lines.append("*Charts will be displayed here when viewing the HTML report.*")
        lines.append("")

    # Channel Performance (only if present)
    if getattr(report, "channels", None):
        if report.channels:  # non-empty
            lines.append("## Channel Performance")
            lines.append("")
            for ch in report.channels:
                lines.append(f"### {ch.channel}")
                if ch.summary:
                    lines.append(ch.summary.strip())
                if ch.bullets:
                    for b in ch.bullets:
                        lines.append(f"- {b}")
                lines.append("")

    # Recommendations
    if getattr(report, "recommendations", None):
        if report.recommendations:
            lines.append("## Recommendations")
            lines.append("")
            horizon_map = {
                "immediate": "Immediate (0–24h)",
                "short_term": "Short Term (1–7d)",
                "mid_term": "Mid Term (1–4w)",
            }
            for rec in report.recommendations:
                horizon = horizon_map.get(rec.horizon, rec.horizon)
                lines.append(f"### {horizon}: {rec.title}")
                for a in (rec.actions or []):
                    lines.append(f"- {a}")
                if rec.success_metric:
                    lines.append("")
                    lines.append(f"**Success Metric:** {rec.success_metric}")
                lines.append("")

    # Monitoring plan
    mp = getattr(report, "monitoring", None)
    if mp and (getattr(mp, "daily", None) or getattr(mp, "alerts", None)):
        lines.append("## Monitoring Plan")
        lines.append("")
        if mp.daily:
            lines.append("**Track daily:**")
            for m in mp.daily:
                lines.append(f"- {m}")
            lines.append("")
        if mp.alerts:
            lines.append("**Alert if:**")
            for a in mp.alerts:
                lines.append(f"- {a}")
            lines.append("")
    
    # Analyst Notes section
    if hasattr(report, 'analyst_notes') and report.analyst_notes:
        lines.append("## 📝 Analyst Notes")
        lines.append("")
        lines.append(report.analyst_notes)
        lines.append("")

    return "\n".join(lines).strip()

def default_monitoring() -> MonitoringPlan:
    return MonitoringPlan(
        daily=["Spend","Impressions","Clicks","CTR","CVR","CPL","CPA"],
        alerts=[
            "CPL rises >20% vs baseline → pause scaling",
            "CVR drops >25% → audit targeting/landing"
        ]
    )




def _as_list(x) -> List[str]:
    if x is None:
        return []
    if isinstance(x, list):
        return [str(i).strip() for i in x if str(i).strip()]
    s = str(x).strip()
    if not s:
        return []
    # try to split on newlines/bullets if user gave a blob
    if "\n" in s:
        return [i.strip("-• ").strip() for i in s.split("\n") if i.strip("-• ").strip()]
    return [s]

def _clip(s: Optional[str], n: int = 2000) -> str:
    if not s:
        return ""
    s = str(s)
    return s[:n]

def _mk_interpretation_from_exec(exec_obj: Dict[str, Any]) -> str:
    """
    Build a single non-overlapping interpretation markdown from the new schema:
      executive_summary = { what_happened, efficiency, interpretation }
    """
    what = _as_list(exec_obj.get("what_happened"))
    eff = _clip(exec_obj.get("efficiency"), 1200)
    interp = _clip(exec_obj.get("interpretation"), 1200)

    lines = []
    if what:
        lines.append("**What happened**")
        for w in what:
            lines.append(f"- {w}")
        lines.append("")  # blank line

    if eff:
        lines.append("**Efficiency**")
        lines.append(eff)
        lines.append("")

    if interp:
        lines.append("**Interpretation**")
        lines.append(interp)

    return "\n".join(lines).strip()

def _normalize_recommendations(recs_in: Any) -> List[Recommendation]:
    out: List[Recommendation] = []
    if not isinstance(recs_in, list):
        return out
    for r in recs_in:
        if not isinstance(r, dict):
            continue
        horizon = str(r.get("horizon", "")).strip().lower() or "short_term"
        if horizon not in {"immediate", "short_term", "mid_term"}:
            horizon = "short_term"
        title = _clip(r.get("title"), 200) or "Recommendation"
        actions = _as_list(r.get("actions"))[:6]
        success_metric = _clip(r.get("success_metric"), 300)
        out.append(Recommendation(
            horizon=horizon,
            title=title,
            actions=actions,
            success_metric=success_metric
        ))
    return out

def _normalize_channels(ch_in: Any) -> List[ChannelInsight]:
    out: List[ChannelInsight] = []
    if not isinstance(ch_in, list):
        return out
    for c in ch_in:
        if not isinstance(c, dict):
            continue
        name = _clip(c.get("channel"), 80) or "Channel"
        summary = _clip(c.get("summary"), 1200)
        bullets = _as_list(c.get("bullets"))[:6]
        out.append(ChannelInsight(channel=name, summary=summary, bullets=bullets))
    return out

def to_report_from_ai_json(
    client_name: str,
    period_label: str,
    high_level: List[MetricDelta],
    ai_json: Dict[str, Any],
) -> ClientReportV1:
    """
    Accepts either:
      NEW schema:
        {
          "executive_summary": { "what_happened", "efficiency", "interpretation" },
          "recommendations": [ {horizon,title,actions,success_metric}, ... ],
          "monitoring_plan": { "metrics": [...], "alerts": [...] }
        }
      OLD schema:
        {
          "interpretation": "...",
          "channels": [ {channel, summary, bullets} ],
          "recommendations": [ {horizon,title,actions,success_metric} ],
          "monitoring": { "daily": [...], "alerts": [...] }
        }
    Returns a ClientReportV1 with a single clean interpretation and no overlap.
    """
    ai_json = ai_json or {}

    # --- NEW schema path ---
    if isinstance(ai_json.get("executive_summary"), dict):
        exec_obj = ai_json.get("executive_summary") or {}
        interpretation = _mk_interpretation_from_exec(exec_obj)

        # No channels in the new schema by design (avoid overlap)
        channels: List[ChannelInsight] = []

        # Recs
        recommendations = _normalize_recommendations(ai_json.get("recommendations"))

        # Monitoring plan
        mp = ai_json.get("monitoring_plan") or {}
        daily_metrics = _as_list(mp.get("metrics"))
        alerts = _as_list(mp.get("alerts"))
        monitoring = MonitoringPlan(daily=daily_metrics, alerts=alerts)

        return ClientReportV1(
            version="client_v1",
            client_name=client_name,
            period_label=period_label,
            high_level=high_level,
            interpretation=interpretation,
            channels=channels,
            recommendations=recommendations,
            monitoring=monitoring,
        )

    # --- OLD schema fallback (backward compatible) ---
    interpretation = _clip(ai_json.get("interpretation"), 3000)
    channels = _normalize_channels(ai_json.get("channels"))
    recommendations = _normalize_recommendations(ai_json.get("recommendations"))

    mon = ai_json.get("monitoring") or {}
    daily = _as_list(mon.get("daily"))
    alerts = _as_list(mon.get("alerts"))
    monitoring = MonitoringPlan(daily=daily, alerts=alerts)

    return ClientReportV1(
        version="client_v1",
        client_name=client_name,
        period_label=period_label,
        high_level=high_level,
        interpretation=interpretation or "",
        channels=channels,
        recommendations=recommendations,
        monitoring=monitoring,
    )


def build_channel_rollup(weekly_df) -> List[str]:
    # unique channel names present in the current week slice
    chans = weekly_df["Channel"].dropna().unique().tolist() if "Channel" in weekly_df.columns else []
    return [str(c) for c in chans]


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
_CURRENCY_METRICS = {"Spend", "CPL", "CPA", "Cost", "Cost per Lead", "Cost per Acquisition"}
_PERCENT_METRICS = {"CTR", "CVR", "Conversion Rate", "Click-Through Rate"}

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
    lines.append("")

    # KPI Summary (Current vs Prior)
    notes: List[str] = []
    if report.high_level:
        lines.append("## KPI Summary (Current vs Prior)")
        lines.append("")
        lines.append("| Metric | Current | Prior | Δ |")
        lines.append("|--------|---------|-------|---|")
        for m in report.high_level:
            name = m.label
            cur  = _fmt_value(name, m.current)
            prv  = _fmt_value(name, m.previous)
            delt = _fmt_delta(m.pct_change)
            lines.append(f"| {name} | {cur} | {prv} | {delt} |")
            if m.note:
                notes.append(f"- **{name}**: {m.note}")
        lines.append("")
        if notes:
            lines.append("> **Notes:**")
            lines.extend(notes)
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


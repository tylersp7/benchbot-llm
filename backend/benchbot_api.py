# benchbot_api.py
import os
import io
import json
import base64
from typing import Dict, List

import pandas as pd
from fastapi import FastAPI, UploadFile, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response

from openai import OpenAI

from benchbot_schema import ClientReportV1
from benchbot_format import (
    build_high_level,
    to_report_from_ai_json,
    render_markdown,
)

# ---------- PDF builder ----------
from fpdf import FPDF

def _clean_text(txt: str) -> str:
    reps = {
        "→": "->",
        "–": "-",
        "—": "-",
        "’": "'",
        "“": '"',
        "”": '"',
        "•": "-",
        "×": "x",
        " ": " ",
    }
    for a, b in reps.items():
        txt = txt.replace(a, b)
    return txt

class _PDF(FPDF):
    def header(self):
        self.set_font("Helvetica", "B", 16)
        self.cell(0, 10, "BenchBot Client Report", ln=True, align="C")
        self.ln(4)

    def section(self, title: str):
        self.set_font("Helvetica", "B", 13)
        self.set_fill_color(230, 230, 230)
        self.cell(0, 8, _clean_text(title), ln=True, fill=True)
        self.ln(2)

    def body(self, text: str):
        self.set_font("Helvetica", "", 11)
        self.multi_cell(0, 6, _clean_text(text))
        self.ln(1)

def build_pdf(report: ClientReportV1) -> bytes:
    pdf = _PDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Title
    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 10, _clean_text(f"BenchBot Report for {report.client_name}"), ln=True)
    pdf.ln(3)

    # 1. High-Level Summary
    pdf.section("1. High-Level Summary (All Channels)")
    hl_lines = []
    for m in report.high_level:
        prev_val = f"{m.previous:,.0f}" if abs(m.previous) >= 1 else f"{m.previous:.4f}"
        cur_val  = f"{m.current:,.0f}"  if abs(m.current)  >= 1 else f"{m.current:.4f}"
        if m.pct_change is None:
            hl_lines.append(f"- {m.label}: {prev_val} -> {cur_val}")
        else:
            sign = "+" if m.pct_change >= 0 else ""
            hl_lines.append(f"- {m.label}: {prev_val} -> {cur_val} ({sign}{m.pct_change:.1f}%)")
    pdf.body("\n".join(hl_lines))
    pdf.body(f"Interpretation: {report.interpretation}")

    # 2. Channel Performance Summaries
    pdf.section("2. Channel Performance Summaries")
    if not report.channels:
        pdf.body("No channel-specific data for this period.")
    else:
        for ch in report.channels:
            pdf.set_font("Helvetica", "B", 12)
            pdf.cell(0, 7, _clean_text(ch.channel), ln=True)
            pdf.set_font("Helvetica", "", 11)
            pdf.body(ch.summary)
            for b in ch.bullets or []:
                pdf.body(f"- {b}")

    # 3. Consolidated Recommendations
    pdf.section("3. Consolidated Recommendations")
    label = {
        "immediate": "Immediate (0-48h)",
        "short_term": "Short-Term (3-7d)",
        "mid_term": "Mid-Term (7-14d)",
    }
    if not report.recommendations:
        pdf.body("No recommendations provided.")
    else:
        for r in report.recommendations:
            pdf.set_font("Helvetica", "B", 11)
            pdf.cell(0, 6, _clean_text(f"{label.get(r.horizon, r.horizon)} — {r.title}"), ln=True)
            pdf.set_font("Helvetica", "", 11)
            for a in r.actions or []:
                pdf.body(f"- {a}")
            if r.success_metric:
                pdf.body(f"Success metric: {r.success_metric}")

    # 4. Monitoring Plan
    pdf.section("4. Monitoring Plan")
    if report.monitoring and report.monitoring.daily:
        pdf.body("Daily: " + ", ".join(report.monitoring.daily))
    if report.monitoring and report.monitoring.alerts:
        pdf.body("Alerts:")
        for a in report.monitoring.alerts:
            pdf.body(f"- {a}")

    return pdf.output(dest="S").encode("latin-1")
# ---------- END PDF builder ----------

BENCHBOT_DRY_RUN = os.getenv("BENCHBOT_DRY_RUN", "false").lower() == "true"

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten later to your Vercel domain(s)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok"}

def get_openai():
    key = os.getenv("OPENAI_API_KEY")
    if not key and not BENCHBOT_DRY_RUN:
        raise RuntimeError("OPENAI_API_KEY missing")
    return OpenAI(api_key=key) if key else None

def kpis_for(df_cur: pd.DataFrame, df_prev: pd.DataFrame) -> Dict[str, float]:
    # Expect columns: Date, Channel, Spend, Leads, Clicks, Impressions, Conversions
    s_cur, s_prev = df_cur.sum(numeric_only=True), df_prev.sum(numeric_only=True)
    def safe(a, b): return float(a) / float(b) if b and float(b) != 0 else 0.0
    k_cur = {
        "Spend": float(s_cur.get("Spend", 0.0)),
        "Impressions": float(s_cur.get("Impressions", 0.0)),
        "Clicks": float(s_cur.get("Clicks", 0.0)),
        "Leads": float(s_cur.get("Leads", 0.0)),
        "Conversions": float(s_cur.get("Conversions", 0.0)),
    }
    k_prev = {
        "Spend": float(s_prev.get("Spend", 0.0)),
        "Impressions": float(s_prev.get("Impressions", 0.0)),
        "Clicks": float(s_prev.get("Clicks", 0.0)),
        "Leads": float(s_prev.get("Leads", 0.0)),
        "Conversions": float(s_prev.get("Conversions", 0.0)),
    }
    # Derived
    def safe_ratio(num, den):
        return float(num) / float(den) if den and float(den) != 0 else 0.0
    k_cur["CTR"] = safe_ratio(k_cur["Clicks"], k_cur["Impressions"])
    k_prev["CTR"] = safe_ratio(k_prev["Clicks"], k_prev["Impressions"])
    k_cur["CVR"] = safe_ratio(k_cur["Conversions"], k_cur["Clicks"])
    k_prev["CVR"] = safe_ratio(k_prev["Conversions"], k_prev["Clicks"])
    k_cur["CPL"] = safe_ratio(k_cur["Spend"], k_cur["Leads"])
    k_prev["CPL"] = safe_ratio(k_prev["Spend"], k_prev["Leads"])
    k_cur["CPA"] = safe_ratio(k_cur["Spend"], k_cur["Conversions"])
    k_prev["CPA"] = safe_ratio(k_prev["Spend"], k_prev["Conversions"])
    return k_cur, k_prev

def rank_channels(cur: pd.DataFrame, top_channels: int | None, rank_by: str) -> List[str]:
    """
    Compute per-channel ranking by chosen metric.
    Supported rank_by: spend, conversions, leads, clicks, impressions, ctr, cvr, cpl, cpa
    """
    if "Channel" not in cur.columns or cur.empty:
        return []

    rb = (rank_by or "spend").strip().lower()
    allowed = {"spend","conversions","leads","clicks","impressions","ctr","cvr","cpl","cpa"}
    if rb not in allowed:
        rb = "spend"

    # Aggregate raw sums first
    g = cur.groupby("Channel", as_index=True).agg({
        "Spend": "sum",
        "Impressions": "sum",
        "Clicks": "sum",
        "Leads": "sum",
        "Conversions": "sum",
    }).fillna(0)

    # Derived metrics per channel
    def safe_ratio(a, b):
        return a / b if b and b != 0 else 0.0

    g["CTR"] = g.apply(lambda r: safe_ratio(r["Clicks"], r["Impressions"]), axis=1)
    g["CVR"] = g.apply(lambda r: safe_ratio(r["Conversions"], r["Clicks"]), axis=1)
    g["CPL"] = g.apply(lambda r: safe_ratio(r["Spend"], r["Leads"]), axis=1)
    g["CPA"] = g.apply(lambda r: safe_ratio(r["Spend"], r["Conversions"]), axis=1)

    # Choose column and sort direction
    col_map = {
        "spend": ("Spend", False),
        "conversions": ("Conversions", False),
        "leads": ("Leads", False),
        "clicks": ("Clicks", False),
        "impressions": ("Impressions", False),
        "ctr": ("CTR", False),
        "cvr": ("CVR", False),
        # For costs, lower is better; but for ranking we still want top entries;
        # we invert by sorting ascending to put lower CPL/CPA first.
        "cpl": ("CPL", True),
        "cpa": ("CPA", True),
    }
    col, ascending = col_map[rb]

    ranked = g.sort_values(by=col, ascending=ascending)
    if not ascending:
        ranked = ranked.sort_values(by=col, ascending=False)

    names = ranked.index.tolist()
    if top_channels is not None:
        names = names[: max(1, min(int(top_channels), len(names)))]
    return names

def ai_prompt_for(client: str, period_label: str, channels: list, k_cur: dict, k_prev: dict) -> str:
    """
    Structured Markdown prompt tuned for B2B marketers.
    Output is still JSON-only (the route enforces response_format={"type":"json_object"}).
    """
    channels_csv = ", ".join(channels) if channels else "None"

    return f"""
## **Role:**
You are a senior B2B marketing analyst specializing in paid media performance for demand generation (SaaS and services). Your audience is a performance marketing manager who reports to a CMO.

## **Objective:**
Analyze the provided KPIs (current vs prior period) and produce a precise, data-backed report that the team can act on this week. The deliverable must contain:
- a single executive interpretation,
- per-channel insights (no duplication of the executive interpretation),
- 3–6 prioritized recommendations with clear success metrics.

## **Context:**
Client: {client}
Period: {period_label}

All-channel KPIs (current vs prior):
- Spend: {k_cur['Spend']:.2f} vs {k_prev['Spend']:.2f}
- Impressions: {k_cur['Impressions']:.0f} vs {k_prev['Impressions']:.0f}
- Clicks: {k_cur['Clicks']:.0f} vs {k_prev['Clicks']:.0f}
- Leads: {k_cur['Leads']:.0f} vs {k_prev['Leads']:.0f}
- Conversions: {k_cur['Conversions']:.0f} vs {k_prev['Conversions']:.0f}
- CTR: {k_cur['CTR']:.4f} vs {k_prev['CTR']:.4f}
- CVR: {k_cur['CVR']:.4f} vs {k_prev['CVR']:.4f}
- CPL: {k_cur['CPL']:.2f} vs {k_prev['CPL']:.2f}
- CPA: {k_cur['CPA']:.2f} vs {k_prev['CPA']:.2f}

Channels this period: {channels_csv}

## **Instructions:**
### **Instruction 1: Executive interpretation (1 short paragraph)**
Explain the *why* behind performance changes using B2B concepts (lead quality, funnel stage mix, sales cycle length, remarketing depth). Be decisive and specific to the numbers above.

### **Instruction 2: Per-channel insights**
For each channel in the list, return exactly one object with:
- "channel": the channel name,
- "summary": 2–3 sentences focusing on what changed and why (unique to that channel),
- "bullets": 2–3 tactical actions tailored to that channel.
Do **not** repeat the executive interpretation verbatim.

### **Instruction 3: Prioritized recommendations**
Return 3–6 items. Each item must include:
- "horizon": one of "immediate", "short_term", or "mid_term",
- "title": a crisp action title,
- "actions": 2–4 concrete steps (with guardrails/thresholds when relevant),
- "success_metric": a measurable outcome (e.g., "restore impressions to ≥ 80% of prior week" or "CPL ≤ $X for 3 days").

## **Notes:**
- Output must be a single valid JSON object with keys:
  - "interpretation": string
  - "channels": array of objects {{ "channel", "summary", "bullets": [] }}
  - "recommendations": array of objects {{ "horizon", "title", "actions": [], "success_metric" }}
- No extra commentary outside JSON. No markdown in the JSON.
- Avoid generic advice; tie every statement to the KPIs and channels given.
- Keep total output under 1,200 words.
"""


@app.post("/api/generate-report")
async def generate_report(
    file: UploadFile,
    client_name: str = Form(...),
    user: str = Form(...),
    format: str = Query("json", pattern="^(json|markdown|pdf|bundle)$"),
    top_channels: int | None = Query(None, ge=1, le=20),
    rank_by: str = Query("spend")
):
    # Load CSV
    content = await file.read()
    df = pd.read_csv(io.BytesIO(content), parse_dates=["Date"], infer_datetime_format=True)
    if "Channel" not in df.columns:
        df["Channel"] = "All"

    # week numbers
    df["Week"] = df["Date"].dt.isocalendar().week.astype(int)
    w_now = int(df["Week"].max())
    w_prev = w_now - 1

    cur = df[df["Week"] == w_now]
    prev = df[df["Week"] == w_prev]
    # If prior week is empty, fallback to previous available
    if prev.empty:
        prev_weeks = sorted(df["Week"].unique())
        prev = df[df["Week"] == (prev_weeks[-2] if len(prev_weeks) >= 2 else w_now)]

    k_cur, k_prev = kpis_for(cur, prev)
    high_level = build_high_level(k_cur, k_prev)

    # Build ranked channel list based on requested metric
    channels = rank_channels(cur, top_channels, rank_by)

    # One OpenAI call (or zero if DRY_RUN)
    if BENCHBOT_DRY_RUN:
        ai_json = {
            "interpretation": "Lower spend reduced reach and volume; remaining traffic converted better. Scale the efficient combos carefully.",
            "channels": [
                {"channel": ch, "summary": f"{ch}: performance aligned with overall; scale winners with guardrails.",
                 "bullets": ["Increase budgets 20-30% on top performers", "Add lookalikes + retargeting"]}
                for ch in channels
            ],
            "recommendations": [
                {"horizon":"immediate","title":"Audit spend drop","actions":["Check paused campaigns","Verify tracking with a live test"],"success_metric":"Restore impressions within 48h"},
                {"horizon":"short_term","title":"Scale efficient ad sets","actions":["+20–30% budget every 48–72h","Stop if CPL worsens >15%"],"success_metric":"CPL stays within guardrail"},
                {"horizon":"mid_term","title":"Creative + LP tests","actions":["Test 2–3 new creatives","A/B test headline & form"],"success_metric":"CVR +10–20%"}
            ]
        }
    else:
        client = get_openai()
        prompt = ai_prompt_for(client_name, "This Week vs Prior Week", channels, k_cur, k_prev)
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            response_format={"type": "json_object"},
            messages=[
                {"role":"system","content":"You output only valid JSON."},
                {"role":"user","content": prompt}
            ],
            temperature=0.2,
        )
        ai_json = json.loads(resp.choices[0].message.content)

    # Assemble single canonical report
    report = to_report_from_ai_json(client_name, "This Week vs Prior Week", high_level, ai_json)

    # Derive all formats from the same report
    md = render_markdown(report)
    pdf_bytes = build_pdf(report)
    filename = f"benchbot-report-{client_name.replace(' ', '-').lower()}.pdf"

    if format == "json":
        return JSONResponse(report.model_dump())

    if format == "markdown":
        return PlainTextResponse(md, media_type="text/markdown")

    if format == "pdf":
        headers = {"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"}
        return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)

    # format == "bundle"
    return JSONResponse({
        "version": report.version,
        "report": report.model_dump(),
        "markdown": md,
        "pdf_b64": base64.b64encode(pdf_bytes).decode("ascii"),
        "filename": filename
    })


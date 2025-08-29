# benchbot_api.py
import os
import io
import re
import tempfile
import json
import base64
import logging
import threading
import time
import asyncio
from typing import Dict, List, Optional, Any
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeoutError
from datetime import datetime

# Configure logging first
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Import optimizations and services
try:
    from config import settings
    from constants import (
        REQUIRED_COLUMNS, METRIC_ORDER, CURRENCY_METRICS, PERCENTAGE_METRICS,
        MAX_FILE_SIZE, CHART_TIMEOUT_SECONDS, CHART_DPI_PDF, CHART_FIGSIZE_PDF
    )
    from services import CacheService, MetricsService, ValidationService, RateLimiter
    from optimizations import (
        kpis_for_optimized, process_dataframe_efficiently,
        rank_channels_optimized, validate_dataframe_structure
    )
    from api_response import APIResponse
    USE_OPTIMIZATIONS = True
    logger.info("Optimization modules loaded successfully")
except ImportError as e:
    logger.warning(f"Optimization modules not available: {e}. Using fallback.")
    USE_OPTIMIZATIONS = False
    # Fallback settings
    class Settings:
        chart_timeout = 5
        cache_enabled = True
        ai_generation_enabled = True
        log_level = "INFO"
    settings = Settings()
    MAX_FILE_SIZE = 50 * 1024 * 1024
    CHART_TIMEOUT_SECONDS = 5

# Update logging level if settings loaded
if USE_OPTIMIZATIONS and hasattr(settings, 'log_level'):
    log_level = getattr(logging, settings.log_level.upper(), logging.INFO)
    logging.getLogger().setLevel(log_level)

# Initialize services if available
if USE_OPTIMIZATIONS:
    cache_service = CacheService(ttl_seconds=300, max_entries=100)
    metrics_service = MetricsService()
    validation_service = ValidationService()
    rate_limiter = RateLimiter(max_calls=100, time_window=60)

import pandas as pd
import matplotlib
matplotlib.use("Agg")  # headless rendering - set BEFORE importing pyplot
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from fastapi import FastAPI, UploadFile, Form, Query, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from contextlib import asynccontextmanager

from openai import OpenAI

from benchbot_schema import ClientReportV1, PredictiveReport, TrendProjection, IndustryBenchmark, ForecastInsight
from benchbot_format import (
    build_high_level, to_report_from_ai_json, render_markdown, build_channel_rollup,
    fmt_value, fmt_delta,
)
from benchbot_forecasting import ForecastingService
from benchbot_benchmarks import BenchmarkService
from benchbot_exceptions import (
    benchbot_exception_handler, CSVValidationError, DataProcessingError, 
    AIGenerationError, PDFGenerationError, validate_csv_structure
)
from benchbot_cache import cached, cache, hash_file_content, hash_prompt, periodic_cleanup
from benchbot_validator import validate_and_enrich_data, get_data_summary

# ---------- PDF builder (fpdf2 + Unicode font) ----------
from fpdf import FPDF

# Path to Unicode TTF font (ensure this file exists in your repo)
FONT_PATH = Path(__file__).parent / "fonts" / "DejaVuSans.ttf"

def _clean_text(txt: str) -> str:
    # With fpdf2 + Unicode font we rarely need sanitization.
    # Keep minimal normalizations for odd whitespace.
    return txt.replace("\u202f", " ")  # narrow no-break space

class _PDF(FPDF):
    def header(self):
        self.set_font("DejaVu", "B", 16)
        self.cell(0, 10, "BenchBot Client Report", ln=True, align="C")
        self.ln(4)

    def section(self, title: str):
        self.set_font("DejaVu", "B", 13)
        self.set_fill_color(230, 230, 230)
        self.cell(0, 8, _clean_text(title), ln=True, fill=True)
        self.ln(2)

    def body(self, text: str):
        self.set_font("DejaVu", "", 11)
        self.multi_cell(0, 6, _clean_text(text))
        self.ln(1)

def init_fonts(pdf: FPDF):
    """Register DejaVu regular and bold fonts with Unicode support."""
    pdf.add_font("DejaVu", "", "fonts/DejaVuSans.ttf", uni=True)
    pdf.add_font("DejaVu", "B", "fonts/DejaVuSans-Bold.ttf", uni=True)

def _generate_charts_internal(df: pd.DataFrame) -> Dict[str, str]:
    """
    Internal chart generation function to be run in thread.
    
    Generates base64-encoded charts for spend trends and CTR performance.
    
    Args:
        df: DataFrame with marketing data containing Date, Spend, Clicks, Impressions
        
    Returns:
        Dict with base64-encoded chart images:
        - 'spend_chart': Weekly spend trend visualization
        - 'ctr_chart': Weekly CTR performance visualization
        
    Notes:
        - Uses headless matplotlib (Agg backend) for thread safety
        - Charts are optimized for PDF embedding and web display
        - Error handling ensures graceful degradation if chart generation fails
        - Fixed 2025-01-24: Removed unsupported 'optimize' parameter from savefig
    """
    charts = {}
    
    if df is None or df.empty:
        return charts
        
    try:
        wk = _weekly_rollup(df)
        
        # Turn off interactive mode for thread safety
        plt.ioff()
        plt.style.use('default')
        
        # Spend Chart
        fig1, ax1 = plt.subplots(figsize=(6, 3), dpi=80)  # Reduced size and DPI
        ax1.plot(wk.index, wk["Spend"], marker="o", color="tab:blue", linewidth=2, markersize=4)
        ax1.set_title("Spend by Week", fontsize=14, fontweight='bold')
        ax1.set_ylabel("Spend ($)")
        ax1.grid(True, linestyle="--", alpha=0.4)
        ax1.xaxis.set_major_formatter(mdates.DateFormatter('%b %d'))
        ax1.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO, interval=1))
        for label in ax1.get_xticklabels():
            label.set_rotation(0)
            
        # Save to base64 with memory management
        import io, base64
        buf1 = io.BytesIO()
        fig1.tight_layout()
        fig1.savefig(buf1, format='png', bbox_inches='tight', facecolor='white', 
                    edgecolor='none')
        buf1.seek(0)
        charts['spend_chart'] = base64.b64encode(buf1.read()).decode('utf-8')
        buf1.close()
        plt.close(fig1)
        
        # CTR Chart  
        fig2, ax2 = plt.subplots(figsize=(6, 3), dpi=80)  # Reduced size and DPI
        ax2.plot(wk.index, wk["CTR"] * 100.0, marker="o", color="tab:green", linewidth=2, markersize=4)
        ax2.set_title("CTR by Week", fontsize=14, fontweight='bold')
        ax2.set_ylabel("CTR (%)")
        ax2.grid(True, linestyle="--", alpha=0.4)
        ax2.xaxis.set_major_formatter(mdates.DateFormatter('%b %d'))
        ax2.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO, interval=1))
        for label in ax2.get_xticklabels():
            label.set_rotation(0)
            
        buf2 = io.BytesIO()
        fig2.tight_layout()
        fig2.savefig(buf2, format='png', bbox_inches='tight', facecolor='white',
                    edgecolor='none')
        buf2.seek(0)
        charts['ctr_chart'] = base64.b64encode(buf2.read()).decode('utf-8')
        buf2.close()
        plt.close(fig2)
        
        # Force garbage collection
        import gc
        gc.collect()
        
    except Exception as e:
        logger.error(f"Chart generation failed: {e}")
        # Ensure we clean up any open figures
        plt.close('all')
        
    return charts

def generate_charts_base64(df: pd.DataFrame, timeout: int = 10) -> Dict[str, str]:
    """
    Generate charts with timeout protection using thread pool.
    
    REASONING AND APPROACH:
    Charts can be computationally expensive and may hang in certain environments.
    This function wraps chart generation in a thread pool with timeout protection
    to ensure the API remains responsive even if matplotlib encounters issues.
    
    DESIGN DECISIONS:
    1. Thread pool instead of async: matplotlib is not thread-safe in async contexts
    2. 10-second default timeout: Balance between allowing complex charts and responsiveness
    3. Empty dict on failure: Allows report generation to continue without charts
    4. ThreadPoolExecutor with single worker: Prevents concurrent matplotlib conflicts
    
    Args:
        df: DataFrame with marketing data
        timeout: Maximum seconds to wait for chart generation
        
    Returns:
        Dictionary with base64-encoded chart images
    """
    try:
        logger.info(f"Starting chart generation with {timeout}s timeout")
        
        # Use ThreadPoolExecutor for proper timeout handling
        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(_generate_charts_internal, df)
            try:
                charts = future.result(timeout=timeout)
                logger.info(f"Chart generation completed: {list(charts.keys()) if charts else 'no charts'}")
                return charts
            except FutureTimeoutError:
                logger.warning(f"Chart generation timed out after {timeout} seconds")
                future.cancel()
                return {}
            except Exception as e:
                logger.error(f"Chart generation failed: {type(e).__name__}: {str(e)}")
                return {}
    except Exception as e:
        logger.error(f"Chart generation setup failed: {e}")
        return {}


def build_pdf(report: ClientReportV1, df: pd.DataFrame | None = None) -> bytes:
    """
    Generate professional PDF report with embedded charts.
    
    Creates a comprehensive PDF report including KPI summary, executive summary,
    channel performance, visualizations, recommendations, and monitoring plan.
    
    Args:
        report: Structured report data following ClientReportV1 schema
        df: Marketing data DataFrame for chart generation (optional)
            - If provided: Charts are embedded in the "Performance Charts" section
            - If None: Charts section shows "(Charts unavailable for this dataset.)"
    
    Returns:
        bytes: Complete PDF document ready for download/display
        
    Notes:
        - Uses DejaVu Unicode fonts for international character support
        - Charts are embedded as PNG images with proper scaling
        - Policy (2025-01-24): PDFs always include charts when df is provided,
          regardless of the enable_charts API parameter
        - Graceful error handling ensures PDF generation succeeds even if charts fail
        
    Technical Details:
        - Page format: A4 portrait with automatic page breaks
        - Sections: Dynamically numbered with consistent styling  
        - Tables: Responsive width allocation for KPI data
        - Charts: Weekly rollup data visualization (Spend trends, CTR performance)
    """
    pdf = _PDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    init_fonts(pdf)
    pdf.set_font("DejaVu", "", 11)
    pdf.add_page()
    

    # --- helpers for dynamic sections and footer metadata ---
    section_num = {"n": 0}
    def next_section(title: str):
        section_num["n"] += 1
        pdf.section(f"{section_num['n']}. {title}")

    # store some metadata for footer
    pdf.header_title = f"BenchBot Report — {report.client_name}"
    pdf.header_period = report.period_label

    # Title
    pdf.set_font("DejaVu", "B", 18)
    pdf.cell(0, 10, _clean_text(f"BenchBot Report for {report.client_name}"), ln=True)
    pdf.ln(3)

    # 1) KPI Summary (as a table; Prior → Current)
    next_section("KPI Summary (Current vs Prior)")
    # table header
    pdf.set_font("DejaVu", "B", 11)
    # compute simple widths across page (A4 portrait ~ 190 units usable)
    col_metric, col_prior, col_current, col_delta = 70, 45, 45, 30
    def row(c1, c2, c3, c4, bold=False):
        pdf.set_font("DejaVu", "B" if bold else "", 11)
        pdf.cell(col_metric, 7, _clean_text(c1), border=1)
        pdf.cell(col_prior, 7, _clean_text(c2), border=1, align="R")
        pdf.cell(col_current, 7, _clean_text(c3), border=1, align="R")
        pdf.cell(col_delta, 7, _clean_text(c4), border=1, align="R")
        pdf.ln(7)
    row("Metric", "Prior", "Current", "Δ", bold=True)
    pdf.set_font("DejaVu", "", 11)
    for m in report.high_level:
        name = m.label
        prior   = fmt_value(name, m.previous)
        current = fmt_value(name, m.current)
        delta   = fmt_delta(m.pct_change) if m.pct_change is not None else ""
        row(name, prior, current, delta)
    pdf.ln(2)

    # 2) Executive Summary
    if getattr(report, "interpretation", None):
        next_section("Executive Summary")
        summary_txt = strip_md_bold(report.interpretation or "")
        summary_txt = normalize_percent_terms(summary_txt)
        # Render with bold sub-headers if we detect the standard headings
        _render_exec_summary(pdf, summary_txt)

    # 3) Channel Performance (only if present)
    if getattr(report, "channels", None) and report.channels:
        next_section("Channel Performance")
        for ch in report.channels:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, _clean_text(ch.channel), ln=True)
            pdf.set_font("DejaVu", "", 11)
            if ch.summary:
                pdf.body(ch.summary)
            for b in (ch.bullets or []):
                pdf.body(f"- {b}")

    # 4) Visuals (charts) — optional if df provided
    if df is not None and not df.empty:
        try:
            next_section("📊 Performance Charts")
            wk = _weekly_rollup(df)
            # Spend Chart (month/day ticks; brand-friendly color)
            fig1, ax1 = plt.subplots(figsize=(6, 2.4), dpi=150)
            ax1.plot(wk.index, wk["Spend"], marker="o", color="tab:blue", linewidth=2)
            ax1.set_title("Spend by Week")
            ax1.set_ylabel("Spend")
            ax1.grid(True, linestyle="--", alpha=0.4)
            ax1.xaxis.set_major_formatter(mdates.DateFormatter('%b %d'))
            ax1.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO, interval=1))
            for label in ax1.get_xticklabels():
                label.set_rotation(0)            
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp1:
                fig1.tight_layout()
                fig1.savefig(tmp1.name)
                plt.close(fig1)
                pdf.image(tmp1.name, w=180)
            pdf.ln(2)
            # CTR Chart (percent on axis; month/day ticks; complementary color)
            fig2, ax2 = plt.subplots(figsize=(6, 2.4), dpi=150)
            ax2.plot(wk.index, wk["CTR"] * 100.0, marker="o", color="tab:green", linewidth=2)
            ax2.set_title("CTR by Week")
            ax2.set_ylabel("CTR (%)")
            ax2.grid(True, linestyle="--", alpha=0.4)
            ax2.xaxis.set_major_formatter(mdates.DateFormatter('%b %d'))
            ax2.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO, interval=1))
            for label in ax2.get_xticklabels():
                label.set_rotation(0)            
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp2:
                fig2.tight_layout()
                fig2.savefig(tmp2.name)
                plt.close(fig2)
                pdf.image(tmp2.name, w=180)
        except Exception as _e:
            # Keep PDF generation resilient; skip charts if anything goes wrong
            pdf.body("(Charts unavailable for this dataset.)")                

    # NEW: 4.5) Forecasting & Predictive Analytics (if available)
    if hasattr(report, 'forecasting') and report.forecasting:
        forecasting = report.forecasting
        
        # Forecasting Overview
        next_section("📈 Forecasting & Competitive Analysis")
        
        # Industry Benchmarks
        if forecasting.industry_benchmarks:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, "Industry Performance Comparison", ln=True)
            pdf.set_font("DejaVu", "", 11)
            
            for benchmark in forecasting.industry_benchmarks[:5]:  # Top 5 benchmarks
                performance_text = f"{benchmark.metric}: {benchmark.client_value:.2f} vs industry avg {benchmark.industry_average:.2f} ({benchmark.performance_category})"
                pdf.body(f"• {performance_text}")
            pdf.ln(2)
        
        # Competitive Positioning
        if forecasting.competitive_positioning:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, "Market Position", ln=True)
            pdf.set_font("DejaVu", "", 11)
            pdf.body(forecasting.competitive_positioning)
            pdf.ln(2)
            
        # Growth Opportunities
        if forecasting.growth_opportunities:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, "Growth Opportunities", ln=True)
            pdf.set_font("DejaVu", "", 11)
            for opportunity in forecasting.growth_opportunities[:4]:  # Top 4 opportunities
                pdf.body(f"• {opportunity}")
            pdf.ln(2)
            
        # Warning Signals
        if forecasting.danger_zone_alerts:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, "⚠️ Warning Signals", ln=True)
            pdf.set_font("DejaVu", "", 11)
            for alert in forecasting.danger_zone_alerts[:3]:  # Top 3 alerts
                pdf.body(f"• {alert}")
            pdf.ln(2)
            
        # Trend Projections Summary
        if forecasting.trend_projections:
            pdf.set_font("DejaVu", "B", 12)
            pdf.cell(0, 7, "30-Day Projections", ln=True)
            pdf.set_font("DejaVu", "", 11)
            
            for projection in forecasting.trend_projections:
                if projection.projection_period == "30d":  # Focus on 30-day projections
                    change_direction = "↗" if projection.projected_value > projection.current_value else "↘" if projection.projected_value < projection.current_value else "→"
                    projection_text = f"{change_direction} {projection.metric}: {projection.current_value:.2f} → {projection.projected_value:.2f} ({projection.trend_strength} confidence)"
                    if projection.business_impact:
                        projection_text += f" - {projection.business_impact}"
                    pdf.body(projection_text)
            pdf.ln(3)

    # 5) Recommendations (bold timeframe; extra spacing)
    next_section("Recommendations")
    label_map = {
        "immediate": "Immediate (0-48h)",
        "short_term": "Short-Term (3-7d)",
        "mid_term": "Mid-Term (7-14d)",
    }
    if not report.recommendations:
        pdf.body("No recommendations provided.")
    else:
        for r in report.recommendations:
            # timeframe on its own bold line
            pdf.set_font("DejaVu", "B", 11)
            pdf.cell(0, 6, _clean_text(label_map.get(r.horizon, r.horizon)), ln=True)
            # title and bullets in regular font
            pdf.set_font("DejaVu", "", 11)
            pdf.body(r.title)
            for a in (r.actions or []):
                pdf.body(f"- {a}")
            if r.success_metric:
                pdf.body(f"Success metric: {r.success_metric}")
            pdf.ln(2)  # extra breathing room between recs

    # 5) Monitoring Plan (number adapts dynamically)
    next_section("Monitoring Plan")
    mp = getattr(report, "monitoring", None)
    if mp and getattr(mp, "daily", None):
        pdf.body("Daily: " + ", ".join(mp.daily))
    if mp and getattr(mp, "alerts", None):
        if mp.alerts:
            pdf.body("Alerts (trigger if):")
            for a in mp.alerts:
                pdf.body(f"- {a}")
        else:
            # In case the model still forgot, keep PDF informative:
            pdf.body("Alerts: (none provided)")

    out = pdf.output(dest="S")
    return bytes(out)
# ---------- END PDF builder ----------

BENCHBOT_DRY_RUN = os.getenv("BENCHBOT_DRY_RUN", "false").lower() == "true"

# Async context manager for startup/shutdown events
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting BenchBot API...")
    if USE_OPTIMIZATIONS:
        logger.info("Optimizations enabled")
        # Start background tasks
        asyncio.create_task(periodic_metrics_report())
    yield
    # Shutdown
    logger.info("Shutting down BenchBot API...")
    if USE_OPTIMIZATIONS and 'cache_service' in globals():
        cache_stats = cache_service.get_stats()
        logger.info(f"Final cache stats: {cache_stats}")

app = FastAPI(
    title="BenchBot API",
    description="AI-powered marketing performance reporting system",
    version="1.0.0",
    lifespan=lifespan
)

# Monitoring middleware
@app.middleware("http")
async def monitor_requests(request: Request, call_next):
    """Track request metrics and performance."""
    start_time = time.time()
    
    # Track request
    if USE_OPTIMIZATIONS and 'metrics_service' in globals():
        metrics_service.increment("requests_total")
    
    try:
        response = await call_next(request)
        
        # Track success
        if USE_OPTIMIZATIONS and 'metrics_service' in globals():
            if response.status_code < 400:
                metrics_service.increment("requests_success")
            else:
                metrics_service.increment("requests_failed")
            
            # Track processing time
            duration = time.time() - start_time
            metrics_service.record_time("processing_time", duration)
        
        # Add performance headers
        response.headers["X-Process-Time"] = str(round(time.time() - start_time, 3))
        return response
        
    except Exception as e:
        if USE_OPTIMIZATIONS and 'metrics_service' in globals():
            metrics_service.increment("requests_failed")
        raise

# Background task for periodic metrics reporting
async def periodic_metrics_report():
    """Log metrics periodically."""
    while True:
        await asyncio.sleep(300)  # Every 5 minutes
        if USE_OPTIMIZATIONS and 'metrics_service' in globals():
            metrics = metrics_service.get_summary()
            logger.info(f"Metrics summary: {json.dumps(metrics, indent=2)}")

# CORS configuration - restrict in production
def get_cors_origins():
    """Get CORS origins from environment or use defaults."""
    env_origins = os.getenv("ALLOWED_ORIGINS")
    if env_origins:
        return [origin.strip() for origin in env_origins.split(",")]
    
    # Default origins for development
    default_origins = [
        "http://localhost:3000",    # Local development
        "http://127.0.0.1:3000",    # Alternative local
        "https://*.vercel.app",     # Vercel deployments
        "https://benchbot.app",     # Production domain
    ]
    return default_origins

# Debug mode check
DEBUG_MODE = os.getenv("DEBUG", "false").lower() == "true"

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if DEBUG_MODE else get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

MD_BOLD_RE = re.compile(r"\*\*(.*?)\*\*")

def strip_md_bold(text: str) -> str:
    """Remove **bold** markers from a block of text for PDF output."""
    if not isinstance(text, str):
        return text
    return MD_BOLD_RE.sub(r"\1", text)

def fix_double_percent(text: str) -> str:
    """Turn '7.92%%' into '7.92%'."""
    if not isinstance(text, str):
        return text
    return re.sub(r'(%)(%)+', r'\1', text)

def normalize_conversion_rate_phrase(text: str) -> str:
    """
    Convert phrases like 'conversion rate 0.0145' → 'conversion rate 1.45%'.
    Also handles 'Conversion Rate:' and 'CVR:' variants.
    """
    if not isinstance(text, str):
        return text
    def _fmt(m):
        val = float(m.group("val"))
        return f"{m.group('prefix')} {val*100:.2f}%"
    return re.sub(
        r'\b(?P<prefix>(?:conversion\s*rate|cvr)\s*:?\s*)(?P<val>0\.\d+)\b',
        _fmt, text, flags=re.IGNORECASE)

def normalize_percent_terms(text: str) -> str:
    """
    Best-effort fixer for CTR/CVR decimals in the narrative.
    Converts patterns like 'CTR of 0.0792' -> 'CTR of 7.92%'.
    Conservative: only triggers when preceded by CTR/CVR and value in (0,1).
    """
    if not isinstance(text, str):
        return text
    def _fix(m):
        metric = m.group("metric")
        val = float(m.group("val"))
        pct = val * 100.0
        return f"{metric} {pct:.2f}%"
    return re.sub(r"\b(?P<metric>CTR|CVR)\s*(?:of\s*)?(?P<val>0\.\d+)\b", _fix, text, flags=re.IGNORECASE)

def _epw(pdf) -> float:
    """Effective page width = total width minus left & right margins."""
    return float(pdf.w) - float(pdf.l_margin) - float(pdf.r_margin)

def _write_line(pdf, text: str, bold: bool = False, size: int = 11):
    """Write a single paragraph line, respecting the current font without resetting it."""
    from fpdf.errors import FPDFException
    # Choose font (fallback to Arial if DejaVu missing)
    try:
        pdf.set_font("DejaVu", "B" if bold else "", size)
    except FPDFException:
        pdf.set_font("Arial", "B" if bold else "", size)

    # Sanitize text to avoid unbreakable tokens
    t = _clean_text(text or "")
    # Replace various non-breaking spaces with regular spaces
    t = (t.replace("\u00A0", " ")   # NBSP
           .replace("\u202F", " ")  # narrow NBSP
           .replace("\u2007", " ")  # figure space
           .replace("\u2009", " ")) # thin space
    # Replace non-breaking hyphen with normal hyphen so wrapping can occur
    t = t.replace("\u2011", "-")

    # If we're already near/right of the printable width, go next line
    right_limit = float(pdf.w) - float(pdf.r_margin) - 2.0
    if float(pdf.get_x()) >= right_limit:
        pdf.ln(1)
    # Always start paragraphs at the left margin
    pdf.set_x(pdf.l_margin)
    # Use effective page width and a line height derived from font size
    line_h = max(5.5, pdf.font_size * 1.6)
    pdf.multi_cell(_epw(pdf), line_h, t)

def _weekly_rollup(df: pd.DataFrame) -> pd.DataFrame:
    """Return last ~8 ISO weeks rollup for Spend and CTR."""
    tmp = df.copy()
    tmp["Date"] = pd.to_datetime(tmp["Date"], errors="coerce")
    tmp = tmp.dropna(subset=["Date"])
    wk = tmp.set_index("Date").resample("W-MON").agg({"Spend":"sum", "Clicks":"sum", "Impressions":"sum"})
    wk["CTR"] = (wk["Clicks"] / wk["Impressions"]).replace([pd.NA, pd.NaT], 0).fillna(0)
    return wk.tail(8)
    
def _render_exec_summary(pdf, text: str):
    """
    Render Executive Summary with bold sub-headers if we detect the common
    headings ('What happened', 'Efficiency', 'Interpretation').
    Falls back to plain paragraph if no headings found.
    """
    if not isinstance(text, str) or not text.strip():
        return
    # Sanitize content first
    text = fix_double_percent(text)
    text = normalize_percent_terms(text)
    text = normalize_conversion_rate_phrase(text)

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        return
    # Find indices of known headings (case-insensitive)
    hdrs = {"what happened": [], "efficiency": [], "interpretation": []}
    for i, ln in enumerate(lines):
        low = ln.lower().rstrip(":")
        if low in hdrs:
            hdrs[low].append(i)
    # If we detected at least one header, render blocks with bold headers
    if any(v for v in hdrs.values()):
        used = set(i for v in hdrs.values() for i in v)
        i = 0
        while i < len(lines):
            if i in used:
                # Bold heading, using helper that preserves font style
                _write_line(pdf, lines[i].rstrip(":"), bold=True, size=11)
                i += 1
                # Render following bullet/paragraph lines until next header
                while i < len(lines) and i not in used:
                    # Keep bullets and paragraphs in regular weight
                    _write_line(pdf, lines[i], bold=False, size=11)
                    i += 1
                pdf.ln(1)  # breathing room between sections
            else:
                # Non-matching content (leading paragraph before first header)
                _write_line(pdf, lines[i], bold=False, size=11)
                i += 1
    else:
        # No recognizable headers; render as a single block
        for ln in lines:
            _write_line(pdf, ln, bold=False, size=11)

@app.get("/health")
def health():
    """Enhanced health check with comprehensive system status."""
    from benchbot_monitoring import get_health_status, get_monitoring_summary
    from benchbot_diagnostics import get_diagnostic_summary
    
    cache_stats = cache.stats()
    
    # Check OpenAI connectivity (if not in dry run mode)
    openai_status = "ok"
    if not BENCHBOT_DRY_RUN:
        try:
            get_openai()
        except Exception:
            openai_status = "unavailable"
    
    # Get monitoring data
    try:
        overall_health = get_health_status()
        monitoring_summary = get_monitoring_summary()
        diagnostic_summary = get_diagnostic_summary()
    except Exception as e:
        logger.error("Failed to get monitoring data", custom_fields={"error": str(e)})
        overall_health = "unknown"
        monitoring_summary = {"error": str(e)}
        diagnostic_summary = {"error": str(e)}
    
    return {
        "status": "ok",
        "timestamp": pd.Timestamp.now().isoformat(),
        "cache": cache_stats,
        "openai_status": openai_status,
        "dry_run_mode": BENCHBOT_DRY_RUN,
        "overall_health": overall_health.value if hasattr(overall_health, 'value') else str(overall_health),
        "monitoring": monitoring_summary,
        "diagnostics": diagnostic_summary
    }

@app.get("/api/monitoring/status")
def monitoring_status():
    """Get detailed monitoring status."""
    from benchbot_monitoring import get_monitoring_summary, get_active_alerts
    
    try:
        monitoring_summary = get_monitoring_summary()
        active_alerts = get_active_alerts()
        
        return {
            "monitoring_summary": monitoring_summary,
            "active_alerts": [
                {
                    "id": alert.id,
                    "severity": alert.severity.value,
                    "title": alert.title,
                    "description": alert.description,
                    "timestamp": alert.timestamp.isoformat()
                } for alert in active_alerts
            ],
            "alert_count_by_severity": {
                "critical": len([a for a in active_alerts if a.severity.value == "critical"]),
                "high": len([a for a in active_alerts if a.severity.value == "high"]),
                "medium": len([a for a in active_alerts if a.severity.value == "medium"]),
                "low": len([a for a in active_alerts if a.severity.value == "low"])
            }
        }
    except Exception as e:
        logger.error("Failed to get monitoring status", custom_fields={"error": str(e)})
        return {"error": str(e), "timestamp": pd.Timestamp.now().isoformat()}

@app.get("/api/diagnostics/run")
async def run_diagnostics_endpoint():
    """Run comprehensive system diagnostics."""
    from benchbot_diagnostics import run_diagnostics
    
    try:
        logger.info("Running system diagnostics via API")
        diagnostics_result = await run_diagnostics()
        return diagnostics_result
    except Exception as e:
        logger.error("Diagnostics API call failed", custom_fields={"error": str(e)}, exc_info=True)
        return {
            "error": str(e),
            "timestamp": pd.Timestamp.now().isoformat(),
            "status": "error"
        }

@app.post("/api/monitoring/start")
def start_monitoring_endpoint(interval_seconds: int = Query(60)):
    """Start system monitoring."""
    from benchbot_monitoring import start_monitoring
    
    try:
        start_monitoring(interval_seconds)
        logger.info("Monitoring started via API", custom_fields={"interval_seconds": interval_seconds})
        return {
            "status": "monitoring_started",
            "interval_seconds": interval_seconds,
            "timestamp": pd.Timestamp.now().isoformat()
        }
    except Exception as e:
        logger.error("Failed to start monitoring", custom_fields={"error": str(e)})
        return {"error": str(e), "timestamp": pd.Timestamp.now().isoformat()}

@app.post("/api/monitoring/stop")
def stop_monitoring_endpoint():
    """Stop system monitoring."""
    from benchbot_monitoring import stop_monitoring
    
    try:
        stop_monitoring()
        logger.info("Monitoring stopped via API")
        return {
            "status": "monitoring_stopped",
            "timestamp": pd.Timestamp.now().isoformat()
        }
    except Exception as e:
        logger.error("Failed to stop monitoring", custom_fields={"error": str(e)})
        return {"error": str(e), "timestamp": pd.Timestamp.now().isoformat()}

@app.get("/api/cache/stats")
def cache_stats():
    """Get cache statistics."""
    return cache.stats()

@app.post("/api/cache/clear")
def clear_cache():
    """Clear cache (admin function)."""
    cache.clear()
    return {"status": "cache_cleared", "timestamp": pd.Timestamp.now().isoformat()}

@app.post("/api/generate-forecast")
async def generate_forecast(
    file: UploadFile,
    client_name: str = Form(...),
    industry: str = Form("general"),
    forecast_periods: List[str] = Query(["7d", "30d"]),
    projection_method: str = Query("linear_regression")
):
    """
    Generate standalone forecasting and predictive analytics report.
    
    This endpoint provides dedicated forecasting capabilities as outlined in the 
    BenchBot Forecasting Update, focusing on predictive insights and strategic recommendations.
    
    Args:
        file: CSV file with historical marketing data
        client_name: Name of the client for personalized insights
        industry: Industry category for benchmark comparisons
        forecast_periods: List of forecasting horizons (e.g., ["7d", "30d"])  
        projection_method: Forecasting algorithm to use
        
    Returns:
        JSON response with comprehensive forecasting analysis including:
        - Trend projections with confidence intervals
        - Industry benchmark comparisons
        - Growth opportunities and competitive positioning
        - Warning signals and danger zone alerts
    """
    try:
        # Read and validate CSV
        content = await file.read()
        df = pd.read_csv(io.BytesIO(content), parse_dates=["Date"])
        
        # Enhanced data validation
        df_clean, quality_report = validate_and_enrich_data(df)
        df = df_clean
        
        # Calculate current metrics for benchmarking
        w_now = int(df["Week"].max())
        w_prev = w_now - 1
        cur = df[df["Week"] == w_now]
        prev = df[df["Week"] == w_prev]
        
        if prev.empty:
            prev_weeks = sorted(df["Week"].unique())
            prev = df[df["Week"] == (prev_weeks[-2] if len(prev_weeks) >= 2 else w_now)]
        
        k_cur, k_prev = kpis_for(cur, prev)
        
        # Initialize forecasting services
        forecasting_service = ForecastingService()
        benchmark_service = BenchmarkService()
        
        # Generate comprehensive forecasting analysis
        trend_projections = forecasting_service.generate_trend_projections(df, forecast_periods)
        industry_benchmarks = benchmark_service.compare_to_industry(k_cur, industry)
        danger_zone_alerts = forecasting_service.detect_danger_zones(k_cur, trend_projections)
        growth_opportunities = forecasting_service.identify_growth_opportunities(trend_projections, industry_benchmarks)
        competitive_positioning = benchmark_service.get_competitive_positioning(industry_benchmarks)
        strategic_recommendations = benchmark_service.get_strategic_recommendations(industry_benchmarks, {})
        
        # Create forecast insights
        forecast_insights = []
        for projection in trend_projections:
            forecast_insights.append(ForecastInsight(
                category="trend_projection",
                title=f"{projection.metric} Forecast ({projection.projection_period})",
                description=projection.business_impact or f"Projected to reach {projection.projected_value:.2f}",
                timeline=projection.projection_period,
                confidence=projection.trend_strength,
                specific_actions=[f"Monitor {projection.metric} closely", "Adjust budget allocation accordingly"]
            ))
        
        # Add benchmark insights
        for benchmark in industry_benchmarks:
            if benchmark.percentile < 25:  # Underperforming metrics
                forecast_insights.append(ForecastInsight(
                    category="competitive_positioning",
                    title=f"{benchmark.metric} Below Industry Average",
                    description=f"Currently at {benchmark.percentile}th percentile - significant improvement opportunity",
                    timeline="immediate",
                    confidence="high",
                    specific_actions=[f"Focus on improving {benchmark.metric}", "Benchmark against top performers"]
                ))
        
        # Assemble final forecast report
        forecasting_report = PredictiveReport(
            trend_projections=trend_projections,
            industry_benchmarks=industry_benchmarks,
            forecast_insights=forecast_insights,
            danger_zone_alerts=danger_zone_alerts,
            growth_opportunities=growth_opportunities + strategic_recommendations,
            competitive_positioning=competitive_positioning,
            generated_at=datetime.now()
        )
        
        return JSONResponse({
            "client_name": client_name,
            "industry": industry,
            "forecast_periods": forecast_periods,
            "forecasting": forecasting_report.model_dump(),
            "summary": {
                "total_projections": len(trend_projections),
                "benchmarks_analyzed": len(industry_benchmarks), 
                "opportunities_identified": len(growth_opportunities),
                "warning_signals": len(danger_zone_alerts),
                "market_position": competitive_positioning
            },
            "metadata": {
                "data_quality": quality_report,
                "projection_method": projection_method,
                "generated_at": pd.Timestamp.now().isoformat()
            }
        })
        
    except Exception as e:
        logger.error(f"Forecasting endpoint error: {e}")
        raise DataProcessingError(f"Forecasting failed: {str(e)}", "forecasting")

def get_openai():
    key = os.getenv("OPENAI_API_KEY")
    if not key and not BENCHBOT_DRY_RUN:
        raise RuntimeError("OPENAI_API_KEY missing")
    return OpenAI(api_key=key) if key else None

def kpis_for(df_cur: pd.DataFrame, df_prev: pd.DataFrame) -> Dict[str, float]:
    """
    Calculate KPIs for current and previous periods.
    
    REASONING:
    This function is the core of our performance analysis. We calculate both raw metrics
    (Spend, Clicks, etc.) and derived metrics (CTR, CPL, etc.) to provide a complete
    picture of marketing performance.
    
    WHY THIS APPROACH:
    1. Separate current/previous: Enables period-over-period comparison
    2. Safe division handling: Marketing data often has zeros (no clicks, no conversions)
    3. Derived metrics calculation: Business users need efficiency metrics, not just volumes
    4. Float conversion: Ensures consistent numeric types for downstream processing
    
    BUSINESS LOGIC:
    - CTR (Click-Through Rate) = Clicks / Impressions (engagement measure)
    - CVR (Conversion Rate) = Conversions / Clicks (quality measure)  
    - CPL (Cost Per Lead) = Spend / Leads (efficiency measure)
    - CPA (Cost Per Acquisition) = Spend / Conversions (ROI measure)
    """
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
    # New metrics: CPC and CPM
    k_cur["CPC"] = safe_ratio(k_cur["Spend"], k_cur["Clicks"])
    k_prev["CPC"] = safe_ratio(k_prev["Spend"], k_prev["Clicks"])
    k_cur["CPM"] = safe_ratio(k_cur["Spend"], k_cur["Impressions"] / 1000.0) if k_cur["Impressions"] > 0 else 0.0
    k_prev["CPM"] = safe_ratio(k_prev["Spend"], k_prev["Impressions"] / 1000.0) if k_prev["Impressions"] > 0 else 0.0
    return k_cur, k_prev

def analyze_spend_change(k_cur: Dict[str, float], k_prev: Dict[str, float]) -> List:
    """
    Analyze reasons for spend changes.
    
    Returns list of SpendChangeReason objects with common causes.
    """
    from benchbot_schema import SpendChangeReason
    
    reasons = []
    spend_change = ((k_cur['Spend'] - k_prev['Spend']) / k_prev['Spend'] * 100) if k_prev['Spend'] > 0 else 0
    
    if abs(spend_change) < 5:
        return []  # No significant change
    
    # Check for common causes
    if spend_change < -30:
        reasons.append(SpendChangeReason(
            reason="Campaign paused or budget exhausted",
            likelihood="likely",
            details="Spend decreased by more than 30%"
        ))
        reasons.append(SpendChangeReason(
            reason="Billing issue or payment failure", 
            likelihood="possible",
            details="Check account billing status"
        ))
    elif spend_change < -10:
        reasons.append(SpendChangeReason(
            reason="Budget reduction or pacing adjustment",
            likelihood="likely",
            details=f"Spend decreased by {abs(spend_change):.1f}%"
        ))
    elif spend_change > 30:
        reasons.append(SpendChangeReason(
            reason="Scaling campaign or increased budgets",
            likelihood="likely", 
            details=f"Spend increased by {spend_change:.1f}%"
        ))
    
    # Check impression changes for additional context
    imp_change = ((k_cur['Impressions'] - k_prev['Impressions']) / k_prev['Impressions'] * 100) if k_prev['Impressions'] > 0 else 0
    
    if imp_change < -40 and spend_change < -20:
        reasons.append(SpendChangeReason(
            reason="Ad disapprovals or account restrictions",
            likelihood="possible",
            details="Both spend and impressions dropped significantly"
        ))
    
    if k_cur['Impressions'] > 0 and k_prev['Impressions'] > 0:
        cpm_change = ((k_cur.get('CPM', 0) - k_prev.get('CPM', 0)) / k_prev.get('CPM', 1) * 100) if k_prev.get('CPM', 0) > 0 else 0
        if abs(cpm_change) > 25:
            reasons.append(SpendChangeReason(
                reason="Audience competition or seasonality",
                likelihood="possible",
                details=f"CPM changed by {cpm_change:.1f}%"
            ))
    
    return reasons

def detect_anomalies(k_cur: Dict[str, float], k_prev: Dict[str, float]) -> List:
    """
    Detect data anomalies and generate warnings.
    
    Returns list of DataWarning objects.
    """
    from benchbot_schema import DataWarning
    
    warnings = []
    
    # Check for low sample size
    if k_cur.get('Conversions', 0) < 20:
        warnings.append(DataWarning(
            type="low_sample",
            severity="medium" if k_cur.get('Conversions', 0) >= 10 else "high",
            message=f"Only {int(k_cur.get('Conversions', 0))} conversions - results may be unreliable",
            affected_metrics=["CVR", "CPA"]
        ))
    
    # Check for CTR up but CVR down (quality issue)
    ctr_change = ((k_cur.get('CTR', 0) - k_prev.get('CTR', 0)) / k_prev.get('CTR', 1) * 100) if k_prev.get('CTR', 0) > 0 else 0
    cvr_change = ((k_cur.get('CVR', 0) - k_prev.get('CVR', 0)) / k_prev.get('CVR', 1) * 100) if k_prev.get('CVR', 0) > 0 else 0
    
    if ctr_change > 10 and cvr_change < -10:
        warnings.append(DataWarning(
            type="anomaly",
            severity="high",
            message="CTR increased but conversion rate dropped - check ad-to-landing page alignment",
            affected_metrics=["CTR", "CVR"]
        ))
    
    # Check for massive spend drops
    spend_change = ((k_cur.get('Spend', 0) - k_prev.get('Spend', 0)) / k_prev.get('Spend', 1) * 100) if k_prev.get('Spend', 0) > 0 else 0
    
    if spend_change < -40:
        warnings.append(DataWarning(
            type="anomaly",
            severity="high",
            message=f"Spend dropped {abs(spend_change):.0f}% - check for paused campaigns or billing issues",
            affected_metrics=["Spend"]
        ))
    
    # Check for potential tracking issues
    if k_cur.get('Clicks', 0) > 0 and k_cur.get('Conversions', 0) == 0:
        warnings.append(DataWarning(
            type="tracking_issue",
            severity="medium",
            message="No conversions recorded despite clicks - verify tracking pixel",
            affected_metrics=["Conversions", "CVR", "CPA"]
        ))
    
    return warnings

def rank_channels(cur: pd.DataFrame, top_channels: int | None, rank_by: str) -> List[str]:
    """
    Compute per-channel ranking by chosen metric.
    
    REASONING BEHIND CHANNEL RANKING:
    Marketing teams need to quickly identify their best and worst performing channels.
    This function provides flexible ranking to support different business priorities.
    
    DESIGN DECISIONS:
    1. Multiple ranking metrics: Different campaigns optimize for different goals
    2. Inverted sorting for costs: Lower CPL/CPA is better, so we rank ascending
    3. Aggregation before ranking: Ensures channel-level insights, not daily fluctuations
    4. Safe division in derived metrics: Handles channels with no clicks/conversions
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

def ai_prompt_for_forecasting(client: str, period_label: str, channels: list, k_cur: Dict[str,float], k_prev: Dict[str,float], industry: str = "general", forecasting_data: Optional[Dict] = None) -> str:
    """
    Enhanced AI prompt for forecasting and predictive analytics.
    
    PROMPT ENGINEERING RATIONALE:
    Based on the BenchBot Forecasting Update, this transforms the prompt from 
    "what happened" to "what to do next" strategic advisory approach.
    
    KEY ENHANCEMENTS FROM PDF:
    1. FORECAST section with projected values and confidence ranges
    2. GROWTH OPPORTUNITIES based on industry benchmarks and patterns
    3. COMPETITIVE POSITIONING against industry standards  
    4. WARNING SIGNALS for proactive issue detection
    
    REASONING:
    - Predictive focus: Moves beyond historical analysis to future-oriented insights
    - Industry context: Provides competitive intelligence for strategic decisions
    - Actionable forecasts: Specific projections businesses can plan around
    - Strategic recommendations: Channel-specific tactics from best practices
    """
    # Calculate key changes for prompt
    def pct_change(cur, prev):
        return ((cur - prev) / prev * 100) if prev > 0 else 0
    
    spend_delta = pct_change(k_cur['Spend'], k_prev['Spend'])
    lead_delta = pct_change(k_cur['Leads'], k_prev['Leads'])
    cpl_delta = pct_change(k_cur['CPL'], k_prev['CPL'])
    ctr_delta = pct_change(k_cur['CTR'], k_prev['CTR'])
    cvr_delta = pct_change(k_cur['CVR'], k_prev['CVR'])
    
    # Industry benchmarks context (simplified for prompt)
    industry_context = {
        "b2b_saas": "Industry avg: CPL $45, CVR 3.5%, CTR 1.8%",
        "ecommerce": "Industry avg: CPL $35, CVR 2.5%, CTR 1.5%", 
        "real_estate": "Industry avg: CPL $85, CVR 2.0%, CTR 1.6%",
        "professional_services": "Industry avg: CPL $65, CVR 4.2%, CTR 2.2%",
        "general": "Industry avg: CPL $50, CVR 3.0%, CTR 1.7%"
    }.get(industry, "Industry avg: CPL $50, CVR 3.0%, CTR 1.7%")
    
    # Historical data context for trend analysis
    historical_context = ""
    if forecasting_data and forecasting_data.get('historical_metrics'):
        historical_context = f"\nHISTORICAL TRENDS (last 8 weeks):\n{forecasting_data.get('trend_summary', '')}"
    
    return f"""
You are analyzing {client} marketing data ({period_label}) as a virtual CMO focused on PREDICTIVE INSIGHTS and GROWTH STRATEGY.

CURRENT PERFORMANCE:
Spend: ${k_cur['Spend']:,.0f} ({spend_delta:+.1f}% vs ${k_prev['Spend']:,.0f})
Leads: {k_cur['Leads']:.0f} ({lead_delta:+.1f}% vs {k_prev['Leads']:.0f})  
CTR: {k_cur['CTR']*100:.2f}% ({ctr_delta:+.1f}% vs {k_prev['CTR']*100:.2f}%)
CVR: {k_cur['CVR']*100:.2f}% ({cvr_delta:+.1f}% vs {k_prev['CVR']*100:.2f}%)
CPL: ${k_cur['CPL']:.2f} ({cpl_delta:+.1f}% vs ${k_prev['CPL']:.2f})

INDUSTRY CONTEXT ({industry}):
{industry_context}{historical_context}

Return ONLY this JSON structure focused on FORWARD-LOOKING insights:
{{
  "executive_summary": {{
    "what_happened": ["2-3 key metric changes"],
    "efficiency": "1-2 sentences on efficiency vs industry standards",
    "interpretation": "1 paragraph on strategic implications and next steps"
  }},
  "forecast_30_days": {{
    "projected_leads": "Based on current trends, projected lead volume",
    "projected_cpl": "Expected CPL trajectory with confidence range", 
    "projected_spend": "Forecasted spend requirements to maintain performance",
    "key_assumptions": ["Current budget maintained", "No major market changes", "Seasonal adjustments if applicable"]
  }},
  "growth_opportunities": [
    "Top 3 untapped channels for this business type",
    "Audience segments showing highest engagement potential", 
    "Budget reallocation strategies for 20%+ improvement",
    "Specific tactics from high-performing competitors"
  ],
  "competitive_positioning": {{
    "performance_vs_industry": "How metrics compare to {industry} benchmarks",
    "key_advantages": "What you're doing better than competitors",
    "improvement_areas": "Specific gaps vs top performers",
    "market_opportunities": "Underutilized channels in your industry"
  }},
  "warning_signals": [
    "Metrics approaching danger zones with predicted timeline",
    "Early indicators of campaign fatigue or budget issues", 
    "Seasonal risks or market changes to monitor"
  ],
  "recommendations": [
    {{"horizon": "immediate", "title": "...", "actions": ["..."], "success_metric": "...", "expected_impact": "..."}},
    {{"horizon": "short_term", "title": "...", "actions": ["..."], "success_metric": "...", "expected_impact": "..."}},
    {{"horizon": "mid_term", "title": "...", "actions": ["..."], "success_metric": "...", "expected_impact": "..."}}
  ],
  "monitoring_plan": {{
    "daily_metrics": ["Key metrics to track daily for trend detection"],
    "alerts": ["Specific thresholds that trigger action"],
    "weekly_reviews": ["Strategic KPIs to assess weekly progress"]
  }}
}}

CRITICAL: Focus on WHAT TO DO NEXT, not just what happened. Include specific tactics like:
- "Test organic social (TikTok/Reels) for zero-CAC lead generation"
- "Implement retargeting campaigns - typically 50% lower CPL"  
- "Try YouTube Shorts ads - currently underpriced in most markets"
- "Shift 40% of budget to Tue-Thu for 15% CPL reduction based on engagement peaks"

Transform insights into actionable business strategy.
"""

def ai_prompt_for(client: str, period_label: str, channels: list, k_cur: Dict[str,float], k_prev: Dict[str,float]) -> str:
    """
    Legacy AI prompt function - maintained for backward compatibility.
    For new forecasting features, use ai_prompt_for_forecasting instead.
    """
    # Calculate key changes for prompt (more concise)
    def pct_change(cur, prev):
        return ((cur - prev) / prev * 100) if prev > 0 else 0
    
    spend_delta = pct_change(k_cur['Spend'], k_prev['Spend'])
    lead_delta = pct_change(k_cur['Leads'], k_prev['Leads'])
    cpl_delta = pct_change(k_cur['CPL'], k_prev['CPL'])
    
    return f"""
Analyze {client} marketing performance ({period_label}).

METRICS:
Spend: ${k_cur['Spend']:,.0f} ({spend_delta:+.1f}% vs ${k_prev['Spend']:,.0f})
Leads: {k_cur['Leads']:.0f} ({lead_delta:+.1f}% vs {k_prev['Leads']:.0f})
CTR: {k_cur['CTR']*100:.2f}% (vs {k_prev['CTR']*100:.2f}%)
CVR: {k_cur['CVR']*100:.2f}% (vs {k_prev['CVR']*100:.2f}%)
CPL: ${k_cur['CPL']:.2f} ({cpl_delta:+.1f}% vs ${k_prev['CPL']:.2f})

Return ONLY this JSON structure:
{{
  "executive_summary": {{
    "what_happened": ["2-3 key metric changes"],
    "efficiency": "1-2 sentences on efficiency metrics",
    "interpretation": "1 paragraph on performance tradeoffs"
  }},
  "recommendations": [
    {{"horizon": "immediate", "title": "...", "actions": ["..."], "success_metric": "..."}},
    {{"horizon": "short_term", "title": "...", "actions": ["..."], "success_metric": "..."}},
    {{"horizon": "mid_term", "title": "...", "actions": ["..."], "success_metric": "..."}}
  ],
  "monitoring_plan": {{
    "metrics": ["Spend", "CPL", "CTR", "CVR"],
    "alerts": ["CPL rises >20%", "CVR drops >25%"]
  }}
}}

Focus on actionable B2B insights. Be concise.
"""


@app.post("/api/generate-report")
async def generate_report(
    file: UploadFile,
    client_name: str = Form(...),
    user: str = Form(...),
    format: str = Query("json", pattern="^(json|markdown|pdf|bundle)$"),
    top_channels: int | None = Query(None, ge=1, le=20),
    rank_by: str = Query("spend"),
    enable_charts: bool = Query(False),  # Disabled by default for performance
    analyst_notes: str | None = Form(None),  # Optional analyst notes
    # NEW: Forecasting and predictive analytics parameters
    include_forecasting: bool = Query(False),  # Enable forecasting features
    industry: str = Query("general"),  # Industry context for benchmarks
    forecast_periods: List[str] = Query(["7d", "30d"]),  # Forecasting horizons
    projection_method: str = Query("linear_regression")  # Forecasting method
):
    """
    Generate AI-powered marketing performance report from CSV data.
    
    - **file**: CSV file with columns: Date, Channel, Spend, Impressions, Clicks, Leads, Conversions
    - **client_name**: Name of the client for the report
    - **user**: User identifier (for tracking/analytics)  
    - **format**: Output format (json, markdown, pdf, bundle)
    - **top_channels**: Limit number of channels to analyze (1-20)
    - **rank_by**: Metric to rank channels by (spend, conversions, leads, ctr, cvr, cpl, cpa)
    """
    
    # Periodic cache cleanup
    periodic_cleanup()
    
    try:
        # Read and hash file content for caching
        content = await file.read()
        content_hash = hash_file_content(content)
        
        # Create cache key for processed data
        processing_params = {
            "client_name": client_name,
            "format": format,
            "top_channels": top_channels,
            "rank_by": rank_by
        }
        
        # Try to get cached result
        cache_key = f"report:{content_hash}:{hash(str(processing_params))}"
        cached_result = cache.get(cache_key)
        if cached_result:
            logger.info(f"Serving cached report for {client_name}")
            return cached_result
            
        # Load and validate CSV
        try:
            df = pd.read_csv(io.BytesIO(content), parse_dates=["Date"])
        except Exception as e:
            raise CSVValidationError(f"Failed to parse CSV file: {str(e)}")
        
        # Enhanced data validation and cleaning
        try:
            df_clean, quality_report = validate_and_enrich_data(df)
            logger.info(f"Data quality score: {quality_report['data_quality_score']}%")
        except Exception as e:
            raise DataProcessingError(f"Data validation failed: {str(e)}", "validation")

        # Use cleaned data for analysis
        df = df_clean

        # Calculate KPIs with enhanced week logic
        try:
            w_now = int(df["Week"].max())
            w_prev = w_now - 1

            cur = df[df["Week"] == w_now]
            prev = df[df["Week"] == w_prev]
            
            # If prior week is empty, fallback to previous available
            if prev.empty:
                prev_weeks = sorted(df["Week"].unique())
                prev = df[df["Week"] == (prev_weeks[-2] if len(prev_weeks) >= 2 else w_now)]

            # Use optimized functions if available
            if USE_OPTIMIZATIONS:
                k_cur, k_prev = kpis_for_optimized(cur, prev)
                channels = rank_channels_optimized(cur, top_channels, rank_by)
            else:
                k_cur, k_prev = kpis_for(cur, prev)
                channels = rank_channels(cur, top_channels, rank_by)
            
            high_level = build_high_level(k_cur, k_prev)
        except Exception as e:
            raise DataProcessingError(f"KPI calculation failed: {str(e)}", "kpi_calculation")

        # NEW: Generate forecasting insights if enabled
        forecasting_report = None
        forecasting_data = {}
        
        if include_forecasting:
            try:
                logger.info(f"Generating forecasting insights for {client_name} in {industry} industry")
                
                # Initialize forecasting services
                forecasting_service = ForecastingService()
                benchmark_service = BenchmarkService()
                
                # Generate trend projections
                trend_projections = forecasting_service.generate_trend_projections(df, forecast_periods)
                
                # Compare to industry benchmarks
                industry_benchmarks = benchmark_service.compare_to_industry(k_cur, industry)
                
                # Detect danger zones and opportunities
                danger_zone_alerts = forecasting_service.detect_danger_zones(k_cur, trend_projections)
                growth_opportunities = forecasting_service.identify_growth_opportunities(trend_projections, industry_benchmarks)
                
                # Get competitive positioning summary
                competitive_positioning = benchmark_service.get_competitive_positioning(industry_benchmarks)
                
                # Create forecasting insights for AI prompt
                forecast_insights = []
                for projection in trend_projections:
                    forecast_insights.append(ForecastInsight(
                        category="trend_projection",
                        title=f"{projection.metric} Forecast",
                        description=projection.business_impact or f"Projected to reach {projection.projected_value:.2f} in {projection.projection_period}",
                        timeline=projection.projection_period,
                        confidence=projection.trend_strength
                    ))
                
                # Assemble predictive report
                forecasting_report = PredictiveReport(
                    trend_projections=trend_projections,
                    industry_benchmarks=industry_benchmarks,
                    forecast_insights=forecast_insights,
                    danger_zone_alerts=danger_zone_alerts,
                    growth_opportunities=growth_opportunities,
                    competitive_positioning=competitive_positioning,
                    generated_at=datetime.now()
                )
                
                # Prepare data for AI prompt
                forecasting_data = {
                    'historical_metrics': df[['Date', 'Spend', 'Leads', 'CPL', 'CTR', 'CVR']].tail(56).to_dict('records') if len(df) >= 56 else [],
                    'trend_summary': f"Trends: CPL {trend_projections[0].trend_strength if trend_projections else 'stable'}, Volume trending {'up' if k_cur['Leads'] > k_prev['Leads'] else 'down'}",
                    'industry_position': competitive_positioning
                }
                
                logger.info(f"Generated {len(trend_projections)} trend projections and {len(industry_benchmarks)} benchmarks")
                
            except Exception as e:
                logger.error(f"Forecasting generation failed: {e}")
                # Continue without forecasting if it fails
                include_forecasting = False

        # Generate AI insights (enhanced with forecasting if available)
        if include_forecasting and forecasting_report:
            prompt = ai_prompt_for_forecasting(client_name, "This Week vs Prior Week", channels, k_cur, k_prev, industry, forecasting_data)
        else:
            prompt = ai_prompt_for(client_name, "This Week vs Prior Week", channels, k_cur, k_prev)
        
        prompt_hash = hash_prompt(prompt)
        
        if BENCHBOT_DRY_RUN:
            ai_json = {
                "executive_summary": {
                    "what_happened": [
                        "Spend decreased by 15% while maintaining conversion efficiency",
                        "CTR improved by 12% indicating better targeting",
                        "Lead volume declined proportionally with spend reduction"
                    ],
                    "efficiency": "CPL remained stable at $47.50 while CPA improved by 8% to $125.30, showing maintained efficiency despite volume reduction.",
                    "interpretation": "The spend reduction strategy successfully preserved conversion quality. Focus on scaling the highest-performing segments to restore volume while maintaining efficiency gains."
                },
                "recommendations": [
                    {"horizon":"immediate","title":"Audit delivery and restore top performers","actions":["Check paused campaigns in Meta/Google","Verify tracking pixels","Restore budgets on 80%+ efficient ad sets"],"success_metric":"Restore 70% of lost impressions within 48h"},
                    {"horizon":"short_term","title":"Scale efficient segments gradually","actions":["Increase budgets 20-30% every 48h on top performers","Add lookalike audiences to winning campaigns","Expand geo targeting on high-CVR locations"],"success_metric":"Increase conversions 25% while keeping CPL within 15% of current"},
                    {"horizon":"mid_term","title":"Optimize creative and funnel performance","actions":["Test 3-5 new creative variants","A/B test landing page headlines and CTAs","Implement conversion tracking improvements"],"success_metric":"Lift CVR by 15-20% through testing"}
                ],
                "monitoring_plan": {
                    "metrics": ["Spend","Impressions","CTR","CPL","CPA","Conversion Rate"],
                    "alerts": [
                        "Alert if CPL increases ≥20% vs current baseline",
                        "Alert if CTR drops ≥25% week-over-week", 
                        "Alert if daily spend falls ≥30% below target",
                        "Alert if conversion rate drops ≥20% vs 7-day average"
                    ]
                }
            }
        else:
            # Check cache for AI response
            ai_cache_key = f"ai:{prompt_hash}"
            cached_ai = cache.get(ai_cache_key)
            
            if cached_ai:
                ai_json = cached_ai
                logger.info("Using cached AI response")
            else:
                try:
                    client = get_openai()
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
                    
                    # Cache AI response for 1 hour
                    cache.set(ai_cache_key, ai_json, ttl=3600)
                    
                except Exception as e:
                    raise AIGenerationError(f"OpenAI API failed: {str(e)}", resp.choices[0].message.content if 'resp' in locals() else None)

        # Assemble single canonical report
        try:
            # Calculate period dates from dataframe
            from datetime import datetime, timezone
            df['Date'] = pd.to_datetime(df['Date'])
            current_dates = cur['Date']
            prev_dates = prev['Date']
            
            period_dates = {
                "current": f"{current_dates.min().strftime('%Y-%m-%d')} to {current_dates.max().strftime('%Y-%m-%d')}",
                "previous": f"{prev_dates.min().strftime('%Y-%m-%d')} to {prev_dates.max().strftime('%Y-%m-%d')}"
            }
            
            # Add timezone and freshness
            tz = timezone.utc  # Default to UTC
            data_freshness = f"Last updated: {datetime.now(tz).strftime('%Y-%m-%d %I:%M %p %Z')}"
            
            # Analyze spend changes and detect anomalies
            spend_change_analysis = analyze_spend_change(k_cur, k_prev)
            data_warnings = detect_anomalies(k_cur, k_prev)
            
            report = to_report_from_ai_json(client_name, "This Week vs Prior Week", high_level, ai_json)
            
            # Add new fields to report
            report.period_dates = period_dates
            report.timezone = "UTC"
            report.data_freshness = data_freshness
            report.spend_change_analysis = spend_change_analysis
            report.data_warnings = data_warnings
            report.analyst_notes = analyst_notes  # Add analyst notes if provided
            
            # NEW: Add forecasting report if generated
            if forecasting_report:
                report.forecasting = forecasting_report
                logger.info("Forecasting data integrated into report")
            
            # Add quality report metadata
            report_dict = report.model_dump()
            report_dict["metadata"] = {
                "data_quality": quality_report,
                "data_summary": get_data_summary(df),
                "generated_at": pd.Timestamp.now().isoformat(),
                "cache_used": cached_result is not None
            }
            
        except Exception as e:
            raise DataProcessingError(f"Report assembly failed: {str(e)}", "report_assembly")

        # Generate outputs based on format
        try:
            # Only include charts section in markdown if charts are enabled
            md = render_markdown(report, include_charts=enable_charts)
            filename = f"benchbot-report-{client_name.replace(' ', '-').lower()}.pdf"

            if format == "json":
                result = JSONResponse(report_dict)
            elif format == "markdown":
                result = PlainTextResponse(md, media_type="text/markdown")
            elif format == "pdf":
                # Always include charts in PDF
                pdf_bytes = build_pdf(report, df=df)
                headers = {
                    "Content-Disposition": f'attachment; filename="{filename}"',
                    "Cache-Control": "no-store",
                }
                result = Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
            elif format == "bundle":
                # Always include charts in the PDF within the bundle
                pdf_bytes = build_pdf(report, df=df)
                pdf_b64 = base64.b64encode(pdf_bytes).decode('utf-8')
                
                # Only generate charts if explicitly enabled
                charts = {}
                if enable_charts:
                    try:
                        # Use shorter timeout for better performance
                        charts = generate_charts_base64(df, timeout=5)
                        logger.info(f"Generated {len(charts)} charts")
                    except Exception as e:
                        logger.warning(f"Chart generation failed: {e}")
                        charts = {}
                else:
                    logger.info("Chart generation skipped (disabled)")
                
                result = JSONResponse({
                    "report": report_dict,
                    "markdown": md,
                    "pdf_b64": pdf_b64,
                    "filename": filename,
                    "charts": charts
                })
            
            # Cache the result for 10 minutes
            cache.set(cache_key, result, ttl=600)
            
            return result
            
        except Exception as e:
            raise PDFGenerationError(f"Output generation failed: {str(e)}")
            
    except Exception as e:
        # Handle all BenchBot exceptions
        if isinstance(e, (CSVValidationError, DataProcessingError, AIGenerationError, PDFGenerationError)):
            return benchbot_exception_handler(e)
        else:
            # Unexpected error
            logger.error(f"Unexpected error in generate_report: {str(e)}")
            raise DataProcessingError(f"Unexpected error: {str(e)}", "unknown")


# optimizations.py - Performance optimizations for BenchBot
import pandas as pd
import numpy as np
from typing import Dict, List, Optional, Tuple
from functools import lru_cache
import logging

logger = logging.getLogger(__name__)

def kpis_for_optimized(df_cur: pd.DataFrame, df_prev: pd.DataFrame) -> Tuple[Dict[str, float], Dict[str, float]]:
    """
    Optimized KPI calculation using vectorized operations.
    
    Returns both current and previous KPIs in a single pass.
    """
    # Define numeric columns for vectorized operations
    numeric_cols = ["Spend", "Impressions", "Clicks", "Leads", "Conversions"]
    
    # Ensure columns exist and are numeric
    for col in numeric_cols:
        if col in df_cur.columns:
            df_cur[col] = pd.to_numeric(df_cur[col], errors='coerce').fillna(0)
        if col in df_prev.columns:
            df_prev[col] = pd.to_numeric(df_prev[col], errors='coerce').fillna(0)
    
    # Vectorized sum operations
    k_cur = df_cur[numeric_cols].sum(numeric_only=True).to_dict()
    k_prev = df_prev[numeric_cols].sum(numeric_only=True).to_dict() if not df_prev.empty else {col: 0.0 for col in numeric_cols}
    
    # Calculate derived metrics efficiently
    k_cur = calculate_derived_metrics_vectorized(k_cur)
    k_prev = calculate_derived_metrics_vectorized(k_prev)
    
    return k_cur, k_prev

def calculate_derived_metrics_vectorized(metrics: Dict[str, float]) -> Dict[str, float]:
    """Calculate derived metrics (CPL, CVR, CPA, CTR) using vectorized operations."""
    # Avoid division by zero with numpy operations
    metrics["CPL"] = metrics["Spend"] / max(metrics.get("Leads", 0), 1)
    metrics["CVR"] = metrics.get("Conversions", 0) / max(metrics.get("Clicks", 0), 1)
    metrics["CPA"] = metrics["Spend"] / max(metrics.get("Conversions", 0), 1)
    metrics["CTR"] = metrics.get("Clicks", 0) / max(metrics.get("Impressions", 0), 1)
    
    return metrics

def process_dataframe_efficiently(df: pd.DataFrame) -> pd.DataFrame:
    """
    Process DataFrame with optimized memory usage and performance.
    """
    # Optimize data types for memory efficiency
    float_cols = ["Spend", "CPL", "CPA", "CTR", "CVR"]
    int_cols = ["Impressions", "Clicks", "Leads", "Conversions"]
    
    for col in float_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce', downcast='float')
    
    for col in int_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce', downcast='integer')
    
    # Convert Date column to datetime if present
    if "Date" in df.columns:
        df["Date"] = pd.to_datetime(df["Date"], errors='coerce')
    
    # Remove duplicate rows
    df = df.drop_duplicates()
    
    # Sort by date for better cache locality
    if "Date" in df.columns:
        df = df.sort_values("Date")
    
    return df

def rank_channels_optimized(df: pd.DataFrame, top_n: int = 3) -> List[Dict[str, any]]:
    """
    Optimized channel ranking using vectorized operations.
    """
    if df.empty or "Channel" not in df.columns:
        return []
    
    # Group by channel and aggregate metrics in one pass
    agg_funcs = {
        "Spend": "sum",
        "Impressions": "sum",
        "Clicks": "sum",
        "Leads": "sum",
        "Conversions": "sum"
    }
    
    # Filter to only include columns that exist
    agg_funcs = {k: v for k, v in agg_funcs.items() if k in df.columns}
    
    if not agg_funcs:
        return []
    
    # Perform aggregation
    channel_metrics = df.groupby("Channel", as_index=False).agg(agg_funcs)
    
    # Calculate derived metrics vectorized
    if "Spend" in channel_metrics.columns and "Leads" in channel_metrics.columns:
        channel_metrics["CPL"] = channel_metrics["Spend"] / channel_metrics["Leads"].replace(0, np.nan)
    
    if "Conversions" in channel_metrics.columns and "Clicks" in channel_metrics.columns:
        channel_metrics["CVR"] = channel_metrics["Conversions"] / channel_metrics["Clicks"].replace(0, np.nan)
    
    if "Spend" in channel_metrics.columns and "Conversions" in channel_metrics.columns:
        channel_metrics["CPA"] = channel_metrics["Spend"] / channel_metrics["Conversions"].replace(0, np.nan)
    
    if "Clicks" in channel_metrics.columns and "Impressions" in channel_metrics.columns:
        channel_metrics["CTR"] = channel_metrics["Clicks"] / channel_metrics["Impressions"].replace(0, np.nan)
    
    # Fill NaN values
    channel_metrics = channel_metrics.fillna(0)
    
    # Sort by spend (or another metric) and get top N
    channel_metrics = channel_metrics.nlargest(top_n, "Spend", keep="first")
    
    # Convert to list of dicts
    return channel_metrics.to_dict("records")

@lru_cache(maxsize=128)
def cached_weekly_rollup(date_tuple: tuple, metrics_tuple: tuple) -> pd.DataFrame:
    """
    Cached version of weekly rollup to avoid recalculation.
    
    Note: Input must be hashable (tuples instead of lists/DataFrames)
    """
    # Reconstruct DataFrame from tuples
    dates = list(date_tuple)
    metrics = list(metrics_tuple)
    
    df = pd.DataFrame({"Date": dates, "metric": metrics})
    df["Date"] = pd.to_datetime(df["Date"])
    
    # Perform weekly rollup
    df.set_index("Date", inplace=True)
    weekly = df.resample("W").sum()
    
    return weekly

def batch_process_metrics(df: pd.DataFrame, chunk_size: int = 1000) -> pd.DataFrame:
    """
    Process large DataFrames in chunks for memory efficiency.
    """
    if len(df) <= chunk_size:
        return process_dataframe_efficiently(df)
    
    # Process in chunks
    chunks = []
    for start in range(0, len(df), chunk_size):
        end = min(start + chunk_size, len(df))
        chunk = df.iloc[start:end].copy()
        processed_chunk = process_dataframe_efficiently(chunk)
        chunks.append(processed_chunk)
    
    # Combine chunks
    result = pd.concat(chunks, ignore_index=True)
    
    # Final deduplication
    result = result.drop_duplicates()
    
    return result

def validate_dataframe_structure(df: pd.DataFrame, required_columns: List[str]) -> Tuple[bool, Optional[str]]:
    """
    Validate DataFrame structure with detailed error messages.
    """
    if df.empty:
        return False, "DataFrame is empty"
    
    missing_columns = set(required_columns) - set(df.columns)
    if missing_columns:
        return False, f"Missing required columns: {', '.join(missing_columns)}"
    
    # Check for minimum data
    if len(df) < 1:
        return False, "DataFrame must contain at least one row of data"
    
    # Validate data types
    numeric_columns = ["Spend", "Impressions", "Clicks", "Leads", "Conversions"]
    for col in numeric_columns:
        if col in df.columns:
            try:
                pd.to_numeric(df[col], errors='raise')
            except (ValueError, TypeError):
                return False, f"Column '{col}' must contain numeric values"
    
    return True, None
# services.py - Service classes for BenchBot
import logging
from typing import Dict, Any, Optional, List
from datetime import datetime, timedelta
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeoutError
import pandas as pd
from functools import lru_cache

logger = logging.getLogger(__name__)

class CacheService:
    """Enhanced caching service with intelligent invalidation."""
    
    def __init__(self, ttl_seconds: int = 300, max_entries: int = 100):
        self.cache: Dict[str, Any] = {}
        self.metadata: Dict[str, Dict] = {}
        self.ttl = ttl_seconds
        self.max_entries = max_entries
    
    def _generate_key(self, prefix: str, data: Any) -> str:
        """Generate cache key based on content hash."""
        content = json.dumps(data, sort_keys=True, default=str)
        hash_digest = hashlib.md5(content.encode()).hexdigest()
        return f"{prefix}:{hash_digest}"
    
    def get(self, key: str) -> Optional[Any]:
        """Retrieve cached value if valid."""
        if key not in self.cache:
            return None
        
        metadata = self.metadata.get(key, {})
        if self._is_expired(metadata):
            self.invalidate(key)
            return None
        
        # Update access time
        metadata["last_accessed"] = datetime.now()
        metadata["access_count"] = metadata.get("access_count", 0) + 1
        
        return self.cache[key]
    
    def set(self, key: str, value: Any, ttl_override: Optional[int] = None) -> None:
        """Store value in cache with metadata."""
        # Implement LRU if at capacity
        if len(self.cache) >= self.max_entries:
            self._evict_lru()
        
        self.cache[key] = value
        self.metadata[key] = {
            "created": datetime.now(),
            "last_accessed": datetime.now(),
            "ttl": ttl_override or self.ttl,
            "access_count": 0,
            "size": len(str(value))
        }
    
    def invalidate(self, key: str) -> None:
        """Remove item from cache."""
        self.cache.pop(key, None)
        self.metadata.pop(key, None)
    
    def invalidate_pattern(self, pattern: str) -> int:
        """Invalidate all keys matching pattern."""
        keys_to_remove = [k for k in self.cache.keys() if pattern in k]
        for key in keys_to_remove:
            self.invalidate(key)
        return len(keys_to_remove)
    
    def _is_expired(self, metadata: Dict) -> bool:
        """Check if cache entry has expired."""
        if not metadata:
            return True
        
        created = metadata.get("created")
        ttl = metadata.get("ttl", self.ttl)
        
        if not created:
            return True
        
        return datetime.now() > created + timedelta(seconds=ttl)
    
    def _evict_lru(self) -> None:
        """Evict least recently used cache entry."""
        if not self.metadata:
            return
        
        # Find LRU entry
        lru_key = min(
            self.metadata.keys(),
            key=lambda k: self.metadata[k].get("last_accessed", datetime.min)
        )
        self.invalidate(lru_key)
        logger.debug(f"Evicted LRU cache entry: {lru_key}")
    
    def get_stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        total_size = sum(m.get("size", 0) for m in self.metadata.values())
        total_accesses = sum(m.get("access_count", 0) for m in self.metadata.values())
        
        return {
            "entries": len(self.cache),
            "total_size_bytes": total_size,
            "total_accesses": total_accesses,
            "max_entries": self.max_entries,
            "ttl_seconds": self.ttl
        }


class MetricsService:
    """Service for tracking application metrics."""
    
    def __init__(self):
        self.metrics = {
            "requests_total": 0,
            "requests_success": 0,
            "requests_failed": 0,
            "reports_generated": 0,
            "charts_generated": 0,
            "cache_hits": 0,
            "cache_misses": 0,
            "ai_calls": 0,
            "ai_tokens_used": 0,
            "processing_times": []
        }
    
    def increment(self, metric: str, value: int = 1) -> None:
        """Increment a counter metric."""
        if metric in self.metrics:
            self.metrics[metric] += value
    
    def record_time(self, metric: str, duration: float) -> None:
        """Record a timing metric."""
        if metric == "processing_time":
            self.metrics["processing_times"].append(duration)
            # Keep only last 100 times
            if len(self.metrics["processing_times"]) > 100:
                self.metrics["processing_times"] = self.metrics["processing_times"][-100:]
    
    def get_summary(self) -> Dict[str, Any]:
        """Get metrics summary."""
        processing_times = self.metrics["processing_times"]
        
        summary = {
            **self.metrics,
            "avg_processing_time": sum(processing_times) / len(processing_times) if processing_times else 0,
            "p95_processing_time": self._percentile(processing_times, 95) if processing_times else 0,
            "success_rate": self.metrics["requests_success"] / max(self.metrics["requests_total"], 1)
        }
        
        # Remove raw processing times from summary
        summary.pop("processing_times", None)
        
        return summary
    
    def _percentile(self, data: List[float], percentile: int) -> float:
        """Calculate percentile of data."""
        if not data:
            return 0
        
        sorted_data = sorted(data)
        index = int(len(sorted_data) * (percentile / 100))
        return sorted_data[min(index, len(sorted_data) - 1)]


class ValidationService:
    """Service for data validation and sanitization."""
    
    @staticmethod
    def validate_csv_content(
        df: pd.DataFrame,
        required_columns: List[str],
        max_rows: int = 100000,
        max_file_size_bytes: Optional[int] = None
    ) -> tuple[bool, Optional[str], Optional[pd.DataFrame]]:
        """
        Comprehensive CSV validation.
        
        Returns: (is_valid, error_message, cleaned_dataframe)
        """
        # Check DataFrame is not empty
        if df.empty:
            return False, "CSV file is empty", None
        
        # Check size limits
        if len(df) > max_rows:
            return False, f"CSV exceeds maximum {max_rows} rows", None
        
        # Check required columns
        missing_columns = set(required_columns) - set(df.columns)
        if missing_columns:
            return False, f"Missing required columns: {', '.join(missing_columns)}", None
        
        # Clean and validate data types
        try:
            # Clean numeric columns
            numeric_cols = ["Spend", "Impressions", "Clicks", "Leads", "Conversions"]
            for col in numeric_cols:
                if col in df.columns:
                    df[col] = pd.to_numeric(df[col], errors='coerce')
                    
                    # Check for negative values
                    if (df[col] < 0).any():
                        return False, f"Column '{col}' contains negative values", None
                    
                    # Fill NaN with 0
                    df[col] = df[col].fillna(0)
            
            # Clean date column
            if "Date" in df.columns:
                df["Date"] = pd.to_datetime(df["Date"], errors='coerce')
                if df["Date"].isna().all():
                    return False, "No valid dates found in Date column", None
            
            # Remove duplicate rows
            df = df.drop_duplicates()
            
            # Check for minimum data
            if len(df) < 1:
                return False, "No valid data rows after cleaning", None
            
            return True, None, df
            
        except Exception as e:
            return False, f"Data validation error: {str(e)}", None
    
    @staticmethod
    def sanitize_for_pdf(text: str) -> str:
        """Sanitize text for PDF generation."""
        if not text:
            return ""
        
        # Remove or replace problematic characters
        replacements = {
            '\u2018': "'",  # Left single quote
            '\u2019': "'",  # Right single quote
            '\u201c': '"',  # Left double quote
            '\u201d': '"',  # Right double quote
            '\u2013': '-',  # En dash
            '\u2014': '--', # Em dash
            '\u2026': '...', # Ellipsis
            '\u00a0': ' ',  # Non-breaking space
        }
        
        for old, new in replacements.items():
            text = text.replace(old, new)
        
        # Remove any remaining non-ASCII characters
        text = ''.join(char for char in text if ord(char) < 128 or char.isspace())
        
        return text.strip()


class RateLimiter:
    """Simple rate limiter for API calls."""
    
    def __init__(self, max_calls: int, time_window: int):
        """
        Initialize rate limiter.
        
        Args:
            max_calls: Maximum number of calls allowed
            time_window: Time window in seconds
        """
        self.max_calls = max_calls
        self.time_window = time_window
        self.calls = []
    
    def is_allowed(self) -> bool:
        """Check if a new call is allowed."""
        now = datetime.now()
        
        # Remove old calls outside the time window
        self.calls = [
            call_time for call_time in self.calls
            if now - call_time < timedelta(seconds=self.time_window)
        ]
        
        # Check if we're at the limit
        if len(self.calls) >= self.max_calls:
            return False
        
        # Record this call
        self.calls.append(now)
        return True
    
    def wait_time(self) -> float:
        """Get time to wait before next call is allowed."""
        if len(self.calls) < self.max_calls:
            return 0.0
        
        oldest_call = min(self.calls)
        wait_until = oldest_call + timedelta(seconds=self.time_window)
        wait_seconds = (wait_until - datetime.now()).total_seconds()
        
        return max(0.0, wait_seconds)
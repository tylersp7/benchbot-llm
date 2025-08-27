"""
Performance monitoring and analytics for BenchBot.
Tracks API usage, performance metrics, and system health.
"""
import time
import logging
from functools import wraps
from typing import Dict, Any, Optional
from datetime import datetime, timedelta
import json

logger = logging.getLogger(__name__)


class PerformanceMonitor:
    """Monitor and track system performance metrics."""
    
    def __init__(self):
        self.metrics = {
            "requests": {
                "total": 0,
                "by_endpoint": {},
                "by_status": {},
                "response_times": []
            },
            "cache": {
                "hits": 0,
                "misses": 0,
                "total_requests": 0
            },
            "ai": {
                "requests": 0,
                "total_tokens": 0,
                "errors": 0,
                "avg_response_time": 0
            },
            "data_quality": {
                "reports_processed": 0,
                "avg_quality_score": 0.0,
                "common_issues": {}
            },
            "system": {
                "uptime_start": datetime.now().isoformat(),
                "last_restart": datetime.now().isoformat()
            }
        }
    
    def record_request(self, endpoint: str, method: str, status_code: int, response_time: float):
        """Record API request metrics."""
        self.metrics["requests"]["total"] += 1
        
        endpoint_key = f"{method} {endpoint}"
        if endpoint_key not in self.metrics["requests"]["by_endpoint"]:
            self.metrics["requests"]["by_endpoint"][endpoint_key] = {
                "count": 0,
                "avg_response_time": 0,
                "total_time": 0
            }
        
        endpoint_metrics = self.metrics["requests"]["by_endpoint"][endpoint_key]
        endpoint_metrics["count"] += 1
        endpoint_metrics["total_time"] += response_time
        endpoint_metrics["avg_response_time"] = endpoint_metrics["total_time"] / endpoint_metrics["count"]
        
        # Track by status code
        if status_code not in self.metrics["requests"]["by_status"]:
            self.metrics["requests"]["by_status"][status_code] = 0
        self.metrics["requests"]["by_status"][status_code] += 1
        
        # Keep last 1000 response times
        self.metrics["requests"]["response_times"].append(response_time)
        if len(self.metrics["requests"]["response_times"]) > 1000:
            self.metrics["requests"]["response_times"].pop(0)
    
    def record_cache_hit(self):
        """Record cache hit."""
        self.metrics["cache"]["hits"] += 1
        self.metrics["cache"]["total_requests"] += 1
    
    def record_cache_miss(self):
        """Record cache miss."""
        self.metrics["cache"]["misses"] += 1
        self.metrics["cache"]["total_requests"] += 1
    
    def record_ai_request(self, response_time: float, tokens_used: int = 0, error: bool = False):
        """Record AI API request metrics."""
        self.metrics["ai"]["requests"] += 1
        self.metrics["ai"]["total_tokens"] += tokens_used
        
        if error:
            self.metrics["ai"]["errors"] += 1
        
        # Calculate average response time
        current_avg = self.metrics["ai"]["avg_response_time"]
        current_count = self.metrics["ai"]["requests"]
        self.metrics["ai"]["avg_response_time"] = ((current_avg * (current_count - 1)) + response_time) / current_count
    
    def record_data_quality(self, quality_score: float, issues: list):
        """Record data quality metrics."""
        self.metrics["data_quality"]["reports_processed"] += 1
        
        # Update average quality score
        current_avg = self.metrics["data_quality"]["avg_quality_score"]
        current_count = self.metrics["data_quality"]["reports_processed"]
        self.metrics["data_quality"]["avg_quality_score"] = ((current_avg * (current_count - 1)) + quality_score) / current_count
        
        # Track common issues
        for issue in issues:
            if issue not in self.metrics["data_quality"]["common_issues"]:
                self.metrics["data_quality"]["common_issues"][issue] = 0
            self.metrics["data_quality"]["common_issues"][issue] += 1
    
    def get_cache_hit_rate(self) -> float:
        """Calculate cache hit rate percentage."""
        total = self.metrics["cache"]["total_requests"]
        if total == 0:
            return 0.0
        return (self.metrics["cache"]["hits"] / total) * 100
    
    def get_avg_response_time(self) -> float:
        """Calculate average response time across all requests."""
        response_times = self.metrics["requests"]["response_times"]
        if not response_times:
            return 0.0
        return sum(response_times) / len(response_times)
    
    def get_error_rate(self) -> float:
        """Calculate error rate (4xx + 5xx status codes)."""
        total_requests = self.metrics["requests"]["total"]
        if total_requests == 0:
            return 0.0
        
        error_count = sum(
            count for status, count in self.metrics["requests"]["by_status"].items()
            if status >= 400
        )
        return (error_count / total_requests) * 100
    
    def get_summary(self) -> Dict[str, Any]:
        """Get comprehensive performance summary."""
        uptime_start = datetime.fromisoformat(self.metrics["system"]["uptime_start"])
        uptime_seconds = (datetime.now() - uptime_start).total_seconds()
        
        return {
            "uptime_hours": round(uptime_seconds / 3600, 1),
            "total_requests": self.metrics["requests"]["total"],
            "avg_response_time_ms": round(self.get_avg_response_time() * 1000, 2),
            "error_rate_percent": round(self.get_error_rate(), 2),
            "cache_hit_rate_percent": round(self.get_cache_hit_rate(), 2),
            "ai_requests": self.metrics["ai"]["requests"],
            "ai_error_rate": round((self.metrics["ai"]["errors"] / max(self.metrics["ai"]["requests"], 1)) * 100, 2),
            "reports_processed": self.metrics["data_quality"]["reports_processed"],
            "avg_data_quality": round(self.metrics["data_quality"]["avg_quality_score"], 1),
            "top_endpoints": sorted(
                [
                    {"endpoint": endpoint, "count": data["count"], "avg_time_ms": round(data["avg_response_time"] * 1000, 2)}
                    for endpoint, data in self.metrics["requests"]["by_endpoint"].items()
                ],
                key=lambda x: x["count"],
                reverse=True
            )[:5],
            "common_data_issues": sorted(
                [
                    {"issue": issue, "count": count}
                    for issue, count in self.metrics["data_quality"]["common_issues"].items()
                ],
                key=lambda x: x["count"],
                reverse=True
            )[:5]
        }
    
    def reset_metrics(self):
        """Reset all metrics (useful for testing or periodic resets)."""
        self.__init__()
        logger.info("Performance metrics reset")


# Global monitor instance
monitor = PerformanceMonitor()


def track_performance(endpoint_name: Optional[str] = None):
    """Decorator to track function performance."""
    def decorator(func):
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            start_time = time.time()
            error_occurred = False
            
            try:
                result = await func(*args, **kwargs)
                return result
            except Exception as e:
                error_occurred = True
                raise
            finally:
                duration = time.time() - start_time
                endpoint = endpoint_name or func.__name__
                status = 500 if error_occurred else 200
                monitor.record_request(endpoint, "POST", status, duration)
        
        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            start_time = time.time()
            error_occurred = False
            
            try:
                result = func(*args, **kwargs)
                return result
            except Exception as e:
                error_occurred = True
                raise
            finally:
                duration = time.time() - start_time
                endpoint = endpoint_name or func.__name__
                status = 500 if error_occurred else 200
                monitor.record_request(endpoint, "POST", status, duration)
        
        # Return async wrapper if function is async, sync wrapper otherwise
        import inspect
        if inspect.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper
    
    return decorator


class HealthChecker:
    """System health monitoring."""
    
    def __init__(self):
        self.checks = {}
    
    def check_openai_connectivity(self) -> Dict[str, Any]:
        """Check OpenAI API connectivity."""
        try:
            from benchbot_api import get_openai
            client = get_openai()
            if client:
                # Simple test - just check if client initializes
                return {"status": "healthy", "message": "OpenAI client initialized"}
            else:
                return {"status": "warning", "message": "Running in dry run mode"}
        except Exception as e:
            return {"status": "unhealthy", "message": f"OpenAI connectivity failed: {str(e)}"}
    
    def check_cache_performance(self) -> Dict[str, Any]:
        """Check cache performance."""
        hit_rate = monitor.get_cache_hit_rate()
        if hit_rate >= 70:
            status = "healthy"
            message = f"Cache hit rate: {hit_rate:.1f}%"
        elif hit_rate >= 40:
            status = "warning" 
            message = f"Cache hit rate low: {hit_rate:.1f}%"
        else:
            status = "unhealthy"
            message = f"Cache hit rate very low: {hit_rate:.1f}%"
        
        return {"status": status, "message": message}
    
    def check_response_times(self) -> Dict[str, Any]:
        """Check average response times."""
        avg_time = monitor.get_avg_response_time()
        avg_time_ms = avg_time * 1000
        
        if avg_time_ms <= 2000:  # Under 2 seconds
            status = "healthy"
            message = f"Avg response time: {avg_time_ms:.0f}ms"
        elif avg_time_ms <= 5000:  # Under 5 seconds
            status = "warning"
            message = f"Avg response time slow: {avg_time_ms:.0f}ms"
        else:
            status = "unhealthy"
            message = f"Avg response time very slow: {avg_time_ms:.0f}ms"
        
        return {"status": status, "message": message}
    
    def get_health_report(self) -> Dict[str, Any]:
        """Get comprehensive health report."""
        checks = {
            "openai": self.check_openai_connectivity(),
            "cache": self.check_cache_performance(),
            "response_times": self.check_response_times()
        }
        
        # Overall status based on individual checks
        unhealthy_count = sum(1 for check in checks.values() if check["status"] == "unhealthy")
        warning_count = sum(1 for check in checks.values() if check["status"] == "warning")
        
        if unhealthy_count > 0:
            overall_status = "unhealthy"
        elif warning_count > 0:
            overall_status = "warning"
        else:
            overall_status = "healthy"
        
        return {
            "overall_status": overall_status,
            "timestamp": datetime.now().isoformat(),
            "checks": checks,
            "performance_summary": monitor.get_summary()
        }


# Global health checker instance
health_checker = HealthChecker()
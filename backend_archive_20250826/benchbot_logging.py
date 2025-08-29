# benchbot_logging.py
"""
Comprehensive structured logging system for BenchBot.

This module provides production-ready logging with JSON formatting,
structured context, performance metrics, and error tracking.

REASONING:
Structured logging is critical for production monitoring and debugging.
JSON format enables easy parsing by log aggregators (ELK stack, CloudWatch, etc.)
Context preservation helps track requests across the application lifecycle.
"""

import json
import logging
import sys
import time
import traceback
from datetime import datetime
from typing import Dict, Any, Optional, List
from functools import wraps
from contextlib import contextmanager
import threading
import psutil
import os
from pathlib import Path

# Thread-local storage for request context
_context = threading.local()

class BenchBotFormatter(logging.Formatter):
    """
    Custom JSON formatter for structured logging.
    
    DESIGN DECISIONS:
    - JSON format for easy parsing by monitoring tools
    - Timestamp in ISO format for consistency
    - Request context inclusion when available
    - Performance metrics integration
    - Error details with stack traces
    """
    
    def format(self, record):
        # Base log structure
        log_entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }
        
        # Add request context if available
        if hasattr(_context, 'request_id'):
            log_entry["request_id"] = _context.request_id
        if hasattr(_context, 'user_id'):
            log_entry["user_id"] = _context.user_id
        if hasattr(_context, 'client_name'):
            log_entry["client_name"] = _context.client_name
        if hasattr(_context, 'operation'):
            log_entry["operation"] = _context.operation
            
        # Add performance metrics if available
        if hasattr(record, 'duration'):
            log_entry["duration_ms"] = record.duration
        if hasattr(record, 'memory_usage'):
            log_entry["memory_mb"] = record.memory_usage
        if hasattr(record, 'cpu_usage'):
            log_entry["cpu_percent"] = record.cpu_usage
            
        # Add custom fields from extra
        if hasattr(record, 'custom_fields'):
            log_entry.update(record.custom_fields)
            
        # Exception handling
        if record.exc_info:
            log_entry["exception"] = {
                "type": record.exc_info[0].__name__,
                "message": str(record.exc_info[1]),
                "stack_trace": traceback.format_exception(*record.exc_info)
            }
            
        return json.dumps(log_entry, default=str)

class BenchBotLogger:
    """
    Main logging service with context management and performance tracking.
    
    REASONING:
    Centralized logging service provides consistent interface across the application.
    Context management enables request tracing across microservices.
    Performance tracking helps identify bottlenecks and optimization opportunities.
    """
    
    def __init__(self, name: str = "benchbot"):
        self.logger = logging.getLogger(name)
        self._setup_logger()
        self._metrics = {
            "requests_total": 0,
            "errors_total": 0,
            "warnings_total": 0,
            "performance_events": []
        }
        
    def _setup_logger(self):
        """Configure logger with structured formatting."""
        # Clear existing handlers
        self.logger.handlers.clear()
        
        # Set level from environment or default to INFO
        log_level = os.getenv("LOG_LEVEL", "INFO").upper()
        self.logger.setLevel(getattr(logging, log_level, logging.INFO))
        
        # Console handler with JSON formatting
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setFormatter(BenchBotFormatter())
        self.logger.addHandler(console_handler)
        
        # File handler for persistent logs (if enabled)
        if os.getenv("LOG_TO_FILE", "false").lower() == "true":
            log_dir = Path("logs")
            log_dir.mkdir(exist_ok=True)
            
            file_handler = logging.FileHandler(log_dir / "benchbot.log")
            file_handler.setFormatter(BenchBotFormatter())
            self.logger.addHandler(file_handler)
            
        # Prevent duplicate logs
        self.logger.propagate = False
        
    def set_context(self, **kwargs):
        """Set request context for current thread."""
        for key, value in kwargs.items():
            setattr(_context, key, value)
            
    def clear_context(self):
        """Clear request context for current thread."""
        for attr in list(vars(_context).keys()):
            delattr(_context, attr)
            
    @contextmanager
    def operation_context(self, operation: str, **context):
        """Context manager for operation-level logging."""
        self.set_context(operation=operation, **context)
        start_time = time.time()
        
        try:
            self.info(f"Starting operation: {operation}", custom_fields=context)
            yield
            
        except Exception as e:
            duration = (time.time() - start_time) * 1000
            self.error(
                f"Operation failed: {operation}",
                custom_fields={
                    **context,
                    "duration_ms": duration,
                    "error": str(e)
                },
                exc_info=True
            )
            raise
            
        finally:
            duration = (time.time() - start_time) * 1000
            self.info(
                f"Completed operation: {operation}",
                custom_fields={
                    **context,
                    "duration_ms": duration
                }
            )
            self.clear_context()
    
    def _get_system_metrics(self) -> Dict[str, Any]:
        """Get current system performance metrics."""
        try:
            process = psutil.Process()
            return {
                "memory_mb": process.memory_info().rss / 1024 / 1024,
                "cpu_percent": process.cpu_percent(),
                "threads": process.num_threads()
            }
        except Exception:
            return {}
    
    def _log_with_metrics(self, level: int, message: str, **kwargs):
        """Internal method to log with performance metrics."""
        custom_fields = kwargs.pop('custom_fields', {})
        
        # Add system metrics if enabled
        if os.getenv("LOG_SYSTEM_METRICS", "false").lower() == "true":
            custom_fields.update(self._get_system_metrics())
            
        # Create log record with custom fields
        extra = {"custom_fields": custom_fields}
        
        # Add performance metrics to record
        if 'duration_ms' in custom_fields:
            extra['duration'] = custom_fields['duration_ms']
        if 'memory_mb' in custom_fields:
            extra['memory_usage'] = custom_fields['memory_mb']
        if 'cpu_percent' in custom_fields:
            extra['cpu_usage'] = custom_fields['cpu_percent']
            
        self.logger.log(level, message, extra=extra, **kwargs)
        
        # Update metrics
        self._metrics["requests_total"] += 1
        if level >= logging.ERROR:
            self._metrics["errors_total"] += 1
        elif level >= logging.WARNING:
            self._metrics["warnings_total"] += 1
            
    def debug(self, message: str, **kwargs):
        """Log debug message with context."""
        self._log_with_metrics(logging.DEBUG, message, **kwargs)
        
    def info(self, message: str, **kwargs):
        """Log info message with context."""
        self._log_with_metrics(logging.INFO, message, **kwargs)
        
    def warning(self, message: str, **kwargs):
        """Log warning message with context."""
        self._log_with_metrics(logging.WARNING, message, **kwargs)
        
    def error(self, message: str, **kwargs):
        """Log error message with context and exception details."""
        self._log_with_metrics(logging.ERROR, message, **kwargs)
        
    def critical(self, message: str, **kwargs):
        """Log critical message with context."""
        self._log_with_metrics(logging.CRITICAL, message, **kwargs)
        
    def log_request(self, method: str, path: str, status_code: int, duration_ms: float, **context):
        """Log HTTP request with performance metrics."""
        self.info(
            f"HTTP {method} {path} - {status_code}",
            custom_fields={
                "http_method": method,
                "http_path": path,
                "http_status": status_code,
                "duration_ms": duration_ms,
                **context
            }
        )
        
    def log_forecasting_event(self, event_type: str, details: Dict[str, Any]):
        """Log forecasting-specific events."""
        self.info(
            f"Forecasting event: {event_type}",
            custom_fields={
                "forecasting_event": event_type,
                "forecasting_details": details
            }
        )
        
    def log_performance_event(self, operation: str, duration_ms: float, **metrics):
        """Log performance-related events."""
        event = {
            "timestamp": datetime.utcnow().isoformat(),
            "operation": operation,
            "duration_ms": duration_ms,
            **metrics
        }
        
        self._metrics["performance_events"].append(event)
        
        # Keep only last 100 performance events in memory
        if len(self._metrics["performance_events"]) > 100:
            self._metrics["performance_events"] = self._metrics["performance_events"][-100:]
            
        self.info(
            f"Performance event: {operation}",
            custom_fields={
                "performance_operation": operation,
                "duration_ms": duration_ms,
                **metrics
            }
        )
        
    def get_metrics_summary(self) -> Dict[str, Any]:
        """Get summary of logging metrics."""
        recent_performance = self._metrics["performance_events"][-10:]  # Last 10 events
        
        avg_duration = 0
        if recent_performance:
            avg_duration = sum(e.get("duration_ms", 0) for e in recent_performance) / len(recent_performance)
            
        return {
            "requests_total": self._metrics["requests_total"],
            "errors_total": self._metrics["errors_total"],
            "warnings_total": self._metrics["warnings_total"],
            "error_rate": self._metrics["errors_total"] / max(1, self._metrics["requests_total"]),
            "recent_avg_duration_ms": avg_duration,
            "recent_performance_events": len(recent_performance)
        }

# Performance decorator
def log_performance(operation: str = None, include_args: bool = False):
    """
    Decorator to log function performance metrics.
    
    USAGE:
    @log_performance("csv_processing")
    def process_csv(file_data):
        # Function implementation
        pass
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            op_name = operation or f"{func.__module__}.{func.__name__}"
            start_time = time.time()
            
            context = {"function": func.__name__, "module": func.__module__}
            if include_args:
                context["args_count"] = len(args)
                context["kwargs_keys"] = list(kwargs.keys())
                
            logger = BenchBotLogger()
            
            try:
                result = func(*args, **kwargs)
                duration = (time.time() - start_time) * 1000
                
                logger.log_performance_event(
                    op_name,
                    duration,
                    status="success",
                    **context
                )
                
                return result
                
            except Exception as e:
                duration = (time.time() - start_time) * 1000
                
                logger.log_performance_event(
                    op_name,
                    duration,
                    status="error",
                    error=str(e),
                    **context
                )
                
                logger.error(
                    f"Performance tracking: {op_name} failed",
                    custom_fields={
                        "operation": op_name,
                        "duration_ms": duration,
                        "error": str(e)
                    },
                    exc_info=True
                )
                raise
                
        return wrapper
    return decorator

# Global logger instance
logger = BenchBotLogger()

# Convenience functions for backwards compatibility
def set_request_context(**kwargs):
    """Set request context for current thread."""
    logger.set_context(**kwargs)

def clear_request_context():
    """Clear request context for current thread."""
    logger.clear_context()

def log_api_call(endpoint: str, method: str, duration_ms: float, status_code: int, **context):
    """Log API call with performance metrics."""
    logger.log_request(method, endpoint, status_code, duration_ms, **context)

def log_forecasting_operation(operation: str, client_name: str, industry: str, **metrics):
    """Log forecasting-specific operations."""
    logger.log_forecasting_event(operation, {
        "client_name": client_name,
        "industry": industry,
        **metrics
    })

def get_logging_metrics():
    """Get current logging metrics."""
    return logger.get_metrics_summary()
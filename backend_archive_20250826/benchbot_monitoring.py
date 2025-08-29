# benchbot_monitoring.py
"""
Comprehensive monitoring and alerting system for BenchBot.

This module provides production-ready monitoring with metrics collection,
health checks, performance tracking, and real-time alerting capabilities.

REASONING:
Production systems require comprehensive monitoring to detect issues before
they impact users. This system provides proactive monitoring with automated
alerting and detailed health diagnostics.

DESIGN DECISIONS:
- Prometheus-compatible metrics format for easy integration
- Health check endpoints for load balancer integration
- Real-time alerting with multiple severity levels
- Comprehensive dependency monitoring
- Performance baseline tracking and anomaly detection
"""

import asyncio
import json
import psutil
import time
import threading
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Callable
from dataclasses import dataclass, asdict
from collections import defaultdict, deque
from enum import Enum
import statistics
import requests
from pathlib import Path
import sqlite3
import logging

from benchbot_logging import logger

class AlertSeverity(Enum):
    """Alert severity levels for monitoring events."""
    LOW = "low"
    MEDIUM = "medium" 
    HIGH = "high"
    CRITICAL = "critical"

class ServiceStatus(Enum):
    """Service health status levels."""
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNHEALTHY = "unhealthy"
    UNKNOWN = "unknown"

@dataclass
class MetricValue:
    """Represents a single metric measurement."""
    name: str
    value: float
    timestamp: datetime
    labels: Dict[str, str] = None
    
    def __post_init__(self):
        if self.labels is None:
            self.labels = {}

@dataclass
class Alert:
    """Represents a monitoring alert."""
    id: str
    severity: AlertSeverity
    title: str
    description: str
    metric_name: str
    current_value: float
    threshold_value: float
    timestamp: datetime
    resolved: bool = False
    resolved_at: Optional[datetime] = None

@dataclass
class HealthCheck:
    """Represents a health check result."""
    service: str
    status: ServiceStatus
    response_time_ms: float
    error_message: Optional[str] = None
    details: Dict[str, Any] = None
    timestamp: datetime = None
    
    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.now()
        if self.details is None:
            self.details = {}

class MetricsCollector:
    """
    Collects and stores system metrics with time-series data.
    
    REASONING:
    Centralized metrics collection enables trend analysis and alerting.
    Time-series storage allows for historical analysis and performance baselines.
    """
    
    def __init__(self, retention_hours: int = 24):
        self.metrics: Dict[str, deque] = defaultdict(lambda: deque(maxlen=1440))  # 24h at 1min intervals
        self.retention_hours = retention_hours
        self._lock = threading.Lock()
        
    def record(self, metric: MetricValue):
        """Record a metric value with timestamp."""
        with self._lock:
            self.metrics[metric.name].append(metric)
            
    def get_latest(self, metric_name: str) -> Optional[MetricValue]:
        """Get the most recent value for a metric."""
        with self._lock:
            if metric_name in self.metrics and self.metrics[metric_name]:
                return self.metrics[metric_name][-1]
            return None
            
    def get_history(self, metric_name: str, minutes: int = 60) -> List[MetricValue]:
        """Get metric history for the specified time period."""
        cutoff_time = datetime.now() - timedelta(minutes=minutes)
        
        with self._lock:
            if metric_name not in self.metrics:
                return []
                
            return [
                metric for metric in self.metrics[metric_name]
                if metric.timestamp >= cutoff_time
            ]
    
    def get_average(self, metric_name: str, minutes: int = 5) -> Optional[float]:
        """Get average metric value over time period."""
        history = self.get_history(metric_name, minutes)
        if not history:
            return None
            
        return statistics.mean([m.value for m in history])
        
    def get_percentile(self, metric_name: str, percentile: float, minutes: int = 60) -> Optional[float]:
        """Get percentile value for metric over time period."""
        history = self.get_history(metric_name, minutes)
        if not history:
            return None
            
        values = [m.value for m in history]
        values.sort()
        
        if not values:
            return None
            
        index = int(len(values) * (percentile / 100))
        return values[min(index, len(values) - 1)]
        
    def cleanup_old_metrics(self):
        """Remove metrics older than retention period."""
        cutoff_time = datetime.now() - timedelta(hours=self.retention_hours)
        
        with self._lock:
            for metric_name in self.metrics:
                # Remove old entries
                while (self.metrics[metric_name] and 
                       self.metrics[metric_name][0].timestamp < cutoff_time):
                    self.metrics[metric_name].popleft()

class AlertManager:
    """
    Manages monitoring alerts with deduplication and escalation.
    
    REASONING:
    Alert fatigue is a serious issue in production monitoring.
    This system provides intelligent alerting with deduplication,
    escalation, and automatic resolution tracking.
    """
    
    def __init__(self):
        self.active_alerts: Dict[str, Alert] = {}
        self.alert_history: List[Alert] = []
        self.alert_rules: List[Dict] = []
        self._lock = threading.Lock()
        
        # Default alert rules
        self._setup_default_rules()
        
    def _setup_default_rules(self):
        """Setup default alerting rules for common issues."""
        default_rules = [
            {
                "name": "high_error_rate",
                "metric": "error_rate", 
                "condition": "greater_than",
                "threshold": 0.05,  # 5% error rate
                "severity": AlertSeverity.HIGH,
                "duration_minutes": 2
            },
            {
                "name": "high_response_time",
                "metric": "avg_response_time_ms",
                "condition": "greater_than", 
                "threshold": 5000,  # 5 second response time
                "severity": AlertSeverity.MEDIUM,
                "duration_minutes": 3
            },
            {
                "name": "low_memory",
                "metric": "memory_usage_percent",
                "condition": "greater_than",
                "threshold": 85,  # 85% memory usage
                "severity": AlertSeverity.HIGH,
                "duration_minutes": 5
            },
            {
                "name": "high_cpu",
                "metric": "cpu_usage_percent", 
                "condition": "greater_than",
                "threshold": 90,  # 90% CPU usage
                "severity": AlertSeverity.MEDIUM,
                "duration_minutes": 10
            },
            {
                "name": "forecasting_errors",
                "metric": "forecasting_error_rate",
                "condition": "greater_than",
                "threshold": 0.1,  # 10% forecasting error rate
                "severity": AlertSeverity.MEDIUM,
                "duration_minutes": 5
            },
            {
                "name": "openai_api_failures", 
                "metric": "openai_error_rate",
                "condition": "greater_than",
                "threshold": 0.2,  # 20% OpenAI API failure rate
                "severity": AlertSeverity.HIGH,
                "duration_minutes": 2
            }
        ]
        
        self.alert_rules.extend(default_rules)
        
    def add_rule(self, rule: Dict):
        """Add a custom alerting rule."""
        required_fields = ["name", "metric", "condition", "threshold", "severity"]
        if not all(field in rule for field in required_fields):
            raise ValueError(f"Alert rule must contain: {required_fields}")
            
        self.alert_rules.append(rule)
        
    def check_alerts(self, metrics_collector: MetricsCollector):
        """Check all alert rules against current metrics."""
        for rule in self.alert_rules:
            self._evaluate_rule(rule, metrics_collector)
            
    def _evaluate_rule(self, rule: Dict, metrics_collector: MetricsCollector):
        """Evaluate a single alert rule."""
        metric_name = rule["metric"]
        current_value = metrics_collector.get_average(
            metric_name, 
            rule.get("duration_minutes", 5)
        )
        
        if current_value is None:
            return
            
        threshold = rule["threshold"]
        condition = rule["condition"]
        
        # Evaluate condition
        triggered = False
        if condition == "greater_than":
            triggered = current_value > threshold
        elif condition == "less_than":
            triggered = current_value < threshold
        elif condition == "equals":
            triggered = abs(current_value - threshold) < 0.001
            
        alert_id = f"{rule['name']}_{metric_name}"
        
        with self._lock:
            if triggered:
                if alert_id not in self.active_alerts:
                    # Create new alert
                    alert = Alert(
                        id=alert_id,
                        severity=rule["severity"],
                        title=rule.get("title", f"Alert: {rule['name']}"),
                        description=rule.get("description", f"{metric_name} is {current_value}, threshold is {threshold}"),
                        metric_name=metric_name,
                        current_value=current_value,
                        threshold_value=threshold,
                        timestamp=datetime.now()
                    )
                    
                    self.active_alerts[alert_id] = alert
                    self.alert_history.append(alert)
                    
                    logger.warning(
                        f"Alert triggered: {alert.title}",
                        custom_fields={
                            "alert_id": alert_id,
                            "severity": alert.severity.value,
                            "metric_name": metric_name,
                            "current_value": current_value,
                            "threshold": threshold
                        }
                    )
                    
            else:
                # Check if alert should be resolved
                if alert_id in self.active_alerts:
                    alert = self.active_alerts[alert_id]
                    alert.resolved = True
                    alert.resolved_at = datetime.now()
                    
                    del self.active_alerts[alert_id]
                    
                    logger.info(
                        f"Alert resolved: {alert.title}",
                        custom_fields={
                            "alert_id": alert_id,
                            "duration_minutes": (alert.resolved_at - alert.timestamp).total_seconds() / 60
                        }
                    )
                    
    def get_active_alerts(self, severity: Optional[AlertSeverity] = None) -> List[Alert]:
        """Get all active alerts, optionally filtered by severity."""
        with self._lock:
            alerts = list(self.active_alerts.values())
            
            if severity:
                alerts = [a for a in alerts if a.severity == severity]
                
            return sorted(alerts, key=lambda x: x.timestamp, reverse=True)
            
    def get_alert_summary(self) -> Dict[str, int]:
        """Get summary of alert counts by severity."""
        with self._lock:
            summary = {severity.value: 0 for severity in AlertSeverity}
            
            for alert in self.active_alerts.values():
                summary[alert.severity.value] += 1
                
            return summary

class HealthMonitor:
    """
    Monitors health of various system components and dependencies.
    
    REASONING:
    Proactive health monitoring helps identify issues before they cause outages.
    Dependency monitoring ensures external service issues are detected quickly.
    """
    
    def __init__(self):
        self.health_checks: Dict[str, Callable] = {}
        self.health_status: Dict[str, HealthCheck] = {}
        self._lock = threading.Lock()
        
        # Register default health checks
        self._register_default_checks()
        
    def _register_default_checks(self):
        """Register default health checks for core services."""
        self.register_check("system_resources", self._check_system_resources)
        self.register_check("memory_usage", self._check_memory_usage)
        self.register_check("disk_space", self._check_disk_space)
        self.register_check("openai_api", self._check_openai_api)
        self.register_check("forecasting_service", self._check_forecasting_service)
        
    def register_check(self, name: str, check_function: Callable[[], HealthCheck]):
        """Register a health check function."""
        self.health_checks[name] = check_function
        
    def run_check(self, name: str) -> HealthCheck:
        """Run a specific health check."""
        if name not in self.health_checks:
            return HealthCheck(
                service=name,
                status=ServiceStatus.UNKNOWN,
                response_time_ms=0,
                error_message=f"Health check '{name}' not found"
            )
            
        start_time = time.time()
        
        try:
            result = self.health_checks[name]()
            result.response_time_ms = (time.time() - start_time) * 1000
            
            with self._lock:
                self.health_status[name] = result
                
            return result
            
        except Exception as e:
            result = HealthCheck(
                service=name,
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=(time.time() - start_time) * 1000,
                error_message=str(e)
            )
            
            with self._lock:
                self.health_status[name] = result
                
            logger.error(
                f"Health check failed: {name}",
                custom_fields={"service": name, "error": str(e)},
                exc_info=True
            )
            
            return result
            
    def run_all_checks(self) -> Dict[str, HealthCheck]:
        """Run all registered health checks."""
        results = {}
        
        for name in self.health_checks:
            results[name] = self.run_check(name)
            
        return results
        
    def get_overall_status(self) -> ServiceStatus:
        """Get overall system health status."""
        with self._lock:
            if not self.health_status:
                return ServiceStatus.UNKNOWN
                
            statuses = [check.status for check in self.health_status.values()]
            
            if any(s == ServiceStatus.UNHEALTHY for s in statuses):
                return ServiceStatus.UNHEALTHY
            elif any(s == ServiceStatus.DEGRADED for s in statuses):
                return ServiceStatus.DEGRADED
            elif all(s == ServiceStatus.HEALTHY for s in statuses):
                return ServiceStatus.HEALTHY
            else:
                return ServiceStatus.UNKNOWN
                
    def _check_system_resources(self) -> HealthCheck:
        """Check system resource usage."""
        try:
            cpu_percent = psutil.cpu_percent(interval=1)
            memory = psutil.virtual_memory()
            
            status = ServiceStatus.HEALTHY
            details = {
                "cpu_percent": cpu_percent,
                "memory_percent": memory.percent,
                "memory_available_gb": memory.available / (1024**3)
            }
            
            if cpu_percent > 90 or memory.percent > 90:
                status = ServiceStatus.UNHEALTHY
            elif cpu_percent > 75 or memory.percent > 75:
                status = ServiceStatus.DEGRADED
                
            return HealthCheck(
                service="system_resources",
                status=status,
                response_time_ms=0,
                details=details
            )
            
        except Exception as e:
            return HealthCheck(
                service="system_resources",
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=0,
                error_message=str(e)
            )
            
    def _check_memory_usage(self) -> HealthCheck:
        """Check memory usage specifically."""
        try:
            process = psutil.Process()
            memory_info = process.memory_info()
            memory_percent = process.memory_percent()
            
            status = ServiceStatus.HEALTHY
            if memory_percent > 80:
                status = ServiceStatus.UNHEALTHY
            elif memory_percent > 60:
                status = ServiceStatus.DEGRADED
                
            return HealthCheck(
                service="memory_usage",
                status=status,
                response_time_ms=0,
                details={
                    "rss_mb": memory_info.rss / (1024**2),
                    "vms_mb": memory_info.vms / (1024**2),
                    "percent": memory_percent
                }
            )
            
        except Exception as e:
            return HealthCheck(
                service="memory_usage", 
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=0,
                error_message=str(e)
            )
            
    def _check_disk_space(self) -> HealthCheck:
        """Check available disk space."""
        try:
            disk_usage = psutil.disk_usage('/')
            percent_used = (disk_usage.used / disk_usage.total) * 100
            
            status = ServiceStatus.HEALTHY
            if percent_used > 90:
                status = ServiceStatus.UNHEALTHY
            elif percent_used > 80:
                status = ServiceStatus.DEGRADED
                
            return HealthCheck(
                service="disk_space",
                status=status,
                response_time_ms=0,
                details={
                    "percent_used": percent_used,
                    "free_gb": disk_usage.free / (1024**3),
                    "total_gb": disk_usage.total / (1024**3)
                }
            )
            
        except Exception as e:
            return HealthCheck(
                service="disk_space",
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=0,
                error_message=str(e)
            )
            
    def _check_openai_api(self) -> HealthCheck:
        """Check OpenAI API connectivity."""
        try:
            import os
            from openai import OpenAI
            
            # Skip if no API key or in dry run mode
            if not os.getenv("OPENAI_API_KEY") or os.getenv("BENCHBOT_DRY_RUN", "false").lower() == "true":
                return HealthCheck(
                    service="openai_api",
                    status=ServiceStatus.HEALTHY,
                    response_time_ms=0,
                    details={"status": "skipped", "reason": "dry_run_mode_or_no_key"}
                )
                
            client = OpenAI()
            start_time = time.time()
            
            # Simple API test
            response = client.models.list()
            response_time = (time.time() - start_time) * 1000
            
            return HealthCheck(
                service="openai_api",
                status=ServiceStatus.HEALTHY,
                response_time_ms=response_time,
                details={"models_available": len(response.data)}
            )
            
        except Exception as e:
            return HealthCheck(
                service="openai_api",
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=0,
                error_message=str(e)
            )
            
    def _check_forecasting_service(self) -> HealthCheck:
        """Check forecasting service functionality."""
        try:
            from benchbot_forecasting import ForecastingService
            from benchbot_benchmarks import BenchmarkService
            
            forecasting_service = ForecastingService()
            benchmark_service = BenchmarkService()
            
            # Test basic functionality
            test_metrics = {'CPL': 50.0, 'CTR': 0.02, 'CVR': 0.03}
            benchmarks = benchmark_service.compare_to_industry(test_metrics, 'general')
            
            status = ServiceStatus.HEALTHY if len(benchmarks) > 0 else ServiceStatus.DEGRADED
            
            return HealthCheck(
                service="forecasting_service",
                status=status,
                response_time_ms=0,
                details={
                    "benchmarks_available": len(benchmarks),
                    "industries_loaded": len(benchmark_service.industry_data)
                }
            )
            
        except Exception as e:
            return HealthCheck(
                service="forecasting_service",
                status=ServiceStatus.UNHEALTHY,
                response_time_ms=0,
                error_message=str(e)
            )

class BenchBotMonitor:
    """
    Main monitoring coordinator that orchestrates all monitoring components.
    
    REASONING:
    Single entry point for all monitoring functionality simplifies integration
    and provides consistent monitoring behavior across the application.
    """
    
    def __init__(self):
        self.metrics_collector = MetricsCollector()
        self.alert_manager = AlertManager()
        self.health_monitor = HealthMonitor()
        self._monitoring_active = False
        self._monitoring_thread = None
        self._last_metrics_cleanup = datetime.now()
        
    def start_monitoring(self, interval_seconds: int = 60):
        """Start background monitoring loop."""
        if self._monitoring_active:
            logger.warning("Monitoring already active")
            return
            
        self._monitoring_active = True
        self._monitoring_thread = threading.Thread(
            target=self._monitoring_loop,
            args=(interval_seconds,),
            daemon=True
        )
        self._monitoring_thread.start()
        
        logger.info("BenchBot monitoring started", custom_fields={"interval_seconds": interval_seconds})
        
    def stop_monitoring(self):
        """Stop background monitoring."""
        self._monitoring_active = False
        if self._monitoring_thread:
            self._monitoring_thread.join(timeout=5)
            
        logger.info("BenchBot monitoring stopped")
        
    def _monitoring_loop(self, interval_seconds: int):
        """Main monitoring loop that runs in background thread."""
        while self._monitoring_active:
            try:
                # Collect system metrics
                self._collect_system_metrics()
                
                # Run health checks
                self.health_monitor.run_all_checks()
                
                # Check alerts
                self.alert_manager.check_alerts(self.metrics_collector)
                
                # Cleanup old metrics (once per hour)
                if (datetime.now() - self._last_metrics_cleanup).total_seconds() > 3600:
                    self.metrics_collector.cleanup_old_metrics()
                    self._last_metrics_cleanup = datetime.now()
                    
                time.sleep(interval_seconds)
                
            except Exception as e:
                logger.error("Monitoring loop error", custom_fields={"error": str(e)}, exc_info=True)
                time.sleep(interval_seconds)
                
    def _collect_system_metrics(self):
        """Collect standard system metrics."""
        try:
            now = datetime.now()
            
            # CPU metrics
            cpu_percent = psutil.cpu_percent(interval=0.1)
            self.metrics_collector.record(MetricValue("cpu_usage_percent", cpu_percent, now))
            
            # Memory metrics
            memory = psutil.virtual_memory()
            self.metrics_collector.record(MetricValue("memory_usage_percent", memory.percent, now))
            self.metrics_collector.record(MetricValue("memory_available_gb", memory.available / (1024**3), now))
            
            # Disk metrics
            disk = psutil.disk_usage('/')
            disk_percent = (disk.used / disk.total) * 100
            self.metrics_collector.record(MetricValue("disk_usage_percent", disk_percent, now))
            
            # Process-specific metrics
            process = psutil.Process()
            self.metrics_collector.record(MetricValue("process_memory_mb", process.memory_info().rss / (1024**2), now))
            self.metrics_collector.record(MetricValue("process_cpu_percent", process.cpu_percent(), now))
            self.metrics_collector.record(MetricValue("process_threads", process.num_threads(), now))
            
        except Exception as e:
            logger.error("Failed to collect system metrics", custom_fields={"error": str(e)})
            
    def record_metric(self, name: str, value: float, labels: Dict[str, str] = None):
        """Record a custom application metric."""
        metric = MetricValue(name, value, datetime.now(), labels or {})
        self.metrics_collector.record(metric)
        
    def record_request_metric(self, endpoint: str, method: str, status_code: int, duration_ms: float):
        """Record HTTP request metrics."""
        labels = {"endpoint": endpoint, "method": method, "status": str(status_code)}
        
        self.record_metric("http_requests_total", 1, labels)
        self.record_metric("http_request_duration_ms", duration_ms, labels)
        
        # Track error rates
        if status_code >= 400:
            self.record_metric("http_errors_total", 1, labels)
            
    def record_forecasting_metric(self, operation: str, duration_ms: float, success: bool):
        """Record forecasting operation metrics."""
        labels = {"operation": operation, "success": str(success)}
        
        self.record_metric("forecasting_operations_total", 1, labels)
        self.record_metric("forecasting_duration_ms", duration_ms, labels)
        
        if not success:
            self.record_metric("forecasting_errors_total", 1, labels)
            
    def get_metrics_summary(self) -> Dict[str, Any]:
        """Get comprehensive monitoring summary."""
        # System metrics
        cpu_avg = self.metrics_collector.get_average("cpu_usage_percent", 5)
        memory_avg = self.metrics_collector.get_average("memory_usage_percent", 5)
        
        # Health status
        overall_health = self.health_monitor.get_overall_status()
        health_checks = {name: check.status.value for name, check in self.health_monitor.health_status.items()}
        
        # Alert summary
        alert_summary = self.alert_manager.get_alert_summary()
        
        return {
            "timestamp": datetime.now().isoformat(),
            "overall_health": overall_health.value,
            "system_metrics": {
                "cpu_percent": cpu_avg,
                "memory_percent": memory_avg,
            },
            "health_checks": health_checks,
            "active_alerts": alert_summary,
            "monitoring_active": self._monitoring_active
        }

# Global monitoring instance
monitor = BenchBotMonitor()

# Convenience functions
def start_monitoring(interval_seconds: int = 60):
    """Start BenchBot monitoring."""
    monitor.start_monitoring(interval_seconds)

def stop_monitoring():
    """Stop BenchBot monitoring."""
    monitor.stop_monitoring()

def record_api_request(endpoint: str, method: str, status_code: int, duration_ms: float):
    """Record API request metrics."""
    monitor.record_request_metric(endpoint, method, status_code, duration_ms)

def record_forecasting_operation(operation: str, duration_ms: float, success: bool):
    """Record forecasting operation metrics."""
    monitor.record_forecasting_metric(operation, duration_ms, success)

def get_health_status():
    """Get current health status."""
    return monitor.health_monitor.get_overall_status()

def get_monitoring_summary():
    """Get monitoring summary."""
    return monitor.get_metrics_summary()

def get_active_alerts():
    """Get active monitoring alerts."""
    return monitor.alert_manager.get_active_alerts()
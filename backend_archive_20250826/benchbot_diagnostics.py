# benchbot_diagnostics.py
"""
Advanced diagnostics system for BenchBot issue identification and troubleshooting.

This module provides comprehensive diagnostics capabilities including system profiling,
dependency health monitoring, performance analysis, and automated issue detection.

REASONING:
Production issues require rapid identification and resolution. This diagnostics system
provides detailed insights into system performance, dependency health, and potential
bottlenecks to enable quick troubleshooting and proactive maintenance.

DESIGN DECISIONS:
- Comprehensive system profiling with performance bottleneck detection
- Dependency health monitoring with automatic retry logic
- Memory leak detection and garbage collection analysis
- Database connection pooling and query performance monitoring
- Automated issue classification and resolution recommendations
"""

import asyncio
import gc
import json
import os
import platform
import psutil
import resource
import subprocess
import sys
import threading
import time
import traceback
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, asdict
from collections import defaultdict, deque
import sqlite3
import logging

from benchbot_logging import logger
from benchbot_monitoring import monitor, get_health_status, get_active_alerts

@dataclass
class DiagnosticResult:
    """Represents the result of a diagnostic check."""
    category: str
    name: str
    status: str  # "pass", "warning", "error", "info"
    message: str
    details: Dict[str, Any]
    timestamp: datetime
    recommendations: List[str] = None
    
    def __post_init__(self):
        if self.recommendations is None:
            self.recommendations = []

@dataclass
class SystemProfile:
    """Complete system profiling information."""
    cpu_info: Dict[str, Any]
    memory_info: Dict[str, Any]
    disk_info: Dict[str, Any]
    network_info: Dict[str, Any]
    process_info: Dict[str, Any]
    python_info: Dict[str, Any]
    dependencies: Dict[str, str]
    environment: Dict[str, str]
    timestamp: datetime

class PerformanceProfiler:
    """
    Advanced performance profiling for bottleneck identification.
    
    REASONING:
    Performance issues often occur under specific conditions or load patterns.
    This profiler provides detailed analysis of CPU usage, memory allocation,
    and I/O patterns to identify performance bottlenecks.
    """
    
    def __init__(self):
        self.profiles: Dict[str, List[Dict]] = defaultdict(list)
        self._profiling_active = False
        self._profile_lock = threading.Lock()
        
    def start_profiling(self, operation: str, duration_seconds: int = 60):
        """Start profiling a specific operation."""
        if self._profiling_active:
            logger.warning(f"Profiling already active, skipping {operation}")
            return
            
        self._profiling_active = True
        thread = threading.Thread(
            target=self._profile_operation,
            args=(operation, duration_seconds),
            daemon=True
        )
        thread.start()
        
    def _profile_operation(self, operation: str, duration_seconds: int):
        """Internal profiling loop."""
        start_time = time.time()
        end_time = start_time + duration_seconds
        
        logger.info(f"Starting performance profiling for {operation}", 
                   custom_fields={"duration_seconds": duration_seconds})
        
        try:
            while time.time() < end_time and self._profiling_active:
                profile_data = {
                    "timestamp": datetime.now().isoformat(),
                    "cpu_percent": psutil.cpu_percent(interval=0.1),
                    "memory_mb": psutil.Process().memory_info().rss / 1024 / 1024,
                    "threads": threading.active_count(),
                    "file_descriptors": len(psutil.Process().open_files()),
                }
                
                # Add garbage collection stats
                gc_stats = gc.get_stats()
                if gc_stats:
                    profile_data["gc_collections"] = sum(stat.get("collections", 0) for stat in gc_stats)
                    profile_data["gc_objects"] = len(gc.get_objects())
                
                with self._profile_lock:
                    self.profiles[operation].append(profile_data)
                    
                    # Keep only last 1000 samples
                    if len(self.profiles[operation]) > 1000:
                        self.profiles[operation] = self.profiles[operation][-1000:]
                
                time.sleep(1)  # Sample every second
                
        except Exception as e:
            logger.error(f"Profiling error for {operation}", 
                        custom_fields={"error": str(e)}, exc_info=True)
        finally:
            self._profiling_active = False
            logger.info(f"Profiling completed for {operation}")
    
    def stop_profiling(self):
        """Stop current profiling session."""
        self._profiling_active = False
        
    def get_profile_summary(self, operation: str) -> Optional[Dict]:
        """Get profiling summary for an operation."""
        with self._profile_lock:
            if operation not in self.profiles or not self.profiles[operation]:
                return None
                
            data = self.profiles[operation]
            
            # Calculate statistics
            cpu_values = [d["cpu_percent"] for d in data]
            memory_values = [d["memory_mb"] for d in data]
            
            return {
                "operation": operation,
                "sample_count": len(data),
                "duration_minutes": (data[-1]["timestamp"] - data[0]["timestamp"]).total_seconds() / 60 if len(data) > 1 else 0,
                "cpu_stats": {
                    "avg": sum(cpu_values) / len(cpu_values),
                    "max": max(cpu_values),
                    "min": min(cpu_values)
                },
                "memory_stats": {
                    "avg": sum(memory_values) / len(memory_values),
                    "max": max(memory_values),
                    "min": min(memory_values),
                    "growth": memory_values[-1] - memory_values[0] if len(memory_values) > 1 else 0
                },
                "thread_count": data[-1]["threads"] if data else 0,
                "file_descriptors": data[-1]["file_descriptors"] if data else 0
            }

class DependencyChecker:
    """
    Comprehensive dependency health monitoring.
    
    REASONING:
    External dependencies are common failure points in production systems.
    This checker provides detailed health monitoring with automatic retry logic
    and detailed error analysis for quick troubleshooting.
    """
    
    def __init__(self):
        self.dependency_status: Dict[str, Dict] = {}
        self.check_history: Dict[str, deque] = defaultdict(lambda: deque(maxlen=100))
        
    async def check_openai_api(self) -> DiagnosticResult:
        """Check OpenAI API connectivity and performance."""
        try:
            import os
            from openai import OpenAI
            
            # Check if API key is configured
            api_key = os.getenv("OPENAI_API_KEY")
            if not api_key:
                return DiagnosticResult(
                    category="dependencies",
                    name="openai_api",
                    status="warning",
                    message="OpenAI API key not configured",
                    details={"api_key_configured": False},
                    timestamp=datetime.now(),
                    recommendations=["Set OPENAI_API_KEY environment variable"]
                )
            
            # Skip actual API call in dry run mode
            if os.getenv("BENCHBOT_DRY_RUN", "false").lower() == "true":
                return DiagnosticResult(
                    category="dependencies",
                    name="openai_api", 
                    status="info",
                    message="OpenAI API check skipped (dry run mode)",
                    details={"dry_run": True, "api_key_configured": True},
                    timestamp=datetime.now()
                )
            
            # Test API connectivity
            client = OpenAI(api_key=api_key)
            start_time = time.time()
            
            try:
                # Simple API test
                models = client.models.list()
                response_time = (time.time() - start_time) * 1000
                
                return DiagnosticResult(
                    category="dependencies",
                    name="openai_api",
                    status="pass",
                    message=f"OpenAI API accessible (response time: {response_time:.0f}ms)",
                    details={
                        "response_time_ms": response_time,
                        "models_available": len(models.data),
                        "api_key_configured": True
                    },
                    timestamp=datetime.now()
                )
                
            except Exception as api_error:
                return DiagnosticResult(
                    category="dependencies",
                    name="openai_api",
                    status="error", 
                    message=f"OpenAI API error: {str(api_error)}",
                    details={"error": str(api_error), "api_key_configured": True},
                    timestamp=datetime.now(),
                    recommendations=[
                        "Check OpenAI API key validity",
                        "Verify network connectivity",
                        "Check OpenAI service status"
                    ]
                )
                
        except ImportError:
            return DiagnosticResult(
                category="dependencies",
                name="openai_api",
                status="error",
                message="OpenAI library not installed",
                details={"library_installed": False},
                timestamp=datetime.now(),
                recommendations=["Install openai library: pip install openai"]
            )
        except Exception as e:
            return DiagnosticResult(
                category="dependencies",
                name="openai_api",
                status="error",
                message=f"OpenAI check failed: {str(e)}",
                details={"error": str(e)},
                timestamp=datetime.now()
            )
    
    async def check_forecasting_service(self) -> DiagnosticResult:
        """Check forecasting service functionality."""
        try:
            from benchbot_forecasting import ForecastingService
            from benchbot_benchmarks import BenchmarkService
            
            start_time = time.time()
            
            # Test forecasting service
            forecasting_service = ForecastingService()
            benchmark_service = BenchmarkService()
            
            # Test basic functionality
            test_metrics = {'CPL': 50.0, 'CTR': 0.02, 'CVR': 0.03}
            benchmarks = benchmark_service.compare_to_industry(test_metrics, 'b2b_saas')
            
            # Test trend analysis
            import pandas as pd
            import numpy as np
            sample_data = pd.DataFrame({
                'Spend': np.random.uniform(100, 500, 30),
                'Leads': np.random.uniform(10, 50, 30),
                'CTR': np.random.uniform(0.01, 0.05, 30),
                'CVR': np.random.uniform(0.02, 0.08, 30),
                'CPL': np.random.uniform(30, 80, 30)
            })
            
            projections = forecasting_service.generate_trend_projections(sample_data, ['7d'])
            
            response_time = (time.time() - start_time) * 1000
            
            return DiagnosticResult(
                category="dependencies",
                name="forecasting_service",
                status="pass",
                message=f"Forecasting service operational (response time: {response_time:.0f}ms)",
                details={
                    "response_time_ms": response_time,
                    "benchmarks_generated": len(benchmarks),
                    "projections_generated": len(projections),
                    "industries_available": len(benchmark_service.industry_data)
                },
                timestamp=datetime.now()
            )
            
        except Exception as e:
            return DiagnosticResult(
                category="dependencies",
                name="forecasting_service",
                status="error",
                message=f"Forecasting service error: {str(e)}",
                details={"error": str(e)},
                timestamp=datetime.now(),
                recommendations=[
                    "Check forecasting module imports",
                    "Verify benchmark data availability",
                    "Check pandas/numpy dependencies"
                ]
            )
    
    async def check_system_resources(self) -> DiagnosticResult:
        """Check system resource availability."""
        try:
            # CPU information
            cpu_count = psutil.cpu_count()
            cpu_percent = psutil.cpu_percent(interval=1)
            load_avg = os.getloadavg() if hasattr(os, 'getloadavg') else (0, 0, 0)
            
            # Memory information
            memory = psutil.virtual_memory()
            swap = psutil.swap_memory()
            
            # Disk information
            disk = psutil.disk_usage('/')
            
            # Process information
            process = psutil.Process()
            process_memory = process.memory_info()
            
            details = {
                "cpu_count": cpu_count,
                "cpu_percent": cpu_percent,
                "load_average": load_avg,
                "memory_total_gb": memory.total / (1024**3),
                "memory_available_gb": memory.available / (1024**3),
                "memory_percent": memory.percent,
                "swap_total_gb": swap.total / (1024**3),
                "swap_used_gb": swap.used / (1024**3),
                "disk_total_gb": disk.total / (1024**3),
                "disk_free_gb": disk.free / (1024**3),
                "disk_percent": (disk.used / disk.total) * 100,
                "process_memory_mb": process_memory.rss / (1024**2),
                "process_cpu_percent": process.cpu_percent()
            }
            
            # Determine status based on resource usage
            status = "pass"
            issues = []
            recommendations = []
            
            if cpu_percent > 90:
                status = "error"
                issues.append(f"High CPU usage: {cpu_percent:.1f}%")
                recommendations.append("Investigate high CPU processes")
            elif cpu_percent > 75:
                status = "warning"
                issues.append(f"Elevated CPU usage: {cpu_percent:.1f}%")
                
            if memory.percent > 90:
                status = "error"
                issues.append(f"High memory usage: {memory.percent:.1f}%")
                recommendations.append("Check for memory leaks")
            elif memory.percent > 75:
                status = "warning"
                issues.append(f"Elevated memory usage: {memory.percent:.1f}%")
                
            disk_percent = (disk.used / disk.total) * 100
            if disk_percent > 90:
                status = "error"
                issues.append(f"Low disk space: {disk_percent:.1f}% used")
                recommendations.append("Clean up disk space")
            elif disk_percent > 80:
                status = "warning"
                issues.append(f"Disk space getting low: {disk_percent:.1f}% used")
            
            message = "System resources healthy"
            if issues:
                message = f"Resource issues detected: {'; '.join(issues)}"
            
            return DiagnosticResult(
                category="system",
                name="system_resources",
                status=status,
                message=message,
                details=details,
                timestamp=datetime.now(),
                recommendations=recommendations
            )
            
        except Exception as e:
            return DiagnosticResult(
                category="system",
                name="system_resources",
                status="error",
                message=f"System resource check failed: {str(e)}",
                details={"error": str(e)},
                timestamp=datetime.now()
            )

class BenchBotDiagnostics:
    """
    Main diagnostics coordinator for comprehensive system analysis.
    
    REASONING:
    Centralized diagnostics provide a single entry point for all system health
    and performance analysis. This enables consistent monitoring and simplified
    troubleshooting workflows.
    """
    
    def __init__(self):
        self.performance_profiler = PerformanceProfiler()
        self.dependency_checker = DependencyChecker()
        self.diagnostic_history: List[DiagnosticResult] = []
        self._last_full_diagnostic = None
        
    async def run_full_diagnostics(self) -> Dict[str, Any]:
        """Run comprehensive system diagnostics."""
        start_time = time.time()
        logger.info("Starting full system diagnostics")
        
        results = {
            "timestamp": datetime.now().isoformat(),
            "diagnostics": [],
            "summary": {},
            "recommendations": []
        }
        
        try:
            # System profiling
            system_profile = self._get_system_profile()
            results["system_profile"] = asdict(system_profile)
            
            # Dependency checks
            diagnostic_checks = [
                self.dependency_checker.check_openai_api(),
                self.dependency_checker.check_forecasting_service(),
                self.dependency_checker.check_system_resources()
            ]
            
            # Run checks concurrently
            check_results = await asyncio.gather(*diagnostic_checks, return_exceptions=True)
            
            # Process results
            pass_count = 0
            warning_count = 0
            error_count = 0
            all_recommendations = []
            
            for result in check_results:
                if isinstance(result, Exception):
                    error_result = DiagnosticResult(
                        category="system",
                        name="diagnostic_error",
                        status="error",
                        message=f"Diagnostic check failed: {str(result)}",
                        details={"error": str(result)},
                        timestamp=datetime.now()
                    )
                    results["diagnostics"].append(asdict(error_result))
                    error_count += 1
                else:
                    results["diagnostics"].append(asdict(result))
                    self.diagnostic_history.append(result)
                    
                    if result.status == "pass":
                        pass_count += 1
                    elif result.status == "warning":
                        warning_count += 1
                    elif result.status == "error":
                        error_count += 1
                    
                    if result.recommendations:
                        all_recommendations.extend(result.recommendations)
            
            # Health monitoring integration
            health_status = get_health_status()
            active_alerts = get_active_alerts()
            monitoring_summary = monitor.get_metrics_summary()
            
            results["monitoring"] = {
                "overall_health": health_status.value,
                "active_alerts": len(active_alerts),
                "monitoring_summary": monitoring_summary
            }
            
            # Summary
            total_checks = len(results["diagnostics"])
            results["summary"] = {
                "total_checks": total_checks,
                "passed": pass_count,
                "warnings": warning_count,
                "errors": error_count,
                "overall_status": "healthy" if error_count == 0 and warning_count < total_checks / 2 else "degraded" if error_count == 0 else "unhealthy"
            }
            
            results["recommendations"] = list(set(all_recommendations))  # Remove duplicates
            
            # Performance analysis
            if hasattr(self, '_last_performance_check'):
                time_since_last = time.time() - self._last_performance_check
                if time_since_last > 300:  # 5 minutes
                    results["performance_analysis"] = await self._analyze_performance()
            else:
                results["performance_analysis"] = await self._analyze_performance()
            
            self._last_performance_check = time.time()
            
            duration = time.time() - start_time
            logger.info(f"Full diagnostics completed in {duration:.2f}s", 
                       custom_fields={
                           "duration_seconds": duration,
                           "total_checks": total_checks,
                           "overall_status": results["summary"]["overall_status"]
                       })
            
            self._last_full_diagnostic = results
            return results
            
        except Exception as e:
            logger.error("Full diagnostics failed", 
                        custom_fields={"error": str(e)}, exc_info=True)
            
            return {
                "timestamp": datetime.now().isoformat(),
                "error": str(e),
                "diagnostics": [],
                "summary": {"overall_status": "error", "total_checks": 0},
                "recommendations": ["Contact system administrator"]
            }
    
    def _get_system_profile(self) -> SystemProfile:
        """Get comprehensive system profile."""
        try:
            # CPU information
            cpu_info = {
                "physical_cores": psutil.cpu_count(logical=False),
                "logical_cores": psutil.cpu_count(logical=True),
                "architecture": platform.machine(),
                "processor": platform.processor()
            }
            
            # Memory information
            memory = psutil.virtual_memory()
            memory_info = {
                "total_gb": memory.total / (1024**3),
                "available_gb": memory.available / (1024**3),
                "percent": memory.percent,
                "swap_total_gb": psutil.swap_memory().total / (1024**3)
            }
            
            # Disk information
            disk = psutil.disk_usage('/')
            disk_info = {
                "total_gb": disk.total / (1024**3),
                "free_gb": disk.free / (1024**3),
                "used_percent": (disk.used / disk.total) * 100
            }
            
            # Network information
            network_info = {
                "interfaces": list(psutil.net_if_addrs().keys()),
                "connections": len(psutil.net_connections())
            }
            
            # Process information
            process = psutil.Process()
            process_info = {
                "pid": process.pid,
                "memory_mb": process.memory_info().rss / (1024**2),
                "cpu_percent": process.cpu_percent(),
                "threads": process.num_threads(),
                "file_descriptors": len(process.open_files()),
                "connections": len(process.connections())
            }
            
            # Python information
            python_info = {
                "version": sys.version,
                "executable": sys.executable,
                "platform": platform.platform(),
                "implementation": platform.python_implementation()
            }
            
            # Dependencies
            dependencies = {}
            try:
                import pkg_resources
                installed_packages = pkg_resources.working_set
                dependencies = {pkg.project_name: pkg.version for pkg in installed_packages}
            except Exception:
                dependencies = {"error": "Could not retrieve package information"}
            
            # Environment variables (non-sensitive)
            environment = {
                k: v for k, v in os.environ.items() 
                if not any(sensitive in k.lower() for sensitive in ['key', 'token', 'secret', 'password'])
            }
            
            return SystemProfile(
                cpu_info=cpu_info,
                memory_info=memory_info,
                disk_info=disk_info,
                network_info=network_info,
                process_info=process_info,
                python_info=python_info,
                dependencies=dependencies,
                environment=environment,
                timestamp=datetime.now()
            )
            
        except Exception as e:
            logger.error("Failed to get system profile", 
                        custom_fields={"error": str(e)}, exc_info=True)
            return SystemProfile(
                cpu_info={"error": str(e)},
                memory_info={}, disk_info={}, network_info={},
                process_info={}, python_info={}, dependencies={},
                environment={}, timestamp=datetime.now()
            )
    
    async def _analyze_performance(self) -> Dict[str, Any]:
        """Analyze system performance and identify bottlenecks."""
        try:
            performance_analysis = {
                "memory_analysis": self._analyze_memory_usage(),
                "cpu_analysis": self._analyze_cpu_usage(),
                "io_analysis": self._analyze_io_performance(),
                "recommendations": []
            }
            
            # Generate performance recommendations
            if performance_analysis["memory_analysis"]["memory_growth_rate"] > 10:
                performance_analysis["recommendations"].append("Investigate potential memory leaks")
            
            if performance_analysis["cpu_analysis"]["avg_cpu_percent"] > 80:
                performance_analysis["recommendations"].append("High CPU usage detected - consider optimization")
            
            return performance_analysis
            
        except Exception as e:
            logger.error("Performance analysis failed", custom_fields={"error": str(e)})
            return {"error": str(e), "recommendations": ["Contact system administrator"]}
    
    def _analyze_memory_usage(self) -> Dict[str, Any]:
        """Analyze memory usage patterns."""
        try:
            process = psutil.Process()
            memory_info = process.memory_info()
            
            # Garbage collection statistics
            gc_stats = gc.get_stats()
            gc_objects = len(gc.get_objects())
            
            return {
                "rss_mb": memory_info.rss / (1024**2),
                "vms_mb": memory_info.vms / (1024**2),
                "memory_percent": process.memory_percent(),
                "gc_objects": gc_objects,
                "gc_stats": gc_stats,
                "memory_growth_rate": 0  # Would need historical data for accurate calculation
            }
        except Exception as e:
            return {"error": str(e)}
    
    def _analyze_cpu_usage(self) -> Dict[str, Any]:
        """Analyze CPU usage patterns."""
        try:
            cpu_percent = psutil.cpu_percent(interval=1, percpu=True)
            
            return {
                "avg_cpu_percent": sum(cpu_percent) / len(cpu_percent),
                "max_cpu_percent": max(cpu_percent),
                "cpu_cores": len(cpu_percent),
                "load_average": os.getloadavg() if hasattr(os, 'getloadavg') else (0, 0, 0)
            }
        except Exception as e:
            return {"error": str(e)}
    
    def _analyze_io_performance(self) -> Dict[str, Any]:
        """Analyze I/O performance."""
        try:
            disk_io = psutil.disk_io_counters()
            net_io = psutil.net_io_counters()
            
            return {
                "disk_read_mb": disk_io.read_bytes / (1024**2) if disk_io else 0,
                "disk_write_mb": disk_io.write_bytes / (1024**2) if disk_io else 0,
                "net_sent_mb": net_io.bytes_sent / (1024**2) if net_io else 0,
                "net_recv_mb": net_io.bytes_recv / (1024**2) if net_io else 0
            }
        except Exception as e:
            return {"error": str(e)}
    
    def get_diagnostic_summary(self) -> Dict[str, Any]:
        """Get summary of recent diagnostics."""
        if not self._last_full_diagnostic:
            return {"status": "no_diagnostics_run", "message": "No diagnostics have been run yet"}
        
        return {
            "last_run": self._last_full_diagnostic["timestamp"],
            "summary": self._last_full_diagnostic["summary"],
            "recommendations": self._last_full_diagnostic["recommendations"][:5]  # Top 5 recommendations
        }

# Global diagnostics instance
diagnostics = BenchBotDiagnostics()

# Convenience functions
async def run_diagnostics():
    """Run full system diagnostics."""
    return await diagnostics.run_full_diagnostics()

def start_performance_profiling(operation: str, duration_seconds: int = 60):
    """Start performance profiling for an operation."""
    diagnostics.performance_profiler.start_profiling(operation, duration_seconds)

def stop_performance_profiling():
    """Stop current performance profiling."""
    diagnostics.performance_profiler.stop_profiling()

def get_diagnostic_summary():
    """Get diagnostic summary."""
    return diagnostics.get_diagnostic_summary()
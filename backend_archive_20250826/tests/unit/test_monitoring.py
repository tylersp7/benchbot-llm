"""
Unit tests for BenchBot monitoring and logging functionality.

Tests cover:
- Metrics collection and aggregation
- Performance monitoring
- Error tracking and alerting
- Log formatting and structured logging
- Memory and resource usage monitoring
"""

import pytest
import logging
import time
import json
from datetime import datetime
from unittest.mock import Mock, patch, MagicMock
from io import StringIO

# Try to import monitoring modules
try:
    from benchbot_monitoring import PerformanceMonitor, ErrorTracker, ResourceMonitor, MetricsCollector
    MONITORING_AVAILABLE = True
except ImportError:
    MONITORING_AVAILABLE = False

try:
    from benchbot_logging import StructuredLogger, setup_logging, LogFormatter
    LOGGING_AVAILABLE = True
except ImportError:
    LOGGING_AVAILABLE = False


class TestMetricsCollection:
    """Test metrics collection functionality."""
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_metrics_collector_initialization(self):
        """Test MetricsCollector initialization."""
        collector = MetricsCollector()
        assert collector is not None
        assert hasattr(collector, 'record_metric')
        assert hasattr(collector, 'get_metrics')
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_record_and_retrieve_metrics(self):
        """Test recording and retrieving metrics."""
        collector = MetricsCollector()
        
        # Record various types of metrics
        collector.record_metric("api_requests", 1, tags={"endpoint": "/api/generate-report"})
        collector.record_metric("response_time", 1.25, tags={"endpoint": "/api/generate-report"})
        collector.record_metric("memory_usage", 256.5, tags={"component": "pdf_generation"})
        
        metrics = collector.get_metrics()
        
        assert "api_requests" in metrics
        assert "response_time" in metrics
        assert "memory_usage" in metrics
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_metrics_aggregation(self):
        """Test metrics aggregation functionality."""
        collector = MetricsCollector()
        
        # Record multiple values for same metric
        for i in range(10):
            collector.record_metric("processing_time", i * 0.1, tags={"operation": "forecasting"})
        
        metrics = collector.get_metrics()
        processing_metrics = metrics.get("processing_time", [])
        
        assert len(processing_metrics) == 10
        
        # Test aggregation functions
        aggregated = collector.aggregate_metrics("processing_time", aggregations=["mean", "p95", "count"])
        
        assert "mean" in aggregated
        assert "p95" in aggregated
        assert "count" in aggregated
        assert aggregated["count"] == 10
    
    def test_mock_metrics_collection(self):
        """Test metrics collection with mock objects when monitoring unavailable."""
        # Create mock metrics collector
        mock_collector = Mock()
        mock_collector.record_metric.return_value = None
        mock_collector.get_metrics.return_value = {
            "api_requests": [1, 1, 1],
            "response_time": [0.5, 1.2, 0.8],
            "errors": [0, 0, 1]
        }
        
        # Test recording metrics
        mock_collector.record_metric("test_metric", 1.0)
        mock_collector.record_metric.assert_called_with("test_metric", 1.0)
        
        # Test retrieving metrics
        metrics = mock_collector.get_metrics()
        assert "api_requests" in metrics
        assert len(metrics["api_requests"]) == 3


class TestPerformanceMonitoring:
    """Test performance monitoring functionality."""
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_performance_monitor_initialization(self):
        """Test PerformanceMonitor initialization."""
        monitor = PerformanceMonitor()
        assert monitor is not None
        assert hasattr(monitor, 'start_timer')
        assert hasattr(monitor, 'end_timer')
        assert hasattr(monitor, 'get_stats')
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_timing_operations(self):
        """Test timing of operations."""
        monitor = PerformanceMonitor()
        
        # Start timer
        monitor.start_timer("test_operation")
        
        # Simulate work
        time.sleep(0.1)
        
        # End timer
        duration = monitor.end_timer("test_operation")
        
        assert duration >= 0.1
        assert duration < 0.2  # Should be close to sleep time
        
        # Check stats
        stats = monitor.get_stats()
        assert "test_operation" in stats
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_nested_timers(self):
        """Test nested timing operations."""
        monitor = PerformanceMonitor()
        
        monitor.start_timer("outer_operation")
        time.sleep(0.05)
        
        monitor.start_timer("inner_operation")
        time.sleep(0.05)
        inner_duration = monitor.end_timer("inner_operation")
        
        time.sleep(0.05)
        outer_duration = monitor.end_timer("outer_operation")
        
        assert inner_duration >= 0.04
        assert outer_duration >= 0.14
        assert outer_duration > inner_duration
    
    def test_mock_performance_monitoring(self):
        """Test performance monitoring with mock objects."""
        mock_monitor = Mock()
        mock_monitor.start_timer.return_value = None
        mock_monitor.end_timer.return_value = 1.25
        mock_monitor.get_stats.return_value = {
            "operations": {
                "test_op": {"count": 5, "avg_time": 1.2, "total_time": 6.0}
            }
        }
        
        # Test timer methods
        mock_monitor.start_timer("test_op")
        duration = mock_monitor.end_timer("test_op")
        
        assert duration == 1.25
        mock_monitor.start_timer.assert_called_with("test_op")
        mock_monitor.end_timer.assert_called_with("test_op")


class TestErrorTracking:
    """Test error tracking and alerting."""
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_error_tracker_initialization(self):
        """Test ErrorTracker initialization."""
        tracker = ErrorTracker()
        assert tracker is not None
        assert hasattr(tracker, 'record_error')
        assert hasattr(tracker, 'get_error_stats')
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_error_recording(self):
        """Test error recording functionality."""
        tracker = ErrorTracker()
        
        # Record different types of errors
        tracker.record_error("ValidationError", "Invalid CSV format", context={"endpoint": "/api/generate-report"})
        tracker.record_error("TimeoutError", "Chart generation timed out", context={"operation": "chart_generation"})
        tracker.record_error("OpenAIError", "API rate limit exceeded", context={"model": "gpt-4o-mini"})
        
        stats = tracker.get_error_stats()
        
        assert stats["total_errors"] == 3
        assert "ValidationError" in stats["error_types"]
        assert "TimeoutError" in stats["error_types"]
        assert "OpenAIError" in stats["error_types"]
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_error_alerting_thresholds(self):
        """Test error alerting based on thresholds."""
        tracker = ErrorTracker(alert_threshold=3)
        
        # Record errors below threshold
        for i in range(2):
            tracker.record_error("TestError", f"Error {i}")
        
        assert not tracker.should_alert()
        
        # Cross threshold
        tracker.record_error("TestError", "Error 3")
        
        assert tracker.should_alert()
    
    def test_mock_error_tracking(self):
        """Test error tracking with mock objects."""
        mock_tracker = Mock()
        mock_tracker.record_error.return_value = None
        mock_tracker.get_error_stats.return_value = {
            "total_errors": 5,
            "error_types": {
                "ValidationError": 3,
                "TimeoutError": 2
            },
            "recent_errors": []
        }
        
        # Test error recording
        mock_tracker.record_error("TestError", "Test message")
        mock_tracker.record_error.assert_called_with("TestError", "Test message")
        
        # Test stats retrieval
        stats = mock_tracker.get_error_stats()
        assert stats["total_errors"] == 5


class TestResourceMonitoring:
    """Test system resource monitoring."""
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_resource_monitor_initialization(self):
        """Test ResourceMonitor initialization."""
        monitor = ResourceMonitor()
        assert monitor is not None
        assert hasattr(monitor, 'get_memory_usage')
        assert hasattr(monitor, 'get_cpu_usage')
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_memory_usage_monitoring(self):
        """Test memory usage monitoring."""
        monitor = ResourceMonitor()
        
        memory_stats = monitor.get_memory_usage()
        
        assert "current_mb" in memory_stats
        assert "peak_mb" in memory_stats
        assert memory_stats["current_mb"] > 0
        assert memory_stats["peak_mb"] >= memory_stats["current_mb"]
    
    @pytest.mark.skipif(not MONITORING_AVAILABLE, reason="Monitoring modules not available")
    def test_cpu_usage_monitoring(self):
        """Test CPU usage monitoring."""
        monitor = ResourceMonitor()
        
        cpu_stats = monitor.get_cpu_usage()
        
        assert "current_percent" in cpu_stats
        assert "average_percent" in cpu_stats
        assert 0 <= cpu_stats["current_percent"] <= 100
    
    def test_mock_resource_monitoring(self):
        """Test resource monitoring with mock objects."""
        mock_monitor = Mock()
        mock_monitor.get_memory_usage.return_value = {
            "current_mb": 256.5,
            "peak_mb": 512.0,
            "available_mb": 1024.0
        }
        mock_monitor.get_cpu_usage.return_value = {
            "current_percent": 25.5,
            "average_percent": 22.3
        }
        
        memory_stats = mock_monitor.get_memory_usage()
        cpu_stats = mock_monitor.get_cpu_usage()
        
        assert memory_stats["current_mb"] == 256.5
        assert cpu_stats["current_percent"] == 25.5


class TestStructuredLogging:
    """Test structured logging functionality."""
    
    @pytest.mark.skipif(not LOGGING_AVAILABLE, reason="Logging modules not available")
    def test_structured_logger_initialization(self):
        """Test StructuredLogger initialization."""
        logger = StructuredLogger("test_logger")
        assert logger is not None
        assert hasattr(logger, 'info')
        assert hasattr(logger, 'error')
        assert hasattr(logger, 'warning')
    
    @pytest.mark.skipif(not LOGGING_AVAILABLE, reason="Logging modules not available")
    def test_structured_log_formatting(self):
        """Test structured log message formatting."""
        # Capture log output
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        
        logger = StructuredLogger("test")
        logger.add_handler(handler)
        
        # Log structured message
        logger.info("Processing report", {
            "client_name": "Test Client",
            "processing_time": 2.5,
            "metrics_count": 15
        })
        
        log_output = log_capture.getvalue()
        
        # Should contain structured data
        assert "Test Client" in log_output
        assert "processing_time" in log_output
        assert "metrics_count" in log_output
    
    def test_standard_logging_behavior(self):
        """Test standard Python logging behavior."""
        # Test with standard logger (fallback)
        logger = logging.getLogger("benchbot_test")
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        
        # Log messages
        logger.info("Test info message")
        logger.warning("Test warning message")
        logger.error("Test error message")
        
        log_output = log_capture.getvalue()
        
        assert "Test info message" in log_output
        assert "Test warning message" in log_output
        assert "Test error message" in log_output
    
    def test_log_level_filtering(self):
        """Test log level filtering."""
        logger = logging.getLogger("benchbot_level_test")
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        logger.addHandler(handler)
        logger.setLevel(logging.WARNING)  # Only WARNING and above
        
        logger.debug("Debug message")  # Should be filtered
        logger.info("Info message")    # Should be filtered
        logger.warning("Warning message")  # Should appear
        logger.error("Error message")     # Should appear
        
        log_output = log_capture.getvalue()
        
        assert "Debug message" not in log_output
        assert "Info message" not in log_output
        assert "Warning message" in log_output
        assert "Error message" in log_output


class TestBusinessMetricsMonitoring:
    """Test business-specific metrics monitoring."""
    
    def test_kpi_calculation_monitoring(self, sample_kpis):
        """Test monitoring of KPI calculation performance."""
        k_cur, k_prev = sample_kpis
        
        # Simulate monitoring KPI calculations
        start_time = time.time()
        
        # Test that KPIs are calculated correctly
        assert k_cur['Spend'] > 0
        assert k_cur['CTR'] > 0
        assert k_cur['CVR'] > 0
        assert k_cur['CPL'] > 0
        
        end_time = time.time()
        calculation_time = end_time - start_time
        
        # KPI calculations should be fast
        assert calculation_time < 0.1
    
    def test_forecasting_performance_monitoring(self, sample_csv_data):
        """Test monitoring of forecasting performance."""
        from benchbot_forecasting import ForecastingService
        
        service = ForecastingService()
        
        start_time = time.time()
        projections = service.generate_trend_projections(sample_csv_data, ["7d", "30d"])
        end_time = time.time()
        
        forecasting_time = end_time - start_time
        
        # Should complete reasonably quickly
        assert forecasting_time < 5.0
        assert len(projections) > 0
    
    def test_pdf_generation_monitoring(self, sample_report):
        """Test monitoring of PDF generation performance."""
        from benchbot_api import build_pdf
        
        start_time = time.time()
        pdf_bytes = build_pdf(sample_report)
        end_time = time.time()
        
        generation_time = end_time - start_time
        pdf_size = len(pdf_bytes)
        
        # Monitor PDF generation metrics
        assert generation_time < 3.0  # Should complete within 3 seconds
        assert pdf_size > 1000  # Should generate substantial content
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_memory_usage_tracking(self):
        """Test memory usage tracking during operations."""
        import psutil
        import os
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Simulate memory-intensive operations
        large_data = [i for i in range(100000)]
        processed_data = [x * 2 for x in large_data]
        
        peak_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Clean up
        del large_data
        del processed_data
        import gc
        gc.collect()
        
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Memory should have increased during processing
        assert peak_memory > initial_memory
        # Memory should be released after cleanup (with some tolerance)
        memory_leak = final_memory - initial_memory
        assert memory_leak < 50  # Less than 50MB permanent increase


class TestAlertingSystem:
    """Test alerting and notification system."""
    
    def test_threshold_based_alerts(self):
        """Test threshold-based alerting."""
        # Mock alert system
        class MockAlertSystem:
            def __init__(self):
                self.alerts = []
                self.thresholds = {
                    "error_rate": 0.05,  # 5%
                    "response_time": 5.0,  # 5 seconds
                    "memory_usage": 1000  # 1GB
                }
            
            def check_threshold(self, metric_name, value):
                threshold = self.thresholds.get(metric_name)
                if threshold and value > threshold:
                    alert = f"ALERT: {metric_name} exceeded threshold ({value} > {threshold})"
                    self.alerts.append(alert)
                    return True
                return False
        
        alert_system = MockAlertSystem()
        
        # Test normal values (no alerts)
        assert not alert_system.check_threshold("error_rate", 0.02)
        assert not alert_system.check_threshold("response_time", 2.0)
        
        # Test threshold violations (should trigger alerts)
        assert alert_system.check_threshold("error_rate", 0.08)
        assert alert_system.check_threshold("response_time", 8.0)
        
        # Verify alerts were recorded
        assert len(alert_system.alerts) == 2
        assert "error_rate" in alert_system.alerts[0]
        assert "response_time" in alert_system.alerts[1]
    
    def test_alert_rate_limiting(self):
        """Test alert rate limiting to prevent spam."""
        class MockRateLimitedAlerts:
            def __init__(self, rate_limit_seconds=60):
                self.last_alert_time = {}
                self.rate_limit = rate_limit_seconds
                self.alerts_sent = []
            
            def send_alert(self, alert_type, message):
                now = time.time()
                last_sent = self.last_alert_time.get(alert_type, 0)
                
                if now - last_sent >= self.rate_limit:
                    self.alerts_sent.append((alert_type, message, now))
                    self.last_alert_time[alert_type] = now
                    return True
                return False
        
        alert_system = MockRateLimitedAlerts(rate_limit_seconds=1)
        
        # First alert should go through
        assert alert_system.send_alert("high_error_rate", "Error rate exceeded")
        assert len(alert_system.alerts_sent) == 1
        
        # Immediate second alert should be rate limited
        assert not alert_system.send_alert("high_error_rate", "Error rate still high")
        assert len(alert_system.alerts_sent) == 1
        
        # After rate limit period, should go through
        time.sleep(1.1)
        assert alert_system.send_alert("high_error_rate", "Error rate still problematic")
        assert len(alert_system.alerts_sent) == 2


class TestLoggingConfiguration:
    """Test logging configuration and setup."""
    
    def test_logging_setup(self):
        """Test basic logging setup."""
        # Test logger configuration
        test_logger = logging.getLogger("benchbot_test_setup")
        
        # Configure logger
        test_logger.setLevel(logging.INFO)
        
        # Add test handler
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
        handler.setFormatter(formatter)
        test_logger.addHandler(handler)
        
        # Test logging
        test_logger.info("Test info message")
        test_logger.error("Test error message")
        
        log_output = log_capture.getvalue()
        
        assert "Test info message" in log_output
        assert "Test error message" in log_output
        assert "INFO" in log_output
        assert "ERROR" in log_output
    
    def test_json_log_formatting(self):
        """Test JSON log formatting for structured logging."""
        class JSONFormatter(logging.Formatter):
            def format(self, record):
                log_entry = {
                    "timestamp": datetime.fromtimestamp(record.created).isoformat(),
                    "level": record.levelname,
                    "logger": record.name,
                    "message": record.getMessage()
                }
                
                # Add extra fields if present
                if hasattr(record, 'client_name'):
                    log_entry["client_name"] = record.client_name
                if hasattr(record, 'processing_time'):
                    log_entry["processing_time"] = record.processing_time
                
                return json.dumps(log_entry)
        
        # Setup logger with JSON formatter
        test_logger = logging.getLogger("json_test")
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        handler.setFormatter(JSONFormatter())
        test_logger.addHandler(handler)
        test_logger.setLevel(logging.INFO)
        
        # Log with extra fields
        log_record = logging.LogRecord(
            name="json_test",
            level=logging.INFO,
            pathname="",
            lineno=0,
            msg="Processing report for client",
            args=(),
            exc_info=None
        )
        log_record.client_name = "Test Client"
        log_record.processing_time = 2.5
        
        test_logger.handle(log_record)
        
        log_output = log_capture.getvalue().strip()
        log_data = json.loads(log_output)
        
        assert log_data["level"] == "INFO"
        assert log_data["client_name"] == "Test Client"
        assert log_data["processing_time"] == 2.5
    
    def test_log_filtering_by_component(self):
        """Test filtering logs by component."""
        # Setup loggers for different components
        api_logger = logging.getLogger("benchbot.api")
        forecasting_logger = logging.getLogger("benchbot.forecasting")
        pdf_logger = logging.getLogger("benchbot.pdf")
        
        log_capture = StringIO()
        handler = logging.StreamHandler(log_capture)
        
        # Add handler to all loggers
        for logger in [api_logger, forecasting_logger, pdf_logger]:
            logger.addHandler(handler)
            logger.setLevel(logging.INFO)
        
        # Log from different components
        api_logger.info("API request processed")
        forecasting_logger.info("Forecast generated")
        pdf_logger.info("PDF created")
        
        log_output = log_capture.getvalue()
        
        assert "API request processed" in log_output
        assert "Forecast generated" in log_output
        assert "PDF created" in log_output
        assert "benchbot.api" in log_output
        assert "benchbot.forecasting" in log_output


@pytest.mark.integration
class TestMonitoringIntegration:
    """Integration tests for monitoring with API endpoints."""
    
    def test_api_request_monitoring(self, test_app):
        """Test monitoring of API requests."""
        # Make API request and check if monitoring headers are present
        response = test_app.get("/health")
        
        assert response.status_code == 200
        assert "X-Process-Time" in response.headers
        
        # Process time should be valid float
        process_time = float(response.headers["X-Process-Time"])
        assert process_time >= 0
    
    def test_monitoring_middleware_behavior(self, test_app, sample_csv_file):
        """Test that monitoring middleware tracks requests properly."""
        # Make request to main endpoint
        with open(sample_csv_file, 'rb') as f:
            response = test_app.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Monitoring Test",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        assert response.status_code == 200
        assert "X-Process-Time" in response.headers
        
        # Processing time should be reasonable
        process_time = float(response.headers["X-Process-Time"])
        assert process_time < 10.0  # Should complete within 10 seconds
    
    def test_error_monitoring_integration(self, test_app):
        """Test error monitoring integration with API."""
        # Make request that should cause error
        response = test_app.post(
            "/api/generate-report",
            files={"file": ("invalid.csv", b"invalid data", "text/csv")},
            data={
                "client_name": "Error Test",
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Should handle error gracefully
        assert response.status_code in [400, 422]
        
        # Should still include monitoring headers
        assert "X-Process-Time" in response.headers
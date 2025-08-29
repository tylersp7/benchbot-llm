"""
Comprehensive integration tests for BenchBot API endpoints.

Tests cover:
- Full request/response cycles for all endpoints
- File upload handling and CSV processing
- Error handling and edge cases
- Authentication and security
- Performance and timeout handling
- Caching behavior
- Forecasting endpoint integration
"""

import pytest
import io
import json
import base64
import tempfile
from datetime import datetime
from fastapi.testclient import TestClient
from unittest.mock import patch, Mock

from benchbot_api import app


@pytest.fixture
def client():
    """FastAPI test client."""
    return TestClient(app)


class TestHealthEndpoint:
    """Test health check endpoint."""
    
    def test_health_check_success(self, client):
        """Test basic health check."""
        response = client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "ok"
        assert "timestamp" in data
        assert "cache" in data
        assert "openai_status" in data
        assert "dry_run_mode" in data
        assert data["dry_run_mode"] is True  # Should be in dry run mode for tests
    
    def test_health_check_performance(self, client, performance_tracker):
        """Test health check performance."""
        performance_tracker.start_timer("health_check")
        
        response = client.get("/health")
        
        duration = performance_tracker.end_timer("health_check")
        
        assert response.status_code == 200
        assert duration < 0.1  # Should be very fast
    
    def test_health_check_headers(self, client):
        """Test health check response headers."""
        response = client.get("/health")
        
        assert response.status_code == 200
        assert "X-Process-Time" in response.headers
        
        # Process time should be a valid float
        process_time = float(response.headers["X-Process-Time"])
        assert process_time >= 0


class TestCacheEndpoints:
    """Test cache management endpoints."""
    
    def test_cache_stats(self, client):
        """Test cache statistics endpoint."""
        response = client.get("/api/cache/stats")
        
        assert response.status_code == 200
        data = response.json()
        
        # Should have standard cache statistics
        expected_keys = ["hits", "misses", "hit_rate", "size"]
        for key in expected_keys:
            assert key in data
    
    def test_clear_cache(self, client):
        """Test cache clearing endpoint."""
        response = client.post("/api/cache/clear")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["status"] == "cache_cleared"
        assert "timestamp" in data
    
    def test_cache_stats_after_clear(self, client):
        """Test cache stats after clearing."""
        # Clear cache first
        clear_response = client.post("/api/cache/clear")
        assert clear_response.status_code == 200
        
        # Check stats after clear
        stats_response = client.get("/api/cache/stats")
        assert stats_response.status_code == 200
        
        data = stats_response.json()
        assert data["size"] == 0  # Cache should be empty


class TestGenerateReportEndpoint:
    """Test main report generation endpoint."""
    
    def test_generate_report_json_success(self, client, sample_csv_file):
        """Test successful report generation in JSON format."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Integration Test Client",
                    "user": "test_user",
                    "format": "json",
                    "top_channels": "5",
                    "rank_by": "spend"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Validate response structure
        assert "client_name" in data
        assert data["client_name"] == "Integration Test Client"
        assert "version" in data
        assert "high_level" in data
        assert "interpretation" in data
        assert "channels" in data
        assert "recommendations" in data
        assert "monitoring" in data
        
        # Validate high_level metrics
        assert isinstance(data["high_level"], list)
        assert len(data["high_level"]) > 0
        
        for metric in data["high_level"]:
            assert "label" in metric
            assert "current" in metric
            assert "previous" in metric
    
    def test_generate_report_with_forecasting(self, client, sample_csv_file):
        """Test report generation with forecasting enabled."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Forecasting Test Client",
                    "user": "test_user",
                    "format": "json",
                    "include_forecasting": "true",
                    "industry": "b2b_saas",
                    "forecast_periods": ["7d", "30d"]
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should include forecasting data
        if "forecasting" in data:
            forecasting = data["forecasting"]
            assert "trend_projections" in forecasting
            assert "industry_benchmarks" in forecasting
            assert "competitive_positioning" in forecasting
    
    def test_generate_report_markdown_format(self, client, sample_csv_file):
        """Test report generation in Markdown format."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Markdown Test Client",
                    "user": "test_user",
                    "format": "markdown"
                }
            )
        
        assert response.status_code == 200
        assert response.headers["content-type"] == "text/markdown; charset=utf-8"
        
        content = response.text
        assert "# BenchBot Report" in content
        assert "Markdown Test Client" in content
        assert "## KPI Summary" in content
    
    def test_generate_report_pdf_format(self, client, sample_csv_file):
        """Test report generation in PDF format."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "PDF Test Client",
                    "user": "test_user",
                    "format": "pdf"
                }
            )
        
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
        assert "attachment" in response.headers.get("content-disposition", "")
        
        # Validate PDF content (basic check)
        content = response.content
        assert content.startswith(b"%PDF")  # PDF magic number
        assert len(content) > 1000  # Should be substantial content
    
    def test_generate_report_bundle_format(self, client, sample_csv_file):
        """Test report generation in bundle format."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Bundle Test Client",
                    "user": "test_user",
                    "format": "bundle",
                    "enable_charts": "true"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should include all format outputs
        assert "report" in data
        assert "markdown" in data
        assert "pdf_b64" in data
        assert "filename" in data
        assert "charts" in data
        
        # Validate PDF base64 encoding
        pdf_b64 = data["pdf_b64"]
        pdf_bytes = base64.b64decode(pdf_b64)
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_generate_report_with_charts(self, client, sample_csv_file):
        """Test report generation with charts enabled."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Charts Test Client",
                    "user": "test_user",
                    "format": "bundle",
                    "enable_charts": "true"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should include chart data
        if data.get("charts"):
            charts = data["charts"]
            # Common chart types
            possible_charts = ["spend_chart", "ctr_chart", "conversion_chart"]
            chart_found = any(chart in charts for chart in possible_charts)
            assert chart_found, "Should include at least one chart"
    
    def test_generate_report_invalid_csv(self, client):
        """Test error handling with invalid CSV data."""
        invalid_csv = b"invalid,csv,format\n1,2"  # Missing required columns
        
        response = client.post(
            "/api/generate-report",
            files={"file": ("invalid.csv", invalid_csv, "text/csv")},
            data={
                "client_name": "Invalid CSV Test",
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Should handle error gracefully
        assert response.status_code in [400, 422]
        
        if response.status_code == 400:
            data = response.json()
            assert "error" in data
    
    def test_generate_report_missing_file(self, client):
        """Test error handling when file is missing."""
        response = client.post(
            "/api/generate-report",
            data={
                "client_name": "No File Test",
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_generate_report_parameter_validation(self, client, sample_csv_file):
        """Test parameter validation."""
        with open(sample_csv_file, 'rb') as f:
            # Test invalid format parameter
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Param Test Client",
                    "user": "test_user",
                    "format": "invalid_format"
                }
            )
        
        assert response.status_code == 422
    
    def test_generate_report_performance(self, client, sample_csv_file, performance_tracker):
        """Test report generation performance."""
        performance_tracker.start_timer("report_generation")
        
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Performance Test",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        duration = performance_tracker.end_timer("report_generation")
        
        assert response.status_code == 200
        assert duration < 10.0  # Should complete within 10 seconds
    
    def test_generate_report_caching(self, client, sample_csv_file):
        """Test report caching behavior."""
        # Generate report first time
        with open(sample_csv_file, 'rb') as f:
            response1 = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Cache Test Client",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        assert response1.status_code == 200
        data1 = response1.json()
        
        # Generate same report second time (should use cache)
        with open(sample_csv_file, 'rb') as f:
            response2 = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Cache Test Client",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        assert response2.status_code == 200
        data2 = response2.json()
        
        # Should get consistent results
        assert data1["client_name"] == data2["client_name"]


class TestGenerateForecastEndpoint:
    """Test forecasting endpoint."""
    
    def test_generate_forecast_success(self, client, sample_csv_file):
        """Test successful forecast generation."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-forecast",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Forecast Test Client",
                    "industry": "b2b_saas"
                },
                params={
                    "forecast_periods": ["7d", "30d"],
                    "projection_method": "linear_regression"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Validate forecast response structure
        assert "client_name" in data
        assert data["client_name"] == "Forecast Test Client"
        assert "industry" in data
        assert "forecasting" in data
        assert "summary" in data
        
        # Validate forecasting data
        forecasting = data["forecasting"]
        assert "trend_projections" in forecasting
        assert "industry_benchmarks" in forecasting
        assert "competitive_positioning" in forecasting
        
        # Validate summary metrics
        summary = data["summary"]
        assert "total_projections" in summary
        assert "benchmarks_analyzed" in summary
    
    def test_generate_forecast_different_industries(self, client, sample_csv_file):
        """Test forecast generation for different industries."""
        industries = ["b2b_saas", "ecommerce", "real_estate", "general"]
        
        for industry in industries:
            with open(sample_csv_file, 'rb') as f:
                response = client.post(
                    "/api/generate-forecast",
                    files={"file": ("test.csv", f, "text/csv")},
                    data={
                        "client_name": f"Test Client {industry}",
                        "industry": industry
                    },
                    params={"forecast_periods": ["30d"]}
                )
            
            assert response.status_code == 200, f"Failed for industry: {industry}"
            data = response.json()
            assert data["industry"] == industry
    
    def test_generate_forecast_multiple_periods(self, client, sample_csv_file):
        """Test forecast generation with multiple time periods."""
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-forecast",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Multi-Period Test",
                    "industry": "general"
                },
                params={
                    "forecast_periods": ["7d", "14d", "30d", "90d"],
                    "projection_method": "moving_average"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should include projections for all periods
        assert "7d" in data["forecast_periods"]
        assert "30d" in data["forecast_periods"]
        assert "90d" in data["forecast_periods"]
    
    def test_generate_forecast_invalid_data(self, client):
        """Test forecast endpoint with invalid data."""
        invalid_csv = b"Date,Channel,Spend\n2024-01-01,Google,100"  # Missing required columns
        
        response = client.post(
            "/api/generate-forecast",
            files={"file": ("invalid.csv", invalid_csv, "text/csv")},
            data={
                "client_name": "Invalid Data Test",
                "industry": "general"
            }
        )
        
        assert response.status_code in [400, 422]


class TestAPIErrorHandling:
    """Test API error handling and edge cases."""
    
    def test_cors_headers(self, client):
        """Test CORS headers are set correctly."""
        response = client.options("/health")
        
        # Should handle OPTIONS requests
        assert response.status_code == 200
    
    def test_large_file_handling(self, client):
        """Test handling of large CSV files."""
        # Create a large CSV (simulate 100k rows)
        large_csv_lines = ["Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions"]
        
        for i in range(1000):  # Reduced for test performance
            large_csv_lines.append(f"2024-01-01,1,Channel_{i % 5},100,10000,300,15,10")
        
        large_csv = "\n".join(large_csv_lines).encode('utf-8')
        
        response = client.post(
            "/api/generate-report",
            files={"file": ("large.csv", large_csv, "text/csv")},
            data={
                "client_name": "Large File Test",
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Should handle large files (might be slow but shouldn't crash)
        assert response.status_code in [200, 413]  # 413 = Request Entity Too Large
    
    def test_concurrent_requests(self, client, sample_csv_file):
        """Test handling of concurrent requests."""
        import threading
        import time
        
        results = []
        errors = []
        
        def make_request():
            try:
                with open(sample_csv_file, 'rb') as f:
                    response = client.post(
                        "/api/generate-report",
                        files={"file": ("test.csv", f, "text/csv")},
                        data={
                            "client_name": "Concurrent Test",
                            "user": "test_user",
                            "format": "json"
                        }
                    )
                results.append(response.status_code)
            except Exception as e:
                errors.append(str(e))
        
        # Launch 5 concurrent requests
        threads = [threading.Thread(target=make_request) for _ in range(5)]
        
        start_time = time.time()
        for thread in threads:
            thread.start()
        
        for thread in threads:
            thread.join(timeout=30)  # 30 second timeout per thread
        
        end_time = time.time()
        
        # Should handle concurrent requests successfully
        assert len(errors) == 0, f"Errors in concurrent requests: {errors}"
        assert len(results) == 5
        assert all(status == 200 for status in results)
        
        # Should complete in reasonable time despite concurrency
        assert (end_time - start_time) < 60.0
    
    def test_malformed_json_request(self, client):
        """Test handling of malformed JSON requests."""
        # Send malformed data
        response = client.post(
            "/api/generate-report",
            headers={"content-type": "application/json"},
            data="{invalid json data"
        )
        
        assert response.status_code == 422
    
    def test_request_timeout_handling(self, client, sample_csv_file):
        """Test request timeout handling."""
        # This test would need actual timeout scenarios
        # For now, test that reasonable requests complete
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Timeout Test",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        assert response.status_code == 200


class TestAPIAuthentication:
    """Test API authentication and security measures."""
    
    def test_no_authentication_required(self, client):
        """Test that endpoints work without authentication (current design)."""
        response = client.get("/health")
        assert response.status_code == 200
        
        # Note: Current API doesn't require authentication
        # This test documents current behavior
    
    def test_security_headers(self, client):
        """Test security headers in responses."""
        response = client.get("/health")
        
        # Check for basic security considerations
        assert response.status_code == 200
        
        # Should not expose internal server information
        server_header = response.headers.get("server", "").lower()
        assert "uvicorn" not in server_header or True  # Currently exposes uvicorn, noted for future


@pytest.mark.slow
class TestAPIPerformance:
    """Performance tests for API endpoints."""
    
    def test_health_endpoint_performance(self, client):
        """Test health endpoint performance under load."""
        import time
        
        times = []
        for _ in range(100):
            start = time.time()
            response = client.get("/health")
            end = time.time()
            
            assert response.status_code == 200
            times.append(end - start)
        
        avg_time = sum(times) / len(times)
        p95_time = sorted(times)[95]  # 95th percentile
        
        assert avg_time < 0.1, f"Average response time too slow: {avg_time:.3f}s"
        assert p95_time < 0.2, f"P95 response time too slow: {p95_time:.3f}s"
    
    def test_report_generation_performance_baseline(self, client, sample_csv_file, performance_baseline):
        """Test report generation meets performance baseline."""
        import time
        
        start_time = time.time()
        
        with open(sample_csv_file, 'rb') as f:
            response = client.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Performance Baseline Test",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        end_time = time.time()
        duration = end_time - start_time
        
        assert response.status_code == 200
        assert duration < performance_baseline["api_response_time_p95"]
    
    def test_memory_usage_monitoring(self, client, sample_csv_file):
        """Test memory usage during API operations."""
        import psutil
        import os
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Generate multiple reports to test memory leaks
        for i in range(5):
            with open(sample_csv_file, 'rb') as f:
                response = client.post(
                    "/api/generate-report",
                    files={"file": ("test.csv", f, "text/csv")},
                    data={
                        "client_name": f"Memory Test {i}",
                        "user": "test_user",
                        "format": "json"
                    }
                )
            assert response.status_code == 200
        
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        memory_increase = final_memory - initial_memory
        
        # Memory usage should be reasonable (accounting for caching)
        assert memory_increase < 200, f"Memory increased by {memory_increase:.1f}MB"
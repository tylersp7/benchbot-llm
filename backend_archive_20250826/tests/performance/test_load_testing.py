"""
Performance and load testing for BenchBot application.

Tests cover:
- API endpoint performance under load
- Memory usage and leak detection
- Concurrent request handling
- Response time benchmarks
- Resource utilization monitoring
- Database performance (if applicable)
"""

import pytest
import time
import threading
import asyncio
import psutil
import os
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import List, Dict, Tuple
from fastapi.testclient import TestClient

from benchbot_api import app


class PerformanceTestTracker:
    """Track performance metrics during load testing."""
    
    def __init__(self):
        self.metrics = {
            'response_times': [],
            'memory_samples': [],
            'cpu_samples': [],
            'error_count': 0,
            'success_count': 0
        }
        self.start_time = None
        self.end_time = None
    
    def start_test(self):
        """Start performance tracking."""
        self.start_time = time.time()
        process = psutil.Process(os.getpid())
        self.initial_memory = process.memory_info().rss / 1024 / 1024  # MB
    
    def record_request(self, response_time: float, success: bool):
        """Record individual request metrics."""
        self.metrics['response_times'].append(response_time)
        if success:
            self.metrics['success_count'] += 1
        else:
            self.metrics['error_count'] += 1
    
    def sample_resources(self):
        """Sample current resource usage."""
        process = psutil.Process(os.getpid())
        memory_mb = process.memory_info().rss / 1024 / 1024
        cpu_percent = process.cpu_percent()
        
        self.metrics['memory_samples'].append(memory_mb)
        self.metrics['cpu_samples'].append(cpu_percent)
    
    def end_test(self):
        """End performance tracking and calculate summary."""
        self.end_time = time.time()
        
        if not self.metrics['response_times']:
            return {}
        
        response_times = self.metrics['response_times']
        
        return {
            'total_duration': self.end_time - self.start_time,
            'total_requests': len(response_times),
            'success_rate': self.metrics['success_count'] / len(response_times),
            'avg_response_time': sum(response_times) / len(response_times),
            'p50_response_time': sorted(response_times)[len(response_times) // 2],
            'p95_response_time': sorted(response_times)[int(len(response_times) * 0.95)],
            'p99_response_time': sorted(response_times)[int(len(response_times) * 0.99)],
            'max_response_time': max(response_times),
            'min_response_time': min(response_times),
            'requests_per_second': len(response_times) / (self.end_time - self.start_time),
            'peak_memory_mb': max(self.metrics['memory_samples']) if self.metrics['memory_samples'] else 0,
            'avg_cpu_percent': sum(self.metrics['cpu_samples']) / len(self.metrics['cpu_samples']) if self.metrics['cpu_samples'] else 0
        }


@pytest.fixture
def load_test_client():
    """Test client optimized for load testing."""
    return TestClient(app)


@pytest.fixture  
def performance_tracker():
    """Performance tracking fixture."""
    return PerformanceTestTracker()


@pytest.mark.performance
class TestAPIPerformance:
    """Test API endpoint performance characteristics."""
    
    def test_health_endpoint_performance(self, load_test_client, performance_tracker):
        """Test health endpoint performance under load."""
        performance_tracker.start_test()
        
        # Execute 1000 health check requests
        for i in range(1000):
            start_time = time.time()
            
            response = load_test_client.get("/health")
            
            end_time = time.time()
            response_time = end_time - start_time
            
            performance_tracker.record_request(response_time, response.status_code == 200)
            
            # Sample resources every 100 requests
            if i % 100 == 0:
                performance_tracker.sample_resources()
        
        stats = performance_tracker.end_test()
        
        # Validate performance requirements
        assert stats['success_rate'] >= 0.99, f"Success rate too low: {stats['success_rate']:.3f}"
        assert stats['avg_response_time'] < 0.1, f"Average response time too slow: {stats['avg_response_time']:.3f}s"
        assert stats['p95_response_time'] < 0.2, f"P95 response time too slow: {stats['p95_response_time']:.3f}s"
        assert stats['requests_per_second'] > 100, f"Throughput too low: {stats['requests_per_second']:.1f} req/s"
    
    def test_report_generation_performance(self, load_test_client, sample_csv_file, performance_tracker):
        """Test report generation performance under load."""
        performance_tracker.start_test()
        
        # Execute 20 report generation requests (more expensive)
        for i in range(20):
            start_time = time.time()
            
            with open(sample_csv_file, 'rb') as f:
                response = load_test_client.post(
                    "/api/generate-report",
                    files={"file": (f"perf_test_{i}.csv", f, "text/csv")},
                    data={
                        "client_name": f"Performance Test Client {i}",
                        "user": f"perf_user_{i}",
                        "format": "json"
                    }
                )
            
            end_time = time.time() 
            response_time = end_time - start_time
            
            performance_tracker.record_request(response_time, response.status_code == 200)
            performance_tracker.sample_resources()
        
        stats = performance_tracker.end_test()
        
        # Validate performance requirements for report generation
        assert stats['success_rate'] >= 0.95, f"Success rate too low: {stats['success_rate']:.3f}"
        assert stats['avg_response_time'] < 10.0, f"Average response time too slow: {stats['avg_response_time']:.3f}s"
        assert stats['p95_response_time'] < 20.0, f"P95 response time too slow: {stats['p95_response_time']:.3f}s"
        assert stats['peak_memory_mb'] < 1000, f"Memory usage too high: {stats['peak_memory_mb']:.1f}MB"
    
    def test_forecasting_performance(self, load_test_client, sample_csv_file, performance_tracker):
        """Test forecasting endpoint performance."""
        performance_tracker.start_test()
        
        # Execute 15 forecasting requests
        for i in range(15):
            start_time = time.time()
            
            with open(sample_csv_file, 'rb') as f:
                response = load_test_client.post(
                    "/api/generate-forecast",
                    files={"file": (f"forecast_{i}.csv", f, "text/csv")},
                    data={
                        "client_name": f"Forecast Client {i}",
                        "industry": "general"
                    },
                    params={
                        "forecast_periods": ["7d", "30d"]
                    }
                )
            
            end_time = time.time()
            response_time = end_time - start_time
            
            performance_tracker.record_request(response_time, response.status_code == 200)
            performance_tracker.sample_resources()
        
        stats = performance_tracker.end_test()
        
        # Validate forecasting performance
        assert stats['success_rate'] >= 0.90, f"Forecasting success rate too low: {stats['success_rate']:.3f}"
        assert stats['avg_response_time'] < 15.0, f"Forecasting too slow: {stats['avg_response_time']:.3f}s"
        assert stats['p95_response_time'] < 30.0, f"P95 forecasting too slow: {stats['p95_response_time']:.3f}s"


@pytest.mark.performance
class TestConcurrentLoad:
    """Test concurrent load handling."""
    
    def test_concurrent_health_checks(self, load_test_client):
        """Test concurrent health check handling."""
        def make_health_request():
            start_time = time.time()
            response = load_test_client.get("/health")
            end_time = time.time()
            return response.status_code, end_time - start_time
        
        # Execute 100 concurrent health checks
        with ThreadPoolExecutor(max_workers=50) as executor:
            futures = [executor.submit(make_health_request) for _ in range(100)]
            
            results = []
            for future in as_completed(futures, timeout=30):
                results.append(future.result())
        
        # Validate concurrent performance
        assert len(results) == 100
        
        success_count = sum(1 for status, _ in results if status == 200)
        response_times = [rt for _, rt in results]
        
        assert success_count >= 95, f"Too many failures in concurrent health checks: {success_count}/100"
        assert max(response_times) < 1.0, f"Max response time too slow: {max(response_times):.3f}s"
        assert sum(response_times) / len(response_times) < 0.1, f"Average response time too slow"
    
    def test_concurrent_report_generation(self, load_test_client, sample_csv_file):
        """Test concurrent report generation."""
        def generate_report(client_id):
            start_time = time.time()
            
            try:
                with open(sample_csv_file, 'rb') as f:
                    response = load_test_client.post(
                        "/api/generate-report",
                        files={"file": (f"concurrent_{client_id}.csv", f, "text/csv")},
                        data={
                            "client_name": f"Concurrent Client {client_id}",
                            "user": f"user_{client_id}",
                            "format": "json"
                        }
                    )
                
                end_time = time.time()
                return response.status_code, end_time - start_time, len(response.content)
                
            except Exception as e:
                end_time = time.time()
                return 500, end_time - start_time, 0
        
        # Execute 10 concurrent report generations
        with ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(generate_report, i) for i in range(10)]
            
            results = []
            for future in as_completed(futures, timeout=120):  # 2 minute timeout
                results.append(future.result())
        
        # Validate concurrent performance
        assert len(results) == 10
        
        success_count = sum(1 for status, _, _ in results if status == 200)
        response_times = [rt for _, rt, _ in results]
        content_sizes = [size for _, _, size in results if size > 0]
        
        assert success_count >= 8, f"Too many failures in concurrent reports: {success_count}/10"
        assert max(response_times) < 60.0, f"Max response time too slow: {max(response_times):.1f}s"
        assert len(content_sizes) == success_count, "Successful responses should have content"
    
    def test_mixed_concurrent_load(self, load_test_client, sample_csv_file):
        """Test mixed concurrent load (health checks + report generation)."""
        results = {"health": [], "reports": []}
        
        def health_check():
            start_time = time.time()
            response = load_test_client.get("/health")
            end_time = time.time()
            return "health", response.status_code, end_time - start_time
        
        def generate_report(i):
            start_time = time.time()
            try:
                with open(sample_csv_file, 'rb') as f:
                    response = load_test_client.post(
                        "/api/generate-report",
                        files={"file": (f"mixed_{i}.csv", f, "text/csv")},
                        data={
                            "client_name": f"Mixed Load Client {i}",
                            "user": f"mixed_user_{i}",
                            "format": "json"
                        }
                    )
                end_time = time.time()
                return "report", response.status_code, end_time - start_time
            except Exception:
                end_time = time.time()
                return "report", 500, end_time - start_time
        
        # Mix of 50 health checks and 10 report generations
        with ThreadPoolExecutor(max_workers=20) as executor:
            futures = []
            
            # Submit health checks
            for _ in range(50):
                futures.append(executor.submit(health_check))
            
            # Submit report generations
            for i in range(10):
                futures.append(executor.submit(generate_report, i))
            
            # Collect results
            for future in as_completed(futures, timeout=180):
                request_type, status, duration = future.result()
                results[request_type].append((status, duration))
        
        # Validate mixed load performance
        health_success = sum(1 for status, _ in results["health"] if status == 200)
        report_success = sum(1 for status, _ in results["reports"] if status == 200)
        
        assert health_success >= 48, f"Health check failures: {50 - health_success}/50"
        assert report_success >= 8, f"Report generation failures: {10 - report_success}/10"
        
        # Health checks should remain fast even under load
        health_times = [duration for _, duration in results["health"]]
        avg_health_time = sum(health_times) / len(health_times)
        assert avg_health_time < 0.5, f"Health checks too slow under load: {avg_health_time:.3f}s"


@pytest.mark.performance
class TestMemoryPerformance:
    """Test memory usage and leak detection."""
    
    def test_memory_usage_single_request(self, load_test_client, sample_csv_file):
        """Test memory usage for single report generation."""
        import gc
        
        process = psutil.Process(os.getpid())
        
        # Force garbage collection and measure baseline
        gc.collect()
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Generate report
        with open(sample_csv_file, 'rb') as f:
            response = load_test_client.post(
                "/api/generate-report",
                files={"file": ("memory_test.csv", f, "text/csv")},
                data={
                    "client_name": "Memory Test Client",
                    "user": "memory_user",
                    "format": "pdf",  # PDF generation is memory intensive
                    "enable_charts": "true"
                }
            )
        
        peak_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Force cleanup
        gc.collect()
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        assert response.status_code == 200
        
        # Memory metrics
        memory_increase = peak_memory - initial_memory
        memory_retained = final_memory - initial_memory
        
        assert memory_increase < 200, f"Memory usage too high: {memory_increase:.1f}MB"
        assert memory_retained < 50, f"Memory leak detected: {memory_retained:.1f}MB"
    
    def test_memory_leak_detection(self, load_test_client, sample_csv_file):
        """Test for memory leaks over multiple requests."""
        import gc
        
        process = psutil.Process(os.getpid())
        memory_samples = []
        
        # Execute 20 requests and monitor memory
        for i in range(20):
            # Force cleanup before each request
            gc.collect()
            
            with open(sample_csv_file, 'rb') as f:
                response = load_test_client.post(
                    "/api/generate-report",
                    files={"file": (f"leak_test_{i}.csv", f, "text/csv")},
                    data={
                        "client_name": f"Leak Test {i}",
                        "user": "leak_user",
                        "format": "json"
                    }
                )
            
            assert response.status_code == 200
            
            # Sample memory after request
            current_memory = process.memory_info().rss / 1024 / 1024  # MB
            memory_samples.append(current_memory)
        
        # Analyze memory trend
        initial_memory = memory_samples[0]
        final_memory = memory_samples[-1]
        max_memory = max(memory_samples)
        
        # Memory should not grow continuously
        memory_growth = final_memory - initial_memory
        assert memory_growth < 100, f"Memory leak detected: {memory_growth:.1f}MB growth"
        
        # Peak memory should be reasonable
        assert max_memory < initial_memory + 200, f"Peak memory too high: {max_memory:.1f}MB"
    
    def test_large_dataset_memory_usage(self, load_test_client):
        """Test memory usage with large datasets."""
        # Create large dataset (1000 rows)
        large_csv_lines = ["Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions"]
        
        for i in range(1000):
            week = (i // 7) + 1
            date = (datetime.now() - timedelta(days=1000-i)).strftime('%Y-%m-%d')
            channel = f"Channel_{i % 10}"
            large_csv_lines.append(f"{date},{week},{channel},100,10000,300,15,10")
        
        large_csv = "\n".join(large_csv_lines).encode()
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024
        
        response = load_test_client.post(
            "/api/generate-report",
            files={"file": ("large_dataset.csv", large_csv, "text/csv")},
            data={
                "client_name": "Large Dataset Client",
                "user": "test_user",
                "format": "json",
                "top_channels": "5"  # Limit processing
            }
        )
        
        peak_memory = process.memory_info().rss / 1024 / 1024
        
        # Should handle large datasets (might return 413 for too large)
        assert response.status_code in [200, 413]
        
        if response.status_code == 200:
            memory_used = peak_memory - initial_memory
            assert memory_used < 500, f"Large dataset memory usage too high: {memory_used:.1f}MB"


@pytest.mark.performance
class TestResponseTimeBaselines:
    """Test response time baselines for different operations."""
    
    def test_health_check_baseline(self, load_test_client, performance_baseline):
        """Test health check meets baseline requirements."""
        response_times = []
        
        # Execute 100 requests and measure times
        for _ in range(100):
            start_time = time.time()
            response = load_test_client.get("/health")
            end_time = time.time()
            
            assert response.status_code == 200
            response_times.append(end_time - start_time)
        
        # Calculate percentiles
        sorted_times = sorted(response_times)
        p95_time = sorted_times[94]  # 95th percentile
        avg_time = sum(response_times) / len(response_times)
        
        # Should meet baseline requirements
        assert avg_time < 0.05, f"Average health check time: {avg_time:.3f}s"
        assert p95_time < 0.1, f"P95 health check time: {p95_time:.3f}s"
    
    def test_report_generation_baseline(self, load_test_client, sample_csv_file, performance_baseline):
        """Test report generation meets baseline requirements."""
        response_times = []
        
        # Execute 10 requests and measure times
        for i in range(10):
            start_time = time.time()
            
            with open(sample_csv_file, 'rb') as f:
                response = load_test_client.post(
                    "/api/generate-report",
                    files={"file": (f"baseline_{i}.csv", f, "text/csv")},
                    data={
                        "client_name": f"Baseline Client {i}",
                        "user": "baseline_user",
                        "format": "json"
                    }
                )
            
            end_time = time.time()
            
            if response.status_code == 200:
                response_times.append(end_time - start_time)
        
        assert len(response_times) >= 8, "Too many failures in baseline testing"
        
        # Calculate baseline metrics
        avg_time = sum(response_times) / len(response_times)
        p95_time = sorted(response_times)[int(len(response_times) * 0.95)]
        
        assert avg_time < performance_baseline["api_response_time_p95"]
        assert p95_time < performance_baseline["api_response_time_p95"] * 1.5  # Allow some variance
    
    def test_pdf_generation_baseline(self, load_test_client, sample_csv_file, performance_baseline):
        """Test PDF generation meets baseline requirements."""
        pdf_times = []
        
        for i in range(5):  # Fewer tests due to PDF generation cost
            start_time = time.time()
            
            with open(sample_csv_file, 'rb') as f:
                response = load_test_client.post(
                    "/api/generate-report",
                    files={"file": (f"pdf_baseline_{i}.csv", f, "text/csv")},
                    data={
                        "client_name": f"PDF Baseline {i}",
                        "user": "pdf_user",
                        "format": "pdf"
                    }
                )
            
            end_time = time.time()
            
            if response.status_code == 200:
                pdf_times.append(end_time - start_time)
        
        assert len(pdf_times) >= 4, "Too many PDF generation failures"
        
        avg_pdf_time = sum(pdf_times) / len(pdf_times)
        max_pdf_time = max(pdf_times)
        
        assert avg_pdf_time < performance_baseline["pdf_generation_time_p95"]
        assert max_pdf_time < performance_baseline["pdf_generation_time_p95"] * 2


@pytest.mark.slow
class TestStressLimits:
    """Test system behavior at stress limits."""
    
def test_high_frequency_requests(self, load_test_client):
        """Test handling of high-frequency requests."""
        results = []
        errors = []
        
        # Rapid-fire requests (100 requests in quick succession)
        for i in range(100):
            try:
                response = load_test_client.get("/health")
                results.append(response.status_code)
            except Exception as e:
                errors.append(str(e))
        
        # Should handle rapid requests gracefully
        success_count = sum(1 for status in results if status == 200)
        assert success_count >= 90, f"High frequency test failures: {100 - success_count}/100"
        assert len(errors) < 5, f"Too many exceptions: {len(errors)}"
    
    def test_sustained_load(self, load_test_client, sample_csv_file):
        """Test sustained load over time."""
        def sustained_load_worker():
            start_time = time.time()
            request_count = 0
            errors = 0
            
            # Generate requests for 30 seconds
            while time.time() - start_time < 30:
                try:
                    if request_count % 10 == 0:  # Every 10th request is report generation
                        with open(sample_csv_file, 'rb') as f:
                            response = load_test_client.post(
                                "/api/generate-report",
                                files={"file": ("sustained.csv", f, "text/csv")},
                                data={
                                    "client_name": "Sustained Load",
                                    "user": "sustained_user",
                                    "format": "json"
                                }
                            )
                    else:  # Health check
                        response = load_test_client.get("/health")
                    
                    if response.status_code != 200:
                        errors += 1
                    
                    request_count += 1
                    time.sleep(0.1)  # 10 requests per second
                    
                except Exception:
                    errors += 1
            
            return request_count, errors
        
        # Run sustained load test
        total_requests, total_errors = sustained_load_worker()
        
        error_rate = total_errors / total_requests if total_requests > 0 else 1
        
        assert total_requests > 200, f"Too few requests processed: {total_requests}"
        assert error_rate < 0.05, f"Error rate too high: {error_rate:.3f}"
    
    def test_resource_exhaustion_recovery(self, load_test_client):
        """Test recovery from resource exhaustion scenarios."""
        # Simulate resource-intensive operations
        def resource_intensive_request():
            # Generate large amounts of data to stress memory
            large_data = [i for i in range(100000)]  # 100k integers
            
            response = load_test_client.get("/health")
            
            # Clean up
            del large_data
            
            return response.status_code == 200
        
        # Execute multiple resource-intensive requests
        with ThreadPoolExecutor(max_workers=10) as executor:
            futures = [executor.submit(resource_intensive_request) for _ in range(20)]
            
            results = []
            for future in as_completed(futures, timeout=60):
                results.append(future.result())
        
        success_count = sum(results)
        assert success_count >= 15, f"Too many failures under resource stress: {success_count}/20"


# Locust configuration for external load testing
class LocustTestConfiguration:
    """Configuration for Locust load testing (external tool)."""
    
    @staticmethod
    def generate_locustfile():
        """Generate locustfile.py for external load testing."""
        locustfile_content = '''
from locust import HttpUser, task, between
import io
import random

class BenchBotUser(HttpUser):
    wait_time = between(1, 3)
    
    def on_start(self):
        """Setup for each user."""
        self.client_counter = 0
    
    @task(10)
    def health_check(self):
        """Health check requests (high frequency)."""
        self.client.get("/health")
    
    @task(2) 
    def generate_report(self):
        """Generate report (lower frequency, higher cost)."""
        self.client_counter += 1
        
        # Sample CSV data
        csv_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3000,50,40
2024-01-08,2,Google Ads,1100,110000,3300,55,45"""
        
        files = {
            "file": ("load_test.csv", io.StringIO(csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"Locust Client {self.client_counter}",
            "user": f"locust_user_{random.randint(1, 1000)}",
            "format": "json"
        }
        
        self.client.post("/api/generate-report", files=files, data=data)
    
    @task(1)
    def generate_forecast(self):
        """Generate forecast (lowest frequency, highest cost)."""
        csv_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3000,50,40
2024-01-08,2,Google Ads,1100,110000,3300,55,45"""
        
        files = {
            "file": ("forecast_test.csv", io.StringIO(csv_data), "text/csv")
        }
        
        data = {
            "client_name": "Locust Forecast Client",
            "industry": "general"
        }
        
        self.client.post("/api/generate-forecast", files=files, data=data)

# To run: locust -f locustfile.py --host=http://localhost:8000
'''
        return locustfile_content


@pytest.fixture
def locust_config():
    """Locust configuration for load testing."""
    return LocustTestConfiguration()


def test_generate_locust_config(locust_config):
    """Test generation of Locust configuration."""
    locustfile = locust_config.generate_locustfile()
    
    assert "HttpUser" in locustfile
    assert "health_check" in locustfile
    assert "generate_report" in locustfile
    assert "generate_forecast" in locustfile
    
    # Save locustfile for external testing
    output_path = Path("test_outputs/locustfile.py")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    with open(output_path, 'w') as f:
        f.write(locustfile)
    
    assert output_path.exists()


@pytest.mark.benchmark
class TestPerformanceBenchmarks:
    """Benchmark tests for performance regression detection."""
    
    def test_benchmark_kpi_calculation(self, benchmark, sample_kpis):
        """Benchmark KPI calculation performance."""
        from benchbot_api import kpis_for
        import pandas as pd
        
        # Create DataFrames for testing
        k_cur, k_prev = sample_kpis
        
        df_cur = pd.DataFrame([{
            'Spend': k_cur['Spend'],
            'Impressions': k_cur['Impressions'], 
            'Clicks': k_cur['Clicks'],
            'Leads': k_cur['Leads'],
            'Conversions': k_cur['Conversions']
        }])
        
        df_prev = pd.DataFrame([{
            'Spend': k_prev['Spend'],
            'Impressions': k_prev['Impressions'],
            'Clicks': k_prev['Clicks'], 
            'Leads': k_prev['Leads'],
            'Conversions': k_prev['Conversions']
        }])
        
        # Benchmark the calculation
        result = benchmark(kpis_for, df_cur, df_prev)
        
        # Should return valid KPIs
        calc_cur, calc_prev = result
        assert calc_cur['Spend'] > 0
        assert calc_cur['CTR'] >= 0
        assert calc_cur['CVR'] >= 0
    
    def test_benchmark_pdf_generation(self, benchmark, sample_report):
        """Benchmark PDF generation performance."""
        from benchbot_api import build_pdf
        
        # Benchmark PDF generation
        pdf_bytes = benchmark(build_pdf, sample_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 1000
    
    def test_benchmark_chart_generation(self, benchmark, sample_csv_data):
        """Benchmark chart generation performance."""
        from benchbot_api import generate_charts_base64
        
        # Benchmark chart generation
        charts = benchmark(generate_charts_base64, sample_csv_data, 5)
        
        assert isinstance(charts, dict)
"""
Locust load testing configuration for BenchBot API.

This file defines user behavior patterns and load testing scenarios
for comprehensive performance validation.

Usage:
    locust -f locustfile.py --host=http://localhost:8000
    
    Web interface: http://localhost:8089
    Configure: 50 users, 5 spawn rate, 10 minute duration
"""

from locust import HttpUser, task, between, events
import io
import random
import json
import time
from datetime import datetime, timedelta


class BenchBotUser(HttpUser):
    """
    Simulates realistic BenchBot user behavior patterns.
    
    User Types Simulated:
    1. Casual users: Health checks and basic report generation
    2. Power users: Advanced features with forecasting
    3. API users: Programmatic access patterns
    """
    
    # Wait time between requests (1-5 seconds)
    wait_time = between(1, 5)
    
    def on_start(self):
        """Initialize user session."""
        self.user_id = random.randint(1000, 9999)
        self.request_count = 0
        self.user_type = random.choice(["casual", "power", "api"])
        
        # Generate sample CSV data for this user
        self.csv_data = self.generate_sample_csv()
    
    def generate_sample_csv(self):
        """Generate sample CSV data for testing."""
        csv_lines = ["Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions"]
        
        # Generate 14 days of data (2 weeks)
        for day in range(14):
            week = (day // 7) + 1
            date = (datetime.now() - timedelta(days=14-day)).strftime('%Y-%m-%d')
            
            channels = ["Google Ads", "Facebook", "LinkedIn"]
            for channel in channels:
                spend = random.uniform(100, 1000)
                impressions = int(spend * random.uniform(50, 150))
                clicks = int(impressions * random.uniform(0.01, 0.05))
                leads = int(clicks * random.uniform(0.05, 0.15))
                conversions = int(leads * random.uniform(0.7, 1.0))
                
                csv_lines.append(f"{date},{week},{channel},{spend:.2f},{impressions},{clicks},{leads},{conversions}")
        
        return "\n".join(csv_lines)
    
    @task(10)
    def health_check(self):
        """Health check requests (high frequency, low cost)."""
        with self.client.get("/health", catch_response=True) as response:
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "ok":
                    response.success()
                else:
                    response.failure("Health check returned non-ok status")
            else:
                response.failure(f"Health check failed with status {response.status_code}")
    
    @task(3)
    def generate_basic_report(self):
        """Basic report generation (medium frequency, medium cost)."""
        self.request_count += 1
        
        files = {
            "file": ("load_test.csv", io.StringIO(self.csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"Load Test Client {self.user_id}",
            "user": f"load_user_{self.user_id}",
            "format": "json"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data, 
                             catch_response=True, timeout=30) as response:
            if response.status_code == 200:
                try:
                    result = response.json()
                    if "client_name" in result and "high_level" in result:
                        response.success()
                    else:
                        response.failure("Report missing required fields")
                except json.JSONDecodeError:
                    response.failure("Invalid JSON response")
            else:
                response.failure(f"Report generation failed with status {response.status_code}")
    
    @task(2)
    def generate_pdf_report(self):
        """PDF report generation (lower frequency, high cost)."""
        files = {
            "file": ("pdf_load_test.csv", io.StringIO(self.csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"PDF Client {self.user_id}",
            "user": f"pdf_user_{self.user_id}",
            "format": "pdf"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data,
                             catch_response=True, timeout=60) as response:
            if response.status_code == 200:
                if response.headers.get("content-type") == "application/pdf":
                    if len(response.content) > 1000:  # Substantial PDF content
                        response.success()
                    else:
                        response.failure("PDF too small")
                else:
                    response.failure("Response not PDF format")
            else:
                response.failure(f"PDF generation failed with status {response.status_code}")
    
    @task(1)
    def generate_bundle_with_charts(self):
        """Bundle generation with charts (lowest frequency, highest cost)."""
        if self.user_type != "power":
            return  # Only power users request expensive bundles
        
        files = {
            "file": ("bundle_load_test.csv", io.StringIO(self.csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"Bundle Client {self.user_id}",
            "user": f"bundle_user_{self.user_id}",
            "format": "bundle",
            "enable_charts": "true",
            "top_channels": "5"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data,
                             catch_response=True, timeout=120) as response:
            if response.status_code == 200:
                try:
                    result = response.json()
                    required_fields = ["report", "markdown", "pdf_b64", "charts"]
                    if all(field in result for field in required_fields):
                        response.success()
                    else:
                        response.failure("Bundle missing required components")
                except json.JSONDecodeError:
                    response.failure("Invalid JSON bundle response")
            else:
                response.failure(f"Bundle generation failed with status {response.status_code}")
    
    @task(1)
    def generate_forecast(self):
        """Forecasting report generation (specialized feature)."""
        if self.user_type not in ["power", "api"]:
            return  # Only advanced users use forecasting
        
        files = {
            "file": ("forecast_load.csv", io.StringIO(self.csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"Forecast Client {self.user_id}",
            "industry": random.choice(["general", "b2b_saas", "ecommerce"])
        }
        
        params = {
            "forecast_periods": ["7d", "30d"],
            "projection_method": random.choice(["linear_regression", "moving_average"])
        }
        
        with self.client.post("/api/generate-forecast", files=files, data=data,
                             params=params, catch_response=True, timeout=90) as response:
            if response.status_code == 200:
                try:
                    result = response.json()
                    if "forecasting" in result and "summary" in result:
                        response.success()
                    else:
                        response.failure("Forecast missing required fields")
                except json.JSONDecodeError:
                    response.failure("Invalid JSON forecast response")
            else:
                response.failure(f"Forecast generation failed with status {response.status_code}")
    
    @task(5)
    def cache_stats_check(self):
        """Cache statistics check (medium frequency monitoring).""" 
        with self.client.get("/api/cache/stats", catch_response=True) as response:
            if response.status_code == 200:
                try:
                    data = response.json()
                    if "hits" in data and "misses" in data:
                        response.success()
                    else:
                        response.failure("Cache stats missing required fields")
                except json.JSONDecodeError:
                    response.failure("Invalid cache stats response")
            else:
                response.failure(f"Cache stats failed with status {response.status_code}")


class PowerUser(HttpUser):
    """
    Specialized power user behavior with advanced features.
    
    Characteristics:
    - Uses forecasting features frequently
    - Requests comprehensive reports with charts
    - Tests edge cases and advanced parameters
    """
    
    weight = 2  # Power users are less common
    wait_time = between(2, 8)  # Longer thinking time
    
    def on_start(self):
        """Initialize power user session."""
        self.user_id = random.randint(5000, 5999)
        self.client_names = [
            "Enterprise Corp", "Global Marketing Inc", "Strategic Advisors LLC",
            "Performance Marketing Group", "Data-Driven Solutions"
        ]
    
    @task(5)
    def comprehensive_analysis(self):
        """Request comprehensive analysis with all features."""
        csv_data = self.generate_complex_csv()
        
        files = {
            "file": ("enterprise_data.csv", io.StringIO(csv_data), "text/csv")
        }
        
        data = {
            "client_name": random.choice(self.client_names),
            "user": f"enterprise_user_{self.user_id}",
            "format": "bundle",
            "top_channels": "10",
            "rank_by": random.choice(["spend", "conversions", "cpl", "ctr"]),
            "enable_charts": "true",
            "include_forecasting": "true",
            "industry": random.choice(["b2b_saas", "ecommerce", "professional_services"]),
            "analyst_notes": "Comprehensive quarterly performance review"
        }
        
        params = {
            "forecast_periods": ["7d", "14d", "30d", "90d"],
            "projection_method": "linear_regression"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data,
                             params=params, catch_response=True, timeout=180) as response:
            if response.status_code == 200:
                try:
                    result = response.json()
                    required_fields = ["report", "markdown", "pdf_b64", "charts"]
                    if all(field in result for field in required_fields):
                        # Validate forecasting integration
                        report = result.get("report", {})
                        if "forecasting" in report:
                            response.success()
                        else:
                            response.failure("Missing forecasting data")
                    else:
                        response.failure("Comprehensive analysis missing components")
                except json.JSONDecodeError:
                    response.failure("Invalid comprehensive analysis response")
            else:
                response.failure(f"Comprehensive analysis failed with status {response.status_code}")
    
    def generate_complex_csv(self):
        """Generate complex CSV with multiple channels and time periods."""
        csv_lines = ["Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions"]
        
        channels = ["Google Ads", "Facebook", "LinkedIn", "Twitter", "TikTok", "YouTube"]
        
        # Generate 8 weeks of data
        for week in range(1, 9):
            for day in range(7):
                date = (datetime.now() - timedelta(weeks=8-week, days=6-day)).strftime('%Y-%m-%d')
                
                for channel in channels:
                    # Realistic spend patterns with growth/decline trends
                    base_spend = {"Google Ads": 800, "Facebook": 500, "LinkedIn": 300, 
                                 "Twitter": 200, "TikTok": 150, "YouTube": 250}[channel]
                    
                    # Add weekly trends and seasonality
                    trend_multiplier = 1 + (week - 4) * 0.1  # Growth over time
                    seasonal_multiplier = 1.2 if day in [5, 6] else 1.0  # Weekend boost
                    
                    spend = base_spend * trend_multiplier * seasonal_multiplier * random.uniform(0.8, 1.2)
                    impressions = int(spend * random.uniform(80, 120))
                    clicks = int(impressions * random.uniform(0.01, 0.05))
                    leads = int(clicks * random.uniform(0.05, 0.15))
                    conversions = int(leads * random.uniform(0.6, 1.0))
                    
                    csv_lines.append(f"{date},{week},{channel},{spend:.2f},{impressions},{clicks},{leads},{conversions}")
        
        return "\n".join(csv_lines)
    
    @task(3)
    def advanced_forecasting(self):
        """Advanced forecasting with multiple scenarios."""
        csv_data = self.generate_complex_csv()
        
        industries = ["b2b_saas", "ecommerce", "real_estate", "professional_services"]
        forecast_scenarios = [
            ["7d"],
            ["30d"], 
            ["7d", "30d"],
            ["7d", "30d", "90d"]
        ]
        
        files = {
            "file": ("advanced_forecast.csv", io.StringIO(csv_data), "text/csv")
        }
        
        data = {
            "client_name": f"Advanced Forecast {self.user_id}",
            "industry": random.choice(industries)
        }
        
        params = {
            "forecast_periods": random.choice(forecast_scenarios),
            "projection_method": random.choice(["linear_regression", "moving_average"])
        }
        
        with self.client.post("/api/generate-forecast", files=files, data=data,
                             params=params, catch_response=True, timeout=120) as response:
            if response.status_code == 200:
                try:
                    result = response.json()
                    forecasting = result.get("forecasting", {})
                    if "trend_projections" in forecasting and "industry_benchmarks" in forecasting:
                        response.success()
                    else:
                        response.failure("Advanced forecast incomplete")
                except json.JSONDecodeError:
                    response.failure("Invalid forecast response")
            else:
                response.failure(f"Advanced forecast failed with status {response.status_code}")


class APIUser(HttpUser):
    """
    Simulates programmatic API usage patterns.
    
    Characteristics:
    - Higher request frequency
    - Consistent data patterns
    - Error handling validation
    - Caching behavior testing
    """
    
    weight = 1  # API users are less common but consistent
    wait_time = between(0.5, 2)  # Faster API requests
    
    def on_start(self):
        """Initialize API user session."""
        self.api_key = f"api_user_{random.randint(10000, 99999)}"
        self.session_start = time.time()
    
    @task(8)  
    def api_health_monitoring(self):
        """Frequent health monitoring (API pattern)."""
        with self.client.get("/health", catch_response=True) as response:
            if response.status_code == 200:
                data = response.json()
                # API users validate response structure
                required_fields = ["status", "timestamp", "cache", "openai_status"]
                if all(field in data for field in required_fields):
                    response.success()
                else:
                    response.failure("Health check missing API fields")
            else:
                response.failure(f"API health check failed: {response.status_code}")
    
    @task(4)
    def api_report_generation(self):
        """Programmatic report generation."""
        # API users often use consistent data patterns
        api_csv = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3000,150,120
2024-01-02,1,Facebook,800,400000,8000,160,128
2024-01-08,2,Google Ads,1100,110000,3300,165,132
2024-01-09,2,Facebook,900,450000,9000,180,144"""
        
        files = {
            "file": ("api_data.csv", io.StringIO(api_csv), "text/csv")
        }
        
        data = {
            "client_name": f"API Client {self.api_key}",
            "user": self.api_key,
            "format": "json",
            "top_channels": "5",
            "rank_by": "conversions"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data,
                             catch_response=True, timeout=45) as response:
            if response.status_code == 200:
                # API users expect consistent response structure
                try:
                    result = response.json()
                    if self.validate_api_response(result):
                        response.success()
                    else:
                        response.failure("API response validation failed")
                except json.JSONDecodeError:
                    response.failure("Invalid API JSON response")
            else:
                response.failure(f"API report failed: {response.status_code}")
    
    @task(2)
    def api_cache_management(self):
        """API cache management operations."""
        # Check cache stats
        with self.client.get("/api/cache/stats", catch_response=True) as response:
            if response.status_code == 200:
                try:
                    data = response.json()
                    if "hit_rate" in data:
                        response.success()
                    else:
                        response.failure("Cache stats incomplete")
                except json.JSONDecodeError:
                    response.failure("Invalid cache stats response")
            else:
                response.failure(f"Cache stats failed: {response.status_code}")
    
    def validate_api_response(self, data):
        """Validate API response structure."""
        required_top_level = ["client_name", "version", "high_level", "interpretation"]
        if not all(field in data for field in required_top_level):
            return False
        
        # Validate high_level metrics structure
        if not isinstance(data["high_level"], list) or len(data["high_level"]) == 0:
            return False
        
        for metric in data["high_level"]:
            required_metric_fields = ["label", "current", "previous"]
            if not all(field in metric for field in required_metric_fields):
                return False
        
        return True
    
    @task(1)
    def api_error_handling_test(self):
        """Test API error handling (intentional errors)."""
        # Send invalid data to test error responses
        invalid_csv = "invalid,csv,format\n1,2,3"
        
        files = {
            "file": ("invalid_api.csv", io.StringIO(invalid_csv), "text/csv")
        }
        
        data = {
            "client_name": "API Error Test",
            "user": self.api_key,
            "format": "json"
        }
        
        with self.client.post("/api/generate-report", files=files, data=data,
                             catch_response=True, timeout=30) as response:
            if response.status_code in [400, 422]:  # Expected error codes
                try:
                    error_data = response.json()
                    if "error" in error_data or "detail" in error_data:
                        response.success()  # Proper error handling
                    else:
                        response.failure("Error response missing details")
                except json.JSONDecodeError:
                    response.failure("Error response not valid JSON")
            else:
                response.failure(f"Unexpected error response: {response.status_code}")


# Custom load testing events
@events.test_start.add_listener
def on_test_start(environment, **kwargs):
    """Log when load test starts."""
    print(f"Starting load test at {datetime.now()}")

@events.test_stop.add_listener  
def on_test_stop(environment, **kwargs):
    """Log when load test stops."""
    print(f"Load test completed at {datetime.now()}")
    
    # Log final statistics
    stats = environment.stats
    print(f"Total requests: {stats.total.num_requests}")
    print(f"Total failures: {stats.total.num_failures}")
    print(f"Average response time: {stats.total.avg_response_time:.2f}ms")
    print(f"95th percentile: {stats.total.get_response_time_percentile(0.95):.2f}ms")


# Load test configuration classes
class StressTest(BenchBotUser):
    """High-intensity stress testing user.""" 
    weight = 3
    wait_time = between(0.1, 1)  # Very fast requests
    
    @task
    def stress_health_check(self):
        """Rapid health check requests."""
        self.client.get("/health")


class RealisticUser(BenchBotUser):
    """Realistic user behavior with thinking time."""
    weight = 5
    wait_time = between(5, 30)  # Realistic user thinking time
    
    @task(2)
    def realistic_report_workflow(self):
        """Realistic report generation workflow.""" 
        # Simulate user uploading file, reviewing results
        time.sleep(random.uniform(1, 3))  # File selection time
        
        self.generate_basic_report()
        
        time.sleep(random.uniform(2, 5))  # Review time


# Performance test scenarios
def create_load_test_scenarios():
    """Define different load test scenarios."""
    scenarios = {
        "normal_load": {
            "users": 20,
            "spawn_rate": 2,
            "duration": "5m",
            "description": "Normal business load simulation"
        },
        "peak_load": {
            "users": 50,
            "spawn_rate": 5, 
            "duration": "10m",
            "description": "Peak usage simulation"
        },
        "stress_test": {
            "users": 100,
            "spawn_rate": 10,
            "duration": "15m", 
            "description": "Stress testing maximum capacity"
        },
        "sustained_load": {
            "users": 30,
            "spawn_rate": 3,
            "duration": "30m",
            "description": "Sustained load over extended period"
        }
    }
    
    return scenarios


if __name__ == "__main__":
    """
    Direct execution for load test validation.
    
    Usage:
        python locustfile.py  # Validate configuration
        locust -f locustfile.py --host=http://localhost:8000
    """
    print("BenchBot Locust Load Testing Configuration")
    print("=========================================")
    
    scenarios = create_load_test_scenarios()
    
    print("Available test scenarios:")
    for name, config in scenarios.items():
        print(f"  {name}: {config['description']}")
        print(f"    Users: {config['users']}, Spawn Rate: {config['spawn_rate']}, Duration: {config['duration']}")
    
    print("\nTo run load tests:")
    print("1. Start BenchBot API: uvicorn benchbot_api:app --reload")
    print("2. Run Locust: locust -f locustfile.py --host=http://localhost:8000")
    print("3. Configure test in web UI: http://localhost:8089")
    
    print("\nUser behavior patterns:")
    print("- BenchBotUser: General usage patterns (70% of traffic)")
    print("- PowerUser: Advanced features and comprehensive analysis (20% of traffic)")  
    print("- APIUser: Programmatic access patterns (10% of traffic)")
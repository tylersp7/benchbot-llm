"""
Global pytest configuration and fixtures for BenchBot testing suite.

This module provides shared fixtures, test configurations, and utilities
for comprehensive testing of the BenchBot application.
"""

import os
import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from unittest.mock import Mock, patch
import tempfile
import json
from pathlib import Path

# Set test environment variables
os.environ["BENCHBOT_DRY_RUN"] = "true"
os.environ["OPENAI_API_KEY"] = "sk-test-key-for-testing"
os.environ["LOG_LEVEL"] = "WARNING"  # Reduce noise during testing

# Import application modules after environment setup
import benchbot_api
from benchbot_schema import ClientReportV1, MetricDelta, PredictiveReport, TrendProjection, IndustryBenchmark
from benchbot_forecasting import ForecastingService, MovingAveragePredictor, LinearRegressionPredictor
from benchbot_benchmarks import BenchmarkService
from benchbot_format import fmt_value, fmt_delta


@pytest.fixture(scope="session")
def sample_csv_data():
    """
    Generate realistic marketing data CSV for testing.
    
    REASONING:
    Creates consistent test data that covers various scenarios:
    - Multiple channels (Google, Facebook, LinkedIn)  
    - 8 weeks of historical data
    - Realistic metric relationships (CTR, CVR, spend patterns)
    - Edge cases (zero conversions, high/low performance)
    """
    dates = pd.date_range(start='2024-01-01', periods=56, freq='D')
    channels = ['Google Ads', 'Facebook', 'LinkedIn']
    
    data = []
    week = 1
    
    for i, date in enumerate(dates):
        if i > 0 and i % 7 == 0:
            week += 1
            
        for channel in channels:
            # Generate realistic metrics with some correlation
            base_spend = {'Google Ads': 500, 'Facebook': 300, 'LinkedIn': 200}[channel]
            
            # Add randomness and trends
            spend_multiplier = 1 + np.sin(i / 10) * 0.3 + np.random.normal(0, 0.1)
            spend = max(50, base_spend * spend_multiplier)
            
            # Impressions correlate with spend
            impressions = spend * np.random.uniform(80, 120)
            
            # CTR varies by channel with some randomness
            base_ctr = {'Google Ads': 0.035, 'Facebook': 0.025, 'LinkedIn': 0.045}[channel]
            ctr = max(0.001, base_ctr + np.random.normal(0, 0.01))
            clicks = impressions * ctr
            
            # CVR varies by channel
            base_cvr = {'Google Ads': 0.08, 'Facebook': 0.05, 'LinkedIn': 0.12}[channel]
            cvr = max(0.001, base_cvr + np.random.normal(0, 0.02))
            conversions = clicks * cvr
            
            # Leads (assuming 1.5x conversions on average)
            leads = conversions * np.random.uniform(1.2, 1.8)
            
            data.append({
                'Date': date.strftime('%Y-%m-%d'),
                'Week': week,
                'Channel': channel,
                'Spend': round(spend, 2),
                'Impressions': int(impressions),
                'Clicks': int(clicks),
                'Leads': int(leads),
                'Conversions': int(conversions)
            })
    
    return pd.DataFrame(data)


@pytest.fixture
def sample_csv_file(sample_csv_data, tmp_path):
    """Create a temporary CSV file with sample data."""
    csv_file = tmp_path / "test_data.csv"
    sample_csv_data.to_csv(csv_file, index=False)
    return str(csv_file)


@pytest.fixture
def sample_kpis():
    """Sample current and previous KPIs for testing."""
    k_cur = {
        'Spend': 1500.0,
        'Impressions': 150000.0,
        'Clicks': 4500.0,
        'Leads': 180.0,
        'Conversions': 135.0,
        'CTR': 0.03,
        'CVR': 0.08,
        'CPL': 8.33,
        'CPA': 11.11,
        'CPC': 0.33,
        'CPM': 10.0
    }
    
    k_prev = {
        'Spend': 1200.0,
        'Impressions': 120000.0,
        'Clicks': 3600.0,
        'Leads': 144.0,
        'Conversions': 108.0,
        'CTR': 0.025,
        'CVR': 0.075,
        'CPL': 8.33,
        'CPA': 11.11,
        'CPC': 0.33,
        'CPM': 10.0
    }
    
    return k_cur, k_prev


@pytest.fixture
def mock_openai_client():
    """Mock OpenAI client for testing without API calls."""
    with patch('benchbot_api.get_openai') as mock_get_openai:
        mock_client = Mock()
        mock_response = Mock()
        mock_response.choices = [Mock()]
        mock_response.choices[0].message.content = json.dumps({
            "executive_summary": {
                "what_happened": ["Test metric changes"],
                "efficiency": "Test efficiency analysis",
                "interpretation": "Test interpretation"
            },
            "recommendations": [
                {
                    "horizon": "immediate",
                    "title": "Test recommendation",
                    "actions": ["Test action"],
                    "success_metric": "Test metric"
                }
            ],
            "monitoring_plan": {
                "metrics": ["Spend", "CPL"],
                "alerts": ["Test alert"]
            }
        })
        
        mock_client.chat.completions.create.return_value = mock_response
        mock_get_openai.return_value = mock_client
        yield mock_client


@pytest.fixture
def sample_report():
    """Sample ClientReportV1 for testing."""
    high_level = [
        MetricDelta(label="Spend", current=1500.0, previous=1200.0, pct_change=25.0),
        MetricDelta(label="Leads", current=180.0, previous=144.0, pct_change=25.0),
        MetricDelta(label="CPL", current=8.33, previous=8.33, pct_change=0.0)
    ]
    
    return ClientReportV1(
        client_name="Test Client",
        period_label="Test Period",
        high_level=high_level,
        interpretation="Test interpretation",
        channels=[],
        recommendations=[],
        monitoring={'daily': [], 'alerts': []}
    )


@pytest.fixture
def forecasting_service():
    """Initialize ForecastingService for testing."""
    return ForecastingService()


@pytest.fixture
def benchmark_service():
    """Initialize BenchmarkService for testing."""
    return BenchmarkService()


@pytest.fixture
def sample_trend_projections():
    """Sample trend projections for testing."""
    return [
        TrendProjection(
            metric="CPL",
            current_value=8.33,
            projected_value=9.15,
            projection_period="30d",
            confidence_interval={"lower": 7.8, "upper": 10.5},
            trend_strength="moderate",
            projection_method="linear_regression",
            business_impact="10% increase in cost efficiency expected"
        ),
        TrendProjection(
            metric="Leads",
            current_value=180.0,
            projected_value=220.0,
            projection_period="30d",
            confidence_interval={"lower": 190.0, "upper": 250.0},
            trend_strength="strong",
            projection_method="linear_regression",
            business_impact="22% growth in lead volume projected"
        )
    ]


@pytest.fixture
def sample_industry_benchmarks():
    """Sample industry benchmarks for testing."""
    return [
        IndustryBenchmark(
            metric="CPL",
            industry_average=12.50,
            client_value=8.33,
            percentile=75,
            benchmark_source="industry_data",
            performance_category="above_average"
        ),
        IndustryBenchmark(
            metric="CTR", 
            industry_average=0.025,
            client_value=0.03,
            percentile=68,
            benchmark_source="industry_data",
            performance_category="above_average"
        )
    ]


@pytest.fixture(scope="session")
def test_app():
    """FastAPI test application instance."""
    from fastapi.testclient import TestClient
    return TestClient(benchbot_api.app)


@pytest.fixture
def performance_baseline():
    """Performance baseline metrics for testing."""
    return {
        "api_response_time_p95": 2.0,  # seconds
        "pdf_generation_time_p95": 5.0,  # seconds
        "memory_usage_max_mb": 512,  # MB
        "csv_processing_time_p95": 1.0,  # seconds
        "forecasting_time_p95": 3.0  # seconds
    }


@pytest.fixture
def mock_monitoring_data():
    """Mock monitoring and metrics data."""
    return {
        "requests_total": 1000,
        "requests_success": 950,
        "requests_failed": 50,
        "avg_response_time": 1.2,
        "cache_hit_rate": 0.85,
        "error_rate": 0.05
    }


# Performance test helpers
class PerformanceTracker:
    """Helper class for tracking performance metrics during tests."""
    
    def __init__(self):
        self.metrics = {}
        
    def start_timer(self, name: str):
        """Start timing an operation."""
        self.metrics[name] = {"start": datetime.now()}
        
    def end_timer(self, name: str):
        """End timing an operation and calculate duration."""
        if name in self.metrics and "start" in self.metrics[name]:
            duration = (datetime.now() - self.metrics[name]["start"]).total_seconds()
            self.metrics[name]["duration"] = duration
            return duration
        return 0
        
    def get_duration(self, name: str) -> float:
        """Get duration of a timed operation."""
        return self.metrics.get(name, {}).get("duration", 0)


@pytest.fixture
def performance_tracker():
    """Performance tracking fixture."""
    return PerformanceTracker()


# Test data factories
class TestDataFactory:
    """Factory for generating test data with various scenarios."""
    
    @staticmethod
    def create_csv_with_anomalies():
        """Create CSV data with anomalies for testing edge cases."""
        data = []
        for i in range(14):  # 2 weeks
            week = (i // 7) + 1
            
            # Week 1: Normal data
            if week == 1:
                spend = 1000
                impressions = 100000
                clicks = 3000
                conversions = 150
            # Week 2: Anomaly - high spend, low performance
            else:
                spend = 5000  # 5x increase
                impressions = 80000  # Decreased impressions
                clicks = 1200  # Much lower CTR
                conversions = 30  # Much lower CVR
                
            data.append({
                'Date': (datetime.now() - timedelta(days=14-i)).strftime('%Y-%m-%d'),
                'Week': week,
                'Channel': 'Google Ads',
                'Spend': spend,
                'Impressions': impressions,
                'Clicks': clicks,
                'Leads': conversions * 1.2,
                'Conversions': conversions
            })
            
        return pd.DataFrame(data)
    
    @staticmethod 
    def create_insufficient_data():
        """Create CSV with insufficient data for reliable analysis."""
        return pd.DataFrame([{
            'Date': datetime.now().strftime('%Y-%m-%d'),
            'Week': 1,
            'Channel': 'Google Ads',
            'Spend': 100,
            'Impressions': 1000,
            'Clicks': 10,
            'Leads': 1,
            'Conversions': 0
        }])


@pytest.fixture
def test_data_factory():
    """Test data factory fixture."""
    return TestDataFactory()


# Cleanup fixtures
@pytest.fixture(autouse=True)
def cleanup_temp_files():
    """Automatically cleanup temp files after each test."""
    yield
    # Cleanup matplotlib figures
    import matplotlib.pyplot as plt
    plt.close('all')
    
    # Force garbage collection
    import gc
    gc.collect()


# Test environment validation
def pytest_configure(config):
    """Configure pytest with custom settings."""
    # Ensure test environment is properly set up
    assert os.getenv("BENCHBOT_DRY_RUN") == "true", "Tests must run in dry run mode"
    
    # Create test output directories
    Path("test_outputs").mkdir(exist_ok=True)
    Path("test_outputs/pdfs").mkdir(exist_ok=True)
    Path("test_outputs/charts").mkdir(exist_ok=True)


def pytest_collection_modifyitems(config, items):
    """Modify test collection to add markers based on test names."""
    for item in items:
        # Add markers based on test file names
        if "test_forecasting" in item.nodeid:
            item.add_marker(pytest.mark.forecasting)
        elif "test_api" in item.nodeid:
            item.add_marker(pytest.mark.api)
        elif "test_pdf" in item.nodeid:
            item.add_marker(pytest.mark.pdf)
        elif "integration" in item.nodeid:
            item.add_marker(pytest.mark.integration)
        elif "performance" in item.nodeid:
            item.add_marker(pytest.mark.performance)
        elif "production" in item.nodeid:
            item.add_marker(pytest.mark.production)
        else:
            item.add_marker(pytest.mark.unit)


# Mock external dependencies for consistent testing
@pytest.fixture(autouse=True)
def mock_external_dependencies():
    """Mock external dependencies to avoid network calls in tests."""
    with patch.dict(os.environ, {"BENCHBOT_DRY_RUN": "true"}):
        yield


# Database test fixtures (if needed for future extensions)
@pytest.fixture
def mock_database():
    """Mock database for testing database-dependent features."""
    # Placeholder for future database testing needs
    return Mock()
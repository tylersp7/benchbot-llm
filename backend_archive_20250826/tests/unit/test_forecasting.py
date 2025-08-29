"""
Comprehensive unit tests for BenchBot forecasting algorithms.

Tests cover:
- MovingAveragePredictor algorithm accuracy and edge cases
- LinearRegressionPredictor functionality  
- ForecastingService integration and business logic
- Trend detection and confidence calculations
- Performance and memory usage validation
"""

import pytest
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

from benchbot_forecasting import (
    ForecastingService, 
    MovingAveragePredictor, 
    LinearRegressionPredictor
)
from benchbot_schema import TrendProjection, ForecastInsight


class TestMovingAveragePredictor:
    """Test MovingAveragePredictor algorithm."""
    
    def test_initialization(self):
        """Test predictor initialization with different window sizes."""
        predictor = MovingAveragePredictor(window_size=7)
        assert predictor.window_size == 7
        
        predictor_custom = MovingAveragePredictor(window_size=14)
        assert predictor_custom.window_size == 14
    
    def test_calculate_trend_insufficient_data(self):
        """Test trend calculation with insufficient data."""
        predictor = MovingAveragePredictor(window_size=7)
        
        # Test with empty data
        result = predictor.calculate_trend([])
        assert result["trend"] == "insufficient_data"
        assert result["strength"] == 0
        assert result["confidence"] == "low"
        
        # Test with less than window size
        result = predictor.calculate_trend([10, 12, 11])
        assert result["trend"] == "insufficient_data"
    
    def test_calculate_trend_growing(self):
        """Test trend detection for growing data."""
        predictor = MovingAveragePredictor(window_size=7)
        
        # Create growing trend data
        data = list(range(1, 31))  # 1 to 30, clear upward trend
        result = predictor.calculate_trend(data)
        
        assert result["trend"] == "growing"
        assert result["strength"] > 0
        assert result["ma7"] > result["ma30"]
        assert result["confidence"] in ["low", "medium", "high"]
    
    def test_calculate_trend_declining(self):
        """Test trend detection for declining data.""" 
        predictor = MovingAveragePredictor(window_size=7)
        
        # Create declining trend data
        data = list(range(30, 0, -1))  # 30 to 1, clear downward trend
        result = predictor.calculate_trend(data)
        
        assert result["trend"] == "declining"
        assert result["strength"] > 0
        assert result["ma7"] < result["ma30"]
    
    def test_calculate_trend_flat(self):
        """Test trend detection for flat/stable data."""
        predictor = MovingAveragePredictor(window_size=7)
        
        # Create flat data with minor variations
        data = [100 + np.random.normal(0, 1) for _ in range(30)]
        result = predictor.calculate_trend(data)
        
        # Should detect flat or very weak trend
        assert result["trend"] in ["flat", "growing", "declining"]
        assert abs(result["strength"]) < 0.1  # Very small change
    
    def test_confidence_calculation(self):
        """Test confidence calculation based on data variance."""
        predictor = MovingAveragePredictor(window_size=7)
        
        # Low variance data should have high confidence
        stable_data = [100] * 30
        result = predictor.calculate_trend(stable_data)
        assert result["confidence"] == "high"
        
        # High variance data should have low confidence
        volatile_data = [100 + np.random.normal(0, 50) for _ in range(30)]
        result = predictor.calculate_trend(volatile_data)
        assert result["confidence"] in ["low", "medium"]
    
    def test_project_next_period(self):
        """Test next period projection functionality."""
        predictor = MovingAveragePredictor(window_size=7)
        
        # Test with insufficient data
        result = predictor.project_next_period([])
        assert result["projected_value"] == 0
        
        result = predictor.project_next_period([100])
        assert result["projected_value"] == 100
        
        # Test with growing trend
        growing_data = list(range(1, 31))
        result = predictor.project_next_period(growing_data, periods_ahead=30)
        
        assert "projected_value" in result
        assert "confidence_interval" in result
        assert result["projected_value"] > growing_data[-1]  # Should project growth
        assert result["confidence_interval"]["lower"] >= 0
        assert result["confidence_interval"]["upper"] > result["confidence_interval"]["lower"]
    
    def test_projection_with_declining_trend(self):
        """Test projection with declining data."""
        predictor = MovingAveragePredictor(window_size=7)
        
        declining_data = list(range(100, 70, -1))
        result = predictor.project_next_period(declining_data, periods_ahead=30)
        
        # Should project further decline
        assert result["projected_value"] < declining_data[-1]
        assert result["confidence_interval"]["lower"] >= 0  # Shouldn't go negative


class TestLinearRegressionPredictor:
    """Test LinearRegressionPredictor algorithm."""
    
    def test_initialization(self):
        """Test predictor initialization."""
        predictor = LinearRegressionPredictor()
        assert predictor is not None
    
    def test_fit_and_predict_linear_trend(self):
        """Test fitting and prediction with linear trend."""
        predictor = LinearRegressionPredictor()
        
        # Create perfect linear trend
        x_data = list(range(1, 31))
        y_data = [x * 2 + 10 for x in x_data]  # y = 2x + 10
        
        predictor.fit(x_data, y_data)
        predictions = predictor.predict([31, 32, 33])
        
        # Should predict close to actual linear function
        expected = [31 * 2 + 10, 32 * 2 + 10, 33 * 2 + 10]
        for pred, exp in zip(predictions, expected):
            assert abs(pred - exp) < 1.0  # Within reasonable tolerance
    
    def test_get_trend_strength(self):
        """Test trend strength calculation."""
        predictor = LinearRegressionPredictor()
        
        # Perfect linear trend should have high R²
        x_data = list(range(1, 21))
        y_data = [x * 3 + 5 for x in x_data]
        predictor.fit(x_data, y_data)
        
        strength = predictor.get_trend_strength()
        assert strength > 0.95  # Very strong correlation
        
        # Random data should have low R²
        y_random = [np.random.random() * 100 for _ in x_data]
        predictor.fit(x_data, y_random)
        
        strength_random = predictor.get_trend_strength()
        assert strength_random < 0.5  # Weak correlation
    
    def test_insufficient_data_handling(self):
        """Test handling of insufficient data."""
        predictor = LinearRegressionPredictor()
        
        # Should handle single data point gracefully
        with pytest.raises((ValueError, IndexError)):
            predictor.fit([1], [10])
        
        # Should handle empty data
        with pytest.raises((ValueError, IndexError)):
            predictor.fit([], [])


class TestForecastingService:
    """Test ForecastingService integration and business logic."""
    
    def test_initialization(self):
        """Test service initialization."""
        service = ForecastingService()
        assert service.ma_predictor is not None
        assert service.lr_predictor is not None
    
    def test_generate_trend_projections(self, sample_csv_data):
        """Test trend projection generation with real data."""
        service = ForecastingService()
        
        projections = service.generate_trend_projections(
            sample_csv_data, 
            periods=["7d", "30d"]
        )
        
        assert len(projections) >= 4  # At least CPL, Leads, CTR, CVR
        
        for projection in projections:
            assert isinstance(projection, TrendProjection)
            assert projection.metric in ["CPL", "Leads", "CTR", "CVR", "CPC", "CPM"]
            assert projection.current_value > 0
            assert projection.projected_value >= 0
            assert projection.projection_period in ["7d", "30d"]
            assert projection.trend_strength in ["strong", "moderate", "weak"]
            assert projection.projection_method in ["linear_regression", "moving_average"]
            
            # Validate confidence intervals
            assert projection.confidence_interval["lower"] >= 0
            assert projection.confidence_interval["upper"] >= projection.confidence_interval["lower"]
    
    def test_detect_danger_zones(self, sample_kpis):
        """Test danger zone detection."""
        service = ForecastingService()
        k_cur, k_prev = sample_kpis
        
        # Create mock projections with danger signals
        mock_projections = [
            TrendProjection(
                metric="CPL",
                current_value=8.33,
                projected_value=15.0,  # 80% increase - danger zone
                projection_period="30d",
                confidence_interval={"lower": 12.0, "upper": 18.0},
                trend_strength="strong",
                projection_method="linear_regression"
            )
        ]
        
        alerts = service.detect_danger_zones(k_cur, mock_projections)
        
        assert len(alerts) > 0
        assert any("CPL" in alert for alert in alerts)
        assert any("increase" in alert.lower() for alert in alerts)
    
    def test_identify_growth_opportunities(self):
        """Test growth opportunity identification."""
        service = ForecastingService()
        
        # Mock projections showing growth potential
        projections = [
            TrendProjection(
                metric="CTR",
                current_value=0.025,
                projected_value=0.035,
                projection_period="30d",
                confidence_interval={"lower": 0.03, "upper": 0.04},
                trend_strength="strong",
                projection_method="linear_regression"
            )
        ]
        
        # Mock benchmarks showing underperformance
        from benchbot_schema import IndustryBenchmark
        benchmarks = [
            IndustryBenchmark(
                metric="CTR",
                industry_average=0.035,
                client_value=0.025,
                percentile=30,
                benchmark_source="test",
                performance_category="underperforming"
            )
        ]
        
        opportunities = service.identify_growth_opportunities(projections, benchmarks)
        
        assert len(opportunities) > 0
        assert any("CTR" in opp for opp in opportunities)
    
    def test_forecast_with_seasonal_adjustment(self, sample_csv_data):
        """Test forecasting with seasonal patterns."""
        service = ForecastingService()
        
        # Add artificial seasonal pattern to test data
        df_seasonal = sample_csv_data.copy()
        df_seasonal['Date'] = pd.to_datetime(df_seasonal['Date'])
        df_seasonal['day_of_week'] = df_seasonal['Date'].dt.dayofweek
        
        # Boost weekday performance
        weekday_mask = df_seasonal['day_of_week'] < 5
        df_seasonal.loc[weekday_mask, 'Conversions'] *= 1.3
        
        projections = service.generate_trend_projections(df_seasonal, ["7d", "30d"])
        
        # Should detect and incorporate seasonal patterns
        assert len(projections) > 0
        cvr_projections = [p for p in projections if p.metric == "CVR"]
        assert len(cvr_projections) > 0
    
    def test_memory_usage_large_dataset(self):
        """Test memory usage with large datasets."""
        import psutil
        import os
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        service = ForecastingService()
        
        # Create large dataset (365 days, 5 channels)
        large_data = []
        for day in range(365):
            for channel in ['Google', 'Facebook', 'LinkedIn', 'Twitter', 'TikTok']:
                large_data.append({
                    'Date': (datetime.now() - timedelta(days=365-day)).strftime('%Y-%m-%d'),
                    'Week': (day // 7) + 1,
                    'Channel': channel,
                    'Spend': np.random.uniform(100, 1000),
                    'Impressions': np.random.uniform(10000, 100000),
                    'Clicks': np.random.uniform(300, 3000),
                    'Leads': np.random.uniform(10, 100),
                    'Conversions': np.random.uniform(5, 50)
                })
        
        df_large = pd.DataFrame(large_data)
        
        projections = service.generate_trend_projections(df_large, ["7d", "30d", "90d"])
        
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        memory_increase = final_memory - initial_memory
        
        # Memory usage should be reasonable (< 100MB increase)
        assert memory_increase < 100
        assert len(projections) > 0
    
    def test_edge_case_zero_values(self):
        """Test handling of zero values in data."""
        service = ForecastingService()
        
        # Create data with zero conversions
        zero_data = pd.DataFrame([
            {
                'Date': '2024-01-01',
                'Week': 1,
                'Channel': 'Test',
                'Spend': 1000,
                'Impressions': 50000,
                'Clicks': 1500,
                'Leads': 0,
                'Conversions': 0
            }
        ] * 30)  # 30 days of zero conversions
        
        projections = service.generate_trend_projections(zero_data, ["7d"])
        
        # Should handle zero values gracefully
        cpl_projections = [p for p in projections if p.metric == "CPL"]
        if cpl_projections:  # CPL will be infinite or undefined
            assert cpl_projections[0].projected_value >= 0
    
    def test_performance_benchmarks(self, sample_csv_data, performance_tracker):
        """Test performance benchmarks for forecasting operations."""
        service = ForecastingService()
        
        performance_tracker.start_timer("forecasting_generation")
        
        projections = service.generate_trend_projections(
            sample_csv_data, 
            periods=["7d", "30d", "90d"]
        )
        
        duration = performance_tracker.end_timer("forecasting_generation")
        
        # Should complete within reasonable time (< 3 seconds)
        assert duration < 3.0
        assert len(projections) > 0
        
        # Test memory efficiency
        import sys
        projection_size = sys.getsizeof(projections)
        assert projection_size < 10000  # Should be under 10KB


@pytest.mark.integration
class TestForecastingIntegration:
    """Integration tests for forecasting with other components."""
    
    def test_forecasting_with_api_endpoint(self, test_app, sample_csv_file):
        """Test forecasting integration with API endpoint."""
        with open(sample_csv_file, 'rb') as f:
            response = test_app.post(
                "/api/generate-forecast",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Test Client",
                    "industry": "b2b_saas",
                    "forecast_periods": ["7d", "30d"],
                    "projection_method": "linear_regression"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        assert "forecasting" in data
        assert "trend_projections" in data["forecasting"]
        assert "industry_benchmarks" in data["forecasting"]
        assert len(data["forecasting"]["trend_projections"]) > 0
    
    def test_forecasting_with_report_generation(self, test_app, sample_csv_file):
        """Test forecasting integration with main report endpoint."""
        with open(sample_csv_file, 'rb') as f:
            response = test_app.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Test Client",
                    "user": "test_user",
                    "format": "json",
                    "include_forecasting": "true",
                    "industry": "ecommerce"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should include forecasting data
        if "forecasting" in data:
            forecasting = data["forecasting"]
            assert "trend_projections" in forecasting
            assert "competitive_positioning" in forecasting


@pytest.mark.performance  
class TestForecastingPerformance:
    """Performance-focused tests for forecasting algorithms."""
    
    def test_algorithm_speed_comparison(self, sample_csv_data, performance_tracker):
        """Compare performance of different forecasting algorithms."""
        service = ForecastingService()
        
        # Test Moving Average speed
        performance_tracker.start_timer("ma_forecasting")
        ma_projections = service._generate_ma_projections(sample_csv_data, ["30d"])
        ma_duration = performance_tracker.end_timer("ma_forecasting")
        
        # Test Linear Regression speed  
        performance_tracker.start_timer("lr_forecasting")
        lr_projections = service._generate_lr_projections(sample_csv_data, ["30d"])
        lr_duration = performance_tracker.end_timer("lr_forecasting")
        
        # Both should complete quickly
        assert ma_duration < 1.0
        assert lr_duration < 2.0
        
        # Both should produce results
        assert len(ma_projections) > 0
        assert len(lr_projections) > 0
    
    def test_concurrent_forecasting(self, sample_csv_data):
        """Test forecasting under concurrent load."""
        import threading
        import time
        
        service = ForecastingService()
        results = []
        errors = []
        
        def run_forecasting():
            try:
                projections = service.generate_trend_projections(sample_csv_data, ["7d"])
                results.append(len(projections))
            except Exception as e:
                errors.append(str(e))
        
        # Run 10 concurrent forecasting operations
        threads = [threading.Thread(target=run_forecasting) for _ in range(10)]
        
        start_time = time.time()
        for thread in threads:
            thread.start()
        
        for thread in threads:
            thread.join()
        
        end_time = time.time()
        
        # Should complete without errors
        assert len(errors) == 0
        assert len(results) == 10
        assert all(r > 0 for r in results)
        
        # Should complete in reasonable time despite concurrency
        assert (end_time - start_time) < 10.0


# Property-based testing with Hypothesis
try:
    from hypothesis import given, strategies as st
    
    class TestForecastingProperties:
        """Property-based tests for forecasting algorithms."""
        
        @given(st.lists(st.floats(min_value=1, max_value=1000), min_size=30, max_size=100))
        def test_ma_predictor_properties(self, data):
            """Test MovingAveragePredictor properties with random data."""
            # Filter out invalid values
            data = [x for x in data if not np.isnan(x) and x > 0]
            if len(data) < 30:
                return
            
            predictor = MovingAveragePredictor(window_size=7)
            result = predictor.calculate_trend(data)
            
            # Properties that should always hold
            assert result["trend"] in ["growing", "declining", "flat", "insufficient_data"]
            assert result["strength"] >= 0
            assert result["confidence"] in ["low", "medium", "high"]
            
            if result["trend"] != "insufficient_data":
                assert result["ma7"] > 0
                assert result["ma30"] > 0
        
        @given(
            st.lists(st.floats(min_value=10, max_value=100), min_size=10, max_size=30),
            st.integers(min_value=1, max_value=90)
        )
        def test_projection_properties(self, data, periods_ahead):
            """Test projection properties with random data."""
            # Filter valid data
            data = [x for x in data if not np.isnan(x) and x > 0]
            if len(data) < 10:
                return
            
            predictor = MovingAveragePredictor(window_size=7)
            result = predictor.project_next_period(data, periods_ahead)
            
            # Properties that should always hold
            assert result["projected_value"] >= 0
            assert "confidence_interval" in result
            assert result["confidence_interval"]["lower"] >= 0
            assert result["confidence_interval"]["upper"] >= result["confidence_interval"]["lower"]

except ImportError:
    # Hypothesis not available, skip property-based tests
    pass
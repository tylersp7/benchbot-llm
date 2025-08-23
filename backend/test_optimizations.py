"""
Test suite for BenchBot optimizations
Run with: python -m pytest test_optimizations.py -v
"""
import pytest
import pandas as pd
import numpy as np
import time
import asyncio
from datetime import datetime, timedelta
from typing import Dict, List

# Import modules to test
from optimizations import (
    kpis_for_optimized,
    calculate_derived_metrics_vectorized,
    process_dataframe_efficiently,
    rank_channels_optimized,
    validate_dataframe_structure,
    batch_process_metrics
)
from services import (
    CacheService,
    MetricsService,
    ValidationService,
    RateLimiter
)
from constants import REQUIRED_COLUMNS

# ============= Test Data Generators =============

def generate_test_dataframe(rows: int = 1000) -> pd.DataFrame:
    """Generate a test DataFrame with marketing data."""
    np.random.seed(42)  # For reproducibility
    
    dates = pd.date_range(start='2024-01-01', periods=rows, freq='H')
    channels = np.random.choice(['Google', 'Facebook', 'LinkedIn', 'Twitter'], rows)
    
    data = {
        'Date': dates,
        'Channel': channels,
        'Spend': np.random.uniform(100, 5000, rows),
        'Impressions': np.random.randint(1000, 100000, rows),
        'Clicks': np.random.randint(10, 5000, rows),
        'Leads': np.random.randint(0, 100, rows),
        'Conversions': np.random.randint(0, 50, rows)
    }
    
    return pd.DataFrame(data)

def generate_large_dataframe(rows: int = 50000) -> pd.DataFrame:
    """Generate a large DataFrame for performance testing."""
    return generate_test_dataframe(rows)

# ============= Optimization Tests =============

class TestOptimizations:
    """Test suite for data processing optimizations."""
    
    def test_kpis_for_optimized(self):
        """Test optimized KPI calculation."""
        df_cur = generate_test_dataframe(100)
        df_prev = generate_test_dataframe(100)
        
        k_cur, k_prev = kpis_for_optimized(df_cur, df_prev)
        
        # Verify all metrics are calculated
        expected_metrics = ['Spend', 'Impressions', 'Clicks', 'Leads', 'Conversions', 
                          'CPL', 'CVR', 'CPA', 'CTR']
        for metric in expected_metrics:
            assert metric in k_cur
            assert metric in k_prev
        
        # Verify calculations are correct
        assert k_cur['CPL'] == k_cur['Spend'] / max(k_cur['Leads'], 1)
        assert k_cur['CTR'] == k_cur['Clicks'] / max(k_cur['Impressions'], 1)
    
    def test_calculate_derived_metrics(self):
        """Test derived metrics calculation."""
        metrics = {
            'Spend': 1000,
            'Impressions': 10000,
            'Clicks': 500,
            'Leads': 50,
            'Conversions': 25
        }
        
        result = calculate_derived_metrics_vectorized(metrics)
        
        assert result['CPL'] == 20.0  # 1000 / 50
        assert result['CPA'] == 40.0  # 1000 / 25
        assert result['CTR'] == 0.05  # 500 / 10000
        assert result['CVR'] == 0.05  # 25 / 500
    
    def test_process_dataframe_efficiently(self):
        """Test DataFrame processing efficiency."""
        df = generate_test_dataframe(1000)
        df['Date'] = df['Date'].astype(str)  # Convert to string to test conversion
        
        processed = process_dataframe_efficiently(df)
        
        # Check data types are optimized
        assert processed['Date'].dtype == 'datetime64[ns]'
        assert processed['Spend'].dtype in ['float32', 'float64']
        
        # Check duplicates are removed
        assert len(processed) <= len(df)
        
        # Check sorting
        assert processed['Date'].is_monotonic_increasing
    
    def test_rank_channels_optimized(self):
        """Test channel ranking optimization."""
        df = generate_test_dataframe(1000)
        
        rankings = rank_channels_optimized(df, top_n=3)
        
        assert len(rankings) <= 3
        assert all('Channel' in r for r in rankings)
        assert all('Spend' in r for r in rankings)
        assert all('CPL' in r for r in rankings)
    
    def test_batch_process_metrics(self):
        """Test batch processing for large DataFrames."""
        df = generate_large_dataframe(10000)
        
        processed = batch_process_metrics(df, chunk_size=1000)
        
        assert len(processed) <= len(df)
        assert 'Date' in processed.columns
        assert processed['Date'].dtype == 'datetime64[ns]'
    
    def test_validate_dataframe_structure(self):
        """Test DataFrame validation."""
        # Valid DataFrame
        df_valid = generate_test_dataframe(100)
        is_valid, error = validate_dataframe_structure(df_valid, REQUIRED_COLUMNS)
        assert is_valid
        assert error is None
        
        # Empty DataFrame
        df_empty = pd.DataFrame()
        is_valid, error = validate_dataframe_structure(df_empty, REQUIRED_COLUMNS)
        assert not is_valid
        assert "empty" in error.lower()
        
        # Missing columns
        df_missing = df_valid.drop(columns=['Spend'])
        is_valid, error = validate_dataframe_structure(df_missing, REQUIRED_COLUMNS)
        assert not is_valid
        assert "Spend" in error

# ============= Service Tests =============

class TestServices:
    """Test suite for service classes."""
    
    def test_cache_service(self):
        """Test cache service functionality."""
        cache = CacheService(ttl_seconds=1, max_entries=3)
        
        # Test set and get
        cache.set("key1", "value1")
        assert cache.get("key1") == "value1"
        
        # Test expiration
        time.sleep(1.1)
        assert cache.get("key1") is None
        
        # Test LRU eviction
        cache.set("k1", "v1")
        cache.set("k2", "v2")
        cache.set("k3", "v3")
        cache.get("k1")  # Access k1 to make it recently used
        cache.set("k4", "v4")  # Should evict k2 or k3
        
        assert len(cache.cache) <= 3
    
    def test_metrics_service(self):
        """Test metrics tracking."""
        metrics = MetricsService()
        
        # Test increment
        metrics.increment("requests_total", 5)
        assert metrics.metrics["requests_total"] == 5
        
        # Test timing
        metrics.record_time("processing_time", 1.5)
        metrics.record_time("processing_time", 2.5)
        
        summary = metrics.get_summary()
        assert summary["avg_processing_time"] == 2.0
    
    def test_validation_service(self):
        """Test data validation service."""
        validator = ValidationService()
        
        # Valid DataFrame
        df = generate_test_dataframe(100)
        is_valid, error, cleaned = validator.validate_csv_content(
            df, REQUIRED_COLUMNS, max_rows=1000
        )
        assert is_valid
        assert error is None
        assert cleaned is not None
        
        # Too many rows
        df_large = generate_test_dataframe(2000)
        is_valid, error, cleaned = validator.validate_csv_content(
            df_large, REQUIRED_COLUMNS, max_rows=1000
        )
        assert not is_valid
        assert "exceeds maximum" in error
        
        # Negative values
        df_negative = df.copy()
        df_negative['Spend'] = -100
        is_valid, error, cleaned = validator.validate_csv_content(
            df_negative, REQUIRED_COLUMNS
        )
        assert not is_valid
        assert "negative" in error.lower()
    
    def test_rate_limiter(self):
        """Test rate limiting functionality."""
        limiter = RateLimiter(max_calls=3, time_window=1)
        
        # Should allow first 3 calls
        assert limiter.is_allowed()
        assert limiter.is_allowed()
        assert limiter.is_allowed()
        
        # Should block 4th call
        assert not limiter.is_allowed()
        
        # Should allow after time window
        time.sleep(1.1)
        assert limiter.is_allowed()

# ============= Performance Tests =============

class TestPerformance:
    """Performance benchmarks for optimizations."""
    
    def test_kpi_calculation_performance(self):
        """Benchmark KPI calculation performance."""
        df_cur = generate_large_dataframe(10000)
        df_prev = generate_large_dataframe(10000)
        
        start = time.time()
        k_cur, k_prev = kpis_for_optimized(df_cur, df_prev)
        duration = time.time() - start
        
        print(f"\nKPI calculation for 10k rows: {duration:.3f} seconds")
        assert duration < 1.0  # Should complete in under 1 second
    
    def test_ranking_performance(self):
        """Benchmark channel ranking performance."""
        df = generate_large_dataframe(50000)
        
        start = time.time()
        rankings = rank_channels_optimized(df, top_n=10)
        duration = time.time() - start
        
        print(f"\nChannel ranking for 50k rows: {duration:.3f} seconds")
        assert duration < 2.0  # Should complete in under 2 seconds
    
    def test_batch_processing_performance(self):
        """Benchmark batch processing performance."""
        df = generate_large_dataframe(100000)
        
        start = time.time()
        processed = batch_process_metrics(df, chunk_size=5000)
        duration = time.time() - start
        
        print(f"\nBatch processing for 100k rows: {duration:.3f} seconds")
        assert duration < 5.0  # Should complete in under 5 seconds

# ============= Integration Tests =============

class TestIntegration:
    """Integration tests for combined functionality."""
    
    def test_end_to_end_processing(self):
        """Test complete data processing pipeline."""
        # Generate test data
        df = generate_test_dataframe(5000)
        
        # Validate
        validator = ValidationService()
        is_valid, error, cleaned_df = validator.validate_csv_content(
            df, REQUIRED_COLUMNS
        )
        assert is_valid
        
        # Process
        processed_df = process_dataframe_efficiently(cleaned_df)
        
        # Calculate KPIs
        k_cur, k_prev = kpis_for_optimized(processed_df, processed_df)
        
        # Rank channels
        rankings = rank_channels_optimized(processed_df)
        
        # Verify results
        assert len(rankings) > 0
        assert all(k in k_cur for k in ['Spend', 'CPL', 'CTR'])
    
    def test_cache_with_metrics(self):
        """Test cache service with metrics tracking."""
        cache = CacheService()
        metrics = MetricsService()
        
        # Simulate cache usage
        for i in range(10):
            key = f"key_{i}"
            if cache.get(key):
                metrics.increment("cache_hits")
            else:
                metrics.increment("cache_misses")
                cache.set(key, f"value_{i}")
        
        # Check metrics
        summary = metrics.get_summary()
        assert summary["cache_hits"] + summary["cache_misses"] == 10

# ============= Async Tests =============

@pytest.mark.asyncio
class TestAsync:
    """Test async functionality."""
    
    async def test_concurrent_processing(self):
        """Test concurrent DataFrame processing."""
        dfs = [generate_test_dataframe(1000) for _ in range(5)]
        
        async def process_async(df):
            await asyncio.sleep(0.1)  # Simulate async I/O
            return process_dataframe_efficiently(df)
        
        start = time.time()
        tasks = [process_async(df) for df in dfs]
        results = await asyncio.gather(*tasks)
        duration = time.time() - start
        
        assert len(results) == 5
        assert duration < 1.0  # Should run concurrently

if __name__ == "__main__":
    # Run tests with pytest
    pytest.main([__file__, "-v", "--tb=short"])
    
    # Or run performance benchmarks directly
    print("\n=== Running Performance Benchmarks ===")
    perf = TestPerformance()
    perf.test_kpi_calculation_performance()
    perf.test_ranking_performance()
    perf.test_batch_processing_performance()
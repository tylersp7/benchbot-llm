# benchbot_forecasting.py
"""
Core forecasting and predictive analytics for BenchBot.

This module implements the forecasting capabilities outlined in the BenchBot 
Forecasting Update, including:
- Simple trend projections using linear regression and moving averages
- Industry benchmark comparisons
- Danger zone detection
- Growth opportunity identification
"""

import pandas as pd
import numpy as np
from typing import List, Dict, Optional, Tuple
from datetime import datetime, timedelta
from benchbot_schema import TrendProjection, IndustryBenchmark, ForecastInsight, PredictiveReport
import statistics

class MovingAveragePredictor:
    """Simple moving average trend projection without complex ML."""
    
    def __init__(self, window_size: int = 7):
        self.window_size = window_size
    
    def calculate_trend(self, data: List[float]) -> Dict:
        """
        Calculate trend using moving averages.
        
        REASONING:
        Uses 7-day and 30-day moving averages to detect trend direction and strength.
        This approach is simple but effective for small businesses with limited data.
        
        DESIGN DECISIONS:
        - Uses different window sizes for short-term vs long-term trends
        - Calculates trend strength as percentage difference between MAs
        - Provides confidence based on data consistency
        """
        if len(data) < self.window_size:
            return {"trend": "insufficient_data", "strength": 0, "confidence": "low"}
        
        # Calculate moving averages
        ma7 = statistics.mean(data[-7:]) if len(data) >= 7 else statistics.mean(data)
        ma30 = statistics.mean(data[-30:]) if len(data) >= 30 else statistics.mean(data)
        
        # Trend detection
        trend_direction = "growing" if ma7 > ma30 else "declining" if ma7 < ma30 else "flat"
        trend_strength = abs((ma7 - ma30) / ma30) if ma30 != 0 else 0
        
        # Confidence based on data variance
        recent_variance = np.var(data[-7:]) if len(data) >= 7 else np.var(data)
        confidence = "high" if recent_variance < (ma7 * 0.1) else "medium" if recent_variance < (ma7 * 0.3) else "low"
        
        return {
            "trend": trend_direction,
            "strength": trend_strength,
            "confidence": confidence,
            "ma7": ma7,
            "ma30": ma30
        }
    
    def project_next_period(self, data: List[float], periods_ahead: int = 30) -> Dict:
        """
        Project values for next period using trend analysis.
        
        REASONING:
        Uses linear projection based on recent trend, with confidence intervals
        based on historical variance. This gives businesses actionable forecasts
        without requiring complex ML infrastructure.
        """
        if len(data) < 2:
            return {"projected_value": data[0] if data else 0, "confidence_interval": {"lower": 0, "upper": 0}}
        
        trend_info = self.calculate_trend(data)
        current_value = data[-1]
        
        # Simple linear projection
        if trend_info["trend"] == "growing":
            growth_rate = trend_info["strength"] / 30  # Daily growth rate
            projected_value = current_value * (1 + growth_rate * periods_ahead)
        elif trend_info["trend"] == "declining":
            decline_rate = trend_info["strength"] / 30  # Daily decline rate
            projected_value = current_value * (1 - decline_rate * periods_ahead)
        else:
            projected_value = current_value
        
        # Confidence interval based on historical variance
        variance = np.var(data[-14:]) if len(data) >= 14 else np.var(data)
        std_dev = np.sqrt(variance)
        
        confidence_multiplier = 1.96 if trend_info["confidence"] == "high" else 2.58  # 95% vs 99% confidence
        margin = confidence_multiplier * std_dev
        
        return {
            "projected_value": projected_value,
            "confidence_interval": {
                "lower": max(0, projected_value - margin),
                "upper": projected_value + margin
            }
        }

class LinearRegressionPredictor:
    """Simple linear regression for trend analysis."""
    
    def fit_trend(self, data: List[float]) -> Dict:
        """
        Fit linear trend to historical data.
        
        REASONING:
        Uses numpy's polynomial fitting for simple linear regression.
        This provides slope and intercept for trend projection.
        """
        if len(data) < 3:
            return {"slope": 0, "intercept": data[0] if data else 0, "r_squared": 0}
        
        x = np.arange(len(data))
        y = np.array(data)
        
        # Fit linear trend
        coefficients = np.polyfit(x, y, 1)
        slope, intercept = coefficients
        
        # Calculate R-squared
        y_pred = slope * x + intercept
        ss_res = np.sum((y - y_pred) ** 2)
        ss_tot = np.sum((y - np.mean(y)) ** 2)
        r_squared = 1 - (ss_res / ss_tot) if ss_tot != 0 else 0
        
        return {
            "slope": slope,
            "intercept": intercept,
            "r_squared": r_squared
        }
    
    def project_linear(self, data: List[float], periods_ahead: int = 30) -> Dict:
        """Project using linear regression trend."""
        trend = self.fit_trend(data)
        
        current_period = len(data)
        projected_value = trend["slope"] * (current_period + periods_ahead) + trend["intercept"]
        
        # Confidence based on R-squared
        confidence = "high" if trend["r_squared"] > 0.8 else "medium" if trend["r_squared"] > 0.5 else "low"
        
        # Simple confidence interval based on residuals
        if len(data) >= 3:
            x = np.arange(len(data))
            y = np.array(data)
            y_pred = trend["slope"] * x + trend["intercept"]
            residuals = y - y_pred
            std_residual = np.std(residuals)
            
            margin = 1.96 * std_residual
            confidence_interval = {
                "lower": max(0, projected_value - margin),
                "upper": projected_value + margin
            }
        else:
            confidence_interval = {"lower": projected_value * 0.8, "upper": projected_value * 1.2}
        
        return {
            "projected_value": projected_value,
            "confidence_interval": confidence_interval,
            "confidence": confidence
        }

class ForecastingService:
    """
    Main forecasting service that coordinates different prediction methods.
    
    REASONING:
    Provides a unified interface for all forecasting capabilities.
    Implements the strategy pattern to allow different prediction methods
    based on data availability and requirements.
    """
    
    def __init__(self):
        self.ma_predictor = MovingAveragePredictor()
        self.lr_predictor = LinearRegressionPredictor()
        
        # Key metric thresholds for danger zone detection
        self.danger_thresholds = {
            "CPL": {"warning": 100, "critical": 200},
            "CPA": {"warning": 300, "critical": 500}, 
            "CTR": {"warning": 0.01, "critical": 0.005},
            "CVR": {"warning": 0.02, "critical": 0.01},
            "Spend": {"warning": 10000, "critical": 20000}
        }
    
    def generate_trend_projections(self, df: pd.DataFrame, periods: List[str] = ["7d", "30d"]) -> List[TrendProjection]:
        """
        Generate trend projections for all key metrics.
        
        REASONING:
        Analyzes historical data for each metric and provides projections
        using the most appropriate method based on data availability.
        Focus on actionable metrics that businesses can respond to.
        """
        projections = []
        
        # Key metrics to forecast (prioritized from PDF recommendations)
        key_metrics = ["Spend", "Impressions", "Clicks", "Leads", "Conversions", "CPL", "CVR", "CPA", "CTR"]
        
        for metric in key_metrics:
            if metric in df.columns:
                # Get historical data for this metric
                historical_data = df[metric].dropna().tolist()
                
                if len(historical_data) < 2:
                    continue
                
                current_value = historical_data[-1]
                
                for period in periods:
                    days_ahead = int(period.rstrip('d'))
                    
                    # Choose prediction method based on data availability
                    if len(historical_data) >= 14:
                        # Use linear regression for longer series
                        projection = self.lr_predictor.project_linear(historical_data, days_ahead)
                        method = "linear_regression"
                    else:
                        # Use moving average for shorter series
                        projection = self.ma_predictor.project_next_period(historical_data, days_ahead)
                        method = "moving_average"
                    
                    # Determine trend strength
                    trend_info = self.ma_predictor.calculate_trend(historical_data)
                    strength = "strong" if trend_info["strength"] > 0.2 else "moderate" if trend_info["strength"] > 0.1 else "weak"
                    
                    # Generate business impact statement
                    impact = self._generate_business_impact(metric, current_value, projection["projected_value"], period)
                    
                    projections.append(TrendProjection(
                        metric=metric,
                        current_value=current_value,
                        projected_value=projection["projected_value"],
                        projection_period=period,
                        confidence_interval=projection["confidence_interval"],
                        trend_strength=strength,
                        projection_method=method,
                        business_impact=impact
                    ))
        
        return projections
    
    def detect_danger_zones(self, current_metrics: Dict, projections: List[TrendProjection]) -> List[str]:
        """
        Identify metrics approaching critical thresholds.
        
        REASONING:
        Proactive warning system to help businesses avoid budget exhaustion
        or performance degradation. Based on PDF recommendation for warning signals.
        """
        warnings = []
        
        for projection in projections:
            metric = projection.metric
            projected_value = projection.projected_value
            period = projection.projection_period
            
            if metric in self.danger_thresholds:
                thresholds = self.danger_thresholds[metric]
                
                # Check if projected value exceeds thresholds
                if projected_value >= thresholds["critical"]:
                    warnings.append(f"{metric} projected to reach critical level (${projected_value:.0f}) within {period}")
                elif projected_value >= thresholds["warning"]:
                    warnings.append(f"{metric} trending toward warning threshold (${projected_value:.0f}) within {period}")
            
            # Budget exhaustion warning (if spend is accelerating)
            if metric == "Spend" and projection.trend_strength in ["strong", "moderate"]:
                daily_spend = projected_value / int(period.rstrip('d'))
                monthly_projection = daily_spend * 30
                if monthly_projection > current_metrics.get("monthly_budget", float('inf')):
                    warnings.append(f"Current spend trajectory will exhaust monthly budget by {period}")
        
        return warnings
    
    def identify_growth_opportunities(self, projections: List[TrendProjection], 
                                   benchmarks: List[IndustryBenchmark]) -> List[str]:
        """
        Find optimization opportunities based on trends and benchmarks.
        
        REASONING:
        Combines trend analysis with industry comparisons to identify
        specific actions businesses can take to improve performance.
        """
        opportunities = []
        
        # Create benchmark lookup
        benchmark_dict = {b.metric: b for b in benchmarks}
        
        for projection in projections:
            metric = projection.metric
            
            # Check for underperformance vs industry
            if metric in benchmark_dict:
                benchmark = benchmark_dict[metric]
                if benchmark.percentile < 25:  # Bottom quartile
                    opportunities.append(f"Your {metric} is in bottom 25% of industry - focus area for improvement")
            
            # Identify declining metrics that need attention
            if projection.trend_strength in ["strong", "moderate"] and projection.projected_value < projection.current_value:
                opportunities.append(f"{metric} declining - consider diversifying traffic sources or refreshing creative")
            
            # High-performing metrics to scale
            if metric in benchmark_dict and benchmark_dict[metric].percentile > 75:
                if projection.projected_value > projection.current_value:
                    opportunities.append(f"{metric} outperforming industry and growing - opportunity to scale investment")
        
        # Add channel-specific opportunities from PDF recommendations
        opportunities.extend([
            "Test organic social (TikTok/Reels) for zero-CAC lead generation",
            "Implement retargeting campaigns - typically 50% lower CPL than cold traffic",
            "Consider YouTube Shorts ads - currently underpriced in most markets"
        ])
        
        return opportunities[:5]  # Limit to top 5 opportunities
    
    def _generate_business_impact(self, metric: str, current: float, projected: float, period: str) -> str:
        """Generate human-readable business impact statement."""
        change_pct = ((projected - current) / current * 100) if current != 0 else 0
        direction = "increase" if change_pct > 0 else "decrease"
        
        impact_templates = {
            "CPL": f"Cost per lead projected to {direction} by {abs(change_pct):.1f}% over {period}",
            "CPA": f"Cost per acquisition trending {direction} by {abs(change_pct):.1f}% in {period}",
            "CVR": f"Conversion rate expected to {direction} by {abs(change_pct):.1f}% within {period}",
            "Spend": f"Ad spend projected to {direction} by ${abs(projected - current):.0f} over {period}",
            "Leads": f"Lead volume forecasted to {direction} by {abs(change_pct):.1f}% in {period}"
        }
        
        return impact_templates.get(metric, f"{metric} projected to change by {change_pct:.1f}% over {period}")
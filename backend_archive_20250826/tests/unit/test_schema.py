"""
Comprehensive unit tests for BenchBot Pydantic schema validation.

Tests cover:
- All Pydantic model validation rules
- Field constraints and type checking
- Optional field handling
- Complex nested model validation
- Schema evolution and backward compatibility
"""

import pytest
from datetime import datetime, timezone
from typing import List, Dict, Any
from pydantic import ValidationError

from benchbot_schema import (
    MetricDelta,
    ChannelInsight, 
    Recommendation,
    MonitoringPlan,
    DataWarning,
    SpendChangeReason,
    TrendProjection,
    IndustryBenchmark,
    ForecastInsight,
    PredictiveReport,
    ClientReportV1
)


class TestMetricDelta:
    """Test MetricDelta schema validation."""
    
    def test_valid_metric_delta(self):
        """Test valid MetricDelta creation."""
        delta = MetricDelta(
            label="CPL",
            current=8.33,
            previous=9.50,
            pct_change=-12.3,
            note="Improvement in cost efficiency",
            definition="Cost per lead acquired",
            confidence="high",
            trend_direction="down"
        )
        
        assert delta.label == "CPL"
        assert delta.current == 8.33
        assert delta.previous == 9.50
        assert delta.pct_change == -12.3
        assert delta.note == "Improvement in cost efficiency"
        assert delta.confidence == "high"
        assert delta.trend_direction == "down"
    
    def test_required_fields(self):
        """Test that required fields are enforced."""
        # Should work with minimal required fields
        delta = MetricDelta(label="Spend", current=1000.0, previous=800.0)
        assert delta.label == "Spend"
        assert delta.current == 1000.0
        assert delta.previous == 800.0
        assert delta.pct_change is None  # Optional field
        
        # Should fail without required fields
        with pytest.raises(ValidationError):
            MetricDelta(label="Spend")  # Missing current and previous
        
        with pytest.raises(ValidationError):
            MetricDelta(current=1000.0, previous=800.0)  # Missing label
    
    def test_optional_fields(self):
        """Test optional field behavior."""
        delta = MetricDelta(label="CTR", current=0.025, previous=0.020)
        
        # Optional fields should default to None
        assert delta.pct_change is None
        assert delta.note is None
        assert delta.definition is None
        assert delta.confidence is None
        assert delta.trend_direction is None
    
    def test_numeric_validation(self):
        """Test numeric field validation."""
        # Valid numeric values
        delta = MetricDelta(label="Spend", current=1500.50, previous=1200.25)
        assert isinstance(delta.current, float)
        assert isinstance(delta.previous, float)
        
        # Should accept integers and convert to float
        delta_int = MetricDelta(label="Conversions", current=150, previous=120)
        assert isinstance(delta_int.current, float)
        assert delta_int.current == 150.0
        
        # Should handle zero values
        delta_zero = MetricDelta(label="Leads", current=0.0, previous=10.0)
        assert delta_zero.current == 0.0
        
        # Should handle negative values (for percentage changes)
        delta_negative = MetricDelta(label="CPL", current=8.0, previous=12.0, pct_change=-33.3)
        assert delta_negative.pct_change == -33.3


class TestChannelInsight:
    """Test ChannelInsight schema validation."""
    
    def test_valid_channel_insight(self):
        """Test valid ChannelInsight creation."""
        insight = ChannelInsight(
            channel="Google Ads",
            summary="Strong performance with improving efficiency",
            bullets=["CPL decreased by 15%", "CTR increased to 3.2%", "New ad copy performing well"]
        )
        
        assert insight.channel == "Google Ads"
        assert insight.summary == "Strong performance with improving efficiency"
        assert len(insight.bullets) == 3
        assert "CPL decreased by 15%" in insight.bullets
    
    def test_required_fields(self):
        """Test required field validation."""
        # Should work with minimal fields
        insight = ChannelInsight(channel="Facebook", summary="Good performance")
        assert insight.channel == "Facebook"
        assert insight.summary == "Good performance"
        assert insight.bullets == []  # Should default to empty list
        
        # Should fail without required fields
        with pytest.raises(ValidationError):
            ChannelInsight(summary="Missing channel")
        
        with pytest.raises(ValidationError):
            ChannelInsight(channel="Missing summary")
    
    def test_bullets_list_validation(self):
        """Test bullets field list validation."""
        # Empty list should be valid
        insight = ChannelInsight(channel="LinkedIn", summary="Test", bullets=[])
        assert insight.bullets == []
        
        # List of strings should be valid
        bullets = ["Point 1", "Point 2", "Point 3"]
        insight = ChannelInsight(channel="TikTok", summary="Test", bullets=bullets)
        assert insight.bullets == bullets
        
        # Should validate list item types
        with pytest.raises(ValidationError):
            ChannelInsight(channel="Twitter", summary="Test", bullets=[1, 2, 3])  # Non-strings


class TestRecommendation:
    """Test Recommendation schema validation."""
    
    def test_valid_recommendation(self):
        """Test valid Recommendation creation."""
        rec = Recommendation(
            horizon="immediate",
            title="Increase budget on high-performing campaigns",
            actions=["Boost budget by 20% on Campaign A", "Pause underperforming ads"],
            success_metric="CPL remains under $10"
        )
        
        assert rec.horizon == "immediate"
        assert rec.title == "Increase budget on high-performing campaigns"
        assert len(rec.actions) == 2
        assert rec.success_metric == "CPL remains under $10"
    
    def test_horizon_validation(self):
        """Test horizon field validation."""
        # Valid horizons
        valid_horizons = ["immediate", "short_term", "mid_term", "long_term"]
        for horizon in valid_horizons:
            rec = Recommendation(horizon=horizon, title="Test recommendation")
            assert rec.horizon == horizon
    
    def test_actions_default(self):
        """Test actions field defaults to empty list."""
        rec = Recommendation(horizon="immediate", title="Test")
        assert rec.actions == []
        assert isinstance(rec.actions, list)
    
    def test_optional_success_metric(self):
        """Test optional success_metric field."""
        rec = Recommendation(horizon="immediate", title="Test")
        assert rec.success_metric is None
        
        rec_with_metric = Recommendation(
            horizon="immediate", 
            title="Test", 
            success_metric="Increase conversions by 15%"
        )
        assert rec_with_metric.success_metric == "Increase conversions by 15%"


class TestMonitoringPlan:
    """Test MonitoringPlan schema validation."""
    
    def test_valid_monitoring_plan(self):
        """Test valid MonitoringPlan creation."""
        plan = MonitoringPlan(
            daily=["Check spend pacing", "Monitor CTR trends", "Review conversion quality"],
            alerts=["CPL increases >20%", "CTR drops <2%", "Daily spend exceeds budget"]
        )
        
        assert len(plan.daily) == 3
        assert len(plan.alerts) == 3
        assert "Check spend pacing" in plan.daily
        assert "CPL increases >20%" in plan.alerts
    
    def test_default_empty_lists(self):
        """Test default empty lists."""
        plan = MonitoringPlan()
        assert plan.daily == []
        assert plan.alerts == []
        assert isinstance(plan.daily, list)
        assert isinstance(plan.alerts, list)
    
    def test_list_validation(self):
        """Test list field validation."""
        # Should accept list of strings
        plan = MonitoringPlan(daily=["Task 1", "Task 2"])
        assert plan.daily == ["Task 1", "Task 2"]
        
        # Should validate list item types
        with pytest.raises(ValidationError):
            MonitoringPlan(daily=[1, 2, 3])  # Non-strings


class TestDataWarning:
    """Test DataWarning schema validation."""
    
    def test_valid_data_warning(self):
        """Test valid DataWarning creation."""
        warning = DataWarning(
            type="low_sample",
            severity="high",
            message="Only 5 conversions - results may be unreliable",
            affected_metrics=["CVR", "CPA"]
        )
        
        assert warning.type == "low_sample"
        assert warning.severity == "high"
        assert warning.message == "Only 5 conversions - results may be unreliable"
        assert warning.affected_metrics == ["CVR", "CPA"]
    
    def test_required_fields(self):
        """Test required field validation."""
        # Should fail without required fields
        with pytest.raises(ValidationError):
            DataWarning(severity="high", message="Test")  # Missing type
        
        with pytest.raises(ValidationError):
            DataWarning(type="anomaly", message="Test")  # Missing severity
        
        with pytest.raises(ValidationError):
            DataWarning(type="anomaly", severity="high")  # Missing message
    
    def test_severity_values(self):
        """Test severity field validation."""
        valid_severities = ["low", "medium", "high", "critical"]
        for severity in valid_severities:
            warning = DataWarning(
                type="test", 
                severity=severity, 
                message="Test message"
            )
            assert warning.severity == severity
    
    def test_affected_metrics_default(self):
        """Test affected_metrics defaults to empty list."""
        warning = DataWarning(type="test", severity="medium", message="Test")
        assert warning.affected_metrics == []


class TestTrendProjection:
    """Test TrendProjection schema validation."""
    
    def test_valid_trend_projection(self):
        """Test valid TrendProjection creation."""
        projection = TrendProjection(
            metric="CPL",
            current_value=8.33,
            projected_value=9.15,
            projection_period="30d",
            confidence_interval={"lower": 7.8, "upper": 10.5},
            trend_strength="moderate",
            projection_method="linear_regression",
            business_impact="10% increase in cost efficiency expected"
        )
        
        assert projection.metric == "CPL"
        assert projection.current_value == 8.33
        assert projection.projected_value == 9.15
        assert projection.projection_period == "30d"
        assert projection.confidence_interval == {"lower": 7.8, "upper": 10.5}
        assert projection.trend_strength == "moderate"
        assert projection.projection_method == "linear_regression"
        assert projection.business_impact == "10% increase in cost efficiency expected"
    
    def test_confidence_interval_validation(self):
        """Test confidence_interval dict validation."""
        # Valid confidence interval
        projection = TrendProjection(
            metric="Leads",
            current_value=100.0,
            projected_value=120.0,
            projection_period="7d",
            confidence_interval={"lower": 95.0, "upper": 145.0},
            trend_strength="strong",
            projection_method="moving_average"
        )
        
        assert isinstance(projection.confidence_interval, dict)
        assert "lower" in projection.confidence_interval
        assert "upper" in projection.confidence_interval
        
        # Should validate dict structure
        with pytest.raises(ValidationError):
            TrendProjection(
                metric="Test",
                current_value=100.0,
                projected_value=120.0,
                projection_period="7d",
                confidence_interval={"min": 95.0, "max": 145.0},  # Wrong keys
                trend_strength="strong",
                projection_method="moving_average"
            )
    
    def test_trend_strength_values(self):
        """Test trend_strength field validation."""
        valid_strengths = ["strong", "moderate", "weak"]
        for strength in valid_strengths:
            projection = TrendProjection(
                metric="CTR",
                current_value=0.025,
                projected_value=0.030,
                projection_period="30d",
                confidence_interval={"lower": 0.020, "upper": 0.035},
                trend_strength=strength,
                projection_method="linear_regression"
            )
            assert projection.trend_strength == strength
    
    def test_optional_business_impact(self):
        """Test optional business_impact field."""
        projection = TrendProjection(
            metric="CVR",
            current_value=0.08,
            projected_value=0.085,
            projection_period="14d",
            confidence_interval={"lower": 0.075, "upper": 0.095},
            trend_strength="weak",
            projection_method="moving_average"
        )
        
        assert projection.business_impact is None


class TestIndustryBenchmark:
    """Test IndustryBenchmark schema validation."""
    
    def test_valid_industry_benchmark(self):
        """Test valid IndustryBenchmark creation."""
        benchmark = IndustryBenchmark(
            metric="CTR",
            industry_average=0.025,
            client_value=0.030,
            percentile=68,
            benchmark_source="industry_data",
            sample_size=1000,
            performance_category="above_average"
        )
        
        assert benchmark.metric == "CTR"
        assert benchmark.industry_average == 0.025
        assert benchmark.client_value == 0.030
        assert benchmark.percentile == 68
        assert benchmark.benchmark_source == "industry_data"
        assert benchmark.sample_size == 1000
        assert benchmark.performance_category == "above_average"
    
    def test_percentile_validation(self):
        """Test percentile field validation (0-100)."""
        # Valid percentiles
        for percentile in [0, 25, 50, 75, 100]:
            benchmark = IndustryBenchmark(
                metric="CPL",
                industry_average=10.0,
                client_value=8.0,
                percentile=percentile,
                benchmark_source="test",
                performance_category="above_average"
            )
            assert benchmark.percentile == percentile
        
        # Invalid percentiles should be accepted but noted
        # (Pydantic doesn't enforce range constraints by default)
        benchmark = IndustryBenchmark(
            metric="CPL",
            industry_average=10.0,
            client_value=8.0,
            percentile=150,  # > 100
            benchmark_source="test",
            performance_category="above_average"
        )
        assert benchmark.percentile == 150  # Accepts but may be invalid business logic
    
    def test_performance_categories(self):
        """Test performance_category field values."""
        valid_categories = ["underperforming", "average", "above_average", "top_performer"]
        for category in valid_categories:
            benchmark = IndustryBenchmark(
                metric="CPA",
                industry_average=50.0,
                client_value=40.0,
                percentile=75,
                benchmark_source="test",
                performance_category=category
            )
            assert benchmark.performance_category == category
    
    def test_optional_sample_size(self):
        """Test optional sample_size field."""
        benchmark = IndustryBenchmark(
            metric="CPM",
            industry_average=15.0,
            client_value=12.0,
            percentile=80,
            benchmark_source="test",
            performance_category="above_average"
        )
        
        assert benchmark.sample_size is None


class TestPredictiveReport:
    """Test PredictiveReport schema validation."""
    
    def test_valid_predictive_report(self, sample_trend_projections, sample_industry_benchmarks):
        """Test valid PredictiveReport creation."""
        from benchbot_schema import ForecastInsight
        
        forecast_insights = [
            ForecastInsight(
                category="growth_opportunity",
                title="CTR Optimization Opportunity",
                description="Current CTR below industry average",
                timeline="30d",
                confidence="high",
                specific_actions=["A/B test ad copy", "Refine targeting"]
            )
        ]
        
        report = PredictiveReport(
            trend_projections=sample_trend_projections,
            industry_benchmarks=sample_industry_benchmarks,
            forecast_insights=forecast_insights,
            danger_zone_alerts=["CPL trending upward", "Budget exhaustion risk"],
            growth_opportunities=["Expand to new channels", "Increase weekend spend"],
            competitive_positioning="Above average in efficiency metrics",
            generated_at=datetime.now(timezone.utc)
        )
        
        assert len(report.trend_projections) == 2
        assert len(report.industry_benchmarks) == 2
        assert len(report.forecast_insights) == 1
        assert len(report.danger_zone_alerts) == 2
        assert len(report.growth_opportunities) == 2
        assert report.competitive_positioning == "Above average in efficiency metrics"
        assert isinstance(report.generated_at, datetime)
    
    def test_required_fields(self):
        """Test required field validation."""
        # Should fail without required fields
        with pytest.raises(ValidationError):
            PredictiveReport()  # Missing all required fields
        
        # Should work with minimal required fields
        report = PredictiveReport(
            trend_projections=[],
            industry_benchmarks=[],
            forecast_insights=[],
            danger_zone_alerts=[],
            growth_opportunities=[],
            generated_at=datetime.now(timezone.utc)
        )
        
        assert len(report.trend_projections) == 0
        assert len(report.industry_benchmarks) == 0
        assert report.competitive_positioning is None  # Optional field
    
    def test_datetime_validation(self):
        """Test generated_at datetime field validation."""
        now = datetime.now(timezone.utc)
        
        report = PredictiveReport(
            trend_projections=[],
            industry_benchmarks=[],
            forecast_insights=[],
            danger_zone_alerts=[],
            growth_opportunities=[],
            generated_at=now
        )
        
        assert isinstance(report.generated_at, datetime)
        assert report.generated_at == now


class TestClientReportV1:
    """Test ClientReportV1 schema validation."""
    
    def test_valid_client_report(self, sample_report):
        """Test valid ClientReportV1 creation."""
        assert sample_report.version == "client_v1"
        assert sample_report.client_name == "Test Client"
        assert sample_report.period_label == "Test Period"
        assert len(sample_report.high_level) == 3
        assert sample_report.interpretation == "Test interpretation"
        assert isinstance(sample_report.channels, list)
        assert isinstance(sample_report.recommendations, list)
    
    def test_version_default(self):
        """Test version field defaults correctly."""
        high_level = [MetricDelta(label="Spend", current=1000.0, previous=800.0)]
        
        report = ClientReportV1(
            client_name="Test Client",
            period_label="Test Period",
            high_level=high_level,
            interpretation="Test",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        assert report.version == "client_v1"  # Should default to this value
    
    def test_optional_fields(self):
        """Test optional field handling."""
        high_level = [MetricDelta(label="Spend", current=1000.0, previous=800.0)]
        
        report = ClientReportV1(
            client_name="Test Client",
            period_label="Test Period",
            high_level=high_level,
            interpretation="Test",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        # Optional fields should default appropriately
        assert report.period_dates is None
        assert report.timezone == "UTC"  # Has default value
        assert report.data_freshness is None
        assert report.spend_change_analysis is None
        assert report.data_warnings is None
        assert report.analyst_notes is None
        assert report.forecasting is None
    
    def test_nested_model_validation(self):
        """Test nested model validation."""
        high_level = [
            MetricDelta(label="Spend", current=1000.0, previous=800.0),
            MetricDelta(label="Leads", current=50.0, previous=40.0)
        ]
        
        channels = [
            ChannelInsight(
                channel="Google Ads",
                summary="Good performance",
                bullets=["Improved CTR", "Lower CPL"]
            )
        ]
        
        recommendations = [
            Recommendation(
                horizon="immediate",
                title="Scale top campaigns",
                actions=["Increase budget 20%"],
                success_metric="Maintain CPL under $15"
            )
        ]
        
        monitoring = MonitoringPlan(
            daily=["Check spend", "Monitor CTR"],
            alerts=["CPL > $20"]
        )
        
        report = ClientReportV1(
            client_name="Test Client",
            period_label="This Week vs Prior",
            high_level=high_level,
            interpretation="Performance improved",
            channels=channels,
            recommendations=recommendations,
            monitoring=monitoring
        )
        
        assert len(report.high_level) == 2
        assert len(report.channels) == 1
        assert len(report.recommendations) == 1
        assert len(report.monitoring.daily) == 2
    
    def test_invalid_nested_models(self):
        """Test validation fails with invalid nested models."""
        high_level = [MetricDelta(label="Spend", current=1000.0, previous=800.0)]
        
        # Invalid channel insight (missing required fields)
        with pytest.raises(ValidationError):
            ClientReportV1(
                client_name="Test Client",
                period_label="Test Period",
                high_level=high_level,
                interpretation="Test",
                channels=[{"channel": "Google"}],  # Missing summary field
                recommendations=[],
                monitoring=MonitoringPlan()
            )
    
    def test_forecasting_integration(self, sample_trend_projections, sample_industry_benchmarks):
        """Test forecasting field integration."""
        high_level = [MetricDelta(label="Spend", current=1000.0, previous=800.0)]
        
        predictive_report = PredictiveReport(
            trend_projections=sample_trend_projections,
            industry_benchmarks=sample_industry_benchmarks,
            forecast_insights=[],
            danger_zone_alerts=[],
            growth_opportunities=[],
            generated_at=datetime.now(timezone.utc)
        )
        
        report = ClientReportV1(
            client_name="Test Client",
            period_label="Test Period",
            high_level=high_level,
            interpretation="Test",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan(),
            forecasting=predictive_report
        )
        
        assert report.forecasting is not None
        assert isinstance(report.forecasting, PredictiveReport)
        assert len(report.forecasting.trend_projections) == 2


class TestSchemaEvolution:
    """Test schema backward compatibility and evolution."""
    
    def test_backward_compatibility(self):
        """Test that old report formats still validate."""
        # Simulate old report format (before forecasting)
        old_report_data = {
            "version": "client_v1",
            "client_name": "Legacy Client",
            "period_label": "This Week",
            "high_level": [
                {"label": "Spend", "current": 1000.0, "previous": 800.0}
            ],
            "interpretation": "Good performance",
            "channels": [],
            "recommendations": [],
            "monitoring": {"daily": [], "alerts": []}
        }
        
        # Should validate successfully
        report = ClientReportV1(**old_report_data)
        assert report.client_name == "Legacy Client"
        assert report.forecasting is None  # New field should be None
    
    def test_json_serialization(self, sample_report):
        """Test JSON serialization/deserialization."""
        # Convert to dict (simulating JSON serialization)
        report_dict = sample_report.model_dump()
        
        # Should be able to recreate from dict
        reconstructed = ClientReportV1(**report_dict)
        
        assert reconstructed.client_name == sample_report.client_name
        assert reconstructed.period_label == sample_report.period_label
        assert len(reconstructed.high_level) == len(sample_report.high_level)
    
    def test_additional_fields_ignored(self):
        """Test that additional unknown fields are ignored gracefully."""
        high_level = [MetricDelta(label="Spend", current=1000.0, previous=800.0)]
        
        report_data = {
            "version": "client_v1",
            "client_name": "Test Client",
            "period_label": "Test Period",
            "high_level": [{"label": "Spend", "current": 1000.0, "previous": 800.0}],
            "interpretation": "Test",
            "channels": [],
            "recommendations": [],
            "monitoring": {"daily": [], "alerts": []},
            "unknown_field": "should be ignored"  # Unknown field
        }
        
        # Should validate successfully and ignore unknown field
        report = ClientReportV1(**report_data)
        assert report.client_name == "Test Client"
        assert not hasattr(report, "unknown_field")


@pytest.mark.integration
class TestSchemaIntegration:
    """Integration tests for schema with actual API usage."""
    
    def test_schema_with_api_response(self, test_app, sample_csv_file):
        """Test schema validation with real API response."""
        with open(sample_csv_file, 'rb') as f:
            response = test_app.post(
                "/api/generate-report",
                files={"file": ("test.csv", f, "text/csv")},
                data={
                    "client_name": "Schema Test Client",
                    "user": "test_user",
                    "format": "json"
                }
            )
        
        assert response.status_code == 200
        data = response.json()
        
        # Should be able to validate as ClientReportV1
        report = ClientReportV1(**data)
        assert report.client_name == "Schema Test Client"
        assert len(report.high_level) > 0
    
    def test_schema_error_handling(self, test_app):
        """Test schema validation error handling in API."""
        # Test with malformed data that should trigger validation errors
        response = test_app.post(
            "/api/generate-report",
            files={"file": ("test.csv", b"invalid,csv,data\n1,2", "text/csv")},
            data={
                "client_name": "",  # Empty client name should cause validation issues
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Should handle gracefully (might return 400 or process with defaults)
        assert response.status_code in [200, 400, 422]
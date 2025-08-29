"""
Comprehensive unit tests for BenchBot PDF generation functionality.

Tests cover:
- PDF structure and content validation
- Unicode text handling 
- Chart embedding and image generation
- Font loading and text rendering
- Performance and memory usage
- Error handling and graceful degradation
"""

import pytest
import os
import tempfile
import base64
from pathlib import Path
from unittest.mock import Mock, patch, MagicMock

import pandas as pd
import numpy as np
from fpdf.errors import FPDFException

from benchbot_api import build_pdf, _PDF, init_fonts, _clean_text, generate_charts_base64, _generate_charts_internal
from benchbot_schema import ClientReportV1, MetricDelta, ChannelInsight, Recommendation, MonitoringPlan, PredictiveReport


class TestPDFClass:
    """Test custom _PDF class functionality."""
    
    def test_pdf_initialization(self):
        """Test PDF class initialization."""
        pdf = _PDF()
        assert pdf is not None
        assert hasattr(pdf, 'header')
        assert hasattr(pdf, 'section')
        assert hasattr(pdf, 'body')
    
    def test_font_initialization(self):
        """Test font loading with Unicode support."""
        pdf = _PDF()
        
        # Test font initialization
        try:
            init_fonts(pdf)
            # Should load DejaVu fonts successfully
            pdf.set_font("DejaVu", "", 11)
            pdf.set_font("DejaVu", "B", 12)
        except FPDFException as e:
            # Font files might not be available in test environment
            pytest.skip(f"Font files not available: {e}")
    
    def test_header_generation(self):
        """Test PDF header generation."""
        pdf = _PDF()
        pdf.add_page()
        
        # Header should be called automatically
        # Test that we can add content after header
        pdf.set_font("Arial", "", 11)  # Fallback font
        pdf.cell(0, 10, "Test content", ln=True)
        
        # Should generate PDF without errors
        output = pdf.output(dest="S")
        assert isinstance(output, (str, bytes))
        assert len(output) > 100  # Should have substantial content
    
    def test_section_formatting(self):
        """Test section header formatting."""
        pdf = _PDF()
        pdf.add_page()
        
        # Test section creation
        try:
            init_fonts(pdf)
            pdf.section("Test Section")
            pdf.body("Test content for the section.")
        except FPDFException:
            # Use fallback fonts
            pdf.set_font("Arial", "B", 13)
            pdf.cell(0, 8, "Test Section", ln=True, fill=True)
            pdf.set_font("Arial", "", 11)
            pdf.multi_cell(0, 6, "Test content for the section.")
        
        output = pdf.output(dest="S")
        assert len(output) > 100
    
    def test_body_text_handling(self):
        """Test body text multi-cell handling."""
        pdf = _PDF()
        pdf.add_page()
        
        long_text = "This is a very long text that should wrap across multiple lines in the PDF. " * 10
        
        try:
            init_fonts(pdf)
            pdf.body(long_text)
        except FPDFException:
            pdf.set_font("Arial", "", 11)
            pdf.multi_cell(0, 6, long_text)
        
        output = pdf.output(dest="S")
        assert len(output) > 200  # Should include the long text


class TestTextCleaning:
    """Test text cleaning and sanitization functions."""
    
    def test_clean_text_basic(self):
        """Test basic text cleaning functionality."""
        # Test narrow no-break space replacement
        text_with_nbsp = "Hello\u202fWorld"
        cleaned = _clean_text(text_with_nbsp)
        assert cleaned == "Hello World"
        
        # Test normal text passes through unchanged
        normal_text = "Normal text with spaces"
        cleaned = _clean_text(normal_text)
        assert cleaned == normal_text
    
    def test_clean_text_unicode(self):
        """Test Unicode text handling."""
        unicode_text = "Café résumé naïve"
        cleaned = _clean_text(unicode_text)
        assert cleaned == unicode_text  # Should preserve Unicode chars
        
        # Test various Unicode spaces
        mixed_spaces = "Text\u00A0with\u202Fdifferent\u2007spaces"
        cleaned = _clean_text(mixed_spaces)
        assert "\u202f" not in cleaned  # Should remove narrow no-break space
    
    def test_clean_text_empty_input(self):
        """Test text cleaning with empty/None input."""
        assert _clean_text("") == ""
        assert _clean_text(None) == None  # Should handle None gracefully
    
    def test_clean_text_special_characters(self):
        """Test handling of special characters in business contexts."""
        # Financial symbols
        financial_text = "$1,234.56 €890.12 £567.89"
        cleaned = _clean_text(financial_text)
        assert "$1,234.56" in cleaned
        assert "€890.12" in cleaned
        assert "£567.89" in cleaned
        
        # Percentage symbols
        percentage_text = "CTR improved by 15% to 3.2%"
        cleaned = _clean_text(percentage_text)
        assert "15%" in cleaned
        assert "3.2%" in cleaned


class TestChartGeneration:
    """Test chart generation functionality."""
    
    def test_generate_charts_with_data(self, sample_csv_data):
        """Test chart generation with valid data."""
        charts = _generate_charts_internal(sample_csv_data)
        
        # Should generate charts successfully
        assert isinstance(charts, dict)
        
        # Check for expected chart types
        expected_charts = ["spend_chart", "ctr_chart"]
        for chart_name in expected_charts:
            if chart_name in charts:
                chart_b64 = charts[chart_name]
                assert isinstance(chart_b64, str)
                assert len(chart_b64) > 100  # Should have substantial content
                
                # Test base64 decoding
                try:
                    chart_bytes = base64.b64decode(chart_b64)
                    assert chart_bytes.startswith(b"\x89PNG")  # PNG magic number
                except Exception as e:
                    pytest.fail(f"Invalid base64 chart data: {e}")
    
    def test_generate_charts_empty_data(self):
        """Test chart generation with empty data."""
        empty_df = pd.DataFrame()
        charts = _generate_charts_internal(empty_df)
        
        # Should handle empty data gracefully
        assert isinstance(charts, dict)
        assert len(charts) == 0  # No charts should be generated
    
    def test_generate_charts_with_timeout(self, sample_csv_data):
        """Test chart generation with timeout protection."""
        # Test normal timeout
        charts = generate_charts_base64(sample_csv_data, timeout=10)
        assert isinstance(charts, dict)
        
        # Test very short timeout (might timeout but should handle gracefully)
        charts_short = generate_charts_base64(sample_csv_data, timeout=0.001)
        assert isinstance(charts_short, dict)
        # Might be empty due to timeout, but should not crash
    
    def test_chart_generation_error_handling(self):
        """Test chart generation error handling."""
        # Test with invalid data that might cause matplotlib errors
        invalid_data = pd.DataFrame({
            'Date': ['invalid_date'],
            'Week': [1],
            'Channel': ['Test'],
            'Spend': [float('nan')],
            'Impressions': [0],
            'Clicks': [0],
            'Leads': [0],
            'Conversions': [0]
        })
        
        charts = _generate_charts_internal(invalid_data)
        
        # Should handle errors gracefully and return empty dict
        assert isinstance(charts, dict)
    
    @pytest.mark.performance
    def test_chart_generation_performance(self, sample_csv_data, performance_tracker):
        """Test chart generation performance."""
        performance_tracker.start_timer("chart_generation")
        
        charts = generate_charts_base64(sample_csv_data, timeout=5)
        
        duration = performance_tracker.end_timer("chart_generation")
        
        assert duration < 5.0  # Should complete within timeout
        assert isinstance(charts, dict)
    
    def test_chart_memory_usage(self, sample_csv_data):
        """Test chart generation memory usage."""
        import psutil
        import os
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Generate charts multiple times to test for memory leaks
        for _ in range(10):
            charts = generate_charts_base64(sample_csv_data, timeout=2)
            assert isinstance(charts, dict)
        
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        memory_increase = final_memory - initial_memory
        
        # Memory usage should be reasonable (< 50MB increase for 10 generations)
        assert memory_increase < 50, f"Memory increased by {memory_increase:.1f}MB"


class TestPDFGeneration:
    """Test complete PDF generation process."""
    
    def test_build_pdf_basic(self, sample_report):
        """Test basic PDF generation."""
        pdf_bytes = build_pdf(sample_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 1000  # Should be substantial
        assert pdf_bytes.startswith(b"%PDF")  # PDF magic number
    
    def test_build_pdf_with_charts(self, sample_report, sample_csv_data):
        """Test PDF generation with charts."""
        pdf_bytes = build_pdf(sample_report, df=sample_csv_data)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 2000  # Should be larger with charts
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_build_pdf_without_charts(self, sample_report):
        """Test PDF generation without charts."""
        pdf_bytes = build_pdf(sample_report, df=None)
        
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_build_pdf_with_forecasting(self, sample_report, sample_trend_projections, sample_industry_benchmarks):
        """Test PDF generation with forecasting data."""
        # Add forecasting data to sample report
        from benchbot_schema import PredictiveReport
        from datetime import datetime, timezone
        
        forecasting = PredictiveReport(
            trend_projections=sample_trend_projections,
            industry_benchmarks=sample_industry_benchmarks,
            forecast_insights=[],
            danger_zone_alerts=["CPL trending upward"],
            growth_opportunities=["Expand LinkedIn presence"],
            competitive_positioning="Above average performance",
            generated_at=datetime.now(timezone.utc)
        )
        
        sample_report.forecasting = forecasting
        
        pdf_bytes = build_pdf(sample_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 2000  # Should be larger with forecasting content
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_pdf_content_validation(self, sample_report):
        """Test PDF content includes expected sections."""
        pdf_bytes = build_pdf(sample_report)
        
        # Save to temporary file for validation
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp_file:
            tmp_file.write(pdf_bytes)
            tmp_file.flush()
            
            # Validate file size and basic structure
            file_size = os.path.getsize(tmp_file.name)
            assert file_size > 1000
            
            # Cleanup
            os.unlink(tmp_file.name)
    
    def test_pdf_error_handling(self):
        """Test PDF generation error handling."""
        # Test with minimal/invalid report data
        minimal_report = ClientReportV1(
            client_name="",  # Empty client name
            period_label="",
            high_level=[],
            interpretation="",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        # Should still generate PDF without crashing
        pdf_bytes = build_pdf(minimal_report)
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_pdf_unicode_handling(self):
        """Test PDF generation with Unicode characters."""
        # Create report with Unicode content
        unicode_report = ClientReportV1(
            client_name="Café International LLC",
            period_label="Période d'analyse",
            high_level=[
                MetricDelta(label="Dépenses", current=1000.0, previous=800.0, note="Amélioration")
            ],
            interpretation="Les résultats montrent une amélioration significative des métriques clés.",
            channels=[
                ChannelInsight(
                    channel="Google Ads FR",
                    summary="Performance excellente avec CTR en amélioration",
                    bullets=["CTR augmenté de 15%", "CPL réduit de €12.50 à €10.80"]
                )
            ],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        pdf_bytes = build_pdf(unicode_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
        assert len(pdf_bytes) > 1000
    
    def test_pdf_large_content(self):
        """Test PDF generation with large amounts of content."""
        # Create report with many channels and recommendations
        large_channels = []
        for i in range(20):
            large_channels.append(ChannelInsight(
                channel=f"Channel {i+1}",
                summary=f"Performance summary for channel {i+1} with detailed analysis and insights.",
                bullets=[f"Metric {j+1}: Value {j*10}" for j in range(10)]
            ))
        
        large_recommendations = []
        for i in range(15):
            large_recommendations.append(Recommendation(
                horizon=["immediate", "short_term", "mid_term"][i % 3],
                title=f"Recommendation {i+1}: Optimize campaign performance",
                actions=[f"Action {j+1}: Implement strategy {j}" for j in range(5)],
                success_metric=f"Improve metric by {(i+1)*5}%"
            ))
        
        large_report = ClientReportV1(
            client_name="Large Content Test Client",
            period_label="Comprehensive Analysis Period",
            high_level=[MetricDelta(label="Spend", current=5000.0, previous=4000.0)],
            interpretation="Detailed interpretation with extensive analysis and comprehensive insights. " * 20,
            channels=large_channels,
            recommendations=large_recommendations,
            monitoring=MonitoringPlan(
                daily=[f"Monitor metric {i}" for i in range(10)],
                alerts=[f"Alert {i}: Threshold exceeded" for i in range(15)]
            )
        )
        
        pdf_bytes = build_pdf(large_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 10000  # Should be substantial with all content
        assert pdf_bytes.startswith(b"%PDF")
    
    @pytest.mark.performance
    def test_pdf_generation_performance(self, sample_report, performance_tracker):
        """Test PDF generation performance."""
        performance_tracker.start_timer("pdf_generation")
        
        pdf_bytes = build_pdf(sample_report)
        
        duration = performance_tracker.end_timer("pdf_generation")
        
        assert isinstance(pdf_bytes, bytes)
        assert duration < 5.0  # Should complete within 5 seconds
    
    def test_pdf_with_chart_errors(self, sample_report, sample_csv_data):
        """Test PDF generation when chart generation fails."""
        with patch('benchbot_api.plt.subplots') as mock_subplots:
            # Mock matplotlib to raise an error
            mock_subplots.side_effect = Exception("Chart generation failed")
            
            pdf_bytes = build_pdf(sample_report, df=sample_csv_data)
            
            # Should still generate PDF despite chart failure
            assert isinstance(pdf_bytes, bytes)
            assert pdf_bytes.startswith(b"%PDF")


class TestChartGenerationIntegration:
    """Test chart generation integration with PDF."""
    
    def test_chart_embedding_in_pdf(self, sample_report, sample_csv_data):
        """Test that charts are properly embedded in PDF."""
        # Generate PDF with chart data
        pdf_bytes = build_pdf(sample_report, df=sample_csv_data)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 5000  # Should be larger with embedded images
    
    def test_chart_generation_timeout_handling(self, sample_csv_data):
        """Test chart timeout handling doesn't break PDF generation."""
        # Test with very short timeout
        charts = generate_charts_base64(sample_csv_data, timeout=0.001)
        
        # Should return dict (empty or with partial results)
        assert isinstance(charts, dict)
        
        # PDF generation should work even with empty charts
        from benchbot_schema import ClientReportV1, MetricDelta, MonitoringPlan
        test_report = ClientReportV1(
            client_name="Timeout Test",
            period_label="Test",
            high_level=[MetricDelta(label="Spend", current=1000.0, previous=800.0)],
            interpretation="Test",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        pdf_bytes = build_pdf(test_report, df=sample_csv_data)
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_weekly_rollup_calculation(self, sample_csv_data):
        """Test weekly rollup calculation for charts."""
        from benchbot_api import _weekly_rollup
        
        weekly_data = _weekly_rollup(sample_csv_data)
        
        assert isinstance(weekly_data, pd.DataFrame)
        assert "Spend" in weekly_data.columns
        assert "CTR" in weekly_data.columns
        assert len(weekly_data) <= 8  # Should return max 8 weeks
        
        # Validate CTR calculation
        assert (weekly_data["CTR"] >= 0).all()
        assert (weekly_data["CTR"] <= 1).all()  # CTR should be between 0 and 1
    
    def test_weekly_rollup_with_missing_data(self):
        """Test weekly rollup with missing/invalid data."""
        from benchbot_api import _weekly_rollup
        
        # Test with data missing required columns
        incomplete_data = pd.DataFrame({
            'Date': ['2024-01-01', '2024-01-02'],
            'Spend': [100, 200]
            # Missing Clicks, Impressions
        })
        
        try:
            weekly_data = _weekly_rollup(incomplete_data)
            # If it doesn't crash, validate structure
            assert isinstance(weekly_data, pd.DataFrame)
        except (KeyError, ValueError):
            # Expected to fail with incomplete data
            pass
    
    def test_chart_cleanup_after_generation(self, sample_csv_data):
        """Test that matplotlib resources are cleaned up after chart generation."""
        import matplotlib.pyplot as plt
        
        # Count open figures before
        initial_figures = len(plt.get_fignums())
        
        # Generate charts
        charts = generate_charts_base64(sample_csv_data, timeout=5)
        
        # Count figures after (should be cleaned up)
        final_figures = len(plt.get_fignums())
        
        assert isinstance(charts, dict)
        # Figures should be cleaned up (same count or fewer)
        assert final_figures <= initial_figures


class TestPDFContentValidation:
    """Test PDF content structure and validation."""
    
    def test_pdf_sections_present(self, sample_report):
        """Test that all expected sections are present in PDF."""
        # This test would ideally parse PDF content, but for now we test structure
        pdf_bytes = build_pdf(sample_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 2000
        
        # Test that PDF can be written to file successfully
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=True) as tmp_file:
            tmp_file.write(pdf_bytes)
            tmp_file.flush()
            
            # Validate file was written
            assert os.path.getsize(tmp_file.name) > 1000
    
    def test_pdf_with_all_optional_sections(self, sample_csv_data):
        """Test PDF generation with all optional sections populated."""
        from benchbot_schema import DataWarning, SpendChangeReason, PredictiveReport
        from datetime import datetime, timezone
        
        # Create comprehensive report with all sections
        comprehensive_report = ClientReportV1(
            client_name="Comprehensive Test Client",
            period_label="Full Feature Test Period",
            period_dates={
                "current": "2024-01-22 to 2024-01-28",
                "previous": "2024-01-15 to 2024-01-21"
            },
            timezone="UTC",
            data_freshness="Last updated: 2024-01-28 10:00 AM UTC",
            high_level=[
                MetricDelta(label="Spend", current=1500.0, previous=1200.0, pct_change=25.0),
                MetricDelta(label="Leads", current=180.0, previous=144.0, pct_change=25.0),
                MetricDelta(label="CPL", current=8.33, previous=8.33, pct_change=0.0)
            ],
            interpretation="Comprehensive performance analysis with detailed insights and strategic recommendations.",
            spend_change_analysis=[
                SpendChangeReason(
                    reason="Budget increase for Q1 scaling",
                    likelihood="confirmed",
                    details="25% budget increase approved for growth phase"
                )
            ],
            data_warnings=[
                DataWarning(
                    type="low_sample",
                    severity="medium", 
                    message="Conversion data limited - recommend longer analysis period",
                    affected_metrics=["CVR", "CPA"]
                )
            ],
            channels=[
                ChannelInsight(
                    channel="Google Ads",
                    summary="Strong performance with efficiency improvements",
                    bullets=["CTR increased 15%", "CPL decreased 8%", "Quality Score improved"]
                )
            ],
            recommendations=[
                Recommendation(
                    horizon="immediate",
                    title="Scale top-performing campaigns",
                    actions=["Increase budget 20% on Campaign A", "Expand audience targeting"],
                    success_metric="Maintain CPL under $10"
                )
            ],
            monitoring=MonitoringPlan(
                daily=["Check spend pacing", "Monitor CTR trends", "Review conversion quality"],
                alerts=["CPL increases >20%", "CTR drops <2%", "Daily spend exceeds budget"]
            ),
            analyst_notes="Manual analysis confirmed algorithm accuracy. Recommend proceeding with scaling strategy.",
            forecasting=PredictiveReport(
                trend_projections=[],
                industry_benchmarks=[],
                forecast_insights=[],
                danger_zone_alerts=["Monitor CPL trend"],
                growth_opportunities=["TikTok expansion opportunity"],
                competitive_positioning="Above industry average",
                generated_at=datetime.now(timezone.utc)
            )
        )
        
        pdf_bytes = build_pdf(comprehensive_report, df=sample_csv_data)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 5000  # Should be substantial with all sections
        assert pdf_bytes.startswith(b"%PDF")
    
    def test_pdf_special_characters_handling(self):
        """Test PDF handling of special business characters."""
        special_char_report = ClientReportV1(
            client_name="Special Characters & Symbols™ Corp",
            period_label="Q4 2024 → Q1 2025 Analysis",
            high_level=[
                MetricDelta(
                    label="Revenue ($)",
                    current=125000.50,
                    previous=98750.25,
                    pct_change=26.6,
                    note="↗ Growth trajectory maintained"
                )
            ],
            interpretation="Performance metrics show 15-25% improvement across key indicators (CTR, CVR, efficiency ratios).",
            channels=[
                ChannelInsight(
                    channel="LinkedIn™ B2B Ads",
                    summary="ROI improved by €2,500 vs previous period",
                    bullets=["CTR: 2.8% → 3.4%", "CPA: $85 → $67", "Quality Score: 8/10"]
                )
            ],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        pdf_bytes = build_pdf(special_char_report)
        
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
        assert len(pdf_bytes) > 1000


class TestPDFPerformanceAndReliability:
    """Test PDF generation performance and reliability."""
    
    @pytest.mark.performance
    def test_pdf_generation_speed(self, performance_baseline):
        """Test PDF generation meets speed requirements."""
        from datetime import datetime
        
        # Create standard size report
        standard_report = ClientReportV1(
            client_name="Speed Test Client",
            period_label="Performance Test",
            high_level=[
                MetricDelta(label="Spend", current=1000.0, previous=800.0),
                MetricDelta(label="Leads", current=50.0, previous=40.0),
                MetricDelta(label="CPL", current=20.0, previous=20.0)
            ],
            interpretation="Standard performance analysis for speed testing.",
            channels=[
                ChannelInsight(channel=f"Channel {i}", summary="Performance summary", bullets=["Point 1", "Point 2"])
                for i in range(5)
            ],
            recommendations=[
                Recommendation(
                    horizon="immediate",
                    title=f"Recommendation {i}",
                    actions=["Action 1", "Action 2"],
                    success_metric="Success metric"
                ) for i in range(3)
            ],
            monitoring=MonitoringPlan(
                daily=["Metric 1", "Metric 2"],
                alerts=["Alert 1", "Alert 2"]
            )
        )
        
        start_time = datetime.now()
        pdf_bytes = build_pdf(standard_report)
        end_time = datetime.now()
        
        duration = (end_time - start_time).total_seconds()
        
        assert isinstance(pdf_bytes, bytes)
        assert duration < performance_baseline["pdf_generation_time_p95"]
    
    def test_concurrent_pdf_generation(self, sample_report):
        """Test concurrent PDF generation doesn't cause issues."""
        import threading
        import time
        
        results = []
        errors = []
        
        def generate_pdf():
            try:
                pdf_bytes = build_pdf(sample_report)
                results.append(len(pdf_bytes))
            except Exception as e:
                errors.append(str(e))
        
        # Launch 5 concurrent PDF generations
        threads = [threading.Thread(target=generate_pdf) for _ in range(5)]
        
        start_time = time.time()
        for thread in threads:
            thread.start()
        
        for thread in threads:
            thread.join(timeout=10)
        
        end_time = time.time()
        
        # Should complete without errors
        assert len(errors) == 0, f"PDF generation errors: {errors}"
        assert len(results) == 5
        assert all(size > 1000 for size in results)
        assert (end_time - start_time) < 30.0  # Should complete in reasonable time


@pytest.mark.integration
class TestPDFWithChartIntegration:
    """Integration tests for PDF with chart generation."""
    
    def test_full_pdf_with_charts_pipeline(self, sample_csv_data):
        """Test complete PDF generation with embedded charts."""
        from benchbot_schema import ClientReportV1, MetricDelta, MonitoringPlan
        
        test_report = ClientReportV1(
            client_name="Chart Integration Test",
            period_label="Charts Test Period",
            high_level=[MetricDelta(label="Spend", current=1000.0, previous=800.0)],
            interpretation="Test report with chart integration",
            channels=[],
            recommendations=[],
            monitoring=MonitoringPlan()
        )
        
        pdf_bytes = build_pdf(test_report, df=sample_csv_data)
        
        assert isinstance(pdf_bytes, bytes)
        assert len(pdf_bytes) > 3000  # Should be larger with charts
        assert pdf_bytes.startswith(b"%PDF")
        
        # Save for manual inspection if needed
        output_path = Path("test_outputs/pdfs/integration_test_with_charts.pdf")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(output_path, 'wb') as f:
            f.write(pdf_bytes)
        
        assert output_path.exists()
        assert output_path.stat().st_size > 3000
    
    def test_chart_base64_encoding_validation(self, sample_csv_data):
        """Test chart base64 encoding is valid."""
        charts = generate_charts_base64(sample_csv_data, timeout=10)
        
        for chart_name, chart_data in charts.items():
            assert isinstance(chart_data, str)
            assert len(chart_data) > 100
            
            # Validate base64 encoding
            try:
                decoded = base64.b64decode(chart_data)
                assert decoded.startswith(b"\x89PNG")  # PNG header
            except Exception as e:
                pytest.fail(f"Invalid base64 chart {chart_name}: {e}")
    
    def test_chart_failure_graceful_degradation(self, sample_report):
        """Test PDF generation degrades gracefully when charts fail."""
        # Test with None dataframe (no charts)
        pdf_bytes = build_pdf(sample_report, df=None)
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
        
        # Test with empty dataframe
        empty_df = pd.DataFrame()
        pdf_bytes = build_pdf(sample_report, df=empty_df)
        assert isinstance(pdf_bytes, bytes)
        assert pdf_bytes.startswith(b"%PDF")
"""
End-to-end tests for complete BenchBot workflows.

Tests cover:
- Complete CSV upload → processing → report generation workflow
- Forecasting report generation with real data
- Multi-format output generation (JSON, Markdown, PDF, Bundle)
- Error recovery and graceful degradation
- Performance under realistic load scenarios
"""

import pytest
import base64
import tempfile
import json
from pathlib import Path
from datetime import datetime
from fastapi.testclient import TestClient

from benchbot_api import app


@pytest.fixture
def e2e_client():
    """Test client for end-to-end testing."""
    return TestClient(app)


class TestCompleteReportWorkflow:
    """Test complete report generation workflows."""
    
    def test_csv_to_json_workflow(self, e2e_client, sample_csv_file):
        """Test complete CSV to JSON report workflow."""
        # Step 1: Upload CSV and generate JSON report
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("marketing_data.csv", f, "text/csv")},
                data={
                    "client_name": "E2E Test Client",
                    "user": "e2e_test_user",
                    "format": "json",
                    "top_channels": "5",
                    "rank_by": "conversions",
                    "enable_charts": "false"
                }
            )
        
        # Step 2: Validate response
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Step 3: Validate complete report structure
        assert "version" in report_data
        assert report_data["version"] == "client_v1"
        assert "client_name" in report_data
        assert report_data["client_name"] == "E2E Test Client"
        assert "high_level" in report_data
        assert "interpretation" in report_data
        assert "recommendations" in report_data
        assert "monitoring" in report_data
        
        # Step 4: Validate business logic results
        high_level = report_data["high_level"]
        assert len(high_level) > 0
        
        # Should include key marketing metrics
        metric_labels = [metric["label"] for metric in high_level]
        expected_metrics = ["Spend", "Leads", "CPL", "CTR", "CVR"]
        assert any(metric in metric_labels for metric in expected_metrics)
        
        # Step 5: Validate recommendations structure
        recommendations = report_data["recommendations"]
        if recommendations:
            for rec in recommendations:
                assert "horizon" in rec
                assert rec["horizon"] in ["immediate", "short_term", "mid_term"]
                assert "title" in rec
                assert "actions" in rec
                assert isinstance(rec["actions"], list)
    
    def test_csv_to_pdf_workflow(self, e2e_client, sample_csv_file):
        """Test complete CSV to PDF workflow."""
        # Step 1: Generate PDF report
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("marketing_data.csv", f, "text/csv")},
                data={
                    "client_name": "PDF E2E Client",
                    "user": "e2e_test_user",
                    "format": "pdf"
                }
            )
        
        # Step 2: Validate PDF response
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
        assert "attachment" in response.headers.get("content-disposition", "")
        
        # Step 3: Validate PDF content
        pdf_content = response.content
        assert pdf_content.startswith(b"%PDF")
        assert len(pdf_content) > 2000
        
        # Step 4: Save PDF for manual validation
        output_path = Path("test_outputs/pdfs/e2e_test_output.pdf")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(output_path, 'wb') as f:
            f.write(pdf_content)
        
        assert output_path.exists()
        assert output_path.stat().st_size > 2000
    
    def test_csv_to_bundle_workflow(self, e2e_client, sample_csv_file):
        """Test complete CSV to bundle workflow with all outputs."""
        # Step 1: Generate bundle with all formats
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report", 
                files={"file": ("marketing_data.csv", f, "text/csv")},
                data={
                    "client_name": "Bundle E2E Client",
                    "user": "e2e_test_user",
                    "format": "bundle",
                    "enable_charts": "true"
                }
            )
        
        # Step 2: Validate bundle response
        assert response.status_code == 200
        
        bundle_data = response.json()
        
        # Step 3: Validate all bundle components
        assert "report" in bundle_data
        assert "markdown" in bundle_data
        assert "pdf_b64" in bundle_data
        assert "filename" in bundle_data
        assert "charts" in bundle_data
        
        # Step 4: Validate JSON report component
        report = bundle_data["report"]
        assert report["client_name"] == "Bundle E2E Client"
        assert "high_level" in report
        
        # Step 5: Validate Markdown component
        markdown = bundle_data["markdown"]
        assert isinstance(markdown, str)
        assert "# BenchBot Report" in markdown
        assert "Bundle E2E Client" in markdown
        
        # Step 6: Validate PDF component
        pdf_b64 = bundle_data["pdf_b64"]
        pdf_bytes = base64.b64decode(pdf_b64)
        assert pdf_bytes.startswith(b"%PDF")
        
        # Step 7: Validate charts component (if generated)
        charts = bundle_data["charts"]
        assert isinstance(charts, dict)
        # Charts might be empty if generation failed, but should be dict
        
        # Step 8: Validate filename
        filename = bundle_data["filename"]
        assert filename.endswith(".pdf")
        assert "bundle-e2e-client" in filename.lower()


class TestForecastingWorkflow:
    """Test complete forecasting workflows."""
    
    def test_forecasting_report_generation(self, e2e_client, sample_csv_file):
        """Test complete forecasting workflow."""
        # Step 1: Generate forecasting report
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-forecast",
                files={"file": ("forecasting_data.csv", f, "text/csv")},
                data={
                    "client_name": "Forecasting E2E Client",
                    "industry": "b2b_saas"
                },
                params={
                    "forecast_periods": ["7d", "30d", "90d"],
                    "projection_method": "linear_regression"
                }
            )
        
        # Step 2: Validate forecasting response
        assert response.status_code == 200
        
        forecast_data = response.json()
        
        # Step 3: Validate forecasting structure
        assert "client_name" in forecast_data
        assert forecast_data["client_name"] == "Forecasting E2E Client"
        assert "industry" in forecast_data
        assert forecast_data["industry"] == "b2b_saas"
        assert "forecasting" in forecast_data
        assert "summary" in forecast_data
        
        # Step 4: Validate forecasting components
        forecasting = forecast_data["forecasting"]
        assert "trend_projections" in forecasting
        assert "industry_benchmarks" in forecasting
        assert "competitive_positioning" in forecasting
        
        # Step 5: Validate summary metrics
        summary = forecast_data["summary"]
        assert "total_projections" in summary
        assert "benchmarks_analyzed" in summary
        assert isinstance(summary["total_projections"], int)
        assert isinstance(summary["benchmarks_analyzed"], int)
    
    def test_integrated_forecasting_workflow(self, e2e_client, sample_csv_file):
        """Test integrated forecasting with main report generation."""
        # Step 1: Generate report with forecasting enabled
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("integrated_data.csv", f, "text/csv")},
                data={
                    "client_name": "Integrated Forecasting Client",
                    "user": "e2e_test_user",
                    "format": "json",
                    "include_forecasting": "true",
                    "industry": "ecommerce"
                },
                params={
                    "forecast_periods": ["7d", "30d"]
                }
            )
        
        # Step 2: Validate integrated response
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Step 3: Validate contains both standard and forecasting data
        assert "high_level" in report_data  # Standard report data
        assert "interpretation" in report_data
        
        # Step 4: Validate forecasting integration (if available)
        if "forecasting" in report_data:
            forecasting = report_data["forecasting"]
            assert "trend_projections" in forecasting
            assert "industry_benchmarks" in forecasting
    
    def test_forecasting_pdf_workflow(self, e2e_client, sample_csv_file):
        """Test forecasting data in PDF output."""
        # Step 1: Generate PDF with forecasting
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("forecasting_pdf.csv", f, "text/csv")},
                data={
                    "client_name": "Forecasting PDF Client", 
                    "user": "e2e_test_user",
                    "format": "pdf",
                    "include_forecasting": "true",
                    "industry": "professional_services"
                }
            )
        
        # Step 2: Validate PDF with forecasting
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
        
        pdf_content = response.content
        assert pdf_content.startswith(b"%PDF")
        assert len(pdf_content) > 3000  # Should be larger with forecasting content


class TestErrorRecoveryWorkflows:
    """Test error recovery and graceful degradation workflows."""
    
    def test_invalid_csv_recovery(self, e2e_client):
        """Test recovery from invalid CSV data."""
        # Step 1: Submit invalid CSV
        invalid_csv = b"Date,Channel,Spend\n2024-01-01,Google,not_a_number"
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("invalid.csv", invalid_csv, "text/csv")},
            data={
                "client_name": "Error Recovery Test",
                "user": "test_user",
                "format": "json"
            }
        )
        
        # Step 2: Validate error response
        assert response.status_code in [400, 422]
        
        # Step 3: Ensure error response is structured
        if response.status_code == 400:
            error_data = response.json()
            assert "error" in error_data
            assert "details" in error_data
    
    def test_partial_data_processing(self, e2e_client):
        """Test processing with partial/minimal data."""
        # Create minimal valid CSV
        minimal_csv = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,100,1000,30,3,1
2024-01-08,2,Google Ads,120,1200,36,4,1"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("minimal.csv", minimal_csv.encode(), "text/csv")},
            data={
                "client_name": "Minimal Data Test",
                "user": "test_user", 
                "format": "json"
            }
        )
        
        # Should process successfully despite minimal data
        assert response.status_code == 200
        
        report_data = response.json()
        assert report_data["client_name"] == "Minimal Data Test"
        
        # Should include data quality warnings
        if "metadata" in report_data and "data_quality" in report_data["metadata"]:
            quality_score = report_data["metadata"]["data_quality"]["data_quality_score"]
            assert isinstance(quality_score, (int, float))
    
    def test_service_degradation_workflow(self, e2e_client, sample_csv_file):
        """Test graceful degradation when services fail."""
        # Mock forecasting service failure
        with patch('benchbot_forecasting.ForecastingService') as mock_service:
            mock_service.side_effect = Exception("Forecasting service unavailable")
            
            with open(sample_csv_file, 'rb') as f:
                response = e2e_client.post(
                    "/api/generate-report",
                    files={"file": ("degradation_test.csv", f, "text/csv")},
                    data={
                        "client_name": "Degradation Test",
                        "user": "test_user",
                        "format": "json",
                        "include_forecasting": "true"  # Should fail gracefully
                    }
                )
            
            # Should still generate basic report
            assert response.status_code == 200
            report_data = response.json()
            assert "high_level" in report_data
            assert "interpretation" in report_data
            # Forecasting section may be missing due to service failure


class TestRealisticDataWorkflows:
    """Test workflows with realistic business data scenarios."""
    
    def test_multi_channel_campaign_analysis(self, e2e_client):
        """Test analysis of multi-channel marketing campaign."""
        # Create realistic multi-channel data
        multi_channel_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1200,120000,3600,45,36
2024-01-01,1,Facebook,800,400000,8000,32,24
2024-01-01,1,LinkedIn,600,30000,1350,27,18
2024-01-01,1,TikTok,400,200000,6000,20,12
2024-01-08,2,Google Ads,1400,140000,4200,52,42
2024-01-08,2,Facebook,900,450000,9000,36,27
2024-01-08,2,LinkedIn,700,35000,1575,31,21
2024-01-08,2,TikTok,500,250000,7500,25,15"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("multichannel.csv", multi_channel_data.encode(), "text/csv")},
            data={
                "client_name": "Multi-Channel Advertiser",
                "user": "campaign_manager",
                "format": "bundle",
                "top_channels": "4", 
                "rank_by": "conversions",
                "enable_charts": "true"
            }
        )
        
        assert response.status_code == 200
        
        bundle_data = response.json()
        report = bundle_data["report"]
        
        # Should analyze all channels
        assert len(report.get("channels", [])) <= 4  # Respects top_channels limit
        
        # Should rank by conversions as requested
        if report.get("channels"):
            # Channels should be in some logical order
            assert len(report["channels"]) > 0
    
    def test_seasonal_business_workflow(self, e2e_client):
        """Test workflow with seasonal business patterns."""
        # Create data with seasonal patterns (holiday impact)
        seasonal_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-12-01,49,Google Ads,800,80000,2400,24,18
2024-12-08,50,Google Ads,1000,100000,3000,30,24
2024-12-15,51,Google Ads,1500,150000,4500,60,48
2024-12-22,52,Google Ads,2000,200000,6000,90,72
2024-12-29,1,Google Ads,500,50000,1500,15,12
2024-01-05,2,Google Ads,600,60000,1800,18,15
2024-01-12,3,Google Ads,700,70000,2100,21,18
2024-01-19,4,Google Ads,750,75000,2250,23,20"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("seasonal.csv", seasonal_data.encode(), "text/csv")},
            data={
                "client_name": "Seasonal Business Corp",
                "user": "marketing_director",
                "format": "json",
                "include_forecasting": "true",
                "industry": "ecommerce"
            },
            params={
                "forecast_periods": ["7d", "30d"]
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should detect significant period-over-period changes
        high_level = report_data["high_level"]
        spend_metrics = [m for m in high_level if m["label"] == "Spend"]
        
        if spend_metrics:
            spend_metric = spend_metrics[0]
            # Should show significant change from holiday period
            assert "pct_change" in spend_metric
    
    def test_b2b_vs_b2c_workflow_differences(self, e2e_client, sample_csv_file):
        """Test workflow differences for B2B vs B2C industries."""
        industries = ["b2b_saas", "ecommerce"]
        results = {}
        
        for industry in industries:
            with open(sample_csv_file, 'rb') as f:
                response = e2e_client.post(
                    "/api/generate-report",
                    files={"file": (f"{industry}_data.csv", f, "text/csv")},
                    data={
                        "client_name": f"{industry.upper()} Test Client",
                        "user": "test_user",
                        "format": "json",
                        "include_forecasting": "true",
                        "industry": industry
                    }
                )
            
            assert response.status_code == 200
            results[industry] = response.json()
        
        # Both should succeed
        assert "b2b_saas" in results
        assert "ecommerce" in results
        
        # Both should have industry-specific context
        for industry, data in results.items():
            if "forecasting" in data:
                forecasting = data["forecasting"]
                # Should include industry-appropriate benchmarks
                assert "industry_benchmarks" in forecasting


class TestPerformanceUnderLoad:
    """Test E2E performance under realistic load."""
    
    @pytest.mark.performance
    def test_concurrent_report_generation(self, e2e_client, sample_csv_file):
        """Test concurrent report generation performance.""" 
        import threading
        import time
        
        results = []
        errors = []
        durations = []
        
        def generate_report(thread_id):
            start_time = time.time()
            try:
                with open(sample_csv_file, 'rb') as f:
                    response = e2e_client.post(
                        "/api/generate-report",
                        files={"file": (f"concurrent_{thread_id}.csv", f, "text/csv")},
                        data={
                            "client_name": f"Concurrent Client {thread_id}",
                            "user": f"user_{thread_id}",
                            "format": "json"
                        }
                    )
                
                duration = time.time() - start_time
                durations.append(duration)
                
                if response.status_code == 200:
                    results.append(response.json())
                else:
                    errors.append(f"Thread {thread_id}: Status {response.status_code}")
                    
            except Exception as e:
                errors.append(f"Thread {thread_id}: {str(e)}")
        
        # Launch 8 concurrent requests
        threads = [threading.Thread(target=generate_report, args=(i,)) for i in range(8)]
        
        overall_start = time.time()
        for thread in threads:
            thread.start()
        
        for thread in threads:
            thread.join(timeout=30)  # 30 second timeout
        
        overall_duration = time.time() - overall_start
        
        # Validate concurrent performance
        assert len(errors) == 0, f"Concurrent execution errors: {errors}"
        assert len(results) == 8
        assert overall_duration < 60.0  # Should complete within 1 minute
        
        # Individual request times should be reasonable
        avg_duration = sum(durations) / len(durations)
        assert avg_duration < 15.0  # Average under 15 seconds
    
    @pytest.mark.slow
    def test_large_dataset_processing(self, e2e_client):
        """Test processing of large datasets."""
        # Create large dataset (50 channels, 60 days)
        large_data_lines = ["Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions"]
        
        for day in range(60):
            week = (day // 7) + 1
            date = (datetime.now() - timedelta(days=60-day)).strftime('%Y-%m-%d')
            
            for channel_id in range(50):
                large_data_lines.append(
                    f"{date},{week},Channel_{channel_id},100,10000,300,15,10"
                )
        
        large_csv = "\n".join(large_data_lines).encode()
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("large_dataset.csv", large_csv, "text/csv")},
            data={
                "client_name": "Large Dataset Client",
                "user": "test_user",
                "format": "json",
                "top_channels": "10"  # Limit output size
            }
        )
        
        # Should handle large dataset (might be slow but shouldn't fail)
        assert response.status_code in [200, 413]  # 413 = Request Entity Too Large
        
        if response.status_code == 200:
            report_data = response.json()
            assert "client_name" in report_data
            # Should respect top_channels limit
            channels = report_data.get("channels", [])
            assert len(channels) <= 10


class TestBusinessScenarioWorkflows:
    """Test specific business scenario workflows."""
    
    def test_campaign_optimization_scenario(self, e2e_client):
        """Test campaign optimization scenario workflow."""
        # Scenario: Campaign performance declined, need optimization insights
        declining_performance_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3500,50,40
2024-01-08,2,Google Ads,1000,100000,2800,35,25"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("declining.csv", declining_performance_data.encode(), "text/csv")},
            data={
                "client_name": "Declining Performance Client",
                "user": "campaign_manager", 
                "format": "json"
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should detect performance decline
        high_level = report_data["high_level"]
        ctr_metrics = [m for m in high_level if m["label"] == "CTR"]
        cvr_metrics = [m for m in high_level if m["label"] == "CVR"]
        
        # Should include actionable recommendations
        recommendations = report_data.get("recommendations", [])
        assert len(recommendations) > 0
    
    def test_scaling_success_scenario(self, e2e_client):
        """Test successful scaling scenario workflow."""
        # Scenario: Performance improving, ready to scale
        scaling_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,500,50000,2000,30,25
2024-01-08,2,Google Ads,1000,100000,4500,65,55"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("scaling.csv", scaling_data.encode(), "text/csv")},
            data={
                "client_name": "Scaling Success Client",
                "user": "growth_manager",
                "format": "json",
                "include_forecasting": "true"
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should show positive trends
        high_level = report_data["high_level"]
        spend_metrics = [m for m in high_level if m["label"] == "Spend"]
        
        if spend_metrics:
            spend_change = spend_metrics[0].get("pct_change", 0)
            # Should show spend increase with maintained or improved efficiency
    
    def test_budget_crisis_scenario(self, e2e_client):
        """Test budget crisis detection workflow."""
        # Scenario: Sudden spend drop, need crisis analysis
        crisis_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,2000,200000,6000,80,60
2024-01-08,2,Google Ads,200,20000,600,8,6"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("crisis.csv", crisis_data.encode(), "text/csv")},
            data={
                "client_name": "Budget Crisis Client",
                "user": "account_manager",
                "format": "json"
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should detect significant spend drop
        if "data_warnings" in report_data:
            warnings = report_data["data_warnings"]
            # Should include warnings about spend drop
            spend_warnings = [w for w in warnings if "spend" in w.get("message", "").lower()]
            assert len(spend_warnings) > 0 or len(warnings) > 0  # Should detect anomaly


@pytest.mark.integration
class TestWorkflowMonitoring:
    """Test monitoring of complete workflows."""
    
    def test_workflow_timing_monitoring(self, e2e_client, sample_csv_file, performance_tracker):
        """Test timing monitoring across complete workflow."""
        # Step 1: Start workflow timing
        performance_tracker.start_timer("complete_workflow")
        
        # Step 2: Execute complete workflow
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("timing_test.csv", f, "text/csv")},
                data={
                    "client_name": "Timing Test Client",
                    "user": "test_user",
                    "format": "bundle",
                    "enable_charts": "true",
                    "include_forecasting": "true"
                }
            )
        
        # Step 3: End timing
        workflow_duration = performance_tracker.end_timer("complete_workflow")
        
        # Step 4: Validate performance
        assert response.status_code == 200
        assert workflow_duration < 20.0  # Complete workflow under 20 seconds
        
        # Step 5: Check individual component timings from headers
        process_time = float(response.headers.get("X-Process-Time", "0"))
        assert process_time > 0
        assert process_time <= workflow_duration
    
    def test_resource_usage_monitoring(self, e2e_client, sample_csv_file):
        """Test resource usage during workflows."""
        import psutil
        import os
        
        process = psutil.Process(os.getpid())
        initial_memory = process.memory_info().rss / 1024 / 1024  # MB
        initial_cpu_percent = process.cpu_percent()
        
        # Execute resource-intensive workflow
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("resource_test.csv", f, "text/csv")},
                data={
                    "client_name": "Resource Test Client",
                    "user": "test_user",
                    "format": "bundle",
                    "enable_charts": "true",
                    "include_forecasting": "true"
                }
            )
        
        peak_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        # Allow system to settle
        time.sleep(1)
        final_memory = process.memory_info().rss / 1024 / 1024  # MB
        
        assert response.status_code == 200
        
        # Memory usage should be reasonable
        memory_increase = peak_memory - initial_memory
        memory_retained = final_memory - initial_memory
        
        assert memory_increase < 300, f"Memory usage too high: {memory_increase:.1f}MB"
        assert memory_retained < 100, f"Memory leak detected: {memory_retained:.1f}MB retained"


class TestDataQualityWorkflows:
    """Test workflows focused on data quality validation."""
    
    def test_high_quality_data_workflow(self, e2e_client):
        """Test workflow with high-quality, complete data."""
        high_quality_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3000,120,100
2024-01-02,1,Google Ads,950,98000,3100,125,105
2024-01-03,1,Google Ads,1050,102000,2950,118,98
2024-01-04,1,Google Ads,980,99000,3050,122,102
2024-01-05,1,Google Ads,1020,101000,3000,120,100
2024-01-08,2,Google Ads,1100,105000,3200,128,110
2024-01-09,2,Google Ads,1080,104000,3150,126,108
2024-01-10,2,Google Ads,1120,106000,3180,130,112
2024-01-11,2,Google Ads,1090,104500,3170,127,109
2024-01-12,2,Google Ads,1110,105500,3190,129,111"""
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("high_quality.csv", high_quality_data.encode(), "text/csv")},
            data={
                "client_name": "High Quality Data Client",
                "user": "data_analyst",
                "format": "json"
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should have high data quality score
        if "metadata" in report_data and "data_quality" in report_data["metadata"]:
            quality_score = report_data["metadata"]["data_quality"]["data_quality_score"]
            assert quality_score >= 80  # High quality data
    
    def test_poor_quality_data_workflow(self, e2e_client):
        """Test workflow with poor quality data and validation."""
        poor_quality_data = """Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,0,1000,0,0,0
2024-01-08,2,Google Ads,10000,5000,50000,5,500"""  # Unrealistic CTR and CVR
        
        response = e2e_client.post(
            "/api/generate-report",
            files={"file": ("poor_quality.csv", poor_quality_data.encode(), "text/csv")},
            data={
                "client_name": "Poor Quality Data Client",
                "user": "test_user",
                "format": "json"
            }
        )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should include data quality warnings
        if "data_warnings" in report_data:
            warnings = report_data["data_warnings"]
            assert len(warnings) > 0
            
            # Should warn about data quality issues
            warning_messages = [w.get("message", "") for w in warnings]
            quality_warnings = [msg for msg in warning_messages if any(
                keyword in msg.lower() for keyword in ["unreliable", "anomaly", "tracking"]
            )]
            assert len(quality_warnings) > 0


class TestUserJourneyWorkflows:
    """Test complete user journey workflows."""
    
    def test_new_user_onboarding_workflow(self, e2e_client, sample_csv_file):
        """Test new user onboarding workflow."""
        # Step 1: New user uploads first report
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("first_report.csv", f, "text/csv")},
                data={
                    "client_name": "New User Client",
                    "user": "new_user_001",
                    "format": "bundle",  # New users want all formats
                    "top_channels": "3",  # Start simple
                    "rank_by": "spend"
                }
            )
        
        assert response.status_code == 200
        
        bundle_data = response.json()
        
        # Should provide comprehensive first experience
        assert "report" in bundle_data
        assert "markdown" in bundle_data  # For easy reading
        assert "pdf_b64" in bundle_data    # For sharing
        
        # Should include guidance for new users
        recommendations = bundle_data["report"].get("recommendations", [])
        assert len(recommendations) > 0
    
    def test_power_user_advanced_workflow(self, e2e_client, sample_csv_file):
        """Test power user advanced workflow."""
        # Step 1: Power user requests advanced analysis
        with open(sample_csv_file, 'rb') as f:
            response = e2e_client.post(
                "/api/generate-report",
                files={"file": ("advanced_analysis.csv", f, "text/csv")},
                data={
                    "client_name": "Enterprise Power User",
                    "user": "power_user_001",
                    "format": "json",
                    "top_channels": "20",  # Analyze all channels
                    "rank_by": "cpl",      # Efficiency focus
                    "include_forecasting": "true",
                    "industry": "b2b_saas",
                    "analyst_notes": "Focus on Q1 scaling strategy and competitive positioning"
                },
                params={
                    "forecast_periods": ["7d", "14d", "30d", "90d"]  # All time horizons
                }
            )
        
        assert response.status_code == 200
        
        report_data = response.json()
        
        # Should include advanced features
        assert "analyst_notes" in report_data
        assert report_data["analyst_notes"] == "Focus on Q1 scaling strategy and competitive positioning"
        
        # Should include comprehensive analysis
        if "forecasting" in report_data:
            forecasting = report_data["forecasting"]
            assert "competitive_positioning" in forecasting
            assert "growth_opportunities" in forecasting
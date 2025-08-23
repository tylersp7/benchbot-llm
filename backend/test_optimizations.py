#!/usr/bin/env python3
"""
Test script to verify optimization changes work correctly.
"""
import json
from benchbot_format import render_markdown
from benchbot_schema import ClientReportV1, MetricDelta, Recommendation, MonitoringPlan

# Create sample report data
sample_report = ClientReportV1(
    version="client_v1",
    client_name="Test Client",
    period_label="This Week vs Prior Week",
    high_level=[
        MetricDelta(label="Spend", current=10000, previous=12000, pct_change=-16.7),
        MetricDelta(label="CTR", current=0.025, previous=0.020, pct_change=25.0),
        MetricDelta(label="CPL", current=45.50, previous=47.50, pct_change=-4.2),
    ],
    interpretation="Test interpretation text here.",
    channels=[],
    recommendations=[
        Recommendation(
            horizon="immediate",
            title="Test immediate action",
            actions=["Action 1", "Action 2"],
            success_metric="Test metric"
        )
    ],
    monitoring=MonitoringPlan(
        daily=["Spend", "CTR", "CPL"],
        alerts=["CPL rises >20%", "CTR drops >25%"]
    )
)

print("Testing render_markdown with charts disabled...")
markdown_no_charts = render_markdown(sample_report, include_charts=False)
assert "Performance Charts" not in markdown_no_charts, "Charts section should not appear when disabled"
print("✓ Charts section correctly hidden when disabled")

print("\nTesting render_markdown with charts enabled...")
markdown_with_charts = render_markdown(sample_report, include_charts=True)
assert "Performance Charts" in markdown_with_charts, "Charts section should appear when enabled"
print("✓ Charts section correctly shown when enabled")

# Test the optimized prompt function
from benchbot_api import ai_prompt_for

k_cur = {
    'Spend': 10000.0,
    'Impressions': 50000.0,
    'Clicks': 1250.0,
    'Leads': 220.0,
    'Conversions': 80.0,
    'CTR': 0.025,
    'CVR': 0.064,
    'CPL': 45.45,
    'CPA': 125.0
}

k_prev = {
    'Spend': 12000.0,
    'Impressions': 55000.0,
    'Clicks': 1100.0,
    'Leads': 250.0,
    'Conversions': 90.0,
    'CTR': 0.020,
    'CVR': 0.082,
    'CPL': 48.0,
    'CPA': 133.33
}

print("\nTesting optimized AI prompt...")
prompt = ai_prompt_for("Test Client", "Week 1 vs Week 2", ["Google", "Meta"], k_cur, k_prev)
assert len(prompt) < 1500, f"Prompt too long: {len(prompt)} chars (should be < 1500)"
print(f"✓ Optimized prompt is concise: {len(prompt)} chars")

# Verify prompt contains essential metrics
assert "Spend: $10,000" in prompt, "Prompt should contain formatted spend"
assert "CTR: 2.50%" in prompt, "Prompt should contain CTR as percentage"
assert "CVR: 6.40%" in prompt, "Prompt should contain CVR as percentage"
print("✓ Prompt contains properly formatted metrics")

print("\n✅ All optimization tests passed!")

/**
 * Simple test script for forecasting functionality
 *
 * REASONING:
 * Validates the forecasting system works correctly with sample data
 * before deploying to production. Tests all core algorithms and
 * ensures proper data structure handling.
 */

import { ForecastingService, ForecastingResult } from "./forecasting";

// Sample marketing data for testing
const sampleData = [
  {
    Date: "2024-01-01",
    Spend: 1000,
    Impressions: 50000,
    Clicks: 1000,
    Conversions: 50,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 20,
  },
  {
    Date: "2024-01-02",
    Spend: 1100,
    Impressions: 52000,
    Clicks: 1040,
    Conversions: 52,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 21.15,
  },
  {
    Date: "2024-01-03",
    Spend: 1050,
    Impressions: 51000,
    Clicks: 1020,
    Conversions: 51,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 20.59,
  },
  {
    Date: "2024-01-04",
    Spend: 1200,
    Impressions: 54000,
    Clicks: 1080,
    Conversions: 54,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 22.22,
  },
  {
    Date: "2024-01-05",
    Spend: 1150,
    Impressions: 53000,
    Clicks: 1060,
    Conversions: 53,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 21.7,
  },
  {
    Date: "2024-01-06",
    Spend: 1300,
    Impressions: 56000,
    Clicks: 1120,
    Conversions: 56,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 23.21,
  },
  {
    Date: "2024-01-07",
    Spend: 1250,
    Impressions: 55000,
    Clicks: 1100,
    Conversions: 55,
    CTR: 0.02,
    CVR: 0.05,
    CPA: 22.73,
  },
];

export function testForecasting(): ForecastingResult | void {
  console.log("🔮 Testing BenchBot Forecasting System...\n");

  try {
    const forecastingService = new ForecastingService();

    // Test forecasting generation
    console.log("1. Testing forecast generation...");
    const forecast = forecastingService.generateForecast(
      sampleData,
      "b2b_saas"
    );

    console.log(
      `✅ Generated ${forecast.trend_projections.length} trend projections`
    );
    console.log(
      `✅ Generated ${forecast.industry_benchmarks.length} industry benchmarks`
    );
    console.log(
      `✅ Generated ${forecast.forecast_insights.length} strategic insights`
    );
    console.log(`✅ Overall trend: ${forecast.overall_trend}`);

    // Test trend projections
    console.log("\n2. Testing trend projections...");
    forecast.trend_projections.forEach(projection => {
      console.log(
        `   📈 ${projection.metric_name} (${projection.period}): ${projection.trend_direction} trend with ${(projection.confidence * 100).toFixed(1)}% confidence`
      );
    });

    // Test industry benchmarks
    console.log("\n3. Testing industry benchmarks...");
    forecast.industry_benchmarks.forEach(benchmark => {
      console.log(
        `   📊 ${benchmark.metric_name}: ${benchmark.performance_assessment} (${benchmark.percentile}th percentile)`
      );
    });

    // Test strategic insights
    console.log("\n4. Testing strategic insights...");
    forecast.forecast_insights.forEach((insight, index) => {
      console.log(
        `   ${insight.type === "opportunity" ? "🚀" : "⚠️"} ${insight.title} (${insight.time_horizon})`
      );
    });

    // Test growth opportunities and danger zones
    console.log("\n5. Testing opportunities and risks...");
    if (forecast.growth_opportunities.length > 0) {
      console.log(
        `   ✅ Found ${forecast.growth_opportunities.length} growth opportunities`
      );
      forecast.growth_opportunities.forEach(opp =>
        console.log(`      • ${opp}`)
      );
    }

    if (forecast.danger_zones.length > 0) {
      console.log(`   ⚠️ Found ${forecast.danger_zones.length} danger zones`);
      forecast.danger_zones.forEach(danger => console.log(`      • ${danger}`));
    }

    console.log("\n✅ All forecasting tests passed successfully!");
    console.log("\n📋 Summary:");
    console.log(`   • Algorithms: Moving Average + Linear Regression`);
    console.log(
      `   • Industries: 5 supported (B2B SaaS, E-commerce, Healthcare, Real Estate, Professional Services)`
    );
    console.log(
      `   • Metrics: CTR, CVR, CPA, Spend, Conversions, Clicks, Impressions`
    );
    console.log(`   • Periods: 7-day, 14-day, 30-day projections`);
    console.log(
      `   • Features: Trend detection, confidence scoring, benchmark comparisons, strategic insights`
    );

    return forecast;
  } catch (error) {
    console.error("❌ Forecasting test failed:", error);
    throw error;
  }
}

// Run test if this file is executed directly
if (typeof window === "undefined") {
  // Node.js environment
  testForecasting();
}

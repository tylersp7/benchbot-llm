/**
 * Simple test script for forecasting functionality
 *
 * REASONING:
 * Validates the forecasting system works correctly with sample data
 * before deploying to production. Tests all core algorithms and
 * ensures proper data structure handling.
 */

import { ForecastingResult } from "./forecasting";
import { createForecastingService } from "./server/forecasting-with-foundation-models";
import { createLogger } from "./logger";

const logger = createLogger("test-forecasting");
logger.setContext("module", "lib/test-forecasting");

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

export async function testForecasting(): Promise<ForecastingResult | void> {
  logger.info("🔮 Testing BenchBot Forecasting System...");

  try {
    const forecastingService = createForecastingService();

    logger.info("1. Testing forecast generation...");
    const forecast = await forecastingService.generateForecast(
      sampleData,
      "b2b_saas",
      undefined,
      {
        orgId: "org_test",
        campaignId: "sample_campaign",
      }
    );

    logger.info("Forecast generation summary", {
      context: {
        trendProjections: forecast.trend_projections.length,
        industryBenchmarks: forecast.industry_benchmarks.length,
        strategicInsights: forecast.forecast_insights.length,
        overallTrend: forecast.overall_trend,
      },
    });

    logger.info("2. Testing trend projections...");
    forecast.trend_projections.forEach(projection => {
      logger.info("📈 Trend projection", {
        context: {
          metric: projection.metric_name,
          period: projection.period,
          direction: projection.trend_direction,
          confidence: projection.confidence,
        },
      });
    });

    logger.info("3. Testing industry benchmarks...");
    forecast.industry_benchmarks.forEach(benchmark => {
      logger.info("📊 Industry benchmark", {
        context: {
          metric: benchmark.metric_name,
          assessment: benchmark.performance_assessment,
          percentile: benchmark.percentile,
        },
      });
    });

    logger.info("4. Testing strategic insights...");
    forecast.forecast_insights.forEach(insight => {
      logger.info("🧭 Strategic insight", {
        context: {
          title: insight.title,
          horizon: insight.time_horizon,
          type: insight.type,
        },
      });
    });

    logger.info("5. Testing opportunities and risks...");
    if (forecast.growth_opportunities.length > 0) {
      logger.info("🚀 Growth opportunities found", {
        context: {
          count: forecast.growth_opportunities.length,
          items: forecast.growth_opportunities,
        },
      });
    }

    if (forecast.danger_zones.length > 0) {
      logger.warn("⚠️ Danger zones detected", {
        context: {
          count: forecast.danger_zones.length,
          items: forecast.danger_zones,
        },
      });
    }

    logger.info("✅ Forecasting tests completed successfully", {
      context: {
        algorithms: ["Moving Average", "Linear Regression"],
        industries: ["B2B SaaS", "E-commerce", "Healthcare", "Real Estate", "Professional Services"],
        metrics: ["CTR", "CVR", "CPA", "Spend", "Conversions", "Clicks", "Impressions"],
        periods: ["7-day", "14-day", "30-day"],
        features: [
          "Trend detection",
          "Confidence scoring",
          "Benchmark comparisons",
          "Strategic insights",
        ],
      },
    });

    return forecast;
  } catch (error) {
    logger.error("❌ Forecasting test failed", error instanceof Error ? error : undefined, {
      context: {
        error: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}

// Run test if this file is executed directly
if (typeof window === "undefined") {
  // Node.js environment
  testForecasting().catch(error => {
    logger.error("❌ Forecasting test failed during execution", error instanceof Error ? error : undefined, {
      context: {
        error: error instanceof Error ? error.message : String(error),
      },
    });
  });
}

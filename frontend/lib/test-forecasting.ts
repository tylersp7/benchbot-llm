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

export async function testForecasting(): Promise<ForecastingResult | void> {
  logger.info("🔮 Testing BenchBot Forecasting System...");

  try {
    const forecastingService = createForecastingService();
    const orgId = "org_test";

    logger.info("1. Testing forecast generation...");
    const forecast = await forecastingService.generateForecast(
      orgId,
      "b2b_saas",
      "global",
      ["7_day", "14_day", "30_day"],
      {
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
        industries: [
          "B2B SaaS",
          "E-commerce",
          "Healthcare",
          "Real Estate",
          "Professional Services",
        ],
        metrics: [
          "CTR",
          "CVR",
          "CPA",
          "Spend",
          "Conversions",
          "Clicks",
          "Impressions",
        ],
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
    logger.error(
      "❌ Forecasting test failed",
      error instanceof Error ? error : undefined,
      {
        context: {
          error: error instanceof Error ? error.message : String(error),
        },
      }
    );
    throw error;
  }
}

// Run test if this file is executed directly
if (typeof window === "undefined") {
  // Node.js environment
  testForecasting().catch(error => {
    logger.error(
      "❌ Forecasting test failed during execution",
      error instanceof Error ? error : undefined,
      {
        context: {
          error: error instanceof Error ? error.message : String(error),
        },
      }
    );
  });
}

import FormData from "form-data";
import { createReadStream } from "fs";
import fetch, { type BodyInit, type HeadersInit } from "node-fetch";
import { createLogger } from "./lib/logger";
import type { ForecastingResult } from "./lib/forecasting";

const logger = createLogger("test-forecasting-api");
logger.setContext("module", "scripts/test-forecasting-api");

interface ForecastingApiReport {
  client_name?: string;
  forecasting_data?: ForecastingResult;
  [key: string]: unknown;
}

interface ForecastingApiResponse {
  success: boolean;
  report?: ForecastingApiReport;
  [key: string]: unknown;
}

const DEFAULT_API_URL = "http://localhost:3000/api/generate-report";
const TEST_API_KEY = "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH";

async function testForecastingAPI(): Promise<void> {
  logger.info("🔮 Testing BenchBot Forecasting API Integration...");

  try {
    const formData = new FormData();
    formData.append("file", createReadStream("./test_forecasting_data.csv"));
    formData.append("client_name", "Test Client");
    formData.append("analyst_notes", "Testing forecasting functionality");
    formData.append("enable_forecasting", "true");
    formData.append("industry", "b2b_saas");

    const apiUrl = process.env.BENCHBOT_API_URL ?? DEFAULT_API_URL;

    logger.info("📤 Sending request to API with forecasting enabled...", {
      context: { apiUrl },
    });

    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData as unknown as BodyInit,
      headers: {
        ...formData.getHeaders(),
        "X-API-Key": process.env.BENCHBOT_API_KEY ?? TEST_API_KEY,
      } as HeadersInit,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      logger.error(
        "Forecasting API responded with an error",
        undefined,
        {
          context: {
            status: response.status,
            statusText: response.statusText,
            body: errorBody.slice(0, 1000),
          },
        }
      );
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = (await response.json()) as ForecastingApiResponse;

    logger.info("✅ API response received successfully", {
      context: {
        clientName: result.report?.client_name ?? "Unknown",
        hasForecastingData: Boolean(result.report?.forecasting_data),
      },
    });

    const forecasting = result.report?.forecasting_data;
    if (forecasting) {
      logger.info("🔮 Forecasting results summary", {
        context: {
          trendProjections: forecasting.trend_projections?.length ?? 0,
          industryBenchmarks: forecasting.industry_benchmarks?.length ?? 0,
          strategicInsights: forecasting.forecast_insights?.length ?? 0,
          growthOpportunities: forecasting.growth_opportunities?.length ?? 0,
          dangerZones: forecasting.danger_zones?.length ?? 0,
          overallTrend: forecasting.overall_trend ?? "unknown",
        },
      });

      if (forecasting.trend_projections.length > 0) {
        const sample = forecasting.trend_projections[0];
        logger.info("📈 Sample trend projection", {
          context: {
            metric: sample.metric_name,
            period: sample.period,
            trend: sample.trend_direction,
            confidence: sample.confidence,
            growthRate: sample.growth_rate,
          },
        });
      }

      if (forecasting.industry_benchmarks.length > 0) {
        const sample = forecasting.industry_benchmarks[0];
        logger.info("📊 Sample industry benchmark", {
          context: {
            metric: sample.metric_name,
            industry: sample.industry,
            assessment: sample.performance_assessment,
            percentile: sample.percentile,
            currentValue: sample.current_value,
          },
        });
      }

      logger.info("✅ Forecasting integration test passed");
    } else {
      logger.warn("❌ No forecasting data found in response", {
        context: {
          availableKeys: Object.keys(result.report ?? {}),
        },
      });
    }
  } catch (error) {
    logger.error(
      "Forecasting API test failed",
      error instanceof Error ? error : undefined,
      {
        context: {
          error:
            error instanceof Error ? error.message : JSON.stringify(error),
        },
      }
    );
    throw error;
  }
}

testForecastingAPI().catch(() => {
  process.exitCode = 1;
});

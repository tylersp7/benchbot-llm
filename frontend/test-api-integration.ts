import FormData from "form-data";
import { createReadStream, existsSync, readFileSync } from "fs";
import path from "path";
import fetch, { type BodyInit, type HeadersInit } from "node-fetch";
import { createLogger } from "./lib/logger";

interface ApiIntegrationReport {
  client_name?: string;
  high_level?: unknown[];
  forecasting_data?: unknown;
  [key: string]: unknown;
}

interface ApiIntegrationResponse {
  success?: boolean;
  report?: ApiIntegrationReport;
  rawData?: unknown[];
  [key: string]: unknown;
}

const logger = createLogger("test-api-integration");
logger.setContext("module", "scripts/test-api-integration");

const DEFAULT_API_URL = "http://localhost:3000/api/generate-report";
const TEST_API_KEY = "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH";
const CSV_FILE_PATH = path.resolve(
  process.cwd(),
  "test_forecasting_data_fixed.csv"
);

async function testAPIIntegration(): Promise<void> {
  try {
    logger.info("🧪 [API TEST] Testing local API integration...");

    if (!existsSync(CSV_FILE_PATH)) {
      logger.error("❌ Test CSV file not found", undefined, {
        context: { csvPath: CSV_FILE_PATH },
      });
      return;
    }

    logger.info("✅ Found test CSV file", {
      context: { csvPath: CSV_FILE_PATH },
    });

    const csvPreview = readFileSync(CSV_FILE_PATH, "utf8")
      .split("\n")
      .slice(0, 3)
      .join("\n");

    logger.info("📄 CSV content preview", {
      context: { preview: csvPreview },
    });

    const formData = new FormData();
    formData.append("file", createReadStream(CSV_FILE_PATH));
    formData.append("client_name", "Test Client Local");
    formData.append("enable_forecasting", "true");
    formData.append("industry", "b2b_saas");
    formData.append("analyst_notes", "Testing download button logging");

    const apiUrl = process.env.BENCHBOT_API_URL ?? DEFAULT_API_URL;

    logger.info("📡 Making API request", {
      context: { apiUrl },
    });

    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData as unknown as BodyInit,
      headers: {
        ...formData.getHeaders(),
        "x-api-key": process.env.BENCHBOT_API_KEY ?? TEST_API_KEY,
      } as HeadersInit,
    });

    const rawResponse = await response.text();

    logger.info("📊 API response status", {
      context: {
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
      },
    });

    if (!response.ok) {
      logger.error("❌ API responded with an error", undefined, {
        context: {
          status: response.status,
          statusText: response.statusText,
          body: rawResponse.slice(0, 1000),
        },
      });
      return;
    }

    let parsed: ApiIntegrationResponse | null = null;
    try {
      parsed = JSON.parse(rawResponse) as ApiIntegrationResponse;
    } catch (parseError) {
      logger.warn("⚠️ Response was not JSON", {
        context: { preview: rawResponse.slice(0, 200) },
      });
      return;
    }

    logger.info("✅ API Success! Report generated", {
      context: {
        client: parsed.report?.client_name ?? "Unknown",
        hasHighLevel: Boolean(parsed.report?.high_level),
        hasForecasting: Boolean(parsed.report?.forecasting_data),
        rawDataLength: parsed.rawData?.length ?? 0,
      },
    });

    logger.info("📋 [DOWNLOAD TEST] Component payloads", {
      context: {
        pdf: {
          hasClientName: Boolean(parsed.report?.client_name),
          hasHighLevel: Boolean(parsed.report?.high_level),
          hasForecastingData: Boolean(parsed.report?.forecasting_data),
        },
        csv: {
          hasRawData: Boolean(parsed.rawData),
          length: parsed.rawData?.length ?? 0,
        },
      },
    });
  } catch (error) {
    logger.error(
      "❌ [API TEST] Error encountered",
      error instanceof Error ? error : undefined,
      {
        context: {
          error: error instanceof Error ? error.message : JSON.stringify(error),
        },
      }
    );
  }
}

void testAPIIntegration();

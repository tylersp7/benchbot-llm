import { ForecastingServiceWithFoundationModels } from "../../lib/server/forecasting-with-foundation-models";
import { foundationModelManager } from "../../lib/server/foundation-models/manager";
import type { CSVRow } from "../../lib/type-guards";
import type { IFoundationModelProvider, ForecastOutput } from "../../lib/server/foundation-models/base";

const buildRows = (length: number, metricKey: keyof CSVRow = "Spend"): CSVRow[] =>
  Array.from({ length }, (_, idx) => ({
    Date: `2024-01-${String(idx + 1).padStart(2, "0")}`,
    Spend: metricKey === "Spend" ? String(100 + idx * 5) : "",
    Impressions: metricKey === "Impressions" ? String(1000 + idx * 10) : "",
    Clicks: metricKey === "Clicks" ? String(200 + idx * 2) : "",
    Conversions: metricKey === "Conversions" ? String(20 + idx) : "",
    CTR: metricKey === "CTR" ? (0.02 + idx * 0.0005).toFixed(4) : "",
    CVR: metricKey === "CVR" ? (0.04 + idx * 0.0003).toFixed(4) : "",
    CPA: metricKey === "CPA" ? (200 - idx * 2).toFixed(2) : "",
  })) as CSVRow[];

describe("ForecastingServiceWithFoundationModels", () => {
  const selectProviderSpy = jest.spyOn(foundationModelManager, "selectProvider");

  beforeEach(() => {
    process.env.FOUNDATION_MODELS_ENABLED = "true";
    delete process.env.FORECAST_DEV_MODE;
    selectProviderSpy.mockReset();
  });

  afterAll(() => {
    selectProviderSpy.mockRestore();
    delete process.env.FOUNDATION_MODELS_ENABLED;
    delete process.env.FORECAST_DEV_MODE;
  });

  it("routes short spend series through the foundation provider", async () => {
    const mockForecast: ForecastOutput = {
      predictions: Array(7).fill(1200),
      confidenceIntervals: [
        {
          lower: Array(7).fill(1100),
          median: Array(7).fill(1200),
          upper: Array(7).fill(1300),
          level: 80,
        },
      ],
      metadata: {
        provider: "timegpt",
        latencyMs: 180,
        costUsd: 0.02,
        cacheHit: false,
      },
    };

    const provider: IFoundationModelProvider = {
      name: "timegpt",
      forecast: jest.fn().mockResolvedValue(mockForecast),
      isAvailable: jest.fn(),
      estimateCost: jest.fn(),
      validateInput: jest.fn().mockReturnValue({ valid: true }),
    };

    selectProviderSpy.mockResolvedValue(provider);

    const service = new ForecastingServiceWithFoundationModels();
    const result = await service.generateForecast(
      buildRows(6, "Spend"),
      "b2b_saas",
      ["7_day"],
      {
        orgId: "org_test",
        campaignId: "campaign_1",
      }
    );

    expect(selectProviderSpy).toHaveBeenCalledWith(6, "org_test");
    expect(provider.forecast).toHaveBeenCalledWith(
      expect.objectContaining({
        horizon: 7,
        frequency: "D",
      }),
      "org_test",
      "campaign_1",
      "spend"
    );

    expect(
      result.trend_projections.some(
        projection => projection.method === "foundation_model_timegpt"
      )
    ).toBe(true);
  });

  it("skips foundation providers for unsupported metrics", async () => {
    const service = new ForecastingServiceWithFoundationModels();

    await service.generateForecast(
      buildRows(6, "CTR"),
      "b2b_saas",
      ["7_day"],
      {
        orgId: "org_test",
        campaignId: "campaign_1",
      }
    );

    expect(selectProviderSpy).not.toHaveBeenCalled();
  });

  it("uses the dev provider when FORECAST_DEV_MODE is enabled", async () => {
    delete process.env.FOUNDATION_MODELS_ENABLED;
    process.env.FORECAST_DEV_MODE = "true";

    const devForecast: ForecastOutput = {
      predictions: Array(7).fill(250),
      confidenceIntervals: [
        {
          lower: Array(7).fill(225),
          median: Array(7).fill(250),
          upper: Array(7).fill(275),
          level: 80,
        },
      ],
      metadata: {
        provider: "dev",
        latencyMs: 5,
        costUsd: 0,
        cacheHit: false,
        modelVersion: "dev-local-spend",
      },
    };

    const devProvider: IFoundationModelProvider = {
      name: "dev",
      forecast: jest.fn().mockResolvedValue(devForecast),
      isAvailable: jest.fn().mockResolvedValue(true),
      estimateCost: jest.fn().mockResolvedValue(0),
      validateInput: jest.fn().mockReturnValue({ valid: true }),
    };

    selectProviderSpy.mockResolvedValue(devProvider);

    const service = new ForecastingServiceWithFoundationModels();

    const result = await service.generateForecast(
      buildRows(6, "Spend"),
      "b2b_saas",
      ["7_day"],
      {
        orgId: "org_dev",
        campaignId: "campaign_dev",
      }
    );

    expect(selectProviderSpy).toHaveBeenCalled();
    expect(devProvider.forecast).toHaveBeenCalled();
    expect(
      result.trend_projections.some(
        projection => projection.method === "foundation_model_dev"
      )
    ).toBe(true);
  });
});

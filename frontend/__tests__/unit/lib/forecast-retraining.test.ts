/**
 * Tests for Forecast Retraining Service
 *
 * Tests lib/server/forecast-retraining.ts with:
 * - Retraining trigger logic
 * - Model selection and comparison
 * - Auto-switching evaluation
 * - Model history tracking
 * - Batch retraining
 */

import {
  shouldRetrain,
  retrainAndSelectModel,
  evaluateModelSwitching,
  logRetrainingResult,
  retrainAllActiveSeries,
  type RetrainingTrigger,
  type RetrainingResult,
} from "@/lib/server/forecast-retraining";

// Mock dependencies
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(callback => {
    return callback(mockPgClient);
  }),
}));

jest.mock("@/lib/forecasting-advanced", () => ({
  ...jest.requireActual("@/lib/forecasting-advanced"),
  detectIntermittent: jest.fn((series: number[]) => {
    const zeroRate = series.filter(v => v === 0).length / series.length;
    return zeroRate > 0.3;
  }),
  computeDataQuality: jest.fn((series: number[]) => ({
    score: 0.8,
    missingness: 0,
    variance: 10,
    sampleSize: series.length,
    zeroRate: series.filter(v => v === 0).length / series.length,
    isIntermittent: series.filter(v => v === 0).length / series.length > 0.3,
  })),
}));

import { withPgClient } from "@/lib/server/db";

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

// Mock PostgreSQL client
const mockPgClient = {
  query: jest.fn(),
};

describe("Forecast Retraining Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPgClient.query.mockReset();
  });

  describe("shouldRetrain()", () => {
    test("always retrains for scheduled_daily trigger", async () => {
      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "scheduled_daily"
      );
      expect(result).toBe(true);
    });

    test("always retrains for scheduled_weekly trigger", async () => {
      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "scheduled_weekly"
      );
      expect(result).toBe(true);
    });

    test("always retrains for manual trigger", async () => {
      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "manual"
      );
      expect(result).toBe(true);
    });

    test("retrains when sMAPE exceeds 20% threshold", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ avg_smape: 25.5 }],
      });

      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "error_threshold_exceeded"
      );

      expect(result).toBe(true);
      expect(mockPgClient.query).toHaveBeenCalledWith(
        expect.stringContaining("AVG(smape)"),
        expect.arrayContaining(["org_123", "conversions", "campaign_abc"])
      );
    });

    test("does not retrain when sMAPE is below threshold", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ avg_smape: 15.0 }],
      });

      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "error_threshold_exceeded"
      );

      expect(result).toBe(false);
    });

    test("retrains when data quality improves significantly", async () => {
      // Previous quality score
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ data_quality_score: 0.5 }],
      });

      // Current series data
      mockPgClient.query.mockResolvedValueOnce({
        rows: Array.from({ length: 30 }, (_, i) => ({ value: 100 + i * 10 })),
      });

      const result = await shouldRetrain(
        "org_123",
        "campaign_abc",
        "conversions",
        "data_quality_improved"
      );

      expect(result).toBe(true); // 0.8 > 0.5 * 1.1 = 0.55
    });
  });

  describe("retrainAndSelectModel()", () => {
    test("retrains intermittent series with Croston/SBA", async () => {
      // Fetch historical data
      mockPgClient.query.mockResolvedValueOnce({
        rows: [
          { value: 100 },
          { value: 0 },
          { value: 0 },
          { value: 150 },
          { value: 0 },
          { value: 200 },
          { value: 0 },
          { value: 0 },
        ],
      });

      // Fetch previous model
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ model_used: "MovingAverage", mae: 50 }],
      });

      const result = await retrainAndSelectModel(
        "org_123",
        "campaign_abc",
        "conversions"
      );

      expect(result.org_id).toBe("org_123");
      expect(result.campaign_id).toBe("campaign_abc");
      expect(result.metric).toBe("conversions");
      expect([
        "Croston",
        "SBA",
        "Ensemble",
        "CrostonForecaster",
        "SBAForecaster",
      ]).toContain(result.new_model);
      expect(result.data_quality_score).toBeGreaterThan(0);
    });

    test("retrains continuous series with MovingAverage", async () => {
      // Continuous series (no zeros)
      mockPgClient.query.mockResolvedValueOnce({
        rows: Array.from({ length: 20 }, (_, i) => ({ value: 100 + i * 10 })),
      });

      // No previous model
      mockPgClient.query.mockResolvedValueOnce({
        rows: [],
      });

      const result = await retrainAndSelectModel("org_123", null, "spend");

      expect(["MovingAverage", "Ensemble", "Object"]).toContain(
        result.new_model
      );
      expect(result.previous_model).toBe("MovingAverage");
    });

    test("throws error for insufficient data", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ value: 100 }, { value: 110 }], // Only 2 points
      });

      await expect(
        retrainAndSelectModel("org_123", "campaign_abc", "conversions")
      ).rejects.toThrow("Insufficient data");
    });

    test("tracks MAE improvement correctly", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: Array.from({ length: 30 }, (_, i) => ({ value: 100 + i * 5 })),
      });

      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ model_used: "MovingAverage", mae: 100 }],
      });

      const result = await retrainAndSelectModel("org_123", null, "clicks");

      expect(result.previous_mae).toBe(100);
      expect(result.new_mae).toBeGreaterThan(0);
      expect(result.improvement_percent).toBeGreaterThanOrEqual(0);
    });
  });

  describe("evaluateModelSwitching()", () => {
    test("does not switch with insufficient history", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [{ model_used: "Croston", mae: 50, retrain_date: new Date() }],
      });

      const decision = await evaluateModelSwitching(
        "org_123",
        "campaign_abc",
        "conversions"
      );

      expect(decision.shouldSwitch).toBe(false);
      expect(decision.reason).toContain("Insufficient history");
    });

    test("does not switch when current model performs adequately", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [
          { model_used: "Croston", mae: 45, retrain_date: new Date() },
          { model_used: "Croston", mae: 47, retrain_date: new Date() },
          { model_used: "Croston", mae: 46, retrain_date: new Date() },
        ],
      });

      const decision = await evaluateModelSwitching(
        "org_123",
        "campaign_abc",
        "conversions"
      );

      expect(decision.shouldSwitch).toBe(false);
      expect(decision.reason).toContain("performing adequately");
    });

    test("suggests switch when model consistently underperforms", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [
          { model_used: "Ensemble", mae: 100, retrain_date: new Date() },
          { model_used: "Ensemble", mae: 135, retrain_date: new Date() },
          { model_used: "Ensemble", mae: 140, retrain_date: new Date() },
        ],
      });

      const decision = await evaluateModelSwitching(
        "org_123",
        "campaign_abc",
        "conversions"
      );

      expect(decision.shouldSwitch).toBe(true);
      expect(decision.newModel).toBe("MovingAverage");
      expect(decision.reason).toContain("underperforming");
    });

    test("does not suggest switch for simplest model", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [
          { model_used: "MovingAverage", mae: 50, retrain_date: new Date() },
          { model_used: "MovingAverage", mae: 52, retrain_date: new Date() },
          { model_used: "MovingAverage", mae: 51, retrain_date: new Date() },
        ],
      });

      const decision = await evaluateModelSwitching(
        "org_123",
        "campaign_abc",
        "conversions"
      );

      expect(decision.shouldSwitch).toBe(false);
      expect(decision.reason).toContain("Already using simplest model");
    });
  });

  describe("logRetrainingResult()", () => {
    test("logs retraining result to model_history table", async () => {
      mockPgClient.query.mockResolvedValueOnce({ rows: [] });

      const result: RetrainingResult = {
        org_id: "org_123",
        campaign_id: "campaign_abc",
        metric: "conversions",
        previous_model: "MovingAverage",
        new_model: "Croston",
        previous_mae: 50,
        new_mae: 35,
        improvement_percent: 30,
        data_quality_score: 0.75,
        sample_size: 30,
        trigger: "scheduled_daily",
        switched: true,
        notes:
          "Model switched from MovingAverage to Croston. MAE improved by 30.0%.",
      };

      await logRetrainingResult(result, "scheduled_daily");

      expect(mockPgClient.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO model_history"),
        expect.arrayContaining([
          "org_123",
          "campaign_abc",
          "conversions",
          "Croston",
          35,
          null,
          null,
          0.75,
          30,
          expect.any(Boolean),
          expect.stringContaining("scheduled_daily"),
        ])
      );
    });
  });

  describe("retrainAllActiveSeries()", () => {
    test("retrains all active series for an organization", async () => {
      const historicalSeriesA = Array.from({ length: 30 }, (_, i) => ({
        value: 100 + i * 10,
      }));
      const historicalSeriesB = Array.from({ length: 30 }, (_, i) => ({
        value: 200 + i * 5,
      }));

      mockPgClient.query
        .mockResolvedValueOnce({
          rows: [
            { metric: "conversions", campaign_id: "campaign_1" },
            { metric: "clicks", campaign_id: "campaign_2" },
          ],
        })
        .mockResolvedValueOnce({ rows: historicalSeriesA })
        .mockResolvedValueOnce({
          rows: [{ model_used: "MovingAverage", mae: 50 }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: historicalSeriesB })
        .mockResolvedValueOnce({ rows: [{ model_used: "Croston", mae: 65 }] })
        .mockResolvedValueOnce({ rows: [] });

      const results = await retrainAllActiveSeries(
        "org_123",
        "scheduled_daily"
      );

      expect(results).toHaveLength(2);
      results.forEach(result => {
        expect(result.org_id).toBe("org_123");
        expect(result.trigger).toBe("scheduled_daily");
      });
    });

    test("handles errors gracefully and continues with other series", async () => {
      const historicalSeries = Array.from({ length: 30 }, (_, i) => ({
        value: 150 + i * 6,
      }));

      mockPgClient.query
        .mockResolvedValueOnce({
          rows: [
            { metric: "conversions", campaign_id: "campaign_1" },
            { metric: "clicks", campaign_id: "campaign_2" },
          ],
        })
        .mockRejectedValueOnce(new Error("Database connection lost"))
        .mockResolvedValueOnce({ rows: historicalSeries })
        .mockResolvedValueOnce({
          rows: [{ model_used: "MovingAverage", mae: 55 }],
        })
        .mockResolvedValueOnce({ rows: [] });

      const results = await retrainAllActiveSeries(
        "org_123",
        "scheduled_daily"
      );

      expect(results).toHaveLength(1);
      expect(results[0]?.metric).toBe("clicks");
    });

    test("returns empty array when no active series found", async () => {
      mockPgClient.query.mockResolvedValueOnce({
        rows: [],
      });

      const results = await retrainAllActiveSeries(
        "org_123",
        "scheduled_daily"
      );

      expect(results).toEqual([]);
    });
  });
});

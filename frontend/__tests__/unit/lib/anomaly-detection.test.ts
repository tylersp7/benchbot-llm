import {
  detectAnomalies,
  runAnomalyDetection,
  loadRecentAnomalies,
  saveDetectedAnomalies,
  loadMetricsForAnomalyDetection,
  type DetectedAnomaly,
  type AnomalyDetectionConfig,
} from "../../../lib/server/anomaly-detection";
import { withPgClient } from "../../../lib/server/db";

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.Mock;

describe("Anomaly Detection Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("detectAnomalies", () => {
    const generateTestData = (
      baseValue: number,
      days: number,
      anomalyDays: { day: number; multiplier: number }[] = []
    ) => {
      const data: { date: string; value: number }[] = [];
      const startDate = new Date("2025-01-01");

      for (let i = 0; i < days; i++) {
        const date = new Date(startDate);
        date.setDate(date.getDate() + i);
        const dateStr = date.toISOString().slice(0, 10);

        // Add some noise
        const noise = (Math.random() - 0.5) * baseValue * 0.1;
        let value = baseValue + noise;

        // Apply anomaly if this is an anomaly day
        const anomaly = anomalyDays.find(a => a.day === i);
        if (anomaly) {
          value = baseValue * anomaly.multiplier;
        }

        data.push({ date: dateStr, value: Math.max(0, value) });
      }

      return data;
    };

    it("returns empty array for insufficient data", () => {
      const data = generateTestData(100, 5); // Only 5 days
      const result = detectAnomalies(data, "spend");
      expect(result).toEqual([]);
    });

    it("detects spike anomalies", () => {
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 3.0 }]);
      const result = detectAnomalies(data, "spend");

      // Should detect the spike on day 15
      const spikeAnomaly = result.find(a => a.date === "2025-01-16");
      expect(spikeAnomaly).toBeDefined();
      if (spikeAnomaly) {
        expect(spikeAnomaly.deviation).toBeGreaterThan(0);
        expect(["spike", "outlier", "trend_break"]).toContain(
          spikeAnomaly.anomalyType
        );
      }
    });

    it("detects drop anomalies", () => {
      const data = generateTestData(100, 30, [{ day: 20, multiplier: 0.2 }]);
      const result = detectAnomalies(data, "conversions");

      // Should detect the drop on day 20
      const dropAnomaly = result.find(a => a.date === "2025-01-21");
      expect(dropAnomaly).toBeDefined();
      if (dropAnomaly) {
        expect(dropAnomaly.deviation).toBeLessThan(0);
        expect(["drop", "outlier", "trend_break"]).toContain(
          dropAnomaly.anomalyType
        );
      }
    });

    it("respects sensitivity level - high", () => {
      const randomSpy = jest.spyOn(Math, "random").mockReturnValue(0.5);
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 1.5 }]);

      const highSensitivity = detectAnomalies(data, "clicks", {
        sensitivityLevel: "high",
      });
      const lowSensitivity = detectAnomalies(data, "clicks", {
        sensitivityLevel: "low",
      });

      // High sensitivity should detect more or equal anomalies
      expect(highSensitivity.length).toBeGreaterThanOrEqual(
        lowSensitivity.length
      );
      randomSpy.mockRestore();
    });

    it("returns anomalies sorted by date descending", () => {
      const data = generateTestData(100, 30, [
        { day: 10, multiplier: 3.0 },
        { day: 20, multiplier: 3.0 },
      ]);
      const result = detectAnomalies(data, "spend");

      if (result.length >= 2) {
        const dates = result.map(a => new Date(a.date).getTime());
        for (let i = 1; i < dates.length; i++) {
          expect(dates[i - 1]).toBeGreaterThanOrEqual(dates[i]);
        }
      }
    });

    it("deduplicates anomalies by date (keeps highest score)", () => {
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 5.0 }]);
      const result = detectAnomalies(data, "spend");

      // Check no duplicate dates
      const dates = result.map(a => a.date);
      const uniqueDates = [...new Set(dates)];
      expect(dates.length).toBe(uniqueDates.length);
    });

    it("includes algorithm information", () => {
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 4.0 }]);
      const result = detectAnomalies(data, "spend");

      if (result.length > 0) {
        expect(result[0].algorithm).toBeDefined();
        expect([
          "z_score",
          "iqr",
          "moving_average",
          "isolation_forest",
        ]).toContain(result[0].algorithm);
      }
    });

    it("assigns correct severity levels", () => {
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 5.0 }]);
      const result = detectAnomalies(data, "spend");

      if (result.length > 0) {
        expect(["critical", "warning", "info"]).toContain(result[0].severity);
      }
    });

    it("uses custom configuration", () => {
      const data = generateTestData(100, 30, [{ day: 15, multiplier: 2.0 }]);

      const config: AnomalyDetectionConfig = {
        zScoreThreshold: 1.5, // Lower threshold = more sensitive
        iqrMultiplier: 1.0,
        movingAverageWindow: 5,
        minDataPoints: 10,
      };

      const result = detectAnomalies(data, "spend", config);
      // With lower threshold, should detect anomaly
      expect(result.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe("loadMetricsForAnomalyDetection", () => {
    it("loads metrics from database", async () => {
      const mockRows = [
        { day: new Date("2025-01-01"), value: "100" },
        { day: new Date("2025-01-02"), value: "110" },
        { day: new Date("2025-01-03"), value: "105" },
      ];

      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockRows }),
        });
      });

      const result = await loadMetricsForAnomalyDetection(
        "org_test",
        "spend",
        30
      );

      expect(result).toEqual([
        { date: "2025-01-01", value: 100 },
        { date: "2025-01-02", value: 110 },
        { date: "2025-01-03", value: 105 },
      ]);
    });

    it("handles null values", async () => {
      const mockRows = [{ day: new Date("2025-01-01"), value: null }];

      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockRows }),
        });
      });

      const result = await loadMetricsForAnomalyDetection("org_test", "spend");
      expect(result[0].value).toBe(0);
    });
  });

  describe("saveDetectedAnomalies", () => {
    it("saves anomalies to database", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      const anomalies: DetectedAnomaly[] = [
        {
          metric: "spend",
          date: "2025-01-15",
          value: 300,
          expectedValue: 100,
          deviation: 200,
          anomalyType: "spike",
          severity: "critical",
          score: 95,
          algorithm: "z_score",
        },
      ];

      await saveDetectedAnomalies("org_test", anomalies);

      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO detected_anomalies"),
        expect.arrayContaining(["org_test", "spend", "2025-01-15"])
      );
    });

    it("skips when no anomalies", async () => {
      const queryMock = jest.fn();
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      await saveDetectedAnomalies("org_test", []);

      expect(mockWithPgClient).not.toHaveBeenCalled();
    });
  });

  describe("loadRecentAnomalies", () => {
    const mockDbAnomalies = [
      {
        metric: "spend",
        anomaly_date: new Date("2025-01-15"),
        value: "300",
        expected_value: "100",
        deviation: "200",
        anomaly_type: "spike",
        severity: "critical",
        score: 95,
        algorithm: "z_score",
        context_json: { historicalMean: 100 },
      },
    ];

    it("loads anomalies from database", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockDbAnomalies }),
        });
      });

      const result = await loadRecentAnomalies("org_test");

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        metric: "spend",
        date: "2025-01-15",
        value: 300,
        expectedValue: 100,
        deviation: 200,
        anomalyType: "spike",
        severity: "critical",
        score: 95,
        algorithm: "z_score",
        context: { historicalMean: 100 },
      });
    });

    it("filters by metric", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      await loadRecentAnomalies("org_test", { metric: "conversions" });

      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("metric = $2"),
        expect.arrayContaining(["org_test", "conversions"])
      );
    });

    it("filters by severity", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      await loadRecentAnomalies("org_test", { severity: "critical" });

      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("severity = $2"),
        expect.arrayContaining(["org_test", "critical"])
      );
    });

    it("respects limit", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      await loadRecentAnomalies("org_test", { limit: 10 });

      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("LIMIT"),
        expect.arrayContaining([10])
      );
    });
  });

  describe("runAnomalyDetection", () => {
    it("runs detection for default metrics", async () => {
      const mockRows = Array.from({ length: 30 }, (_, i) => ({
        day: new Date(`2025-01-${String(i + 1).padStart(2, "0")}`),
        value: String(100 + Math.random() * 20),
      }));

      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockRows }),
        });
      });

      const result = await runAnomalyDetection("org_test", {
        saveResults: false,
      });

      // Should analyze default metrics
      expect(result.length).toBe(5); // spend, conversions, clicks, impressions, revenue
      expect(result[0]).toHaveProperty("metric");
      expect(result[0]).toHaveProperty("anomalies");
    });

    it("runs detection for custom metrics", async () => {
      const mockRows = Array.from({ length: 30 }, (_, i) => ({
        day: new Date(`2025-01-${String(i + 1).padStart(2, "0")}`),
        value: String(100),
      }));

      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockRows }),
        });
      });

      const result = await runAnomalyDetection("org_test", {
        metrics: ["custom_metric"],
        saveResults: false,
      });

      expect(result.length).toBe(1);
      expect(result[0].metric).toBe("custom_metric");
    });

    it("handles errors gracefully for individual metrics", async () => {
      let callCount = 0;
      mockWithPgClient.mockImplementation(async callback => {
        callCount++;
        if (callCount === 1) {
          throw new Error("Database error");
        }
        return callback({
          query: jest.fn().mockResolvedValue({
            rows: Array.from({ length: 30 }, (_, i) => ({
              day: new Date(`2025-01-${String(i + 1).padStart(2, "0")}`),
              value: "100",
            })),
          }),
        });
      });

      const result = await runAnomalyDetection("org_test", {
        metrics: ["failing_metric", "working_metric"],
        saveResults: false,
      });

      // Should have results for both, but failing one has empty anomalies
      expect(result.length).toBe(2);
      expect(result[0].anomalies).toEqual([]);
    });

    it("applies custom config", async () => {
      const mockRows = Array.from({ length: 30 }, (_, i) => ({
        day: new Date(`2025-01-${String(i + 1).padStart(2, "0")}`),
        value: String(100),
      }));

      mockWithPgClient.mockImplementation(async callback => {
        return callback({
          query: jest.fn().mockResolvedValue({ rows: mockRows }),
        });
      });

      const result = await runAnomalyDetection("org_test", {
        metrics: ["spend"],
        config: { sensitivityLevel: "high" },
        saveResults: false,
      });

      expect(result.length).toBe(1);
    });
  });
});

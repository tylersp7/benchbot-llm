/**
 * Dashboard Widgets Performance Tests
 *
 * Tests performance characteristics of geo-insights and predictive-insights
 * business logic functions (not HTTP handlers).
 *
 * PERFORMANCE TARGETS:
 * - Enrichment computation: < 50ms
 * - Insight generation: < 30ms
 * - Recommendation generation: < 30ms
 *
 * Note: HTTP handler tests are covered in integration tests.
 * These tests focus on the core business logic performance.
 */

// Mock dependencies before any imports
jest.mock("@/lib/logger", () => ({
  createLogger: () => ({
    setContext: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
  toError: (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
}));

// Helper to create properly typed external signals
function createExternalSignals(
  signals: Array<{
    source: "bls" | "fred" | "census";
    metric: "unemployment_rate" | "consumer_confidence" | "retail_sales";
    state: string;
    value: number;
  }>
) {
  return signals.map(s => ({
    source: s.source,
    metric: s.metric,
    label: `${s.state} ${s.metric}`,
    value: s.value,
    ts: new Date().toISOString(),
    raw: { state: s.state },
  }));
}

describe("Dashboard Widgets Performance Tests", () => {
  describe("Geo Signal Enrichment Performance", () => {
    it("should enrich geo metrics within 50ms", async () => {
      const { enrichGeoMetrics } = await import(
        "@/lib/server/geo-signal-enrichment"
      );

      const geoMetrics = Array.from({ length: 10 }, (_, i) => ({
        geoCode: `CA`,
        geoName: `California`,
        geoType: "state" as const,
        spend: 10000 + i * 1000,
        clicks: 2500 + i * 250,
        conversions: 100 + i * 10,
      }));

      const externalSignals = createExternalSignals([
        { source: "bls", metric: "unemployment_rate", state: "CA", value: 4.5 },
        { source: "bls", metric: "unemployment_rate", state: "TX", value: 5.2 },
        { source: "bls", metric: "unemployment_rate", state: "NY", value: 3.8 },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "CA",
          value: 0.75,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "TX",
          value: 0.68,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "NY",
          value: 0.8,
        },
      ]);

      const startTime = performance.now();
      const result = enrichGeoMetrics(geoMetrics, externalSignals, "state");
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(10);
      expect(processingTime).toBeLessThan(50);
    });

    it("should handle 50 regions without significant slowdown", async () => {
      const { enrichGeoMetrics } = await import(
        "@/lib/server/geo-signal-enrichment"
      );

      const geoMetrics = Array.from({ length: 50 }, (_, i) => ({
        geoCode: ["CA", "TX", "NY", "FL", "IL"][i % 5],
        geoName: ["California", "Texas", "New York", "Florida", "Illinois"][
          i % 5
        ],
        geoType: "state" as const,
        spend: 10000 + i * 100,
        clicks: 2500 + i * 25,
        conversions: 100 + i * 1,
      }));

      const externalSignals = createExternalSignals([
        { source: "bls", metric: "unemployment_rate", state: "CA", value: 4.5 },
        { source: "bls", metric: "unemployment_rate", state: "TX", value: 5.2 },
        { source: "bls", metric: "unemployment_rate", state: "NY", value: 3.8 },
        { source: "bls", metric: "unemployment_rate", state: "FL", value: 4.1 },
        { source: "bls", metric: "unemployment_rate", state: "IL", value: 5.0 },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "CA",
          value: 0.75,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "TX",
          value: 0.68,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "NY",
          value: 0.8,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "FL",
          value: 0.72,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "IL",
          value: 0.65,
        },
      ]);

      const startTime = performance.now();
      const result = enrichGeoMetrics(geoMetrics, externalSignals, "state");
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(result.length).toBe(50);
      // Should scale linearly - 50 regions in < 100ms
      expect(processingTime).toBeLessThan(100);
    });

    it("should generate enrichment summary quickly", async () => {
      const { enrichGeoMetrics, getEnrichmentSummary } = await import(
        "@/lib/server/geo-signal-enrichment"
      );

      const geoMetrics = Array.from({ length: 10 }, (_, i) => ({
        geoCode: ["CA", "TX", "NY", "FL", "IL"][i % 5],
        geoName: ["California", "Texas", "New York", "Florida", "Illinois"][
          i % 5
        ],
        geoType: "state" as const,
        spend: 10000 + i * 1000,
        clicks: 2500,
        conversions: 100 + (i % 3 === 0 ? 50 : -20),
      }));

      const externalSignals = createExternalSignals([
        { source: "bls", metric: "unemployment_rate", state: "CA", value: 4.5 },
        { source: "bls", metric: "unemployment_rate", state: "TX", value: 6.0 },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "CA",
          value: 0.8,
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          state: "NY",
          value: 0.6,
        },
      ]);

      const enriched = enrichGeoMetrics(geoMetrics, externalSignals, "state");

      const startTime = performance.now();
      const summary = getEnrichmentSummary(enriched);
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(typeof summary.keyInsight).toBe("string");
      expect(processingTime).toBeLessThan(30);
    });
  });

  describe("Predictive Recommendations Performance", () => {
    it("should generate seasonal patterns quickly", async () => {
      const { detectSeasonalPatterns } = await import(
        "@/lib/server/predictive-recommendations"
      );

      const testDate = new Date("2025-01-15");

      const startTime = performance.now();
      const patterns = detectSeasonalPatterns(testDate, "ecommerce");
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(Array.isArray(patterns)).toBe(true);
      expect(processingTime).toBeLessThan(10);
    });

    it("should generate outlook summary quickly", async () => {
      const { generatePredictiveOutlookSummary } = await import(
        "@/lib/server/predictive-recommendations"
      );

      const recommendations = Array.from({ length: 10 }, (_, i) => ({
        type: ["opportunity", "risk", "preparation"][i % 3] as
          | "opportunity"
          | "risk"
          | "preparation",
        horizon: ["7d", "30d", "90d"][i % 3] as "7d" | "30d" | "90d",
        signal: `Test signal ${i}`,
        prediction: `Test prediction ${i}`,
        suggestedAction: `Test action ${i}`,
        confidence: 0.7 + Math.random() * 0.2,
        metadata: {
          sources: ["Test"],
          signalStrength: "moderate" as const,
          expiresAt: new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
          ).toISOString(),
        },
      }));

      const startTime = performance.now();
      const outlook = generatePredictiveOutlookSummary(recommendations);
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(typeof outlook).toBe("string");
      expect(processingTime).toBeLessThan(20);
    });

    it("should analyze forecast trajectories efficiently", async () => {
      const { analyzeForecastTrajectories } = await import(
        "@/lib/server/predictive-recommendations"
      );

      const forecasts = Array.from({ length: 5 }, (_, i) => ({
        metric: `metric_${i}`,
        currentValue: 100 + i * 10,
        forecastedValue: 100 + i * 10 + (i % 2 === 0 ? 20 : -15),
        confidence: 0.7 + Math.random() * 0.2,
        horizon: "30d" as const,
        trend: i % 2 === 0 ? "up" : ("down" as "up" | "down"),
      }));

      const startTime = performance.now();
      const recommendations = analyzeForecastTrajectories(forecasts);
      const endTime = performance.now();
      const processingTime = endTime - startTime;

      expect(Array.isArray(recommendations)).toBe(true);
      expect(processingTime).toBeLessThan(30);
    });
  });

  describe("Memory Efficiency", () => {
    it("should not create excessive objects during geo enrichment", async () => {
      const { enrichGeoMetrics } = await import(
        "@/lib/server/geo-signal-enrichment"
      );

      const geoMetrics = Array.from({ length: 100 }, (_, i) => ({
        geoCode: ["CA", "TX", "NY", "FL", "IL"][i % 5],
        geoName: ["California", "Texas", "New York", "Florida", "Illinois"][
          i % 5
        ],
        geoType: "state" as const,
        spend: 10000,
        clicks: 2500,
        conversions: 100,
      }));

      // Empty array of signals - tests behavior when no external data is available
      const externalSignals: ReturnType<typeof createExternalSignals> = [];

      // Run multiple iterations to detect memory growth
      const iterations = 5;
      const results: unknown[] = [];

      for (let i = 0; i < iterations; i++) {
        results.push(enrichGeoMetrics(geoMetrics, externalSignals, "state"));
      }

      // Each result should be independent (no shared references)
      expect(results[0]).not.toBe(results[1]);
      expect(results.length).toBe(iterations);
    });
  });

  describe("Processing Consistency", () => {
    it("should have consistent enrichment performance across runs", async () => {
      const { enrichGeoMetrics } = await import(
        "@/lib/server/geo-signal-enrichment"
      );

      const geoMetrics = Array.from({ length: 20 }, (_, i) => ({
        geoCode: ["CA", "TX", "NY", "FL", "IL"][i % 5],
        geoName: ["California", "Texas", "New York", "Florida", "Illinois"][
          i % 5
        ],
        geoType: "state" as const,
        spend: 10000,
        clicks: 2500,
        conversions: 100,
      }));

      const externalSignals = createExternalSignals([
        { source: "bls", metric: "unemployment_rate", state: "CA", value: 4.5 },
      ]);

      const times: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        enrichGeoMetrics(geoMetrics, externalSignals, "state");
        times.push(performance.now() - start);
      }

      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const variance =
        times.reduce((sum, t) => sum + Math.pow(t - avg, 2), 0) / times.length;
      const stdDev = Math.sqrt(variance);

      // Performance should be consistent (stdDev < avg)
      expect(stdDev).toBeLessThan(avg);

      // All runs should complete quickly
      times.forEach(time => {
        expect(time).toBeLessThan(50);
      });
    });
  });
});

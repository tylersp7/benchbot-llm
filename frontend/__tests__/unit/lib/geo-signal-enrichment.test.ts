/**
 * Geo-Signal Enrichment Tests
 *
 * Tests the integration of geographic performance data with external
 * economic signals (BLS, Census, FRED) for contextual recommendations.
 */

import {
  extractStateFromGeoCode,
  matchSignalsToRegion,
  synthesizeEconomicContext,
  correlatePerfWithMacro,
  enrichGeoRecommendation,
  enrichGeoMetric,
  enrichGeoMetrics,
  getEnrichmentSummary,
  type GeoEconomicSignal,
  type EconomicContext,
} from "../../../lib/server/geo-signal-enrichment";
import type {
  GeoRecommendation,
  GeoMetric,
  RegionRecommendation,
} from "../../../lib/server/geo-recommendations";
import type { ExternalSignal } from "../../../lib/external/types";

describe("Geo-Signal Enrichment", () => {
  describe("extractStateFromGeoCode", () => {
    it("extracts state code from state-level geo code", () => {
      expect(extractStateFromGeoCode("TX", "state")).toBe("TX");
      expect(extractStateFromGeoCode("ca", "state")).toBe("CA");
      expect(extractStateFromGeoCode("NY", "state")).toBe("NY");
    });

    it("extracts state from county code with state prefix", () => {
      expect(extractStateFromGeoCode("TX-Harris", "county")).toBe("TX");
      expect(extractStateFromGeoCode("CA-LosAngeles", "county")).toBe("CA");
    });

    it("extracts state from FIPS county code", () => {
      expect(extractStateFromGeoCode("48201", "county")).toBe("TX"); // Harris County, TX
      expect(extractStateFromGeoCode("06037", "county")).toBe("CA"); // LA County, CA
    });

    it("returns US for national level", () => {
      expect(extractStateFromGeoCode("US", "national")).toBe("US");
      expect(extractStateFromGeoCode("", "national")).toBe("US");
    });

    it("returns null for ZIP codes (lookup required)", () => {
      expect(extractStateFromGeoCode("77001", "zip")).toBeNull();
    });

    it("returns null for invalid codes", () => {
      expect(extractStateFromGeoCode("invalid", "county")).toBeNull();
    });
  });

  describe("matchSignalsToRegion", () => {
    const mockSignals: ExternalSignal[] = [
      {
        source: "bls",
        metric: "unemployment_rate",
        label: "Texas unemployment rate",
        value: 4.2,
        ts: "2025-01-01",
        reliability: "high",
        raw: { state: "TX", change_pct: -0.8 },
      },
      {
        source: "bls",
        metric: "unemployment_rate",
        label: "California unemployment rate",
        value: 5.1,
        ts: "2025-01-01",
        reliability: "high",
        raw: { state: "CA", change_pct: 0.2 },
      },
      {
        source: "census",
        metric: "retail_sales",
        label: "Texas retail index",
        value: 105.2,
        ts: "2025-01-01",
        reliability: "medium",
        raw: { state: "TX", yoy_change: 3.5 },
      },
      {
        source: "fred",
        metric: "consumer_confidence",
        label: "Consumer Confidence Index",
        value: 98.5,
        ts: "2025-01-01",
        reliability: "high",
        raw: { change: -2.1 },
      },
    ];

    it("matches state-level signals correctly", () => {
      const matched = matchSignalsToRegion(mockSignals, "TX", "state");

      expect(matched.length).toBe(2); // unemployment + retail (no national confidence for state)
      expect(matched.some(s => s.type === "unemployment")).toBe(true);
      expect(matched.some(s => s.type === "retail_sales")).toBe(true);
    });

    it("does not match signals from different states", () => {
      const matched = matchSignalsToRegion(mockSignals, "NY", "state");

      expect(matched.length).toBe(0);
    });

    it("matches national signals for national level", () => {
      const matched = matchSignalsToRegion(mockSignals, "US", "national");

      expect(matched.some(s => s.type === "consumer_confidence")).toBe(true);
    });

    it("includes trend information in matched signals", () => {
      const matched = matchSignalsToRegion(mockSignals, "TX", "state");
      const unemployment = matched.find(s => s.type === "unemployment");

      expect(unemployment).toBeDefined();
      expect(unemployment?.trend).toBe("improving"); // -0.8% change = improving (threshold is -0.5)
      expect(unemployment?.trendMagnitude).toBe(-0.8);
    });

    it("returns empty array for unmatched region", () => {
      const matched = matchSignalsToRegion(mockSignals, "99999", "zip");

      expect(matched).toEqual([]);
    });
  });

  describe("synthesizeEconomicContext", () => {
    it("returns moderate context for empty signals", () => {
      const context = synthesizeEconomicContext([]);

      expect(context.overall).toBe("moderate");
      expect(context.score).toBe(50);
      expect(context.implications.length).toBeGreaterThan(0);
    });

    it("synthesizes strong economy from positive signals", () => {
      const signals: GeoEconomicSignal[] = [
        {
          type: "unemployment",
          value: 3.5,
          trend: "improving",
          trendMagnitude: -0.5,
          percentile: 20, // Low unemployment = good
          source: "BLS",
          lastUpdated: "2025-01-01",
        },
        {
          type: "retail_sales",
          value: 110,
          trend: "improving",
          trendMagnitude: 5.0,
          percentile: 75,
          source: "Census",
          lastUpdated: "2025-01-01",
        },
      ];

      const context = synthesizeEconomicContext(signals);

      expect(context.overall).toBe("strong");
      expect(context.score).toBeGreaterThan(65);
      expect(context.summary).toContain("Unemployment improving");
      expect(
        context.implications.some(
          i => i.includes("expand") || i.includes("increase")
        )
      ).toBe(true);
    });

    it("synthesizes weak economy from negative signals", () => {
      const signals: GeoEconomicSignal[] = [
        {
          type: "unemployment",
          value: 6.0,
          trend: "declining",
          trendMagnitude: 1.0,
          percentile: 85, // High unemployment = bad
          source: "BLS",
          lastUpdated: "2025-01-01",
        },
        {
          type: "retail_sales",
          value: 95,
          trend: "declining",
          trendMagnitude: -3.0,
          percentile: 25,
          source: "Census",
          lastUpdated: "2025-01-01",
        },
      ];

      const context = synthesizeEconomicContext(signals);

      expect(context.overall).toBe("weak");
      expect(context.score).toBeLessThan(40);
      expect(context.summary).toContain("Unemployment rising");
      expect(
        context.implications.some(
          i => i.includes("value") || i.includes("efficiency")
        )
      ).toBe(true);
    });

    it("includes consumer confidence implications", () => {
      const signals: GeoEconomicSignal[] = [
        {
          type: "consumer_confidence",
          value: 85,
          trend: "declining",
          trendMagnitude: -5.0,
          percentile: 40,
          source: "FRED",
          lastUpdated: "2025-01-01",
        },
      ];

      const context = synthesizeEconomicContext(signals);

      expect(
        context.implications.some(i => i.includes("price-sensitive"))
      ).toBe(true);
    });
  });

  describe("correlatePerfWithMacro", () => {
    it("identifies aligned positive trends", () => {
      const context: EconomicContext = {
        overall: "strong",
        score: 75,
        summary: "Economy strong",
        implications: [],
      };

      const correlation = correlatePerfWithMacro("up", context);

      expect(correlation.alignment).toBe("aligned");
      expect(correlation.performanceTrend).toBe("up");
      expect(correlation.economicTrend).toBe("up");
      expect(correlation.interpretation).toContain("riding the wave");
      expect(correlation.adjustedAction).toContain("Scale");
    });

    it("identifies aligned negative trends", () => {
      const context: EconomicContext = {
        overall: "weak",
        score: 30,
        summary: "Economy weak",
        implications: [],
      };

      const correlation = correlatePerfWithMacro("down", context);

      expect(correlation.alignment).toBe("aligned");
      expect(correlation.interpretation).toContain("market-wide issue");
      expect(correlation.adjustedAction).toContain("Reduce");
    });

    it("identifies divergent trends (outperforming)", () => {
      const context: EconomicContext = {
        overall: "weak",
        score: 30,
        summary: "Economy weak",
        implications: [],
      };

      const correlation = correlatePerfWithMacro("up", context);

      expect(correlation.alignment).toBe("divergent");
      expect(correlation.interpretation).toContain(
        "strong competitive position"
      );
      expect(correlation.adjustedAction).toContain("Maintain");
    });

    it("identifies divergent trends (underperforming)", () => {
      const context: EconomicContext = {
        overall: "strong",
        score: 75,
        summary: "Economy strong",
        implications: [],
      };

      const correlation = correlatePerfWithMacro("down", context);

      expect(correlation.alignment).toBe("divergent");
      expect(correlation.interpretation).toContain(
        "targeting or creative issue"
      );
      expect(correlation.adjustedAction).toContain("Optimize");
    });

    it("handles stable performance", () => {
      const strongContext: EconomicContext = {
        overall: "strong",
        score: 75,
        summary: "Economy strong",
        implications: [],
      };

      const correlation = correlatePerfWithMacro("stable", strongContext);

      expect(correlation.alignment).toBe("neutral");
      expect(correlation.adjustedAction).toContain("testing increased spend");
    });
  });

  describe("enrichGeoRecommendation", () => {
    const mockRecommendation: GeoRecommendation = {
      type: "increase",
      action: "Increase Texas budget by 15%",
      reason: "Top performer with 15% above average ROAS",
      confidence: "high",
      impact: "high",
    };

    const mockMetric: GeoMetric = {
      geoCode: "TX",
      geoName: "Texas",
      geoType: "state",
      spend: 10000,
      clicks: 500,
      conversions: 25,
      roi: 2.5,
      conversionRate: 5.0,
      trend: "up",
      trendPercent: 15,
    };

    const mockSignals: ExternalSignal[] = [
      {
        source: "bls",
        metric: "unemployment_rate",
        label: "Texas unemployment",
        value: 4.0,
        ts: "2025-01-01",
        reliability: "high",
        raw: { state: "TX", change_pct: -0.2 },
      },
    ];

    it("enriches recommendation with economic context", () => {
      const enriched = enrichGeoRecommendation(
        mockRecommendation,
        mockMetric,
        mockSignals,
        "state"
      );

      expect(enriched.economicContext).toBeDefined();
      expect(enriched.macroCorrelation).toBeDefined();
    });

    it("includes macro correlation interpretation", () => {
      const enriched = enrichGeoRecommendation(
        mockRecommendation,
        mockMetric,
        mockSignals,
        "state"
      );

      expect(enriched.macroCorrelation?.interpretation).toBeDefined();
      expect(enriched.macroCorrelation?.adjustedAction).toBeDefined();
    });

    it("augments reason with macro context when divergent", () => {
      // Create a scenario where performance is up but economy is weak
      const weakSignals: ExternalSignal[] = [
        {
          source: "bls",
          metric: "unemployment_rate",
          label: "Texas unemployment",
          value: 6.5,
          ts: "2025-01-01",
          reliability: "high",
          raw: { state: "TX", change_pct: 1.0 },
        },
      ];

      const enriched = enrichGeoRecommendation(
        mockRecommendation,
        mockMetric,
        weakSignals,
        "state"
      );

      // Reason should now include macro interpretation
      expect(enriched.reason.length).toBeGreaterThan(
        mockRecommendation.reason.length
      );
    });

    it("handles missing signals gracefully", () => {
      const enriched = enrichGeoRecommendation(
        mockRecommendation,
        mockMetric,
        [], // No signals
        "state"
      );

      expect(enriched.economicContext?.overall).toBe("moderate");
      expect(enriched.economicContext?.score).toBe(50);
    });
  });

  describe("enrichGeoMetric", () => {
    it("adds economic signals to metric", () => {
      const metric: GeoMetric = {
        geoCode: "CA",
        geoName: "California",
        geoType: "state",
        spend: 8000,
        clicks: 400,
        conversions: 18,
        roi: 1.8,
        conversionRate: 4.5,
      };

      const signals: ExternalSignal[] = [
        {
          source: "bls",
          metric: "unemployment_rate",
          label: "California unemployment",
          value: 5.0,
          ts: "2025-01-01",
          reliability: "high",
          raw: { state: "CA", change_pct: 0.1 },
        },
      ];

      const enriched = enrichGeoMetric(metric, signals, "state");

      expect(enriched.economicSignals.length).toBe(1);
      expect(enriched.economicContext).toBeDefined();
      expect(enriched.geoCode).toBe("CA"); // Original data preserved
    });
  });

  describe("enrichGeoMetrics (batch)", () => {
    it("enriches multiple metrics efficiently", () => {
      const metrics: GeoMetric[] = [
        {
          geoCode: "TX",
          geoName: "Texas",
          geoType: "state",
          spend: 10000,
          clicks: 500,
          conversions: 25,
          roi: 2.5,
        },
        {
          geoCode: "CA",
          geoName: "California",
          geoType: "state",
          spend: 8000,
          clicks: 400,
          conversions: 18,
          roi: 1.8,
        },
        {
          geoCode: "NY",
          geoName: "New York",
          geoType: "state",
          spend: 9000,
          clicks: 450,
          conversions: 20,
          roi: 2.0,
        },
      ];

      const signals: ExternalSignal[] = [
        {
          source: "bls",
          metric: "unemployment_rate",
          label: "Texas unemployment",
          value: 4.0,
          ts: "2025-01-01",
          reliability: "high",
          raw: { state: "TX", change_pct: -0.2 },
        },
        {
          source: "bls",
          metric: "unemployment_rate",
          label: "California unemployment",
          value: 5.5,
          ts: "2025-01-01",
          reliability: "high",
          raw: { state: "CA", change_pct: 0.3 },
        },
      ];

      const enriched = enrichGeoMetrics(metrics, signals, "state");

      expect(enriched.length).toBe(3);
      expect(enriched[0].economicSignals.length).toBe(1); // TX has signal
      expect(enriched[1].economicSignals.length).toBe(1); // CA has signal
      expect(enriched[2].economicSignals.length).toBe(0); // NY has no signal
    });
  });

  describe("getEnrichmentSummary", () => {
    it("summarizes enrichment coverage", () => {
      const enrichedMetrics = [
        {
          geoCode: "TX",
          geoName: "Texas",
          geoType: "state" as const,
          spend: 10000,
          clicks: 500,
          conversions: 25,
          roi: 2.5,
          economicSignals: [
            {
              type: "unemployment" as const,
              value: 4.0,
              trend: "improving" as const,
              trendMagnitude: -0.2,
              percentile: 30,
              source: "BLS",
              lastUpdated: "2025-01-01",
            },
          ],
          economicContext: {
            overall: "strong" as const,
            score: 70,
            summary: "",
            implications: [],
          },
        },
        {
          geoCode: "CA",
          geoName: "California",
          geoType: "state" as const,
          spend: 8000,
          clicks: 400,
          conversions: 18,
          roi: 1.8,
          economicSignals: [
            {
              type: "unemployment" as const,
              value: 5.5,
              trend: "declining" as const,
              trendMagnitude: 0.3,
              percentile: 70,
              source: "BLS",
              lastUpdated: "2025-01-01",
            },
          ],
          economicContext: {
            overall: "weak" as const,
            score: 35,
            summary: "",
            implications: [],
          },
        },
        {
          geoCode: "NY",
          geoName: "New York",
          geoType: "state" as const,
          spend: 9000,
          clicks: 450,
          conversions: 20,
          roi: 2.0,
          economicSignals: [],
          economicContext: {
            overall: "moderate" as const,
            score: 50,
            summary: "",
            implications: [],
          },
        },
      ];

      const summary = getEnrichmentSummary(enrichedMetrics);

      expect(summary.regionsWithSignals).toBe(2);
      expect(summary.totalRegions).toBe(3);
      expect(summary.keyInsight).toBeDefined();
    });

    it("identifies dominant improving trend", () => {
      const enrichedMetrics = [
        {
          geoCode: "TX",
          geoName: "Texas",
          geoType: "state" as const,
          spend: 10000,
          clicks: 500,
          conversions: 25,
          roi: 2.5,
          economicSignals: [
            {
              type: "unemployment" as const,
              value: 3.5,
              trend: "improving" as const,
              trendMagnitude: -0.5,
              percentile: 20,
              source: "BLS",
              lastUpdated: "2025-01-01",
            },
          ],
          economicContext: {
            overall: "strong" as const,
            score: 75,
            summary: "",
            implications: [],
          },
        },
        {
          geoCode: "CA",
          geoName: "California",
          geoType: "state" as const,
          spend: 8000,
          clicks: 400,
          conversions: 18,
          roi: 1.8,
          economicSignals: [
            {
              type: "unemployment" as const,
              value: 4.0,
              trend: "improving" as const,
              trendMagnitude: -0.3,
              percentile: 30,
              source: "BLS",
              lastUpdated: "2025-01-01",
            },
          ],
          economicContext: {
            overall: "strong" as const,
            score: 70,
            summary: "",
            implications: [],
          },
        },
      ];

      const summary = getEnrichmentSummary(enrichedMetrics);

      expect(summary.dominantTrend).toBe("improving");
      expect(summary.keyInsight).toContain("strengthening");
    });

    it("handles empty enriched metrics", () => {
      const summary = getEnrichmentSummary([]);

      expect(summary.regionsWithSignals).toBe(0);
      expect(summary.totalRegions).toBe(0);
    });
  });
});

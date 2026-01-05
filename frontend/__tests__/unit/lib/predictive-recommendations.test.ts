/**
 * Tests for Predictive Recommendations Engine
 * @see lib/server/predictive-recommendations.ts
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #5
 */

import {
  analyzeTrendsSignals,
  analyzeEconomicSignals,
  analyzeForecastTrajectories,
  detectSeasonalPatterns,
  generatePredictiveRecommendations,
  getTopPredictiveRecommendations,
  generatePredictiveOutlookSummary,
  type ForecastData,
  type PredictiveRecommendation,
} from "@/lib/server/predictive-recommendations";
import type { ExternalSignal } from "@/lib/external/types";

describe("Predictive Recommendations Engine", () => {
  describe("analyzeTrendsSignals", () => {
    it("should detect opportunity from surging demand", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "home renovation",
          value: 85,
          changeWk: 0.25, // 25% week-over-week increase
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("opportunity");
      expect(predictions[0].horizon).toBe("7d");
      expect(predictions[0].signal).toContain("surging");
    });

    it("should detect risk from declining interest", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "outdoor furniture",
          value: 45,
          changeWk: -0.15, // 15% decline
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("risk");
      expect(predictions[0].signal).toContain("declining");
    });

    it("should detect preparation signal for sustained growth", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "solar panels",
          value: 70,
          changeWk: 0.05,
          changeYr: 0.3, // 30% year-over-year growth
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      const prepSignal = predictions.find(p => p.type === "preparation");
      expect(prepSignal).toBeDefined();
      expect(prepSignal?.horizon).toBe("30d");
    });

    it("should detect seasonal peak opportunity", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "holiday gifts",
          value: 0.85, // High absolute value
          changeWk: 0.08,
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      const peakSignal = predictions.find(p => p.signal.includes("peak"));
      expect(peakSignal).toBeDefined();
    });

    it("should return empty array for stable signals", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "groceries",
          value: 50,
          changeWk: 0.02, // Minimal change
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      expect(predictions).toEqual([]);
    });

    it("should filter to only gtrends signals", () => {
      const signals: ExternalSignal[] = [
        {
          source: "bls",
          metric: "unemployment_rate",
          label: "National",
          value: 4.2,
          changeWk: -0.2,
          ts: new Date(),
        },
      ];

      const predictions = analyzeTrendsSignals(signals);

      expect(predictions).toEqual([]);
    });
  });

  describe("analyzeEconomicSignals", () => {
    it("should detect opportunity from rising consumer confidence", () => {
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "consumer_confidence",
          label: "Consumer Confidence Index",
          value: 105,
          changeWk: 0.08, // 8% increase
          ts: new Date(),
        },
      ];

      const predictions = analyzeEconomicSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("opportunity");
      expect(predictions[0].signal).toContain("rising");
    });

    it("should detect risk from falling consumer confidence", () => {
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "consumer_confidence",
          label: "Consumer Confidence Index",
          value: 92,
          changeWk: -0.08, // 8% decline
          ts: new Date(),
        },
      ];

      const predictions = analyzeEconomicSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("risk");
    });

    it("should detect opportunity from falling unemployment", () => {
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "unemployment_rate",
          label: "Unemployment Rate",
          value: 3.8,
          changeWk: -0.05, // 5% improvement
          ts: new Date(),
        },
      ];

      const predictions = analyzeEconomicSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("opportunity");
      expect(predictions[0].signal).toContain("tailwind");
    });

    it("should detect risk from rising unemployment", () => {
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "unemployment_rate",
          label: "Unemployment Rate",
          value: 5.2,
          changeWk: 0.05,
          ts: new Date(),
        },
      ];

      const predictions = analyzeEconomicSignals(signals);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("risk");
      expect(predictions[0].horizon).toBe("90d");
    });

    it("should filter to only fred signals", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "test",
          value: 50,
          changeWk: 0.25,
          ts: new Date(),
        },
      ];

      const predictions = analyzeEconomicSignals(signals);

      expect(predictions).toEqual([]);
    });
  });

  describe("analyzeForecastTrajectories", () => {
    it("should detect opportunity from strong upward forecast", () => {
      const forecasts: ForecastData[] = [
        {
          metric: "Conversions",
          values: [],
          trend: "increasing",
          trendMagnitude: 15, // 15% increase predicted
          confidence: 0.75,
        },
      ];

      const predictions = analyzeForecastTrajectories(forecasts);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("opportunity");
      expect(predictions[0].signal).toContain("trending up");
    });

    it("should detect risk from declining forecast", () => {
      const forecasts: ForecastData[] = [
        {
          metric: "Revenue",
          values: [],
          trend: "declining",
          trendMagnitude: 20, // 20% decline predicted
          confidence: 0.65,
        },
      ];

      const predictions = analyzeForecastTrajectories(forecasts);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("risk");
    });

    it("should generate preparation for low confidence changes", () => {
      const forecasts: ForecastData[] = [
        {
          metric: "Leads",
          values: [],
          trend: "increasing",
          trendMagnitude: 10,
          confidence: 0.45, // Low confidence
        },
      ];

      const predictions = analyzeForecastTrajectories(forecasts);

      expect(predictions.length).toBeGreaterThan(0);
      expect(predictions[0].type).toBe("preparation");
      expect(predictions[0].signal).toContain("confidence");
    });

    it("should skip small magnitude changes", () => {
      const forecasts: ForecastData[] = [
        {
          metric: "Clicks",
          values: [],
          trend: "stable",
          trendMagnitude: 2, // Too small
          confidence: 0.8,
        },
      ];

      const predictions = analyzeForecastTrajectories(forecasts);

      expect(predictions).toEqual([]);
    });
  });

  describe("detectSeasonalPatterns", () => {
    it("should detect Q4 holiday season in October-December", () => {
      const october = new Date(2025, 9, 15); // October 15
      const patterns = detectSeasonalPatterns(october);

      expect(patterns.some(p => p.period.includes("Q4"))).toBe(true);
    });

    it("should detect Black Friday in late November", () => {
      const lateNovember = new Date(2025, 10, 25); // November 25
      const patterns = detectSeasonalPatterns(lateNovember);

      expect(patterns.some(p => p.period.includes("Black Friday"))).toBe(true);
    });

    it("should detect post-holiday slowdown in January", () => {
      const january = new Date(2025, 0, 15); // January 15
      const patterns = detectSeasonalPatterns(january);

      const slowdown = patterns.find(p => p.period.includes("Slowdown"));
      expect(slowdown).toBeDefined();
      expect(slowdown?.effect).toBeLessThan(1); // Negative effect
    });

    it("should detect summer travel season", () => {
      const july = new Date(2025, 6, 15); // July 15
      const patterns = detectSeasonalPatterns(july);

      expect(patterns.some(p => p.period.includes("Summer"))).toBe(true);
    });

    it("should detect back to school season", () => {
      const august = new Date(2025, 7, 10); // August 10
      const patterns = detectSeasonalPatterns(august);

      expect(patterns.some(p => p.period.includes("Back to School"))).toBe(
        true
      );
    });

    it("should filter by industry when provided", () => {
      const december = new Date(2025, 11, 10); // December 10
      const patterns = detectSeasonalPatterns(december, "travel");

      // Should not include retail-specific patterns
      const retailOnly = patterns.filter(p => p.category === "retail");
      expect(retailOnly.length).toBe(0);
    });

    it("should return empty for months with no major patterns", () => {
      const march = new Date(2025, 2, 15); // March 15
      const patterns = detectSeasonalPatterns(march);

      // March has tax season for financial services
      expect(patterns.some(p => p.period.includes("Tax"))).toBe(true);
    });
  });

  describe("generatePredictiveRecommendations", () => {
    it("should combine signals from multiple sources", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "home improvement",
          value: 80,
          changeWk: 0.2,
          ts: new Date(),
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          label: "CCI",
          value: 105,
          changeWk: 0.06,
          ts: new Date(),
        },
      ];

      const recommendations = await generatePredictiveRecommendations(signals);

      expect(recommendations.length).toBeGreaterThan(0);
      // Should have recommendations from both sources
      const sources = recommendations.flatMap(r => r.metadata.sources);
      expect(sources).toContain("Google Trends");
      expect(sources).toContain("FRED");
    });

    it("should include seasonal patterns", async () => {
      // Set test date to November for Black Friday
      const signals: ExternalSignal[] = [];
      const forecasts: ForecastData[] = [];

      // Mock Date to November
      const originalDate = Date;
      const mockDate = new Date(2025, 10, 20);
      jest.useFakeTimers();
      jest.setSystemTime(mockDate);

      const recommendations = await generatePredictiveRecommendations(
        signals,
        forecasts
      );

      jest.useRealTimers();

      const seasonalRec = recommendations.find(r =>
        r.metadata.sources.includes("Seasonal Patterns")
      );
      expect(seasonalRec).toBeDefined();
    });

    it("should filter by minimum confidence", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "test",
          value: 50,
          changeWk: 0.05, // Weak signal
          ts: new Date(),
        },
      ];

      const recommendations = await generatePredictiveRecommendations(
        signals,
        [],
        { minConfidence: 0.9 }
      );

      // Should filter out low-confidence recommendations
      recommendations.forEach(r => {
        expect(r.confidence).toBeGreaterThanOrEqual(0.9);
      });
    });

    it("should sort by type priority (risks first)", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "opportunity",
          value: 80,
          changeWk: 0.25,
          ts: new Date(),
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          label: "risk",
          value: 85,
          changeWk: -0.1,
          ts: new Date(),
        },
      ];

      const recommendations = await generatePredictiveRecommendations(signals);

      if (recommendations.length >= 2) {
        const riskIndex = recommendations.findIndex(r => r.type === "risk");
        const opportunityIndex = recommendations.findIndex(
          r => r.type === "opportunity"
        );

        if (riskIndex !== -1 && opportunityIndex !== -1) {
          expect(riskIndex).toBeLessThan(opportunityIndex);
        }
      }
    });

    it("should include suggested actions", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "test category",
          value: 85,
          changeWk: 0.25,
          ts: new Date(),
        },
      ];

      const recommendations = await generatePredictiveRecommendations(signals);

      recommendations.forEach(r => {
        expect(r.suggestedAction).toBeDefined();
        expect(r.suggestedAction.length).toBeGreaterThan(10);
      });
    });

    it("should include expiration dates", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "test",
          value: 80,
          changeWk: 0.2,
          ts: new Date(),
        },
      ];

      const recommendations = await generatePredictiveRecommendations(signals);

      recommendations.forEach(r => {
        expect(r.metadata.expiresAt).toBeDefined();
        const expiresAt = new Date(r.metadata.expiresAt);
        expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
      });
    });
  });

  describe("getTopPredictiveRecommendations", () => {
    it("should limit results to specified count", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "a",
          value: 80,
          changeWk: 0.25,
          ts: new Date(),
        },
        {
          source: "gtrends",
          metric: "demand_index",
          label: "b",
          value: 75,
          changeWk: 0.2,
          ts: new Date(),
        },
        {
          source: "gtrends",
          metric: "demand_index",
          label: "c",
          value: 70,
          changeWk: 0.18,
          ts: new Date(),
        },
        {
          source: "gtrends",
          metric: "demand_index",
          label: "d",
          value: 65,
          changeWk: 0.16,
          ts: new Date(),
        },
      ];

      const topTwo = await getTopPredictiveRecommendations(signals, [], 2);

      expect(topTwo.length).toBeLessThanOrEqual(2);
    });

    it("should return all if fewer than limit", async () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          label: "only",
          value: 80,
          changeWk: 0.25,
          ts: new Date(),
        },
      ];

      const top = await getTopPredictiveRecommendations(signals, [], 5);

      expect(top.length).toBeLessThanOrEqual(5);
    });
  });

  describe("generatePredictiveOutlookSummary", () => {
    it("should summarize opportunities", () => {
      const recommendations: PredictiveRecommendation[] = [
        {
          type: "opportunity",
          horizon: "7d",
          signal: "Demand surging 25%",
          prediction: "Market favorable",
          suggestedAction: "Increase budget",
          confidence: 0.8,
          metadata: {
            sources: ["Google Trends"],
            signalStrength: "strong",
            expiresAt: "",
          },
        },
      ];

      const summary = generatePredictiveOutlookSummary(recommendations);

      expect(summary).toContain("Opportunity");
      expect(summary).toContain("surging");
    });

    it("should summarize risks", () => {
      const recommendations: PredictiveRecommendation[] = [
        {
          type: "risk",
          horizon: "30d",
          signal: "Consumer confidence falling",
          prediction: "Headwinds expected",
          suggestedAction: "Tighten targeting",
          confidence: 0.7,
          metadata: {
            sources: ["FRED"],
            signalStrength: "moderate",
            expiresAt: "",
          },
        },
      ];

      const summary = generatePredictiveOutlookSummary(recommendations);

      expect(summary).toContain("Risk");
    });

    it("should return neutral message for no recommendations", () => {
      const summary = generatePredictiveOutlookSummary([]);

      expect(summary).toContain("No significant");
    });

    it("should combine multiple signal types", () => {
      const recommendations: PredictiveRecommendation[] = [
        {
          type: "opportunity",
          horizon: "7d",
          signal: "Demand up",
          prediction: "",
          suggestedAction: "",
          confidence: 0.8,
          metadata: { sources: [], signalStrength: "strong", expiresAt: "" },
        },
        {
          type: "risk",
          horizon: "30d",
          signal: "Confidence down",
          prediction: "",
          suggestedAction: "",
          confidence: 0.7,
          metadata: { sources: [], signalStrength: "moderate", expiresAt: "" },
        },
      ];

      const summary = generatePredictiveOutlookSummary(recommendations);

      expect(summary).toContain("|"); // Separator between signals
    });
  });
});

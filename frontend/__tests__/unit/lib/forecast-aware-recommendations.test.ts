/**
 * Forecast-Aware Recommendations Tests
 *
 * Tests the integration between forecast trends and recommendation actions
 * to ensure recommendations align with predicted performance.
 */

import {
  extractForecastTrend,
  getActionStyle,
  determineAction,
  generateForecastAwareReason,
  adjustScoreForForecast,
  generateForecastAwareRecommendations,
  generateRecommendationSummary,
  detectForecastContradiction,
  type ForecastContext,
  type ForecastTrend,
  type RecommendedAction,
} from "../../../lib/server/forecast-aware-recommendations";
import type {
  PlatformForecastOutput,
  PlatformScore,
} from "@/types/platform-forecast";

describe("Forecast-Aware Recommendations", () => {
  describe("extractForecastTrend", () => {
    it("identifies increasing trend from forecast points", () => {
      const forecast: PlatformForecastOutput = {
        platform: "google_ads",
        metric: "conversions",
        runId: "test-run-1",
        modelUsed: "ses",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        points: [
          { date: "2025-01-01", p10: 40, p50: 50, p90: 60 },
          { date: "2025-01-07", p10: 45, p50: 55, p90: 65 },
          { date: "2025-01-14", p10: 50, p50: 60, p90: 70 },
        ],
        confidence: 0.75,
        explainability: {
          window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
          fallbackUsed: false,
          rationale: "Test rationale",
          mode: "pro",
          volatility: 0.2,
          historyDays: 90,
          externalSignalsApplied: false,
          signalAdjustmentFactor: 1.0,
        },
      };

      const context = extractForecastTrend(forecast);

      expect(context.trend).toBe("increasing");
      expect(context.trendMagnitude).toBeGreaterThan(5);
      expect(context.platform).toBe("google_ads");
      expect(context.confidence).toBe(0.75);
    });

    it("identifies declining trend from forecast points", () => {
      const forecast: PlatformForecastOutput = {
        platform: "meta_ads",
        metric: "conversions",
        runId: "test-run-2",
        modelUsed: "ses",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        points: [
          { date: "2025-01-01", p10: 50, p50: 60, p90: 70 },
          { date: "2025-01-07", p10: 40, p50: 50, p90: 60 },
          { date: "2025-01-14", p10: 35, p50: 45, p90: 55 },
        ],
        confidence: 0.65,
        explainability: {
          window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
          fallbackUsed: false,
          rationale: "Test rationale",
          mode: "pro",
          volatility: 0.3,
          historyDays: 90,
          externalSignalsApplied: true,
          signalAdjustmentFactor: 0.95,
        },
      };

      const context = extractForecastTrend(forecast);

      expect(context.trend).toBe("declining");
      expect(context.trendMagnitude).toBeLessThan(-5);
      expect(context.externalSignalsApplied).toBe(true);
    });

    it("identifies stable trend for small changes", () => {
      const forecast: PlatformForecastOutput = {
        platform: "linkedin_ads",
        metric: "conversions",
        runId: "test-run-3",
        modelUsed: "ses",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        points: [
          { date: "2025-01-01", p10: 48, p50: 50, p90: 52 },
          { date: "2025-01-07", p10: 49, p50: 51, p90: 53 },
          { date: "2025-01-14", p10: 50, p50: 52, p90: 54 },
        ],
        confidence: 0.8,
        explainability: {
          window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
          fallbackUsed: false,
          rationale: "Test rationale",
          mode: "pro",
          volatility: 0.1,
          historyDays: 90,
          externalSignalsApplied: false,
          signalAdjustmentFactor: 1.0,
        },
      };

      const context = extractForecastTrend(forecast);

      expect(context.trend).toBe("stable");
      expect(Math.abs(context.trendMagnitude)).toBeLessThan(5);
    });

    it("handles empty or single-point forecasts", () => {
      const forecast: PlatformForecastOutput = {
        platform: "google_ads",
        metric: "conversions",
        runId: "test-run-4",
        modelUsed: "naive",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        points: [],
        confidence: 0.3,
        explainability: {
          window: { start: "2024-12-25", end: "2024-12-31", length: 7 },
          fallbackUsed: true,
          rationale: "Limited data",
          mode: "essentials",
          volatility: 0,
          historyDays: 7,
          externalSignalsApplied: false,
          signalAdjustmentFactor: 1.0,
        },
      };

      const context = extractForecastTrend(forecast);

      expect(context.trend).toBe("stable");
      expect(context.trendMagnitude).toBe(0);
    });
  });

  describe("getActionStyle", () => {
    it("returns direct language for high confidence", () => {
      const style = getActionStyle("scale", 0.8);

      expect(style.verb).toBe("Increase");
      expect(style.qualifier).toBe("");
      expect(style.actionable).toBe(true);
    });

    it("returns softer language for medium confidence", () => {
      const style = getActionStyle("scale", 0.6);

      expect(style.verb).toBe("Consider increasing");
      expect(style.actionable).toBe(true);
    });

    it("returns monitor for low confidence regardless of action", () => {
      const style = getActionStyle("scale", 0.3);

      expect(style.verb).toBe("Monitor");
      expect(style.qualifier).toContain("data insufficient");
      expect(style.actionable).toBe(false);
    });

    it("handles all action types at high confidence", () => {
      expect(getActionStyle("maintain", 0.8).verb).toBe("Maintain");
      expect(getActionStyle("optimize", 0.8).verb).toBe("Optimize");
      expect(getActionStyle("reduce", 0.8).verb).toBe("Reduce");
      expect(getActionStyle("test", 0.8).verb).toBe("Test");
      expect(getActionStyle("monitor", 0.8).verb).toBe("Monitor");
    });
  });

  describe("determineAction", () => {
    it("recommends scale for high performance + increasing trend", () => {
      const action = determineAction(0.7, "increasing", 0.8);
      expect(action).toBe("scale");
    });

    it("recommends maintain for high performance + stable trend", () => {
      const action = determineAction(0.7, "stable", 0.8);
      expect(action).toBe("maintain");
    });

    it("recommends optimize for high performance + declining trend", () => {
      const action = determineAction(0.7, "declining", 0.8);
      expect(action).toBe("optimize");
    });

    it("recommends test for medium performance + increasing trend", () => {
      const action = determineAction(0.45, "increasing", 0.8);
      expect(action).toBe("test");
    });

    it("recommends monitor for medium performance + declining trend", () => {
      const action = determineAction(0.45, "declining", 0.8);
      expect(action).toBe("monitor");
    });

    it("recommends reduce for low performance + declining trend", () => {
      const action = determineAction(0.2, "declining", 0.8);
      expect(action).toBe("reduce");
    });

    it("recommends test/monitor for low confidence regardless of score", () => {
      const highScoreLowConfidence = determineAction(0.8, "increasing", 0.3);
      const lowScoreLowConfidence = determineAction(0.2, "declining", 0.3);

      expect(highScoreLowConfidence).toBe("test");
      expect(lowScoreLowConfidence).toBe("monitor");
    });
  });

  describe("adjustScoreForForecast", () => {
    it("boosts score for increasing trend", () => {
      const context: ForecastContext = {
        platform: "google_ads",
        trend: "increasing",
        trendMagnitude: 20,
        confidence: 0.8,
        volatility: 0.2,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const originalScore = 0.5;
      const adjustedScore = adjustScoreForForecast(originalScore, context);

      expect(adjustedScore).toBeGreaterThan(originalScore);
    });

    it("penalizes score for declining trend", () => {
      const context: ForecastContext = {
        platform: "meta_ads",
        trend: "declining",
        trendMagnitude: -15,
        confidence: 0.7,
        volatility: 0.3,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const originalScore = 0.6;
      const adjustedScore = adjustScoreForForecast(originalScore, context);

      expect(adjustedScore).toBeLessThan(originalScore);
    });

    it("leaves score unchanged for stable trend", () => {
      const context: ForecastContext = {
        platform: "linkedin_ads",
        trend: "stable",
        trendMagnitude: 2,
        confidence: 0.8,
        volatility: 0.1,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const originalScore = 0.5;
      const adjustedScore = adjustScoreForForecast(originalScore, context);

      expect(adjustedScore).toBeCloseTo(originalScore, 2);
    });

    it("scales adjustment by confidence", () => {
      const highConfidenceContext: ForecastContext = {
        platform: "google_ads",
        trend: "increasing",
        trendMagnitude: 20,
        confidence: 0.9,
        volatility: 0.2,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const lowConfidenceContext: ForecastContext = {
        ...highConfidenceContext,
        confidence: 0.3,
      };

      const originalScore = 0.5;
      const highConfidenceAdjusted = adjustScoreForForecast(
        originalScore,
        highConfidenceContext
      );
      const lowConfidenceAdjusted = adjustScoreForForecast(
        originalScore,
        lowConfidenceContext
      );

      // High confidence should have larger boost
      expect(highConfidenceAdjusted - originalScore).toBeGreaterThan(
        lowConfidenceAdjusted - originalScore
      );
    });

    it("clamps adjusted score to 0-1 range", () => {
      const extremeContext: ForecastContext = {
        platform: "google_ads",
        trend: "increasing",
        trendMagnitude: 100,
        confidence: 1.0,
        volatility: 0,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const highScore = 0.95;
      const adjustedScore = adjustScoreForForecast(highScore, extremeContext);

      expect(adjustedScore).toBeLessThanOrEqual(1);
      expect(adjustedScore).toBeGreaterThanOrEqual(0);
    });
  });

  describe("generateForecastAwareReason", () => {
    it("includes forecast trend in reason text", () => {
      const context: ForecastContext = {
        platform: "google_ads",
        trend: "increasing",
        trendMagnitude: 15,
        confidence: 0.8,
        volatility: 0.2,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const reason = generateForecastAwareReason(
        "google_ads",
        "Original reason",
        context,
        "scale"
      );

      expect(reason).toContain("Google");
      expect(reason).toContain("+15%");
      expect(reason).toContain("growth");
      expect(reason).toContain("high confidence");
    });

    it("includes external signals note when applied", () => {
      const context: ForecastContext = {
        platform: "meta_ads",
        trend: "stable",
        trendMagnitude: 3,
        confidence: 0.7,
        volatility: 0.2,
        forecastHorizonDays: 30,
        externalSignalsApplied: true,
      };

      const reason = generateForecastAwareReason(
        "meta_ads",
        "Original reason",
        context,
        "maintain"
      );

      expect(reason).toContain("External market signals");
    });

    it("generates appropriate text for declining forecast", () => {
      const context: ForecastContext = {
        platform: "linkedin_ads",
        trend: "declining",
        trendMagnitude: -20,
        confidence: 0.75,
        volatility: 0.3,
        forecastHorizonDays: 30,
        externalSignalsApplied: false,
      };

      const reason = generateForecastAwareReason(
        "linkedin_ads",
        "Original reason",
        context,
        "optimize"
      );

      expect(reason.toLowerCase()).toContain("linkedin");
      expect(reason).toContain("decline");
      expect(reason).toContain("optimization");
    });
  });

  describe("generateForecastAwareRecommendations", () => {
    const mockForecasts: PlatformForecastOutput[] = [
      {
        platform: "google_ads",
        metric: "conversions",
        runId: "run-1",
        modelUsed: "ses",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        points: [
          { date: "2025-01-01", p10: 40, p50: 50, p90: 60 },
          { date: "2025-01-14", p10: 50, p50: 60, p90: 70 },
        ],
        confidence: 0.8,
        explainability: {
          window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
          fallbackUsed: false,
          rationale: "Test",
          mode: "pro",
          volatility: 0.2,
          historyDays: 90,
          externalSignalsApplied: false,
          signalAdjustmentFactor: 1.0,
        },
      },
      {
        platform: "meta_ads",
        metric: "conversions",
        runId: "run-2",
        modelUsed: "ses",
        forecast: { spend: 800, conversions: 40, roas: 2.0 },
        points: [
          { date: "2025-01-01", p10: 40, p50: 50, p90: 60 },
          { date: "2025-01-14", p10: 30, p50: 40, p90: 50 },
        ],
        confidence: 0.7,
        explainability: {
          window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
          fallbackUsed: false,
          rationale: "Test",
          mode: "pro",
          volatility: 0.3,
          historyDays: 90,
          externalSignalsApplied: false,
          signalAdjustmentFactor: 1.0,
        },
      },
    ];

    const mockScores: PlatformScore[] = [
      {
        platform: "google_ads",
        score: 0.7,
        rank: 1,
        reason: "Strong performance",
        forecast: { spend: 1000, conversions: 50, roas: 2.5 },
        confidence: 0.8,
        industryDelta: "+15%",
        flags: ["validated"],
      },
      {
        platform: "meta_ads",
        score: 0.5,
        rank: 2,
        reason: "Average performance",
        forecast: { spend: 800, conversions: 40, roas: 2.0 },
        confidence: 0.7,
        industryDelta: "-5%",
        flags: ["validated"],
      },
    ];

    it("generates recommendations for all platforms", () => {
      const recommendations = generateForecastAwareRecommendations(
        mockScores,
        mockForecasts
      );

      expect(recommendations).toHaveLength(2);
      expect(recommendations[0].platform).toBeDefined();
      expect(recommendations[1].platform).toBeDefined();
    });

    it("recommends scale for high-performing increasing platform", () => {
      const recommendations = generateForecastAwareRecommendations(
        mockScores,
        mockForecasts
      );

      const googleRec = recommendations.find(r => r.platform === "google_ads");
      expect(googleRec).toBeDefined();
      expect(googleRec?.action).toBe("scale");
      expect(googleRec?.forecastContext.trend).toBe("increasing");
    });

    it("recommends monitor for declining platform despite decent score", () => {
      const recommendations = generateForecastAwareRecommendations(
        mockScores,
        mockForecasts
      );

      const metaRec = recommendations.find(r => r.platform === "meta_ads");
      expect(metaRec).toBeDefined();
      // Medium score + declining = monitor
      expect(metaRec?.action).toBe("monitor");
      expect(metaRec?.forecastContext.trend).toBe("declining");
    });

    it("sorts recommendations by adjusted score", () => {
      const recommendations = generateForecastAwareRecommendations(
        mockScores,
        mockForecasts
      );

      for (let i = 1; i < recommendations.length; i++) {
        expect(recommendations[i - 1].adjustedScore).toBeGreaterThanOrEqual(
          recommendations[i].adjustedScore
        );
      }
    });

    it("adds declining_despite_performance flag when appropriate", () => {
      // Create scenario with high score but declining forecast
      const highScoreDeclining: PlatformScore[] = [
        {
          platform: "google_ads",
          score: 0.8,
          rank: 1,
          reason: "Strong",
          forecast: { spend: 1000, conversions: 50, roas: 2.5 },
          confidence: 0.8,
          industryDelta: "+20%",
          flags: ["validated"],
        },
      ];

      const decliningForecast: PlatformForecastOutput[] = [
        {
          platform: "google_ads",
          metric: "conversions",
          runId: "run-1",
          modelUsed: "ses",
          forecast: { spend: 1000, conversions: 50, roas: 2.5 },
          points: [
            { date: "2025-01-01", p10: 50, p50: 60, p90: 70 },
            { date: "2025-01-14", p10: 30, p50: 40, p90: 50 },
          ],
          confidence: 0.8,
          explainability: {
            window: { start: "2024-10-01", end: "2024-12-31", length: 90 },
            fallbackUsed: false,
            rationale: "Test",
            mode: "pro",
            volatility: 0.2,
            historyDays: 90,
            externalSignalsApplied: false,
            signalAdjustmentFactor: 1.0,
          },
        },
      ];

      const recommendations = generateForecastAwareRecommendations(
        highScoreDeclining,
        decliningForecast
      );

      expect(recommendations[0].flags).toContain(
        "declining_despite_performance"
      );
    });

    it("handles missing forecast gracefully", () => {
      const scoresWithExtraPlatform: PlatformScore[] = [
        ...mockScores,
        {
          platform: "linkedin_ads",
          score: 0.3,
          rank: 3,
          reason: "Limited data",
          forecast: { spend: 200, conversions: 10, roas: 1.0 },
          confidence: 0.4,
          industryDelta: "N/A",
          flags: ["insufficient_data"],
        },
      ];

      const recommendations = generateForecastAwareRecommendations(
        scoresWithExtraPlatform,
        mockForecasts
      );

      const linkedInRec = recommendations.find(
        r => r.platform === "linkedin_ads"
      );
      expect(linkedInRec).toBeDefined();
      expect(linkedInRec?.action).toBe("monitor");
      expect(linkedInRec?.flags).toContain("no_forecast");
    });
  });

  describe("generateRecommendationSummary", () => {
    it("counts action types correctly", () => {
      const recommendations = [
        {
          action: "scale",
          adjustedScore: 0.8,
          actionStyle: { actionable: true },
        },
        {
          action: "scale",
          adjustedScore: 0.7,
          actionStyle: { actionable: true },
        },
        {
          action: "optimize",
          adjustedScore: 0.6,
          actionStyle: { actionable: true },
        },
        {
          action: "monitor",
          adjustedScore: 0.4,
          actionStyle: { actionable: false },
        },
        {
          action: "reduce",
          adjustedScore: 0.2,
          actionStyle: { actionable: true },
        },
      ] as any;

      const summary = generateRecommendationSummary(recommendations);

      expect(summary.scaleCount).toBe(2);
      expect(summary.optimizeCount).toBe(1);
      expect(summary.monitorCount).toBe(1);
      expect(summary.reduceCount).toBe(1);
    });

    it("identifies top actionable recommendation", () => {
      const recommendations = [
        {
          platform: "google_ads",
          action: "scale",
          reason: "Top performer",
          adjustedScore: 0.9,
          actionStyle: { actionable: true },
        },
        {
          platform: "meta_ads",
          action: "monitor",
          reason: "Watch closely",
          adjustedScore: 0.5,
          actionStyle: { actionable: false },
        },
      ] as any;

      const summary = generateRecommendationSummary(recommendations);

      expect(summary.topAction).toBeDefined();
      expect(summary.topAction?.platform).toBe("google_ads");
      expect(summary.topAction?.action).toBe("scale");
    });

    it("generates human-readable summary text", () => {
      const recommendations = [
        {
          action: "scale",
          adjustedScore: 0.8,
          actionStyle: { actionable: true },
        },
        {
          action: "optimize",
          adjustedScore: 0.6,
          actionStyle: { actionable: true },
        },
      ] as any;

      const summary = generateRecommendationSummary(recommendations);

      expect(summary.summary).toContain("1 platform");
      expect(summary.summary).toContain("scale");
    });
  });

  describe("detectForecastContradiction", () => {
    it("detects contradiction when increasing budget despite declining forecast", () => {
      expect(detectForecastContradiction("increase", "declining")).toBe(true);
    });

    it("detects contradiction when decreasing budget despite increasing forecast", () => {
      expect(detectForecastContradiction("decrease", "increasing")).toBe(true);
    });

    it("returns false for aligned actions", () => {
      expect(detectForecastContradiction("increase", "increasing")).toBe(false);
      expect(detectForecastContradiction("decrease", "declining")).toBe(false);
      expect(detectForecastContradiction("maintain", "stable")).toBe(false);
    });
  });
});

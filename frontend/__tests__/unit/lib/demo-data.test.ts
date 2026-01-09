/**
 * Tests for demo dashboard data
 */

import { demoDashboardData, demoDashboardConfig } from "@/lib/demo-data";

describe("demo-data", () => {
  describe("demoDashboardData", () => {
    it("has all required dashboard sections", () => {
      expect(demoDashboardData.performanceSummary).toBeDefined();
      expect(demoDashboardData.forecastBlock).toBeDefined();
      expect(demoDashboardData.recommendations).toBeDefined();
      expect(demoDashboardData.contextSignals).toBeDefined();
      expect(demoDashboardData.weeklyTips).toBeDefined();
      expect(demoDashboardData.turboRecommendation).toBeDefined();
    });

    describe("performanceSummary", () => {
      it("has traffic data", () => {
        const { traffic } = demoDashboardData.performanceSummary;
        expect(traffic.value).toBeDefined();
        expect(traffic.change).toBeDefined();
        expect(["increase", "decrease", "neutral"]).toContain(
          traffic.changeType
        );
      });

      it("has cost efficiency data", () => {
        const { costEfficiency } = demoDashboardData.performanceSummary;
        expect(costEfficiency.status).toBeDefined();
        expect(costEfficiency.details).toBeDefined();
      });

      it("has ROI forecast", () => {
        const { roiForecast } = demoDashboardData.performanceSummary;
        expect(roiForecast.value).toBeDefined();
        expect(roiForecast.period).toBeDefined();
      });

      it("has focus today message", () => {
        expect(demoDashboardData.performanceSummary.focusToday).toBeDefined();
        expect(
          demoDashboardData.performanceSummary.focusToday.length
        ).toBeGreaterThan(0);
      });
    });

    describe("forecastBlock", () => {
      it("has 7-day and 30-day projections", () => {
        const { forecastBlock } = demoDashboardData;
        expect(forecastBlock.sevenDay).toBeDefined();
        expect(forecastBlock.thirtyDay).toBeDefined();
      });

      it("has valid trend values", () => {
        const { sevenDay, thirtyDay } = demoDashboardData.forecastBlock;
        expect(["up", "down", "neutral"]).toContain(sevenDay.trend);
        expect(["up", "down", "neutral"]).toContain(thirtyDay.trend);
      });

      it("has confidence scores", () => {
        const { forecastBlock } = demoDashboardData;
        expect(forecastBlock.confidence).toBeGreaterThanOrEqual(0);
        expect(forecastBlock.confidence).toBeLessThanOrEqual(100);
      });

      it("is marked as ready", () => {
        expect(demoDashboardData.forecastBlock.isReady).toBe(true);
      });

      it("has explanation text", () => {
        expect(demoDashboardData.forecastBlock.explanation).toBeDefined();
        expect(
          demoDashboardData.forecastBlock.explanation.length
        ).toBeGreaterThan(0);
      });
    });

    describe("recommendations", () => {
      it("has at least one recommendation", () => {
        expect(demoDashboardData.recommendations.length).toBeGreaterThan(0);
      });

      it("each recommendation has required fields", () => {
        demoDashboardData.recommendations.forEach(rec => {
          expect(rec.id).toBeDefined();
          expect(rec.title).toBeDefined();
          expect(rec.estimatedImpact).toBeDefined();
          expect(rec.reason).toBeDefined();
        });
      });

      it("recommendations are prioritized", () => {
        const priorities = demoDashboardData.recommendations.map(
          r => r.priority
        );
        // Check priorities are defined
        priorities.forEach(p => {
          expect(p).toBeDefined();
          expect(typeof p).toBe("number");
        });
      });

      it("recommendations have categories", () => {
        const validCategories = [
          "budget",
          "targeting",
          "creative",
          "bidding",
          "timing",
          "general",
          "ab_test",
          "competitor",
          "landing_page",
          "copy",
          "video",
          "audience",
        ];
        demoDashboardData.recommendations.forEach(rec => {
          if (rec.category) {
            expect(validCategories).toContain(rec.category);
          }
        });
      });

      it("includes an A/B test recommendation", () => {
        const abTestRec = demoDashboardData.recommendations.find(
          r => r.category === "ab_test"
        );
        expect(abTestRec).toBeDefined();
        expect(abTestRec?.abTestDetails).toBeDefined();
        expect(abTestRec?.abTestDetails?.testElement).toBeDefined();
        expect(abTestRec?.abTestDetails?.controlVariant).toBeDefined();
        expect(abTestRec?.abTestDetails?.testVariant).toBeDefined();
      });
    });

    describe("contextSignals", () => {
      it("has context signals", () => {
        expect(demoDashboardData.contextSignals).toBeDefined();
        expect(demoDashboardData.contextSignals!.length).toBeGreaterThan(0);
      });

      it("signals have valid types", () => {
        const validTypes = ["seasonality", "economic", "trend", "event"];
        demoDashboardData.contextSignals!.forEach(signal => {
          expect(validTypes).toContain(signal.type);
        });
      });

      it("signals have valid impacts", () => {
        const validImpacts = ["positive", "negative", "neutral"];
        demoDashboardData.contextSignals!.forEach(signal => {
          expect(validImpacts).toContain(signal.impact);
        });
      });
    });

    describe("weeklyTips", () => {
      it("has weekly tips", () => {
        expect(demoDashboardData.weeklyTips).toBeDefined();
        expect(demoDashboardData.weeklyTips!.length).toBeGreaterThan(0);
      });

      it("tips have required fields", () => {
        demoDashboardData.weeklyTips!.forEach(tip => {
          expect(tip.id).toBeDefined();
          expect(tip.text).toBeDefined();
        });
      });
    });

    describe("turboRecommendation", () => {
      it("is the highest priority recommendation", () => {
        expect(demoDashboardData.turboRecommendation).toEqual(
          demoDashboardData.recommendations[0]
        );
      });
    });
  });

  describe("demoDashboardConfig", () => {
    it("has mode set to essentials", () => {
      expect(demoDashboardConfig.mode).toBe("essentials");
    });

    it("has industry and geo", () => {
      expect(demoDashboardConfig.industry).toBeDefined();
      expect(demoDashboardConfig.geo).toBeDefined();
    });

    it("has data sources array", () => {
      expect(Array.isArray(demoDashboardConfig.data_sources)).toBe(true);
      expect(demoDashboardConfig.data_sources.length).toBeGreaterThan(0);
    });

    it("has selection and order arrays", () => {
      expect(Array.isArray(demoDashboardConfig.selection)).toBe(true);
      expect(Array.isArray(demoDashboardConfig.order)).toBe(true);
    });

    it("has llmStrategy with next steps", () => {
      expect(demoDashboardConfig.llmStrategy).toBeDefined();
      expect(demoDashboardConfig.llmStrategy.nextSteps).toBeDefined();
      expect(demoDashboardConfig.llmStrategy.nextSteps.length).toBeGreaterThan(
        0
      );
    });
  });
});

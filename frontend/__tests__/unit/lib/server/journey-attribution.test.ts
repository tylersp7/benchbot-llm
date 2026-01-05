/**
 * Tests for customer journey attribution engine
 */

import {
  calculateJourneyAttribution,
  calculateAllModels,
  type Journey,
  type Touchpoint,
  type TouchAttributionModel,
} from "@/lib/server/journey-attribution";

describe("journey-attribution", () => {
  // Helper to create test touchpoints
  const createTouchpoint = (
    id: string,
    platform: string,
    daysAgo: number
  ): Touchpoint => ({
    id,
    platform,
    touchpointType: "click",
    occurredAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
  });

  // Helper to create test journey
  const createJourney = (
    touchpoints: Touchpoint[],
    conversionValue = 100
  ): Journey => ({
    id: "journey_1",
    orgId: "org_1",
    visitorId: "visitor_1",
    touchpoints,
    firstTouchAt: touchpoints[0]?.occurredAt ?? new Date(),
    conversionAt: new Date(),
    conversionValue,
  });

  describe("first_touch attribution", () => {
    it("should give 100% credit to first touchpoint", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "google_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "first_touch");

      expect(result.touchpoints[0].creditShare).toBe(1);
      expect(result.touchpoints[1].creditShare).toBe(0);
      expect(result.touchpoints[2].creditShare).toBe(0);

      expect(result.touchpoints[0].attributedValue).toBe(100);
      expect(result.touchpoints[1].attributedValue).toBe(0);
    });

    it("should handle single touchpoint", () => {
      const journey = createJourney([
        createTouchpoint("tp_1", "google_ads", 5),
      ]);

      const result = calculateJourneyAttribution(journey, "first_touch");

      expect(result.touchpoints.length).toBe(1);
      expect(result.touchpoints[0].creditShare).toBe(1);
    });
  });

  describe("last_touch attribution", () => {
    it("should give 100% credit to last touchpoint", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "linkedin_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "last_touch");

      expect(result.touchpoints[0].creditShare).toBe(0);
      expect(result.touchpoints[1].creditShare).toBe(0);
      expect(result.touchpoints[2].creditShare).toBe(1);

      expect(result.touchpoints[2].attributedValue).toBe(100);
    });

    it("should handle single touchpoint", () => {
      const journey = createJourney([
        createTouchpoint("tp_1", "google_ads", 5),
      ]);

      const result = calculateJourneyAttribution(journey, "last_touch");

      expect(result.touchpoints.length).toBe(1);
      expect(result.touchpoints[0].creditShare).toBe(1);
    });
  });

  describe("linear attribution", () => {
    it("should give equal credit to all touchpoints", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "linkedin_ads", 2),
        createTouchpoint("tp_4", "tiktok_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "linear");

      // Each touchpoint should get 25%
      for (const tp of result.touchpoints) {
        expect(tp.creditShare).toBe(0.25);
        expect(tp.attributedValue).toBe(25);
      }
    });

    it("should handle odd number of touchpoints", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "linkedin_ads", 1),
      ];
      const journey = createJourney(touchpoints, 300);

      const result = calculateJourneyAttribution(journey, "linear");

      // Each should get ~33.33%
      const totalCredit = result.touchpoints.reduce(
        (sum, tp) => sum + tp.creditShare,
        0
      );
      expect(totalCredit).toBeCloseTo(1, 6);

      for (const tp of result.touchpoints) {
        expect(tp.creditShare).toBeCloseTo(1 / 3, 6);
        expect(tp.attributedValue).toBeCloseTo(100, 1);
      }
    });
  });

  describe("time_decay attribution", () => {
    it("should give more credit to touchpoints closer to conversion", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 14), // 14 days ago
        createTouchpoint("tp_2", "meta_ads", 7), // 7 days ago
        createTouchpoint("tp_3", "linkedin_ads", 1), // 1 day ago
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "time_decay");

      // Touchpoint closest to conversion should have most credit
      expect(result.touchpoints[2].creditShare).toBeGreaterThan(
        result.touchpoints[1].creditShare
      );
      expect(result.touchpoints[1].creditShare).toBeGreaterThan(
        result.touchpoints[0].creditShare
      );

      // Total should sum to 1
      const totalCredit = result.touchpoints.reduce(
        (sum, tp) => sum + tp.creditShare,
        0
      );
      expect(totalCredit).toBeCloseTo(1, 6);
    });

    it("should use 7-day half-life by default", () => {
      // At half-life, the weight should be halved
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 7), // 7 days ago (half-life)
        createTouchpoint("tp_2", "meta_ads", 0), // At conversion
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "time_decay");

      // The 7-day-old touchpoint should have about half the weight of the recent one
      // (after normalization, the ratio should be roughly 1:2)
      const ratio =
        result.touchpoints[1].creditShare / result.touchpoints[0].creditShare;
      expect(ratio).toBeCloseTo(2, 0); // Allow some tolerance
    });
  });

  describe("position_based (U-shaped) attribution", () => {
    it("should give 40% to first, 40% to last, 20% to middle", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 7),
        createTouchpoint("tp_3", "linkedin_ads", 4),
        createTouchpoint("tp_4", "tiktok_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "position_based");

      // First and last get 40%
      expect(result.touchpoints[0].creditShare).toBe(0.4);
      expect(result.touchpoints[3].creditShare).toBe(0.4);

      // Middle two split 20% (10% each)
      expect(result.touchpoints[1].creditShare).toBe(0.1);
      expect(result.touchpoints[2].creditShare).toBe(0.1);
    });

    it("should split 50/50 for two touchpoints", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "position_based");

      expect(result.touchpoints[0].creditShare).toBe(0.5);
      expect(result.touchpoints[1].creditShare).toBe(0.5);
    });

    it("should give 100% for single touchpoint", () => {
      const journey = createJourney([
        createTouchpoint("tp_1", "google_ads", 5),
      ]);

      const result = calculateJourneyAttribution(journey, "position_based");

      expect(result.touchpoints[0].creditShare).toBe(1);
    });
  });

  describe("platform breakdown", () => {
    it("should aggregate credit by platform", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "google_ads", 7),
        createTouchpoint("tp_3", "meta_ads", 3),
        createTouchpoint("tp_4", "google_ads", 1),
      ];
      const journey = createJourney(touchpoints, 400);

      const result = calculateJourneyAttribution(journey, "linear");

      // Each touchpoint gets 25%, so Google (3 touchpoints) gets 75%
      const googlePlatform = result.platformBreakdown.find(
        p => p.platform === "google_ads"
      );
      const metaPlatform = result.platformBreakdown.find(
        p => p.platform === "meta_ads"
      );

      expect(googlePlatform?.creditShare).toBe(0.75);
      expect(googlePlatform?.attributedValue).toBe(300);
      expect(googlePlatform?.touchpointCount).toBe(3);

      expect(metaPlatform?.creditShare).toBe(0.25);
      expect(metaPlatform?.attributedValue).toBe(100);
      expect(metaPlatform?.touchpointCount).toBe(1);
    });
  });

  describe("calculateAllModels", () => {
    it("should return results for all models", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "linkedin_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const results = calculateAllModels(journey);

      expect(results.length).toBe(5);

      const models = results.map(r => r.model);
      expect(models).toContain("first_touch");
      expect(models).toContain("last_touch");
      expect(models).toContain("linear");
      expect(models).toContain("time_decay");
      expect(models).toContain("position_based");
    });

    it("should have consistent total value across models", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
      ];
      const journey = createJourney(touchpoints, 500);

      const results = calculateAllModels(journey);

      for (const result of results) {
        expect(result.totalValue).toBe(500);

        // Sum of attributed values should equal total
        const sum = result.touchpoints.reduce(
          (s, tp) => s + (tp.attributedValue ?? 0),
          0
        );
        expect(sum).toBeCloseTo(500, 1);
      }
    });
  });

  describe("edge cases", () => {
    it("should handle empty journey", () => {
      const journey = createJourney([]);

      const result = calculateJourneyAttribution(journey, "linear");

      expect(result.touchpoints.length).toBe(0);
      expect(result.platformBreakdown.length).toBe(0);
    });

    it("should handle journey with zero conversion value", () => {
      const touchpoints = [createTouchpoint("tp_1", "google_ads", 5)];
      const journey = createJourney(touchpoints, 0);

      const result = calculateJourneyAttribution(journey, "linear");

      expect(result.touchpoints[0].creditShare).toBe(1);
      expect(result.touchpoints[0].attributedValue).toBe(0);
    });

    it("should calculate position and days to conversion", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 10),
        createTouchpoint("tp_2", "meta_ads", 5),
        createTouchpoint("tp_3", "linkedin_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const result = calculateJourneyAttribution(journey, "linear");

      // Check positions
      expect(result.touchpoints[0].positionInJourney).toBe(1);
      expect(result.touchpoints[1].positionInJourney).toBe(2);
      expect(result.touchpoints[2].positionInJourney).toBe(3);

      // Check total journey touchpoints
      for (const tp of result.touchpoints) {
        expect(tp.totalJourneyTouchpoints).toBe(3);
      }

      // Check days to conversion (approximate)
      expect(result.touchpoints[0].daysToConversion).toBeCloseTo(10, 0);
      expect(result.touchpoints[2].daysToConversion).toBeCloseTo(1, 0);
    });
  });

  describe("model consistency", () => {
    it("should always sum to 1.0 credit share", () => {
      const touchpoints = [
        createTouchpoint("tp_1", "google_ads", 30),
        createTouchpoint("tp_2", "meta_ads", 21),
        createTouchpoint("tp_3", "linkedin_ads", 14),
        createTouchpoint("tp_4", "tiktok_ads", 7),
        createTouchpoint("tp_5", "microsoft_ads", 1),
      ];
      const journey = createJourney(touchpoints);

      const models: TouchAttributionModel[] = [
        "first_touch",
        "last_touch",
        "linear",
        "time_decay",
        "position_based",
      ];

      for (const model of models) {
        const result = calculateJourneyAttribution(journey, model);
        const totalCredit = result.touchpoints.reduce(
          (sum, tp) => sum + tp.creditShare,
          0
        );
        expect(totalCredit).toBeCloseTo(1, 6);
      }
    });
  });
});

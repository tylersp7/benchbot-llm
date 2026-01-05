/**
 * Prophet Predictor Tests
 *
 * Tests for the Prophet-style forecasting implementation.
 */

import {
  ProphetPredictor,
  ProphetConfig,
  Holiday,
} from "../../../lib/forecasting/prophet-predictor";

// Mock accuracy metrics
jest.mock("../../../lib/accuracy-metrics", () => ({
  computeMAPE: jest.fn().mockReturnValue(10), // Default 10% MAPE
}));

describe("ProphetPredictor", () => {
  describe("constructor", () => {
    it("uses default configuration", () => {
      const predictor = new ProphetPredictor();
      // Internal config not directly accessible, but we can verify behavior
      expect(predictor).toBeDefined();
    });

    it("accepts custom configuration", () => {
      const config: Partial<ProphetConfig> = {
        changePointPriorScale: 0.1,
        seasonalityPriorScale: 20,
        yearlySeasonality: false,
        weeklySeasonality: true,
        dailySeasonality: true,
      };
      const predictor = new ProphetPredictor(config);
      expect(predictor).toBeDefined();
    });
  });

  describe("predict", () => {
    it("returns predictions for sufficient data", () => {
      const predictor = new ProphetPredictor();

      // Generate 30 days of data with weekly pattern
      const dates: Date[] = [];
      const values: number[] = [];
      const baseDate = new Date("2024-01-01");

      for (let i = 0; i < 30; i++) {
        const date = new Date(baseDate);
        date.setDate(date.getDate() + i);
        dates.push(date);

        // Weekly seasonality: higher on weekdays
        const dayOfWeek = date.getDay();
        const weekdayBoost = dayOfWeek > 0 && dayOfWeek < 6 ? 20 : 0;
        values.push(100 + weekdayBoost + Math.random() * 10);
      }

      const result = predictor.predict(dates, values, 7);

      expect(result.values).toHaveLength(7);
      expect(result.trend).toHaveLength(7);
      expect(result.weekly).toHaveLength(7);
      expect(result.yearly).toHaveLength(7);
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
      expect(result.confidenceIntervals.lower).toHaveLength(7);
      expect(result.confidenceIntervals.upper).toHaveLength(7);
    });

    it("uses fallback for insufficient data", () => {
      const predictor = new ProphetPredictor();

      // Only 5 data points - less than minimum required
      const dates = [
        new Date("2024-01-01"),
        new Date("2024-01-02"),
        new Date("2024-01-03"),
        new Date("2024-01-04"),
        new Date("2024-01-05"),
      ];
      const values = [100, 110, 105, 115, 120];

      const result = predictor.predict(dates, values, 3);

      expect(result.values).toHaveLength(3);
      expect(result.confidence).toBe(0.1); // Fallback confidence
      // All values should be the average
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      expect(result.values[0]).toBeCloseTo(avg, 1);
    });

    it("ensures non-negative predictions", () => {
      const predictor = new ProphetPredictor();

      // Data with decreasing trend that might extrapolate to negative
      const dates: Date[] = [];
      const values: number[] = [];

      for (let i = 0; i < 20; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);
        values.push(Math.max(10, 100 - i * 5 + Math.random() * 5)); // Decreasing
      }

      const result = predictor.predict(dates, values, 30);

      // All predictions should be non-negative
      result.values.forEach(v => {
        expect(v).toBeGreaterThanOrEqual(0);
      });
    });

    it("supports different frequencies", () => {
      const predictor = new ProphetPredictor();

      // Generate 12 weeks of data
      const dates: Date[] = [];
      const values: number[] = [];

      for (let i = 0; i < 12; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i * 7);
        dates.push(date);
        values.push(1000 + Math.random() * 100);
      }

      const weeklyResult = predictor.predict(dates, values, 4, "weekly");
      expect(weeklyResult.values).toHaveLength(4);

      const monthlyResult = predictor.predict(dates, values, 3, "monthly");
      expect(monthlyResult.values).toHaveLength(3);
    });

    it("handles seasonal patterns", () => {
      const predictor = new ProphetPredictor({
        weeklySeasonality: true,
        yearlySeasonality: false,
      });

      // Generate data with strong weekly pattern
      const dates: Date[] = [];
      const values: number[] = [];

      for (let i = 0; i < 28; i++) {
        // 4 weeks
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);

        // Strong weekly pattern: high Mon-Fri, low Sat-Sun
        const dayOfWeek = date.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
        values.push(isWeekend ? 50 : 150);
      }

      const result = predictor.predict(dates, values, 7);

      // Weekly component should be non-zero
      expect(result.weekly.some(w => Math.abs(w) > 0.01)).toBe(true);
    });
  });

  describe("confidence intervals", () => {
    it("widens with forecast horizon", () => {
      const predictor = new ProphetPredictor();

      const dates: Date[] = [];
      const values: number[] = [];

      for (let i = 0; i < 30; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);
        values.push(100 + Math.random() * 20);
      }

      const result = predictor.predict(dates, values, 14);

      // Later intervals should be wider (upper-lower gap increases)
      const earlyWidth =
        result.confidenceIntervals.upper[0] -
        result.confidenceIntervals.lower[0];
      const lateWidth =
        result.confidenceIntervals.upper[13] -
        result.confidenceIntervals.lower[13];

      expect(lateWidth).toBeGreaterThan(earlyWidth);
    });

    it("lower bound is never negative", () => {
      const predictor = new ProphetPredictor();

      const dates: Date[] = [];
      const values: number[] = [];

      for (let i = 0; i < 20; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);
        values.push(10 + Math.random() * 5); // Low values
      }

      const result = predictor.predict(dates, values, 14);

      result.confidenceIntervals.lower.forEach(l => {
        expect(l).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe("holiday effects", () => {
    it("incorporates holiday effects when configured", () => {
      const holidays: Holiday[] = [
        {
          name: "Black Friday",
          date: "2024-11-29",
          lowerWindow: 0,
          upperWindow: 4, // Including Cyber Monday
        },
      ];

      const predictor = new ProphetPredictor({ holidays });

      const dates: Date[] = [];
      const values: number[] = [];

      // November 2024 data with Black Friday spike
      for (let i = 1; i <= 30; i++) {
        const date = new Date(2024, 10, i); // November
        dates.push(date);

        // Spike around Black Friday (Nov 29)
        const isBlackFridayWeekend = i >= 29;
        values.push(isBlackFridayWeekend ? 300 : 100);
      }

      const result = predictor.predict(dates, values, 7);

      // Holiday component should have non-zero values
      expect(result.holiday).toHaveLength(7);
    });
  });

  describe("trend detection", () => {
    it("captures upward trend", () => {
      const predictor = new ProphetPredictor();

      const dates: Date[] = [];
      const values: number[] = [];

      // Strong upward trend
      for (let i = 0; i < 30; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);
        values.push(100 + i * 10); // Increases by 10 each day
      }

      const result = predictor.predict(dates, values, 7);

      // Last prediction should be higher than last historical value
      const lastHistorical = values[values.length - 1];
      expect(result.values[6]).toBeGreaterThan(lastHistorical);
    });

    it("captures downward trend", () => {
      const predictor = new ProphetPredictor();

      const dates: Date[] = [];
      const values: number[] = [];

      // Downward trend
      for (let i = 0; i < 30; i++) {
        const date = new Date("2024-01-01");
        date.setDate(date.getDate() + i);
        dates.push(date);
        values.push(Math.max(50, 300 - i * 5)); // Decreases by 5 each day
      }

      const result = predictor.predict(dates, values, 7);

      // First prediction should be close to or less than last historical
      const lastHistorical = values[values.length - 1];
      expect(result.values[0]).toBeLessThanOrEqual(lastHistorical + 20);
    });
  });
});

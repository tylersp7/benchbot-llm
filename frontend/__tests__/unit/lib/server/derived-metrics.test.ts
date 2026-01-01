/**
 * Tests for derived metrics engine
 */

import {
  calculateDerivedMetric,
  calculateAllDerivedMetrics,
  calculateDerivedMetricsInMemory,
  getDerivedMetricDef,
  DERIVED_METRICS,
} from "@/lib/server/derived-metrics";

describe("derived-metrics", () => {
  describe("DERIVED_METRICS registry", () => {
    it("should contain all expected metrics", () => {
      const metricNames = DERIVED_METRICS.map((m) => m.name);
      expect(metricNames).toContain("ctr");
      expect(metricNames).toContain("cvr");
      expect(metricNames).toContain("cpc");
      expect(metricNames).toContain("cpa");
      expect(metricNames).toContain("cpl");
      expect(metricNames).toContain("cpm");
      expect(metricNames).toContain("roas");
      expect(metricNames).toContain("aov");
    });

    it("should have correct formulas for each metric", () => {
      const ctr = getDerivedMetricDef("ctr");
      expect(ctr?.numerator).toBe("clicks");
      expect(ctr?.denominator).toBe("impressions");
      expect(ctr?.multiplier).toBe(100);

      const cpa = getDerivedMetricDef("cpa");
      expect(cpa?.numerator).toBe("spend");
      expect(cpa?.denominator).toBe("conversions");
      expect(cpa?.multiplier).toBe(1);

      const roas = getDerivedMetricDef("roas");
      expect(roas?.numerator).toBe("revenue");
      expect(roas?.denominator).toBe("spend");
    });
  });

  describe("calculateDerivedMetric", () => {
    it("should calculate CTR correctly", () => {
      // 100 clicks / 10000 impressions * 100 = 1%
      const result = calculateDerivedMetric(100, 10000, 100);
      expect(result).toBe(1);
    });

    it("should calculate CPM correctly", () => {
      // $500 spend / 100000 impressions * 1000 = $5 CPM
      const result = calculateDerivedMetric(500, 100000, 1000);
      expect(result).toBe(5);
    });

    it("should return null for zero denominator", () => {
      const result = calculateDerivedMetric(100, 0, 1);
      expect(result).toBeNull();
    });

    it("should handle very small values", () => {
      const result = calculateDerivedMetric(1, 1000000, 100);
      expect(result).toBeCloseTo(0.0001, 6);
    });
  });

  describe("calculateAllDerivedMetrics", () => {
    it("should calculate all applicable metrics", () => {
      const base = {
        orgId: "org_1",
        date: "2025-01-01",
        channel: "google_ads",
        campaign: "",
        adGroup: "",
        geoCode: "",
        device: "",
        platform: "ads",
        spend: 1000,
        impressions: 100000,
        clicks: 2000,
        leads: 50,
        conversions: 20,
        revenue: 5000,
      };

      const results = calculateAllDerivedMetrics(base);

      // Check all metrics are calculated
      const metricTypes = results.map((r) => r.metricType);
      expect(metricTypes).toContain("ctr");
      expect(metricTypes).toContain("cvr");
      expect(metricTypes).toContain("cpc");
      expect(metricTypes).toContain("cpa");
      expect(metricTypes).toContain("cpl");
      expect(metricTypes).toContain("cpm");
      expect(metricTypes).toContain("roas");
      expect(metricTypes).toContain("aov");

      // Check specific values
      const ctr = results.find((r) => r.metricType === "ctr");
      expect(ctr?.metricValue).toBe(2); // 2000/100000 * 100 = 2%

      const cvr = results.find((r) => r.metricType === "cvr");
      expect(cvr?.metricValue).toBe(1); // 20/2000 * 100 = 1%

      const cpc = results.find((r) => r.metricType === "cpc");
      expect(cpc?.metricValue).toBe(0.5); // 1000/2000 = $0.50

      const cpa = results.find((r) => r.metricType === "cpa");
      expect(cpa?.metricValue).toBe(50); // 1000/20 = $50

      const roas = results.find((r) => r.metricType === "roas");
      expect(roas?.metricValue).toBe(5); // 5000/1000 = 5x
    });

    it("should skip metrics with zero denominators", () => {
      const base = {
        orgId: "org_1",
        date: "2025-01-01",
        channel: "google_ads",
        campaign: "",
        adGroup: "",
        geoCode: "",
        device: "",
        platform: "ads",
        spend: 0, // Zero spend means ROAS denominator is 0
        impressions: 0,
        clicks: 0,
        leads: 0,
        conversions: 0,
        revenue: 0,
      };

      const results = calculateAllDerivedMetrics(base);

      // All metrics should be skipped because all denominators are 0
      expect(results.length).toBe(0);
    });

    it("should calculate only ROAS when only spend has value", () => {
      const base = {
        orgId: "org_1",
        date: "2025-01-01",
        channel: "google_ads",
        campaign: "",
        adGroup: "",
        geoCode: "",
        device: "",
        platform: "ads",
        spend: 1000, // Non-zero spend
        impressions: 0,
        clicks: 0,
        leads: 0,
        conversions: 0,
        revenue: 0, // Zero revenue with non-zero spend = 0 ROAS
      };

      const results = calculateAllDerivedMetrics(base);

      // Only ROAS should be calculable (0 / 1000 = 0)
      // AOV also uses conversions as denominator (0) so it's skipped
      expect(results.length).toBe(1);
      expect(results[0].metricType).toBe("roas");
      expect(results[0].metricValue).toBe(0);
    });
  });

  describe("calculateDerivedMetricsInMemory", () => {
    it("should calculate metrics from partial data", () => {
      const result = calculateDerivedMetricsInMemory({
        spend: 500,
        clicks: 100,
        conversions: 10,
      });

      expect(result.cpc).toBe(5); // 500/100
      expect(result.cpa).toBe(50); // 500/10
      expect(result.cvr).toBe(10); // 10/100 * 100
      expect(result.ctr).toBeNull(); // No impressions
      expect(result.roas).toBeNull(); // No revenue
    });

    it("should handle missing values gracefully", () => {
      const result = calculateDerivedMetricsInMemory({});

      expect(result.ctr).toBeNull();
      expect(result.cvr).toBeNull();
      expect(result.cpc).toBeNull();
      expect(result.cpa).toBeNull();
    });
  });
});

/**
 * Tests for Cohort Benchmarking System
 * @see lib/server/cohort-benchmarking.ts
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #8
 */

import {
  calculateCohortBenchmarks,
  mapIndustryToCategory,
  formatBenchmarkValue,
  getPercentileBadge,
  getMetricConfig,
  type UserMetrics,
  type IndustryCategory,
} from "@/lib/server/cohort-benchmarking";

describe("Cohort Benchmarking System", () => {
  describe("calculateCohortBenchmarks", () => {
    it("should calculate benchmarks for ecommerce user", () => {
      const userMetrics: UserMetrics = {
        ctr: 2.5,
        cvr: 3.5,
        cpc: 0.6,
        cpa: 25,
        roas: 4.5,
        cpm: 10,
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(result.industry).toBe("ecommerce");
      expect(result.industryLabel).toBe("Ecommerce");
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.overallPerformance.score).toBeGreaterThanOrEqual(0);
      expect(result.overallPerformance.score).toBeLessThanOrEqual(100);
    });

    it("should identify top performer correctly", () => {
      // Metrics significantly above industry medians
      const userMetrics: UserMetrics = {
        ctr: 4.0, // Above p90 (3.5) for ecommerce
        cvr: 6.0, // Above p90 (5.2) for ecommerce
        cpc: 0.4, // Below p25 (0.45) - better
        cpa: 10, // Below p25 (15) - better
        roas: 9.0, // Above p90 (8.0)
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(result.overallPerformance.label).toBe("Top Performer");
      expect(result.overallPerformance.score).toBeGreaterThanOrEqual(80);
    });

    it("should identify needs improvement correctly", () => {
      // Metrics significantly below industry medians
      const userMetrics: UserMetrics = {
        ctr: 0.5, // Well below p25 (1.2)
        cvr: 0.8, // Well below p25 (1.5)
        cpc: 3.0, // Well above p90 (1.80) - worse
        cpa: 150, // Well above p90 (75) - worse
        roas: 0.8, // Well below p25 (1.8)
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(["Needs Improvement", "Below Average"]).toContain(
        result.overallPerformance.label
      );
      expect(result.overallPerformance.score).toBeLessThan(30);
    });

    it("should calculate percentiles correctly for higher-is-better metrics", () => {
      const userMetrics: UserMetrics = {
        ctr: 2.5, // Between median (1.8) and p75 (2.5) for ecommerce
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");
      const ctrMetric = result.metrics.find(m => m.metric === "ctr");

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.percentile).toBeGreaterThanOrEqual(50);
      expect(ctrMetric!.percentile).toBeLessThanOrEqual(80);
    });

    it("should calculate percentiles correctly for lower-is-better metrics", () => {
      const userMetrics: UserMetrics = {
        cpc: 0.4, // Below p25 (0.45) for ecommerce - top performer!
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");
      const cpcMetric = result.metrics.find(m => m.metric === "cpc");

      expect(cpcMetric).toBeDefined();
      expect(cpcMetric!.percentile).toBeGreaterThan(75); // Lower CPC = higher percentile
      expect(cpcMetric!.trend).toBe("above"); // Performing above p75 (inverted for cost metrics)
    });

    it("should identify strengths correctly", () => {
      const userMetrics: UserMetrics = {
        ctr: 4.0, // Top 10%
        cvr: 1.0, // Below average
        roas: 9.0, // Top 10%
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(result.strengths.length).toBeGreaterThan(0);
      expect(
        result.strengths.some(
          s => s.includes("CTR") || s.includes("Click-Through")
        )
      ).toBe(true);
    });

    it("should identify opportunities correctly", () => {
      const userMetrics: UserMetrics = {
        ctr: 4.0, // Good
        cvr: 1.0, // Below p25 (1.5)
        cpa: 100, // Well above median
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(result.opportunities.length).toBeGreaterThan(0);
    });

    it("should handle missing metrics gracefully", () => {
      const userMetrics: UserMetrics = {
        ctr: 2.0,
        // Only one metric provided
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");

      expect(result.metrics).toHaveLength(1);
      expect(result.metrics[0].metric).toBe("ctr");
    });

    it("should use general industry for unknown category", () => {
      const userMetrics: UserMetrics = {
        ctr: 2.5,
        cvr: 3.5,
      };

      const result = calculateCohortBenchmarks(userMetrics, "general");

      expect(result.industry).toBe("general");
      expect(result.industryLabel).toBe("All Industries");
    });

    it("should calculate delta percent correctly", () => {
      const userMetrics: UserMetrics = {
        ctr: 3.6, // Double the median (1.8)
      };

      const result = calculateCohortBenchmarks(userMetrics, "ecommerce");
      const ctrMetric = result.metrics.find(m => m.metric === "ctr");

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.deltaPercent).toBeCloseTo(100, 0); // 100% above median
    });
  });

  describe("mapIndustryToCategory", () => {
    it("should map ecommerce variations", () => {
      expect(mapIndustryToCategory("ecommerce")).toBe("ecommerce");
      expect(mapIndustryToCategory("e-commerce")).toBe("ecommerce");
      expect(mapIndustryToCategory("online store")).toBe("ecommerce");
      expect(mapIndustryToCategory("Online Shop")).toBe("ecommerce");
    });

    it("should map home services variations", () => {
      expect(mapIndustryToCategory("home services")).toBe("home_services");
      expect(mapIndustryToCategory("plumber")).toBe("home_services");
      expect(mapIndustryToCategory("HVAC")).toBe("home_services");
      expect(mapIndustryToCategory("contractor")).toBe("home_services");
    });

    it("should map professional services variations", () => {
      expect(mapIndustryToCategory("professional services")).toBe(
        "professional_services"
      );
      expect(mapIndustryToCategory("consulting")).toBe("professional_services");
      expect(mapIndustryToCategory("legal")).toBe("professional_services");
      expect(mapIndustryToCategory("accounting")).toBe("professional_services");
    });

    it("should map SaaS variations", () => {
      expect(mapIndustryToCategory("saas")).toBe("saas");
      expect(mapIndustryToCategory("software")).toBe("saas");
      expect(mapIndustryToCategory("b2b")).toBe("saas");
    });

    it("should return general for unknown industries", () => {
      expect(mapIndustryToCategory("unknown industry")).toBe("general");
      expect(mapIndustryToCategory("")).toBe("general");
      expect(mapIndustryToCategory(undefined)).toBe("general");
    });

    it("should be case insensitive", () => {
      expect(mapIndustryToCategory("ECOMMERCE")).toBe("ecommerce");
      expect(mapIndustryToCategory("Healthcare")).toBe("healthcare");
      expect(mapIndustryToCategory("REAL ESTATE")).toBe("real_estate");
    });
  });

  describe("formatBenchmarkValue", () => {
    it("should format currency values", () => {
      expect(formatBenchmarkValue(25.5, "cpc")).toBe("$25.50");
      expect(formatBenchmarkValue(1234.56, "cpa")).toBe("$1,234.56");
    });

    it("should format percentage values", () => {
      expect(formatBenchmarkValue(2.5, "ctr")).toBe("2.5%");
      expect(formatBenchmarkValue(3.75, "cvr")).toBe("3.8%");
    });

    it("should format ratio values", () => {
      expect(formatBenchmarkValue(3.5, "roas")).toBe("3.50x");
    });
  });

  describe("getPercentileBadge", () => {
    it("should return top performer badge for high percentile", () => {
      const badge = getPercentileBadge(85);
      expect(badge.label).toContain("Top");
      expect(badge.icon).toBe("🏆");
      expect(badge.color).toContain("green");
    });

    it("should return above average badge for good percentile", () => {
      const badge = getPercentileBadge(65);
      expect(badge.label).toContain("Top");
      expect(badge.icon).toBe("👍");
      expect(badge.color).toContain("blue");
    });

    it("should return average badge for middle percentile", () => {
      const badge = getPercentileBadge(50);
      expect(badge.label).toBe("Average");
      expect(badge.icon).toBe("➖");
    });

    it("should return below average badge for low percentile", () => {
      const badge = getPercentileBadge(30);
      expect(badge.label).toContain("Bottom");
      expect(badge.icon).toBe("⚠️");
      expect(badge.color).toContain("yellow");
    });

    it("should return needs work badge for very low percentile", () => {
      const badge = getPercentileBadge(10);
      expect(badge.label).toBe("Needs Work");
      expect(badge.icon).toBe("🔻");
      expect(badge.color).toContain("red");
    });
  });

  describe("getMetricConfig", () => {
    it("should return correct config for each metric", () => {
      const ctrConfig = getMetricConfig("ctr");
      expect(ctrConfig.label).toBe("Click-Through Rate");
      expect(ctrConfig.format).toBe("percent");
      expect(ctrConfig.higherIsBetter).toBe(true);

      const cpcConfig = getMetricConfig("cpc");
      expect(cpcConfig.label).toBe("Cost Per Click");
      expect(cpcConfig.format).toBe("currency");
      expect(cpcConfig.higherIsBetter).toBe(false);

      const roasConfig = getMetricConfig("roas");
      expect(roasConfig.label).toBe("Return on Ad Spend");
      expect(roasConfig.format).toBe("ratio");
      expect(roasConfig.higherIsBetter).toBe(true);
    });
  });

  describe("Industry benchmark data integrity", () => {
    const industries: IndustryCategory[] = [
      "ecommerce",
      "home_services",
      "professional_services",
      "healthcare",
      "education",
      "real_estate",
      "saas",
      "retail",
      "hospitality",
      "automotive",
      "general",
    ];

    it("should have benchmarks for all industries", () => {
      industries.forEach(industry => {
        const result = calculateCohortBenchmarks({ ctr: 2.0 }, industry);
        expect(result.industry).toBe(industry);
        expect(result.metrics.length).toBeGreaterThan(0);
      });
    });

    it("should have valid percentile ranges (p25 < median < p75 < p90)", () => {
      industries.forEach(industry => {
        const result = calculateCohortBenchmarks(
          { ctr: 2.0, cvr: 3.0, cpc: 1.0, cpa: 50, roas: 3.0 },
          industry
        );

        result.metrics.forEach(metric => {
          expect(metric.industryP25).toBeLessThan(metric.industryMedian);
          expect(metric.industryMedian).toBeLessThan(metric.industryP75);
          expect(metric.industryP75).toBeLessThan(metric.industryP90);
        });
      });
    });
  });
});

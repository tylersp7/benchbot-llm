/**
 * Unit Tests for Data Readiness Logic (Spec #3: Zero-Lead Handling)
 *
 * REASONING:
 * Tests validate the decision table from Spec #3, ensuring metrics are
 * properly suppressed when sample sizes are insufficient and that
 * safe math utilities prevent misleading KPIs like "$0.00 CPL".
 *
 * TEST COVERAGE:
 * - Safe math utilities (safeDivide, normalizeZero, fmtPercent)
 * - Metric readiness assessment (decision table rules)
 * - Global readiness calculation from warnings
 * - Configuration thresholds
 * - Edge cases and boundary conditions
 */

import {
  safeDivide,
  normalizeZero,
  fmtPercent,
  fmtMoney,
  growthCopy,
  assessMetricReadiness,
  calculateGlobalReadiness,
  enhanceMetricWithReadiness,
  getReadinessBadgeColor,
  getReadinessLabel,
  getReadinessDescription,
  DEFAULT_READINESS_CONFIG,
  type MetricData,
} from "../lib/data-readiness";
import type { ReliabilityWarning, MetricEntry } from "../lib/report-dto";

describe("Safe Math Utilities", () => {
  describe("safeDivide", () => {
    it("should return null when denominator is zero", () => {
      expect(safeDivide(100, 0)).toBeNull();
    });

    it("should return null when denominator is null", () => {
      expect(safeDivide(100, null)).toBeNull();
    });

    it("should return null when numerator is null", () => {
      expect(safeDivide(null, 100)).toBeNull();
    });

    it("should return null when both are null", () => {
      expect(safeDivide(null, null)).toBeNull();
    });

    it("should return correct division result", () => {
      expect(safeDivide(100, 20)).toBe(5);
      expect(safeDivide(10, 3)).toBeCloseTo(3.33333, 5);
    });

    it("should return null for non-finite numbers", () => {
      expect(safeDivide(Infinity, 10)).toBeNull();
      expect(safeDivide(10, Infinity)).toBeNull();
      expect(safeDivide(NaN, 10)).toBeNull();
    });
  });

  describe("normalizeZero", () => {
    it("should normalize near-zero positive values to zero", () => {
      expect(normalizeZero(0.0000001)).toBe(0);
      expect(normalizeZero(1e-7)).toBe(0);
    });

    it("should normalize near-zero negative values to zero", () => {
      expect(normalizeZero(-0.0000001)).toBe(0);
      expect(normalizeZero(-1e-7)).toBe(0);
    });

    it("should not normalize values above epsilon", () => {
      expect(normalizeZero(0.001)).toBe(0.001);
      expect(normalizeZero(-0.001)).toBe(-0.001);
    });

    it("should handle exact zero", () => {
      expect(normalizeZero(0)).toBe(0);
      expect(normalizeZero(-0)).toBe(0);
    });

    it("should normalize non-finite values to zero", () => {
      expect(normalizeZero(Infinity)).toBe(0);
      expect(normalizeZero(-Infinity)).toBe(0);
      expect(normalizeZero(NaN)).toBe(0);
    });

    it("should use custom epsilon", () => {
      expect(normalizeZero(0.01, 0.1)).toBe(0);
      expect(normalizeZero(0.01, 0.001)).toBe(0.01);
    });
  });

  describe("fmtPercent", () => {
    it("should format positive percentages with + sign", () => {
      expect(fmtPercent(0.15)).toBe("+15.0%");
      expect(fmtPercent(0.023)).toBe("+2.3%");
    });

    it("should format negative percentages with − sign (minus, not hyphen)", () => {
      expect(fmtPercent(-0.15)).toBe("−15.0%");
      expect(fmtPercent(-0.023)).toBe("−2.3%");
    });

    it("should format zero as 0.0%", () => {
      expect(fmtPercent(0)).toBe("0.0%");
    });

    it("should normalize near-zero values to 0.0%", () => {
      expect(fmtPercent(0.0000001)).toBe("0.0%");
      expect(fmtPercent(-0.0000001)).toBe("0.0%");
    });

    it("should return em dash for null/undefined", () => {
      expect(fmtPercent(null)).toBe("—");
      expect(fmtPercent(undefined)).toBe("—");
    });

    it("should return em dash for non-finite values", () => {
      expect(fmtPercent(Infinity)).toBe("—");
      expect(fmtPercent(-Infinity)).toBe("—");
      expect(fmtPercent(NaN)).toBe("—");
    });
  });

  describe("fmtMoney", () => {
    it("should format currency values", () => {
      expect(fmtMoney(100)).toBe("$100.00");
      expect(fmtMoney(42.5)).toBe("$42.50");
    });

    it("should format zero correctly", () => {
      expect(fmtMoney(0)).toBe("$0.00");
    });

    it("should return N/A for null/undefined", () => {
      expect(fmtMoney(null)).toBe("N/A");
      expect(fmtMoney(undefined)).toBe("N/A");
    });

    it("should return N/A for non-finite values", () => {
      expect(fmtMoney(Infinity)).toBe("N/A");
      expect(fmtMoney(NaN)).toBe("N/A");
    });
  });

  describe("growthCopy", () => {
    it("should return increasing for positive growth", () => {
      expect(growthCopy(0.15)).toBe("Trend is increasing");
      expect(growthCopy(0.001)).toBe("Trend is increasing");
    });

    it("should return decreasing for negative growth", () => {
      expect(growthCopy(-0.15)).toBe("Trend is decreasing");
      expect(growthCopy(-0.001)).toBe("Trend is decreasing");
    });

    it("should return stable for zero growth", () => {
      expect(growthCopy(0)).toBe("Trend is stable");
    });

    it("should return stable for near-zero growth", () => {
      expect(growthCopy(0.0000001)).toBe("Trend is stable");
      expect(growthCopy(-0.0000001)).toBe("Trend is stable");
      expect(growthCopy(0.0004)).toBe("Trend is stable"); // Below 0.0005 threshold
    });

    it("should return stable for null/undefined", () => {
      expect(growthCopy(null)).toBe("Trend is stable");
      expect(growthCopy(undefined)).toBe("Trend is stable");
    });

    it("should return stable for non-finite values", () => {
      expect(growthCopy(Infinity)).toBe("Trend is stable");
      expect(growthCopy(NaN)).toBe("Trend is stable");
    });
  });
});

describe("Metric Readiness Assessment", () => {
  describe("assessMetricReadiness - Primary Metrics", () => {
    it("should never suppress primary metrics", () => {
      const data: MetricData = {
        leads: 100,
        conversions: 20,
        clicks: 500,
        impressions: 10000,
        spend: 1000,
      };

      ["Spend", "Impressions", "Clicks", "Leads", "Conversions"].forEach(
        metric => {
          const result = assessMetricReadiness(metric, data);
          expect(result.suppressed).toBeFalsy();
          expect(result.readiness).toBe("ready");
        }
      );
    });

    it("should mark Leads as gathering when zero but not suppress", () => {
      const data: MetricData = { leads: 0 };
      const result = assessMetricReadiness("Leads", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(false); // Show "0 Leads"
    });

    it("should mark Conversions as gathering when zero but not suppress", () => {
      const data: MetricData = { conversions: 0 };
      const result = assessMetricReadiness("Conversions", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(false); // Show "0 Conversions"
    });
  });

  describe("assessMetricReadiness - CPL (Cost Per Lead)", () => {
    it("should suppress CPL when leads = 0", () => {
      const data: MetricData = { leads: 0, spend: 1000 };
      const result = assessMetricReadiness("CPL", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering lead data");
    });

    it("should suppress CPL when leads < minLeadsForCPL", () => {
      const data: MetricData = { leads: 3, spend: 1000 };
      const result = assessMetricReadiness("CPL", data);
      expect(result.readiness).toBe("limited");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toContain("Insufficient leads");
      expect(result.suppressedReason).toContain("3 < 5");
    });

    it("should not suppress CPL when leads >= minLeadsForCPL", () => {
      const data: MetricData = { leads: 10, spend: 1000 };
      const result = assessMetricReadiness("CPL", data);
      expect(result.readiness).toBe("ready");
      expect(result.suppressed).toBeUndefined();
    });

    it("should mark CPL as limited when spend < minSpendForEfficiency", () => {
      const data: MetricData = { leads: 10, spend: 50 };
      const result = assessMetricReadiness("CPL", data);
      expect(result.readiness).toBe("limited");
      expect(result.suppressed).toBe(false); // Show value but flag as limited
    });
  });

  describe("assessMetricReadiness - CVR (Conversion Rate)", () => {
    it("should suppress CVR when conversions = 0", () => {
      const data: MetricData = { conversions: 0, clicks: 500 };
      const result = assessMetricReadiness("CVR", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering conversion data");
    });

    it("should suppress CVR when clicks < minClicksForCVR", () => {
      const data: MetricData = { conversions: 10, clicks: 150 };
      const result = assessMetricReadiness("CVR", data);
      expect(result.readiness).toBe("limited");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toContain("Insufficient clicks");
      expect(result.suppressedReason).toContain("150 < 200");
    });

    it("should not suppress CVR when clicks >= minClicksForCVR and conversions >= minConversionsForCVR", () => {
      const data: MetricData = { conversions: 10, clicks: 500 };
      const result = assessMetricReadiness("CVR", data);
      expect(result.readiness).toBe("ready");
      expect(result.suppressed).toBeUndefined();
    });

    it("should mark CVR as limited when conversions < minConversionsForCVR", () => {
      const data: MetricData = { conversions: 3, clicks: 500 };
      const result = assessMetricReadiness("CVR", data);
      expect(result.readiness).toBe("limited");
      expect(result.suppressed).toBe(false); // Show value but flag as limited
    });
  });

  describe("assessMetricReadiness - CPA (Cost Per Acquisition)", () => {
    it("should suppress CPA when conversions = 0", () => {
      const data: MetricData = { conversions: 0, spend: 1000 };
      const result = assessMetricReadiness("CPA", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering conversion data");
    });

    it("should suppress CPA when conversions < minConversionsForCVR", () => {
      const data: MetricData = { conversions: 3, spend: 1000 };
      const result = assessMetricReadiness("CPA", data);
      expect(result.readiness).toBe("limited");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toContain("Insufficient conversions");
    });

    it("should not suppress CPA when conversions sufficient", () => {
      const data: MetricData = { conversions: 10, spend: 1000 };
      const result = assessMetricReadiness("CPA", data);
      expect(result.readiness).toBe("ready");
      expect(result.suppressed).toBeUndefined();
    });
  });

  describe("assessMetricReadiness - CTR/CPC/CPM", () => {
    it("should suppress CTR when clicks = 0", () => {
      const data: MetricData = { clicks: 0, impressions: 1000 };
      const result = assessMetricReadiness("CTR", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering click data");
    });

    it("should suppress CPC when clicks = 0", () => {
      const data: MetricData = { clicks: 0, spend: 100 };
      const result = assessMetricReadiness("CPC", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering click data");
    });

    it("should suppress CPM when impressions = 0", () => {
      const data: MetricData = { impressions: 0, spend: 100 };
      const result = assessMetricReadiness("CPM", data);
      expect(result.readiness).toBe("gathering");
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toBe("Gathering impression data");
    });

    it("should not suppress CTR when clicks > 0", () => {
      const data: MetricData = { clicks: 100, impressions: 1000 };
      const result = assessMetricReadiness("CTR", data);
      expect(result.readiness).toBe("ready");
      expect(result.suppressed).toBeUndefined();
    });
  });

  describe("assessMetricReadiness - Custom Config", () => {
    it("should use custom thresholds", () => {
      const data: MetricData = { leads: 8, spend: 1000 };
      const customConfig = {
        minClicksForCVR: 100,
        minConversionsForCVR: 3,
        minLeadsForCPL: 10, // Custom: require 10 leads
        minLookbackDays: 7,
        minSpendForEfficiency: 100,
      };

      const result = assessMetricReadiness("CPL", data, customConfig);
      expect(result.suppressed).toBe(true);
      expect(result.suppressedReason).toContain("8 < 10");
    });
  });
});

describe("Global Readiness Calculation", () => {
  it("should return ready when no warnings", () => {
    const result = calculateGlobalReadiness([]);
    expect(result).toBe("ready");
  });

  it("should return gathering when critical warnings present", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "NO_LEADS",
        level: "critical",
        message: "No leads recorded",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("gathering");
  });

  it("should return gathering for LOW_CONVERSIONS critical warning", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "LOW_CONVERSIONS",
        level: "critical",
        message: "Too few conversions",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("gathering");
  });

  it("should return limited when caution warnings present", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "LOW_CLICKS",
        level: "caution",
        message: "Click volume below threshold",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("limited");
  });

  it("should return limited for SHORT_WINDOW warning", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "SHORT_WINDOW",
        level: "caution",
        message: "Lookback period too short",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("limited");
  });

  it("should return ready when only info warnings present", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "LOW_CLICKS",
        level: "info",
        message: "Low click volume (info level)",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("ready");
  });

  it("should prioritize critical over caution", () => {
    const warnings: ReliabilityWarning[] = [
      {
        code: "LOW_CLICKS",
        level: "caution",
        message: "Low clicks",
      },
      {
        code: "NO_LEADS",
        level: "critical",
        message: "No leads",
      },
    ];
    const result = calculateGlobalReadiness(warnings);
    expect(result).toBe("gathering");
  });
});

describe("Metric Enhancement", () => {
  it("should enhance metric with readiness data", () => {
    const metric: MetricEntry = {
      label: "CPL",
      current: 50,
      previous: 60,
      pct_change: -0.16667,
    };

    const data: MetricData = {
      leads: 3, // Below threshold
      spend: 1000,
    };

    const enhanced = enhanceMetricWithReadiness(metric, data);
    expect(enhanced.readiness).toBe("limited");
    expect(enhanced.suppressed).toBe(true);
    expect(enhanced.suppressedReason).toContain("Insufficient leads");
  });
});

describe("UI Helper Functions", () => {
  describe("getReadinessBadgeColor", () => {
    it("should return correct colors for each readiness state", () => {
      expect(getReadinessBadgeColor("gathering")).toBe(
        "bg-yellow-100 text-yellow-800"
      );
      expect(getReadinessBadgeColor("limited")).toBe(
        "bg-orange-100 text-orange-800"
      );
      expect(getReadinessBadgeColor("ready")).toBe(
        "bg-green-100 text-green-800"
      );
    });
  });

  describe("getReadinessLabel", () => {
    it("should return correct labels", () => {
      expect(getReadinessLabel("gathering")).toBe("Gathering Data");
      expect(getReadinessLabel("limited")).toBe("Limited Data");
      expect(getReadinessLabel("ready")).toBe("Data Ready");
    });
  });

  describe("getReadinessDescription", () => {
    it("should return appropriate descriptions", () => {
      const gatheringDesc = getReadinessDescription("gathering");
      expect(gatheringDesc).toContain("Insufficient data");
      expect(gatheringDesc).toContain("suppressed");

      const limitedDesc = getReadinessDescription("limited");
      expect(limitedDesc).toContain("Limited data");
      expect(limitedDesc).toContain("caution");

      const readyDesc = getReadinessDescription("ready");
      expect(readyDesc).toContain("Sufficient data");
      expect(readyDesc).toContain("reliable");
    });
  });
});

describe("Configuration", () => {
  it("should export default configuration", () => {
    expect(DEFAULT_READINESS_CONFIG).toEqual({
      minClicksForCVR: 200,
      minConversionsForCVR: 5,
      minLeadsForCPL: 5,
      minLookbackDays: 7,
      minSpendForEfficiency: 100,
    });
  });
});

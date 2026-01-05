/**
 * Comprehensive tests for Data Reliability features
 *
 * Tests the assessReliability function and related reliability warnings
 * according to BenchBot_Data_Reliability.md specification
 */

// Mock database modules to avoid actual database connections during tests
jest.mock("@/lib/server/db");

import { assessReliability } from "@/lib/server/analytics/reliability";
import {
  DEFAULT_RELIABILITY_CONFIG,
  ReliabilityConfig,
  DailyAggregatedRow,
} from "@/lib/server/analytics/types";
import { MetricReliability, ReliabilityWarning } from "../../lib/report-dto";

// Helper types for testing
interface DataWarning {
  type: "low_sample" | "anomaly" | "tracking_issue";
  severity: "high" | "medium" | "low";
  message: string;
  affected_metrics?: string[];
}

// Helper function to create daily data
function createDailyData(
  days: number,
  baseValues: Partial<DailyAggregatedRow> = {}
): DailyAggregatedRow[] {
  const data: DailyAggregatedRow[] = [];
  const today = new Date();

  for (let i = 0; i < days; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() - (days - i - 1));

    data.push({
      Date: date.toISOString().split("T")[0],
      Spend: baseValues.Spend ?? 1000,
      Impressions: baseValues.Impressions ?? 10000,
      Clicks: baseValues.Clicks ?? 250,
      Leads: baseValues.Leads ?? 20,
      Conversions: baseValues.Conversions ?? 10,
      Revenue: baseValues.Revenue ?? 1000,
      CTR: baseValues.CTR ?? 0.025,
      CVR: baseValues.CVR ?? 0.04,
      CPL: baseValues.CPL ?? 50,
      CPA: baseValues.CPA ?? 100,
      CPC: baseValues.CPC ?? 4,
      CPM: baseValues.CPM ?? 100,
    });
  }

  return data;
}

describe("assessReliability", () => {
  describe("LOW_CLICKS warning", () => {
    it("should trigger LOW_CLICKS warning when clicks < minClicks", () => {
      const totals = { Clicks: 150, Conversions: 5, Leads: 10 };
      const daily = createDailyData(7, { Clicks: 150 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      // Check CTR, CVR, CPC metrics have LOW_CLICKS warning
      const ctrReliability = result.metrics["CTR"];
      expect(ctrReliability).toBeDefined();
      expect(ctrReliability.isReliable).toBe(false);

      const lowClicksWarning = ctrReliability.reasons.find(
        w => w.code === "LOW_CLICKS"
      );
      expect(lowClicksWarning).toBeDefined();
      expect(lowClicksWarning?.level).toBe("caution");
      expect(lowClicksWarning?.message).toContain("150");
      expect(lowClicksWarning?.message).toContain("200");
      expect(lowClicksWarning?.details).toEqual({
        clicks: 150,
        minClicks: 200,
      });
    });

    it("should NOT trigger LOW_CLICKS when clicks >= minClicks", () => {
      const totals = { Clicks: 250, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7, { Clicks: 250 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const ctrReliability = result.metrics["CTR"];
      const lowClicksWarning = ctrReliability.reasons.find(
        w => w.code === "LOW_CLICKS"
      );
      expect(lowClicksWarning).toBeUndefined();
    });

    it("should include minSampleNote for CVR when clicks are low", () => {
      const totals = { Clicks: 100, Conversions: 5, Leads: 10 };
      const daily = createDailyData(7, { Clicks: 100 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cvrReliability = result.metrics["CVR"];
      expect(cvrReliability.minSampleNote).toBe(
        `Wait for ≥${config.minClicks} clicks for stable CVR.`
      );
    });
  });

  describe("LOW_CONVERSIONS warning", () => {
    it("should trigger LOW_CONVERSIONS when conversions < minConversions", () => {
      const totals = { Clicks: 300, Conversions: 3, Leads: 10 };
      const daily = createDailyData(7, { Conversions: 3 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cvrReliability = result.metrics["CVR"];
      expect(cvrReliability.isReliable).toBe(false);

      const lowConvWarning = cvrReliability.reasons.find(
        w => w.code === "LOW_CONVERSIONS"
      );
      expect(lowConvWarning).toBeDefined();
      expect(lowConvWarning?.level).toBe("caution");
      expect(lowConvWarning?.message).toContain("Too few conversions");
      expect(lowConvWarning?.message).toContain("5");
      expect(lowConvWarning?.details).toEqual({ conversions: 3 });
    });

    it("should NOT trigger LOW_CONVERSIONS when conversions >= minConversions", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7, { Conversions: 10 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cvrReliability = result.metrics["CVR"];
      const lowConvWarning = cvrReliability.reasons.find(
        w => w.code === "LOW_CONVERSIONS"
      );
      expect(lowConvWarning).toBeUndefined();
    });
  });

  describe("NO_LEADS warning", () => {
    it("should trigger NO_LEADS critical warning when leads === 0", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 0 };
      const daily = createDailyData(7, { Leads: 0 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cplReliability = result.metrics["CPL"];
      expect(cplReliability.isReliable).toBe(false);

      const noLeadsWarning = cplReliability.reasons.find(
        w => w.code === "NO_LEADS"
      );
      expect(noLeadsWarning).toBeDefined();
      expect(noLeadsWarning?.level).toBe("critical");
      expect(noLeadsWarning?.message).toContain("no leads recorded");
      expect(cplReliability.minSampleNote).toContain(
        "Capture at least one lead"
      );
    });

    it("should NOT trigger NO_LEADS when leads > 0", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 5 };
      const daily = createDailyData(7, { Leads: 5 / 7 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cplReliability = result.metrics["CPL"];
      const noLeadsWarning = cplReliability.reasons.find(
        w => w.code === "NO_LEADS"
      );
      expect(noLeadsWarning).toBeUndefined();
    });
  });

  describe("SHORT_WINDOW warning", () => {
    it("should trigger SHORT_WINDOW info warning when lookback < minWindowDays", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(5); // Only 5 days of data
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG; // minWindowDays: 7

      const result = assessReliability(totals, daily, dataWarnings, config);

      expect(result.globalWarnings.length).toBeGreaterThan(0);
      const shortWindowWarning = result.globalWarnings.find(
        w => w.code === "SHORT_WINDOW"
      );
      expect(shortWindowWarning).toBeDefined();
      expect(shortWindowWarning?.level).toBe("info");
      expect(shortWindowWarning?.message).toContain("Short analysis window");
      expect(shortWindowWarning?.details).toEqual({ lookbackDays: 5 });
    });

    it("should NOT trigger SHORT_WINDOW when lookback >= minWindowDays", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(10); // 10 days of data
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const shortWindowWarning = result.globalWarnings.find(
        w => w.code === "SHORT_WINDOW"
      );
      expect(shortWindowWarning).toBeUndefined();
    });
  });

  describe("DATA_GAP warning", () => {
    it("should trigger DATA_GAP warning when missing > 1 day", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      // Create data with gaps
      const daily: DailyAggregatedRow[] = [
        ...createDailyData(3, { Clicks: 100 }),
        // 3 days missing here
        ...createDailyData(3, { Clicks: 100 }).map(d => {
          const date = new Date(d.Date);
          date.setDate(date.getDate() + 6); // Skip 3 days
          return { ...d, Date: date.toISOString().split("T")[0] };
        }),
      ];
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      expect(result.globalWarnings.length).toBeGreaterThan(0);
      const dataGapWarning = result.globalWarnings.find(
        w => w.code === "DATA_GAP"
      );
      expect(dataGapWarning).toBeDefined();
      expect(dataGapWarning?.level).toBe("caution");
      expect(dataGapWarning?.message).toContain("Missing");
      expect(dataGapWarning?.message).toContain("trend may be distorted");
    });

    it("should NOT trigger DATA_GAP when data is continuous", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const dataGapWarning = result.globalWarnings.find(
        w => w.code === "DATA_GAP"
      );
      expect(dataGapWarning).toBeUndefined();
    });
  });

  describe("OUTLIER_VARIANCE warning", () => {
    it("should trigger OUTLIER_VARIANCE for CTR when unusual variance detected", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      // Create data with one extreme outlier in CTR
      const daily = createDailyData(10, { CTR: 0.02 });
      daily[9].CTR = 0.15; // Massive spike
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const ctrReliability = result.metrics["CTR"];
      const varianceWarning = ctrReliability.reasons.find(
        w => w.code === "OUTLIER_VARIANCE"
      );
      expect(varianceWarning).toBeDefined();
      expect(varianceWarning?.level).toBe("caution");
      expect(varianceWarning?.message).toContain("Unusual fluctuation");
    });

    it("should trigger OUTLIER_VARIANCE for CVR when unusual variance detected", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      // Create data with one extreme outlier in CVR
      const daily = createDailyData(10, { CVR: 0.03 });
      daily[9].CVR = 0.25; // Massive spike
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const cvrReliability = result.metrics["CVR"];
      const varianceWarning = cvrReliability.reasons.find(
        w => w.code === "OUTLIER_VARIANCE"
      );
      expect(varianceWarning).toBeDefined();
      expect(varianceWarning?.level).toBe("caution");
    });
  });

  describe("EXTERNAL_EVENT warning", () => {
    it("should trigger EXTERNAL_EVENT info warning when external events present", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;
      const externalEvents = ["Black Friday Sale", "Product Launch"];

      const result = assessReliability(
        totals,
        daily,
        dataWarnings,
        config,
        externalEvents
      );

      expect(result.globalWarnings.length).toBeGreaterThan(0);
      const eventWarning = result.globalWarnings.find(
        w => w.code === "EXTERNAL_EVENT"
      );
      expect(eventWarning).toBeDefined();
      expect(eventWarning?.level).toBe("info");
      expect(eventWarning?.message).toContain("external events");
      expect(eventWarning?.details).toEqual({ events: externalEvents });
    });

    it("should NOT trigger EXTERNAL_EVENT when no external events", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config, []);

      const eventWarning = result.globalWarnings.find(
        w => w.code === "EXTERNAL_EVENT"
      );
      expect(eventWarning).toBeUndefined();
    });
  });

  describe("TRACKING_SUSPECT warning", () => {
    it("should trigger TRACKING_SUSPECT critical warning when tracking issues detected", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [
        {
          type: "tracking_issue",
          severity: "high",
          message: "Conversion tracking anomaly detected",
          affected_metrics: ["Conversions", "CVR"],
        },
      ];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      expect(result.globalWarnings.length).toBeGreaterThan(0);
      const trackingWarning = result.globalWarnings.find(
        w => w.code === "TRACKING_SUSPECT"
      );
      expect(trackingWarning).toBeDefined();
      expect(trackingWarning?.level).toBe("critical");
      expect(trackingWarning?.message).toContain("Tracking anomaly");
      expect(trackingWarning?.message).toContain("verify pixel/UTM");
    });

    it("should NOT trigger TRACKING_SUSPECT when no tracking issues", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const trackingWarning = result.globalWarnings.find(
        w => w.code === "TRACKING_SUSPECT"
      );
      expect(trackingWarning).toBeUndefined();
    });
  });

  describe("Multiple warnings", () => {
    it("should combine multiple reliability issues correctly", () => {
      const totals = { Clicks: 50, Conversions: 2, Leads: 0 }; // Low clicks, low conversions, no leads
      const daily = createDailyData(4); // Short window (< 7 days)
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      // CVR should have LOW_CLICKS and LOW_CONVERSIONS
      const cvrReliability = result.metrics["CVR"];
      expect(cvrReliability.isReliable).toBe(false);
      expect(cvrReliability.reasons.length).toBeGreaterThan(2); // Should have multiple warnings

      const lowClicksWarning = cvrReliability.reasons.find(
        w => w.code === "LOW_CLICKS"
      );
      const lowConvWarning = cvrReliability.reasons.find(
        w => w.code === "LOW_CONVERSIONS"
      );
      const shortWindowWarning = cvrReliability.reasons.find(
        w => w.code === "SHORT_WINDOW"
      );

      expect(lowClicksWarning).toBeDefined();
      expect(lowConvWarning).toBeDefined();
      expect(shortWindowWarning).toBeDefined();

      // CPL should have NO_LEADS
      const cplReliability = result.metrics["CPL"];
      const noLeadsWarning = cplReliability.reasons.find(
        w => w.code === "NO_LEADS"
      );
      expect(noLeadsWarning).toBeDefined();

      // Global warnings should include SHORT_WINDOW
      expect(result.globalWarnings.length).toBeGreaterThan(0);
    });

    it("should deduplicate warnings correctly", () => {
      const totals = { Clicks: 100, Conversions: 3, Leads: 5 };
      const daily = createDailyData(5); // Triggers SHORT_WINDOW for all metrics
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      // Count how many times SHORT_WINDOW appears in global warnings
      const shortWindowWarnings = result.globalWarnings.filter(
        w => w.code === "SHORT_WINDOW"
      );
      expect(shortWindowWarnings.length).toBe(1); // Should be deduplicated
    });
  });

  describe("Reliability isReliable flag", () => {
    it("should mark metrics as reliable when no warnings", () => {
      const totals = { Clicks: 500, Conversions: 50, Leads: 40 }; // All above thresholds
      const daily = createDailyData(10); // Sufficient data
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const ctrReliability = result.metrics["CTR"];
      const cvrReliability = result.metrics["CVR"];
      const cplReliability = result.metrics["CPL"];

      expect(ctrReliability.isReliable).toBe(true);
      expect(cvrReliability.isReliable).toBe(true);
      expect(cplReliability.isReliable).toBe(true);
      expect(ctrReliability.reasons.length).toBe(0);
    });

    it("should mark metrics as unreliable when warnings present", () => {
      const totals = { Clicks: 50, Conversions: 2, Leads: 1 }; // Below thresholds
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      const ctrReliability = result.metrics["CTR"];
      const cvrReliability = result.metrics["CVR"];

      expect(ctrReliability.isReliable).toBe(false);
      expect(cvrReliability.isReliable).toBe(false);
    });
  });

  describe("Custom reliability config", () => {
    it("should respect custom minClicks threshold", () => {
      const totals = { Clicks: 150, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const customConfig: ReliabilityConfig = {
        minClicks: 100, // Lower threshold
        minConversions: 5,
        minWindowDays: 7,
      };

      const result = assessReliability(
        totals,
        daily,
        dataWarnings,
        customConfig
      );

      const ctrReliability = result.metrics["CTR"];
      const lowClicksWarning = ctrReliability.reasons.find(
        w => w.code === "LOW_CLICKS"
      );
      expect(lowClicksWarning).toBeUndefined(); // Should not trigger with lower threshold
    });

    it("should respect custom minConversions threshold", () => {
      const totals = { Clicks: 300, Conversions: 8, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const customConfig: ReliabilityConfig = {
        minClicks: 200,
        minConversions: 10, // Higher threshold
        minWindowDays: 7,
      };

      const result = assessReliability(
        totals,
        daily,
        dataWarnings,
        customConfig
      );

      const cvrReliability = result.metrics["CVR"];
      const lowConvWarning = cvrReliability.reasons.find(
        w => w.code === "LOW_CONVERSIONS"
      );
      expect(lowConvWarning).toBeDefined(); // Should trigger with higher threshold
      expect(lowConvWarning?.details).toEqual({ conversions: 8 });
    });

    it("should respect custom minWindowDays threshold", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(5);
      const dataWarnings: DataWarning[] = [];
      const customConfig: ReliabilityConfig = {
        minClicks: 200,
        minConversions: 5,
        minWindowDays: 3, // Lower threshold
      };

      const result = assessReliability(
        totals,
        daily,
        dataWarnings,
        customConfig
      );

      const shortWindowWarning = result.globalWarnings.find(
        w => w.code === "SHORT_WINDOW"
      );
      expect(shortWindowWarning).toBeUndefined(); // Should not trigger with lower threshold
    });
  });

  describe("Edge cases", () => {
    it("should handle empty daily data gracefully", () => {
      const totals = { Clicks: 0, Conversions: 0, Leads: 0 };
      const daily: DailyAggregatedRow[] = [];
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      expect(result.metrics).toBeDefined();
      expect(result.globalWarnings).toBeDefined();
    });

    it("should handle zero values in totals", () => {
      const totals = { Clicks: 0, Conversions: 0, Leads: 0 };
      const daily = createDailyData(7, { Clicks: 0, Conversions: 0, Leads: 0 });
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      const result = assessReliability(totals, daily, dataWarnings, config);

      // Should trigger multiple warnings for low data
      const ctrReliability = result.metrics["CTR"];
      const cplReliability = result.metrics["CPL"];

      expect(ctrReliability.isReliable).toBe(false);
      expect(cplReliability.isReliable).toBe(false);
    });

    it("should handle undefined external events", () => {
      const totals = { Clicks: 300, Conversions: 10, Leads: 15 };
      const daily = createDailyData(7);
      const dataWarnings: DataWarning[] = [];
      const config: ReliabilityConfig = DEFAULT_RELIABILITY_CONFIG;

      // Pass undefined external events (default parameter)
      const result = assessReliability(totals, daily, dataWarnings, config);

      expect(result.globalWarnings).toBeDefined();
      const eventWarning = result.globalWarnings.find(
        w => w.code === "EXTERNAL_EVENT"
      );
      expect(eventWarning).toBeUndefined();
    });
  });
});

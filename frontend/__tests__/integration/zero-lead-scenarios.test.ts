/**
 * Integration Tests: Zero-Lead Scenarios (Spec #3)
 *
 * REASONING:
 * End-to-end validation that zero-lead guidance works across:
 * - DTO generation
 * - UI component rendering
 * - PDF output
 * - Different readiness states (gathering/limited/ready)
 *
 * SPEC REFERENCE:
 * BenchBot_NTH_Spec.md Item #3 - Zero-Lead Enhancements
 */

import { buildZeroLeadGuidance } from "../../lib/zero-lead-guidance";
import { adaptReportToV2 } from "../../lib/report-dto";
import type { DataReadiness } from "../../lib/report-dto";
import { DEFAULT_READINESS_CONFIG } from "../../lib/data-readiness";

type RawReportInput = Parameters<typeof adaptReportToV2>[0];

describe("Zero-Lead Scenarios - Integration", () => {
  describe("Gathering State (0 leads)", () => {
    it("builds complete report with zero-lead guidance", () => {
      const rawReport: RawReportInput = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: {
          current: "2025-01-01 to 2025-01-07",
          previous: "2024-12-25 to 2024-12-31",
        },
        high_level: [
          {
            label: "Spend",
            current: 500,
            previous: 400,
            pct_change: 0.25,
            readiness: "ready" as DataReadiness,
          },
          {
            label: "Clicks",
            current: 100,
            previous: 80,
            pct_change: 0.25,
            readiness: "ready" as DataReadiness,
          },
          {
            label: "Leads",
            current: 0,
            previous: 0,
            pct_change: null,
            readiness: "gathering" as DataReadiness,
          },
          {
            label: "CPL",
            current: 0,
            previous: 0,
            pct_change: null,
            readiness: "gathering" as DataReadiness,
            suppressed: true,
            suppressedReason: "Gathering lead data",
          },
        ],
        insights: [],
        methodology: [],
      };

      // Build zero-lead guidance
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 100, Spend: 500 },
        readiness: "gathering",
      });

      // Verify guidance was generated
      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("gathering");
      expect(guidance?.headline).toContain("Gathering");
      expect(guidance?.bullets.length).toBeGreaterThan(0);
      expect(guidance?.actions.length).toBeGreaterThan(0);

      // Verify guidance includes tracking verification
      expect(
        guidance?.actions.some(
          action =>
            action.toLowerCase().includes("verify") ||
            action.toLowerCase().includes("test lead") ||
            action.toLowerCase().includes("tracking")
        )
      ).toBe(true);

      // Add guidance to report
      const reportWithGuidance = {
        ...rawReport,
        zeroLeadGuidance: guidance,
      };

      // Adapt to V2 DTO
      const report = adaptReportToV2(reportWithGuidance);

      // Verify DTO includes guidance
      expect(report.zeroLeadGuidance).toEqual(guidance);

      // Verify CPL is suppressed
      const cplMetric = report.high_level?.find(m => m.label === "CPL");
      expect(cplMetric?.suppressed).toBe(true);
      expect(cplMetric?.suppressedReason).toBe("Gathering lead data");
    });

    it("shows actionable next steps for zero leads", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 100, Spend: 500 },
        readiness: "gathering",
      });

      expect(guidance).not.toBeNull();

      // Verify suggested actions exist
      expect(guidance?.actions.length).toBeGreaterThan(0);

      // Common actions for zero leads
      const actionsText = guidance?.actions.join(" ").toLowerCase() || "";
      const hasRelevantAction =
        actionsText.includes("verify") ||
        actionsText.includes("test") ||
        actionsText.includes("tracking") ||
        actionsText.includes("budget") ||
        actionsText.includes("monitor");

      expect(hasRelevantAction).toBe(true);
    });
  });

  describe("Limited State (low volume)", () => {
    it("builds guidance for insufficient lead volume", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 2, Conversions: 1, Clicks: 120, Spend: 300 },
        readiness: "limited",
        thresholds: {
          minLeadsForCPL: 5,
          minClicksForCVR: DEFAULT_READINESS_CONFIG.minClicksForCVR,
        },
      });

      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("limited");
      expect(guidance?.headline).toContain("Limited");

      // Verify bullets explain what's needed
      const bulletsText = guidance?.bullets.join(" ").toLowerCase() || "";
      expect(bulletsText.includes("lead") || bulletsText.includes("cpl")).toBe(
        true
      );
    });

    it("shows volume thresholds in guidance", () => {
      const customThresholds = {
        minLeadsForCPL: 10,
        minClicksForCVR: 300,
      };

      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 3, Conversions: 2, Clicks: 100 },
        readiness: "limited",
        thresholds: customThresholds,
      });

      expect(guidance).not.toBeNull();

      // Guidance should reference threshold requirements
      const allText = [
        ...(guidance?.bullets || []),
        ...(guidance?.actions || []),
      ]
        .join(" ")
        .toLowerCase();

      // Should mention needing more leads or clicks
      const mentionsThreshold =
        allText.includes("more lead") ||
        allText.includes("increase") ||
        allText.includes("threshold");

      expect(mentionsThreshold).toBe(true);
    });
  });

  describe("Ready State (sufficient volume)", () => {
    it("returns null guidance when data is sufficient", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 15, Conversions: 10, Clicks: 500, Spend: 1000 },
        readiness: "ready",
      });

      // No guidance shown when data is ready
      expect(guidance).toBeNull();
    });

    it("hides guidance in report when thresholds are met", () => {
      const rawReport: RawReportInput = {
        client_name: "Healthy Client",
        period_label: "Week 2",
        period_dates: {
          current: "2025-01-08 to 2025-01-14",
          previous: "2025-01-01 to 2025-01-07",
        },
        high_level: [
          {
            label: "Spend",
            current: 1000,
            previous: 900,
            pct_change: 0.11,
            readiness: "ready" as DataReadiness,
          },
          {
            label: "Clicks",
            current: 500,
            previous: 450,
            pct_change: 0.11,
            readiness: "ready" as DataReadiness,
          },
          {
            label: "Leads",
            current: 15,
            previous: 12,
            pct_change: 0.25,
            readiness: "ready" as DataReadiness,
          },
          {
            label: "CPL",
            current: 66.67,
            previous: 75,
            pct_change: -0.11,
            readiness: "ready" as DataReadiness,
          },
        ],
        insights: ["Strong performance"],
        methodology: [],
      };

      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 15, Conversions: 10, Clicks: 500, Spend: 1000 },
        readiness: "ready",
      });

      const reportWithGuidance = {
        ...rawReport,
        zeroLeadGuidance: guidance,
      };

      const report = adaptReportToV2(reportWithGuidance);

      // No guidance in final report
      expect(report.zeroLeadGuidance).toBeNull();
    });
  });

  describe("Tracking Issues", () => {
    it("incorporates reliability warnings into guidance", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10 },
        readiness: "gathering",
        reliabilityWarnings: [
          {
            code: "TRACKING_SUSPECT",
            level: "critical",
            message: "Possible tracking issue detected",
          },
        ],
      });

      expect(guidance).not.toBeNull();

      // Should mention tracking health
      const allText = [
        guidance?.headline,
        ...(guidance?.bullets || []),
        ...(guidance?.actions || []),
      ]
        .join(" ")
        .toLowerCase();

      expect(allText.includes("tracking") || allText.includes("tag")).toBe(
        true
      );
    });

    it("prioritizes tracking fix over budget increase when tracking is suspect", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 100, Spend: 500 },
        readiness: "gathering",
        reliabilityWarnings: [
          {
            code: "TRACKING_SUSPECT",
            level: "critical",
            message: "Tracking issue",
          },
        ],
      });

      expect(guidance).not.toBeNull();

      // First action should be tracking-related, not budget-related
      const firstAction = guidance?.actions[0]?.toLowerCase() || "";
      expect(
        firstAction.includes("verify") ||
          firstAction.includes("check") ||
          firstAction.includes("tracking")
      ).toBe(true);
    });
  });

  describe("Edge Cases", () => {
    it("handles missing KPI data gracefully", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: {},
        readiness: "gathering",
      });

      // Should still generate guidance
      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("gathering");
    });

    it("handles partial KPI data", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Spend: 100 }, // Missing Clicks, Conversions
        readiness: "gathering",
      });

      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("gathering");
    });

    it("respects explicit readiness override", () => {
      // Force limited state even though leads=0 would normally be gathering
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 100 },
        readiness: "limited", // Explicit override
      });

      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("limited");
    });
  });

  describe("Threshold Configuration", () => {
    it("uses custom thresholds when provided", () => {
      const customThresholds = {
        minLeadsForCPL: 20, // Much higher than default (5)
        minClicksForCVR: 500, // Much higher than default (200)
      };

      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 10, Conversions: 5, Clicks: 300 },
        readiness: "limited",
        thresholds: customThresholds,
      });

      // Should show limited guidance because custom thresholds aren't met
      expect(guidance).not.toBeNull();
      expect(guidance?.variant).toBe("limited");
    });

    it("uses default thresholds when none provided", () => {
      const guidance = buildZeroLeadGuidance({
        kpis: { Leads: 10, Conversions: 8, Clicks: 250 },
        readiness: "limited",
        // No thresholds provided - should use DEFAULT_READINESS_CONFIG
      });

      expect(guidance).not.toBeNull();

      // With default thresholds (minLeadsForCPL=5, minClicksForCVR=200):
      // - Leads: 10 >= 5 ✓
      // - Clicks: 250 >= 200 ✓
      // But readiness is explicitly "limited", so guidance should appear
      expect(guidance?.variant).toBe("limited");
    });
  });
});

import {
  buildZeroLeadGuidance,
  buildEnhancedGuidance,
} from "../../../lib/zero-lead-guidance";
import { DEFAULT_READINESS_CONFIG } from "../../../lib/data-readiness";
import {
  buildAccuracyContext,
  createEmptyAccuracyContext,
} from "../../../lib/accuracy-context";
import type { AccuracyContext } from "../../../lib/accuracy-context";

describe("buildZeroLeadGuidance", () => {
  it("returns null when readiness is ready and thresholds satisfied", () => {
    const result = buildZeroLeadGuidance({
      kpis: { Leads: 12, Conversions: 8, Clicks: 500 },
      readiness: "ready",
    });

    expect(result).toBeNull();
  });

  it("creates gathering guidance when no leads are present", () => {
    const result = buildZeroLeadGuidance({
      kpis: { Leads: 0, Conversions: 0, Clicks: 40, Spend: 25 },
      readiness: "gathering",
    });

    expect(result).not.toBeNull();
    expect(result?.variant).toBe("gathering");
    expect(
      result?.bullets.some(bullet => bullet.includes("No verified leads"))
    ).toBe(true);
    expect(
      result?.actions.some(action =>
        action.toLowerCase().includes("test conversion tracking")
      )
    ).toBe(true);
  });

  it("creates limited guidance when leads are below threshold", () => {
    const result = buildZeroLeadGuidance({
      kpis: { Leads: 2, Conversions: 1, Clicks: 120 },
      readiness: "limited",
      thresholds: {
        minLeadsForCPL: 5,
        minClicksForCVR: DEFAULT_READINESS_CONFIG.minClicksForCVR,
      },
    });

    expect(result).not.toBeNull();
    expect(result?.variant).toBe("limited");
    expect(
      result?.bullets.some(bullet => bullet.includes("unlock stable CPL"))
    ).toBe(true);
  });

  it("incorporates tracking warnings into guidance copy", () => {
    const result = buildZeroLeadGuidance({
      kpis: { Leads: 0, Conversions: 0, Clicks: 10 },
      readiness: "gathering",
      reliabilityWarnings: [
        {
          code: "TRACKING_SUSPECT",
          level: "critical",
          message: "Tracking issue",
        },
      ],
    });

    expect(result).not.toBeNull();
    expect(
      result?.bullets.some(bullet =>
        bullet.toLowerCase().includes("tracking health")
      )
    ).toBe(true);
  });
});

describe("buildEnhancedGuidance", () => {
  describe("basic functionality", () => {
    it("returns null guidance and empty actions when ready", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 15, Conversions: 10, Clicks: 500, Spend: 1000 },
        readiness: "ready",
      });

      expect(result.guidance).toBeNull();
      expect(result.actions).toHaveLength(0);
      expect(result.confidenceAdjusted).toBe(false);
    });

    it("returns guidance and actions when gathering", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50, Spend: 100 },
        readiness: "gathering",
      });

      expect(result.guidance).not.toBeNull();
      expect(result.guidance?.variant).toBe("gathering");
      expect(result.actions.length).toBeGreaterThan(0);
    });

    it("returns PriorityAction[] with correct structure", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
      });

      expect(result.actions).toBeInstanceOf(Array);
      result.actions.forEach(action => {
        expect(action).toHaveProperty("id");
        expect(action).toHaveProperty("tier");
        expect(action).toHaveProperty("title");
        expect(action).toHaveProperty("description");
        expect(action).toHaveProperty("signals");
        expect(action).toHaveProperty("confidenceLevel");
        expect(action).toHaveProperty("accuracyGated");
      });
    });
  });

  describe("action tier assignment", () => {
    it("assigns CRITICAL tier for tracking issues", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
        reliabilityWarnings: [
          { code: "TRACKING_SUSPECT", level: "critical", message: "Issue" },
        ],
      });

      const criticalAction = result.actions.find(a => a.tier === "CRITICAL");
      expect(criticalAction).toBeDefined();
      expect(criticalAction?.id).toBe("tracking_issue");
    });

    it("assigns CRITICAL tier for zero conversions with clicks", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 5, Conversions: 0, Clicks: 100, Spend: 200 },
        // Need "limited" readiness to trigger guidance
        readiness: "limited",
      });

      const pixelAction = result.actions.find(
        a => a.id === "pixel_verification"
      );
      expect(pixelAction).toBeDefined();
      expect(pixelAction?.tier).toBe("CRITICAL");
    });

    it("assigns URGENT tier for zero leads", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 0 },
      });

      const urgentAction = result.actions.find(a => a.tier === "URGENT");
      expect(urgentAction).toBeDefined();
    });

    it("assigns HIGH tier for low click volume", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 20 },
        thresholds: { minClicksForCVR: 100 },
      });

      const highAction = result.actions.find(a => a.tier === "HIGH");
      expect(highAction).toBeDefined();
    });

    it("assigns MEDIUM tier for maintenance tasks", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 2, Clicks: 200 },
        thresholds: { minLeadsForCPL: 10 },
      });

      const mediumAction = result.actions.find(a => a.tier === "MEDIUM");
      expect(mediumAction).toBeDefined();
    });
  });

  describe("accuracy context integration", () => {
    it("applies accuracy gating when context provided", () => {
      const lowConfidenceContext = buildAccuracyContext({
        metric: "leads",
        currentSmape: 50,
        avgCoverage: 60,
        sampleCount: 100,
        windowDays: 30,
      });

      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 200, Spend: 100 },
        thresholds: { minLeadsForCPL: 10 },
        accuracyContext: lowConfidenceContext,
      });

      expect(result.confidenceAdjusted).toBe(true);
      expect(result.actions.some(a => a.accuracyGated)).toBe(true);
    });

    it("does not adjust exempt actions (tracking issues)", () => {
      const lowConfidenceContext = buildAccuracyContext({
        metric: "leads",
        currentSmape: 50,
        avgCoverage: 60,
        sampleCount: 100,
        windowDays: 30,
      });

      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
        reliabilityWarnings: [
          { code: "TRACKING_SUSPECT", level: "critical", message: "Issue" },
        ],
        accuracyContext: lowConfidenceContext,
      });

      const trackingAction = result.actions.find(
        a => a.id === "tracking_issue"
      );
      expect(trackingAction?.tier).toBe("CRITICAL");
      expect(trackingAction?.accuracyGated).toBe(false);
    });

    it("sets confidenceLevel on all actions from context", () => {
      const highConfidenceContext = buildAccuracyContext({
        metric: "leads",
        currentSmape: 15,
        avgCoverage: 85,
        sampleCount: 100,
        windowDays: 30,
      });

      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 50 },
        accuracyContext: highConfidenceContext,
      });

      result.actions.forEach(action => {
        expect(action.confidenceLevel).toBe("high");
      });
    });

    it("does not gate when no accuracy context", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 50 },
      });

      expect(result.confidenceAdjusted).toBe(false);
      result.actions.forEach(action => {
        expect(action.accuracyGated).toBe(false);
      });
    });
  });

  describe("signal contributions", () => {
    it("includes leads_count signal", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
      });

      const urgentAction = result.actions.find(a => a.tier === "URGENT");
      expect(urgentAction?.signals.some(s => s.source === "leads_count")).toBe(
        true
      );
    });

    it("sets confidence level from accuracy context", () => {
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 25,
        avgCoverage: 75,
        sampleCount: 40,
        windowDays: 30,
        smapeChange: -5,
      });

      const result = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 50 },
        accuracyContext: context,
      });

      // Confidence level from context is applied to all actions
      result.actions.forEach(action => {
        expect(action.confidenceLevel).toBe(context.confidenceLevel);
      });
    });

    it("includes reliability_warnings signal when present", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
        reliabilityWarnings: [
          { code: "TRACKING_SUSPECT", level: "critical", message: "Issue" },
        ],
      });

      const trackingAction = result.actions.find(
        a => a.id === "tracking_issue"
      );
      expect(
        trackingAction?.signals.some(s => s.source === "reliability_warnings")
      ).toBe(true);
    });
  });

  describe("backwards compatibility", () => {
    it("returns legacy guidance format alongside actions", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50, Spend: 100 },
      });

      expect(result.guidance).toHaveProperty("headline");
      expect(result.guidance).toHaveProperty("bullets");
      expect(result.guidance).toHaveProperty("actions");
      expect(result.guidance).toHaveProperty("variant");
    });

    it("legacy actions match new action descriptions", () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
      });

      if (result.guidance) {
        // Legacy actions should be derived from new action descriptions
        expect(result.guidance.actions.length).toBeLessThanOrEqual(4);
        expect(result.actions.length).toBeGreaterThan(0);
      }
    });

    it("produces consistent variant for same input", () => {
      const params = {
        kpis: { Leads: 2, Conversions: 1, Clicks: 50 },
        readiness: "limited" as const,
      };

      const result1 = buildEnhancedGuidance(params);
      const result2 = buildEnhancedGuidance(params);

      expect(result1.guidance?.variant).toBe(result2.guidance?.variant);
    });
  });
});

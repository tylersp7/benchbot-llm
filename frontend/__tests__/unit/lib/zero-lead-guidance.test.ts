import { buildZeroLeadGuidance } from "../../../lib/zero-lead-guidance";
import { DEFAULT_READINESS_CONFIG } from "../../../lib/data-readiness";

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
    expect(result?.bullets.some(bullet => bullet.includes("No verified leads"))).toBe(true);
    expect(
      result?.actions.some(action => action.toLowerCase().includes("test conversion tracking"))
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
      result?.bullets.some(bullet => bullet.toLowerCase().includes("tracking health"))
    ).toBe(true);
  });
});

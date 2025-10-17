import { computeConfidence, ConfidenceInputs } from "../../lib/confidence";

describe("computeConfidence", () => {
  const baseInputs: ConfidenceInputs = {
    kpis: { clicks: 500 },
    accuracy: { smape: 0.15, coverage: 0.7 },
    dq: [],
  };

  it("returns higher adjusted confidence when metrics are healthy", () => {
    const result = computeConfidence(baseInputs);
    expect(result.base).toBeGreaterThan(70);
    expect(result.adjusted).toBeGreaterThanOrEqual(result.base);
    expect(result.reasons).toContain("Recent forecast sMAPE 15%");
  });

  it("penalizes low clicks and data quality flags", () => {
    const result = computeConfidence({
      kpis: { clicks: 75 },
      accuracy: { smape: 0.5, coverage: 0.4 },
      dq: [{ severity: "warn" }, { severity: "block" }],
    });

    expect(result.adjusted).toBeLessThan(60);
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Low clicks"),
        "Critical data quality issue",
      ])
    );
  });
});

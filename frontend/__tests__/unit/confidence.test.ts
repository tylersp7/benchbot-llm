jest.mock("../../lib/telemetry", () => ({
  emitTelemetry: jest.fn(),
}));

import { emitTelemetry } from "../../lib/telemetry";
import { computeConfidence, ConfidenceInputs } from "../../lib/confidence";

describe("computeConfidence", () => {
  const mockEmitTelemetry = emitTelemetry as jest.Mock;

  beforeEach(() => {
    mockEmitTelemetry.mockClear();
  });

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
    expect(mockEmitTelemetry).not.toHaveBeenCalled();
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
    expect(mockEmitTelemetry).not.toHaveBeenCalled();
  });

  it("emits telemetry when adjustments occur and context is provided", () => {
    computeConfidence({
      kpis: { clicks: 20 },
      accuracy: { smape: 0.5, coverage: 0.4 },
      dq: [{ severity: "warn" }, { severity: "block" }, { severity: "block" }],
      telemetryContext: {
        orgId: "org_1",
        metric: "leads",
        periodStart: new Date("2025-02-01"),
        periodEnd: "2025-02-07",
      },
    });

    expect(mockEmitTelemetry).toHaveBeenCalledTimes(1);
    const [event, payload] = mockEmitTelemetry.mock.calls[0];
    expect(event).toBe("confidence_adjusted");
    expect(payload).toMatchObject({
      orgId: "org_1",
      metric: "leads",
      periodEnd: "2025-02-07",
    });
    expect(payload.base).toEqual(expect.any(Number));
    expect(payload.adjusted).toEqual(expect.any(Number));
    expect(payload.delta).toEqual(expect.any(Number));
  });
});

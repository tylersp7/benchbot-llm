import { describe, expect, it } from "@jest/globals";
import { ensureNumber, guardReportDTO } from "../../../lib/validation";

describe("ensureNumber", () => {
  it("returns parsed numbers", () => {
    expect(ensureNumber(5, "value")).toBe(5);
    expect(ensureNumber("3.14", "pi")).toBeCloseTo(3.14);
  });

  it("throws for invalid inputs", () => {
    expect(() => ensureNumber(undefined, "missing")).toThrow(
      "missing or invalid"
    );
  });
});

describe("guardReportDTO", () => {
  const baseReport = {
    client_name: "Client",
    period_dates: { current: "2025-01-07", previous: "2024-12-31" },
    high_level: [{ label: "Spend", current: 100, previous: 90 }],
  };

  it("accepts a valid report", () => {
    expect(() => guardReportDTO(baseReport)).not.toThrow();
  });

  it("rejects reports missing high level metrics", () => {
    expect(() => guardReportDTO({ ...baseReport, high_level: [] })).toThrow(
      "high_level metrics missing"
    );
  });

  it("rejects invalid metric values", () => {
    const invalid = {
      ...baseReport,
      high_level: [{ label: "Spend", current: "NaN", previous: 10 }],
    };
    expect(() => guardReportDTO(invalid)).toThrow(
      "high_level[0].current missing or invalid"
    );
  });
});

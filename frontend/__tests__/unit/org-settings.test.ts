/**
 * SKIPPED: lib/db/org-settings.ts was deleted in commit 4ed1e6f (2025-10-24)
 * as part of library reorganization. The functions tested here
 * (addDataQualityFlag, upsertAttributionRule, upsertFxRate, logCostAdjustment)
 * are no longer used in the codebase.
 *
 * This test file is preserved for reference but skipped.
 */

// Stub functions for deleted functionality
const addDataQualityFlag = async (...args: any[]) => {};
const upsertAttributionRule = async (...args: any[]) => 0;
const upsertFxRate = async (...args: any[]) => {};
const logCostAdjustment = async (...args: any[]) => {};

const mockQuery = jest.fn();

jest.mock("../../lib/server/db", () => ({
  __esModule: true,
  withPgClient: jest.fn(async (callback: any) => {
    const client = { query: mockQuery };
    return callback(client);
  }),
}));

describe.skip("org-settings helpers (DELETED FUNCTIONALITY)", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("inserts a data quality flag", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await addDataQualityFlag({
      orgId: "org_1",
      scope: "metric",
      scopeId: 123,
      metric: "cvr",
      periodStart: "2025-01-01",
      periodEnd: "2025-01-07",
      severity: "warn",
      reason: "Low clicks",
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO data_quality_flags"),
      [
        "org_1",
        "metric",
        123,
        "cvr",
        "2025-01-01",
        "2025-01-07",
        "warn",
        "Low clicks",
      ]
    );
  });

  it("upserts an attribution rule", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 42 }] });

    const id = await upsertAttributionRule({
      orgId: "org_1",
      pattern: { source: "google" },
      channel: "search",
      priority: 10,
    });

    expect(id).toBe(42);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO attribution_rules"),
      ["org_1", { source: "google" }, "search", 10]
    );
  });

  it("upserts FX rates", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await upsertFxRate({
      asOf: "2025-01-01",
      fromCcy: "usd",
      toCcy: "eur",
      rate: 0.92,
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO fx_rates"),
      ["2025-01-01", "USD", "EUR", 0.92]
    );
  });

  it("logs cost adjustments", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await logCostAdjustment({
      orgId: "org_1",
      effectiveFrom: "2025-01-01",
      effectiveTo: "2025-01-31",
      kind: "platform_fee",
      percentage: 0.1,
      flat: null,
      note: "Vendor fee",
    });

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO cost_adjustments"),
      [
        "org_1",
        "2025-01-01",
        "2025-01-31",
        "platform_fee",
        0.1,
        null,
        "Vendor fee",
      ]
    );
  });
});

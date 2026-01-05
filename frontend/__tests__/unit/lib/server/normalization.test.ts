import {
  getProviderIdByCode,
  buildNormalizedMetricsFromFacts,
  buildRawMetricsFromFacts,
} from "@/lib/server/normalization";
import type { UnifiedFact } from "@/lib/server/etl";

jest.mock("@/lib/server/db", () => {
  const query = jest.fn(async () => ({
    rows: [{ id: "prov-1" }],
    rowCount: 1,
  }));
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
  };
});

describe("normalization helpers", () => {
  const fact: UnifiedFact = {
    orgId: "org-123",
    date: "2024-01-01",
    source: "google_ads",
    spend: 10,
    impressions: 100,
    clicks: 5,
    conversions: 1,
  };

  it("builds raw metrics with provenance per fact", () => {
    const rows = buildRawMetricsFromFacts([fact], "prov-1");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      orgId: "org-123",
      providerId: "prov-1",
      metricName: "spend",
      metricValue: 10,
      sourceObjectType: "org",
      metricDate: "2024-01-01",
    });
    expect(rows[0].extra?.source).toBe("google_ads");
  });

  it("maps raw IDs into normalized metrics with provider channel and platform", () => {
    const rawRows = buildRawMetricsFromFacts([fact], "prov-1");
    const rawIds = rawRows.map((_, idx) => 100 + idx);
    const rawMap = rawRows.reduce<Record<number, Record<string, number>>>(
      (acc, row, idx) => {
        acc[row.factIndex] = acc[row.factIndex] ?? {};
        acc[row.factIndex][row.metricName] = rawIds[idx];
        return acc;
      },
      {}
    );

    const normalized = buildNormalizedMetricsFromFacts(
      [fact],
      "prov-1",
      "ads",
      rawMap
    );
    expect(normalized).toHaveLength(4);
    expect(normalized[0]).toMatchObject({
      orgId: "org-123",
      channel: "google_ads",
      platform: "ads",
      metricType: "spend",
      rawMetricIds: [100],
    });
  });

  it("caches provider IDs after first lookup", async () => {
    const { withPgClient } = jest.requireMock("@/lib/server/db") as {
      withPgClient: jest.Mock;
    };
    const result1 = await getProviderIdByCode("google_ads");
    const result2 = await getProviderIdByCode("google_ads");

    expect(result1).toBe("prov-1");
    expect(result2).toBe("prov-1");
    expect(withPgClient).toHaveBeenCalledTimes(1);
  });
});

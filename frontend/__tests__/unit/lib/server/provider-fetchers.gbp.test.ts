import { fetchGbpData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchGbpData", () => {
  const orgId = "org-gbp";
  const creds = {
    access_token: "token",
    location_group_id: "accounts/123/locations",
  };

  beforeEach(() => httpRequest.mockReset());

  it("throws when required creds are missing", async () => {
    await expect(
      fetchGbpData(orgId, { location_group_id: "x" })
    ).rejects.toThrow("Missing GBP access_token");
    await expect(fetchGbpData(orgId, { access_token: "t" })).rejects.toThrow(
      "Missing GBP location_group_id"
    );
  });

  it("aggregates insights metrics into impressions and clicks", async () => {
    httpRequest.mockResolvedValue({
      data: {
        locationMetrics: [
          {
            metricValues: [
              {
                metric: "VIEWS_SEARCH",
                totalValue: { integerValue: "20" },
                dimensions: [
                  { timeDimension: { timeRange: { startTime: "2024-03-01" } } },
                ],
              },
              {
                metric: "ACTIONS_WEBSITE",
                totalValue: { integerValue: "3" },
                dimensions: [
                  { timeDimension: { timeRange: { startTime: "2024-03-01" } } },
                ],
              },
            ],
          },
        ],
      },
    });

    const rows = await fetchGbpData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2024-03-01",
        source: "gbp_insights",
        impressions: 20,
        clicks: 3,
      },
    ]);
  });

  it("falls back to stub when empty", async () => {
    httpRequest.mockResolvedValue({ data: { locationMetrics: [] } });
    const rows = await fetchGbpData(orgId, creds);
    expect(rows[0].source).toBe("gbp_insights");
  });
});

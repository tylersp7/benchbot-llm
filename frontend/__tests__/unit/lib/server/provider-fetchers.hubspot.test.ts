import { fetchHubSpotData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchHubSpotData", () => {
  const orgId = "org-1";
  const creds = { access_token: "token" };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("requires access_token", async () => {
    await expect(fetchHubSpotData(orgId, {})).rejects.toThrow(
      "Missing HubSpot access_token"
    );
  });

  it("aggregates deals by closedate", async () => {
    httpRequest
      .mockResolvedValueOnce({
        data: {
          results: [
            {
              properties: { closedate: "2025-01-01T00:00:00Z", amount: "100" },
            },
            {
              properties: { closedate: "2025-01-01T12:00:00Z", amount: "200" },
            },
          ],
          paging: { next: { after: "abc" } },
        },
      })
      .mockResolvedValueOnce({
        data: {
          results: [
            { properties: { closedate: "2025-01-02T00:00:00Z", amount: "50" } },
          ],
        },
      });

    const rows = await fetchHubSpotData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2025-01-01",
        source: "hubspot",
        revenue: 300,
        conversions: 2,
      },
      {
        orgId,
        date: "2025-01-02",
        source: "hubspot",
        revenue: 50,
        conversions: 1,
      },
    ]);
    expect(httpRequest).toHaveBeenCalledTimes(2);
  });

  it("falls back to stub when API fails", async () => {
    httpRequest.mockRejectedValueOnce(new Error("boom"));
    const rows = await fetchHubSpotData(orgId, creds);
    expect(rows[0].source).toBe("hubspot");
  });
});

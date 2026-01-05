import { fetchSalesforceData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchSalesforceData", () => {
  const orgId = "org-1";
  const creds = {
    access_token: "token",
    instance_url: "https://example.salesforce.com",
  };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("requires instance_url and access_token", async () => {
    await expect(
      fetchSalesforceData(orgId, { access_token: "token" })
    ).rejects.toThrow("Missing Salesforce instance_url");
    await expect(
      fetchSalesforceData(orgId, {
        instance_url: "https://example.salesforce.com",
      })
    ).rejects.toThrow("Missing Salesforce access_token");
  });

  it("aggregates closed won opportunities", async () => {
    httpRequest
      .mockResolvedValueOnce({
        data: {
          records: [
            { CloseDate: "2025-01-01", Amount: 100 },
            { CloseDate: "2025-01-01", Amount: 200 },
          ],
          nextRecordsUrl: "/services/data/v60.0/query/01g",
        },
      })
      .mockResolvedValueOnce({
        data: {
          records: [{ CloseDate: "2025-01-02", Amount: 300 }],
        },
      });

    const rows = await fetchSalesforceData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2025-01-01",
        source: "salesforce",
        revenue: 300,
        conversions: 2,
      },
      {
        orgId,
        date: "2025-01-02",
        source: "salesforce",
        revenue: 300,
        conversions: 1,
      },
    ]);
    expect(httpRequest).toHaveBeenCalledTimes(2);
  });

  it("falls back to stub on error", async () => {
    httpRequest.mockRejectedValueOnce(new Error("boom"));
    const rows = await fetchSalesforceData(orgId, creds);
    expect(rows[0].source).toBe("salesforce");
  });
});

import { fetchBigCommerceData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchBigCommerceData", () => {
  const orgId = "org-1";
  const creds = { store_hash: "store123", access_token: "secret" };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("requires store hash and token", async () => {
    await expect(
      fetchBigCommerceData(orgId, { access_token: "secret" })
    ).rejects.toThrow("Missing BigCommerce store_hash");
    await expect(
      fetchBigCommerceData(orgId, { store_hash: "store123" })
    ).rejects.toThrow("Missing BigCommerce access_token");
  });

  it("aggregates orders by date", async () => {
    httpRequest.mockResolvedValueOnce({
      data: {
        data: [
          { date_created: "2024-01-01T08:00:00Z", total_inc_tax: "10" },
          { date_created: "2024-01-01T15:00:00Z", total_inc_tax: "5" },
        ],
        meta: { pagination: { total_pages: 1 } },
      },
    });

    const rows = await fetchBigCommerceData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2024-01-01",
        source: "bigcommerce",
        revenue: 15,
        conversions: 2,
      },
    ]);
    expect(httpRequest).toHaveBeenCalled();
  });

  it("falls back to stub data when no orders are returned", async () => {
    httpRequest.mockResolvedValueOnce({
      data: { data: [], meta: { pagination: { total_pages: 0 } } },
    });
    const rows = await fetchBigCommerceData(orgId, creds);
    expect(rows[0].source).toBe("bigcommerce");
  });
});

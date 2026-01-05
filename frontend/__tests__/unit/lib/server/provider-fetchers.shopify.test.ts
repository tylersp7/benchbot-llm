import { fetchShopifyData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchShopifyData", () => {
  const orgId = "org-1";
  const creds = { access_token: "token", shop_domain: "example.myshopify.com" };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("throws when required creds are missing", async () => {
    await expect(
      fetchShopifyData(orgId, { shop_domain: "store" })
    ).rejects.toThrow("Missing Shopify access_token");
    await expect(
      fetchShopifyData(orgId, { access_token: "token" })
    ).rejects.toThrow("Missing Shopify shop_domain");
  });

  it("aggregates orders by date into revenue and conversions", async () => {
    httpRequest.mockResolvedValue({
      data: {
        orders: [
          { created_at: "2024-01-01T12:00:00Z", total_price: "10.50" },
          { created_at: "2024-01-01T13:00:00Z", total_price: "5.50" },
          { created_at: "2024-01-02T12:00:00Z", total_price: "20.00" },
        ],
      },
    });

    const rows = await fetchShopifyData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2024-01-01",
        source: "shopify",
        revenue: 16,
        conversions: 2,
      },
      {
        orgId,
        date: "2024-01-02",
        source: "shopify",
        revenue: 20,
        conversions: 1,
      },
    ]);
    expect(httpRequest).toHaveBeenCalled();
  });

  it("falls back to stub when no orders returned", async () => {
    httpRequest.mockResolvedValue({ data: { orders: [] } });
    const rows = await fetchShopifyData(orgId, creds);
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe("shopify");
  });
});

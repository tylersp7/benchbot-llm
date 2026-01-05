import { fetchWooCommerceData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchWooCommerceData", () => {
  const orgId = "org-woo";
  const creds = {
    store_url: "https://example.com",
    consumer_key: "ck",
    consumer_secret: "cs",
  };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("throws when required creds are missing", async () => {
    await expect(
      fetchWooCommerceData(orgId, { ...creds, store_url: undefined })
    ).rejects.toThrow("Missing WooCommerce store_url");
    await expect(
      fetchWooCommerceData(orgId, { ...creds, consumer_key: undefined })
    ).rejects.toThrow("Missing WooCommerce consumer_key or consumer_secret");
    await expect(
      fetchWooCommerceData(orgId, { ...creds, consumer_secret: undefined })
    ).rejects.toThrow("Missing WooCommerce consumer_key or consumer_secret");
  });

  it("aggregates completed orders into daily revenue and conversions", async () => {
    httpRequest.mockResolvedValue({
      data: [
        { date_created: "2024-02-01T10:00:00Z", total: "15.00" },
        { date_created_gmt: "2024-02-01T12:00:00Z", total: "5.00" },
        { date_created: "2024-02-02T09:00:00Z", total: 20 },
      ],
    });

    const rows = await fetchWooCommerceData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2024-02-01",
        source: "woocommerce",
        revenue: 20,
        conversions: 2,
      },
      {
        orgId,
        date: "2024-02-02",
        source: "woocommerce",
        revenue: 20,
        conversions: 1,
      },
    ]);
    expect(httpRequest).toHaveBeenCalled();
  });

  it("falls back to stub when no orders returned", async () => {
    httpRequest.mockResolvedValue({ data: [] });
    const rows = await fetchWooCommerceData(orgId, creds);
    expect(rows[0].source).toBe("woocommerce");
  });
});

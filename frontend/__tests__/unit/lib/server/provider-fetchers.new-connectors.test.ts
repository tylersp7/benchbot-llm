jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};
import {
  fetchZohoCrmData,
  fetchPipedriveData,
  fetchActiveCampaignData,
  fetchConstantContactData,
  fetchQuickBooksData,
  fetchXeroData,
  fetchStripeData,
  fetchPaypalData,
  fetchBingAdsData,
  fetchSnapchatAdsData,
  fetchPinterestAdsData,
  fetchRedditAdsData,
} from "@/lib/server/provider-fetchers";

describe("new connectors", () => {
  const httpCases = [
    {
      name: "Zoho CRM",
      fn: fetchZohoCrmData,
      creds: { access_token: "token" },
      response: {
        data: { data: [{ Closing_Date: "2025-01-01", Amount: 120 }] },
      },
      source: "zoho_crm",
    },
    {
      name: "Pipedrive",
      fn: fetchPipedriveData,
      creds: { access_token: "token" },
      response: { data: { data: [{ title: "deal", amount: 80 }] } },
      source: "pipedrive",
    },
    {
      name: "ActiveCampaign",
      fn: fetchActiveCampaignData,
      creds: {
        access_token: "token",
        api_url: "https://example.activehosted.com",
      },
      response: {
        data: {
          deals: [{ title: "dc", amount: 60, created_at: "2025-02-01" }],
        },
      },
      source: "activecampaign",
    },
    {
      name: "Constant Contact",
      fn: fetchConstantContactData,
      creds: { access_token: "token" },
      response: {
        data: {
          campaigns: [
            {
              campaign_name: "summer",
              send_time: "2025-03-01",
              impressions: 300,
            },
          ],
        },
      },
      source: "constant_contact",
    },
    {
      name: "QuickBooks",
      fn: fetchQuickBooksData,
      creds: { access_token: "token", realm_id: "realm-1" },
      response: {
        data: { Rows: [{ closing_date: "2025-04-01", amount: 400 }] },
      },
      source: "quickbooks",
    },
    {
      name: "Xero",
      fn: fetchXeroData,
      creds: { access_token: "token", tenant_id: "tenant-a" },
      response: {
        data: { Reports: [{ Rows: [{ Date: "2025-05-01", Amount: 500 }] }] },
      },
      source: "xero",
    },
    {
      name: "Stripe",
      fn: fetchStripeData,
      creds: { api_key: "sk_test" },
      response: { data: { data: [{ created: 1700000000, amount: 2500 }] } },
      source: "stripe",
    },
    {
      name: "PayPal",
      fn: fetchPaypalData,
      creds: { access_token: "token" },
      response: {
        data: {
          transaction_details: [
            {
              transaction_info: {
                transaction_initiation_date: "2025-06-01",
                transaction_amount: { value: "320" },
              },
            },
          ],
        },
      },
      source: "paypal",
    },
  ];

  const httpClient = httpRequest as jest.MockedFunction<typeof httpRequest>;

  beforeEach(() => {
    httpClient.mockReset();
  });

  httpCases.forEach(testCase => {
    describe(testCase.name, () => {
      it("throws when required credentials are missing", async () => {
        await expect(
          testCase.fn("org", {} as Record<string, unknown>)
        ).rejects.toThrow();
      });

      it("returns aggregated facts when the API responds", async () => {
        httpClient.mockResolvedValueOnce(testCase.response as any);
        const facts = await testCase.fn(
          "org",
          testCase.creds as Record<string, unknown>
        );
        expect(facts).toHaveLength(1);
        expect(facts[0].source).toBe(testCase.source);
        expect(facts[0].revenue).toBeDefined();
      });

      it("falls back to stub when the API fails", async () => {
        httpClient.mockRejectedValueOnce(new Error("failure"));
        const facts = await testCase.fn(
          "org",
          testCase.creds as Record<string, unknown>
        );
        expect(facts[0].source).toBe(testCase.source);
      });
    });
  });

  // Ad Platform connectors - now with real API implementations
  describe("Bing Ads", () => {
    it("throws when customer_id is missing", async () => {
      await expect(
        fetchBingAdsData("org", { access_token: "token" })
      ).rejects.toThrow("Missing Bing Ads customer_id");
    });

    it("throws when account_id is missing", async () => {
      await expect(
        fetchBingAdsData("org", { access_token: "token", customer_id: "cid" })
      ).rejects.toThrow("Missing Bing Ads account_id");
    });

    it("returns aggregated facts when the API responds", async () => {
      httpClient.mockResolvedValueOnce({
        data: {
          ReportRows: [
            {
              TimePeriod: "2025-01-15",
              Spend: 150,
              Impressions: 5000,
              Clicks: 120,
              Conversions: 8,
              Revenue: 800,
            },
            {
              TimePeriod: "2025-01-16",
              Spend: 175,
              Impressions: 5500,
              Clicks: 135,
              Conversions: 10,
              Revenue: 1000,
            },
          ],
        },
      } as any);

      const facts = await fetchBingAdsData("org", {
        access_token: "token",
        customer_id: "cid-123",
        account_id: "acc-456",
      });

      expect(facts).toHaveLength(2);
      expect(facts[0].source).toBe("bing_ads");
      expect(facts[0].spend).toBe(150);
      expect(facts[0].impressions).toBe(5000);
      expect(facts[0].clicks).toBe(120);
      expect(facts[0].conversions).toBe(8);
      expect(facts[0].revenue).toBe(800);
    });

    it("falls back to stub when the API fails", async () => {
      httpClient.mockRejectedValueOnce(new Error("API failure"));
      const facts = await fetchBingAdsData("org", {
        access_token: "token",
        customer_id: "cid-123",
        account_id: "acc-456",
      });
      expect(facts[0].source).toBe("bing_ads");
    });
  });

  describe("Snapchat Ads", () => {
    it("throws when ad_account_id is missing", async () => {
      await expect(
        fetchSnapchatAdsData("org", { access_token: "token" })
      ).rejects.toThrow("Missing Snapchat ad_account_id");
    });

    it("returns aggregated facts from timeseries format", async () => {
      httpClient.mockResolvedValueOnce({
        data: {
          timeseries_stats: [
            {
              timeseries: [
                {
                  start_time: "2025-01-15T00:00:00Z",
                  stats: {
                    spend: 5000000,
                    impressions: 10000,
                    swipes: 250,
                    total_conversions: 15,
                    conversion_purchases_value: 1500000,
                  },
                },
              ],
            },
          ],
        },
      } as any);

      const facts = await fetchSnapchatAdsData("org", {
        access_token: "token",
        ad_account_id: "snap-123",
      });

      expect(facts).toHaveLength(1);
      expect(facts[0].source).toBe("snapchat_ads");
      expect(facts[0].spend).toBe(5); // 5000000 micros = $5
      expect(facts[0].impressions).toBe(10000);
      expect(facts[0].clicks).toBe(250); // swipes
      expect(facts[0].conversions).toBe(15);
      expect(facts[0].revenue).toBe(1.5); // 1500000 micros = $1.50
    });

    it("falls back to stub when the API fails", async () => {
      httpClient.mockRejectedValueOnce(new Error("API failure"));
      const facts = await fetchSnapchatAdsData("org", {
        access_token: "token",
        ad_account_id: "snap-123",
      });
      expect(facts[0].source).toBe("snapchat_ads");
    });
  });

  describe("Pinterest Ads", () => {
    it("throws when ad_account_id is missing", async () => {
      await expect(
        fetchPinterestAdsData("org", { access_token: "token" })
      ).rejects.toThrow("Missing Pinterest ad_account_id");
    });

    it("returns aggregated facts when the API responds", async () => {
      httpClient.mockResolvedValueOnce({
        data: {
          data: [
            {
              DATE: "2025-01-15",
              SPEND_IN_MICRO_DOLLAR: 8500000,
              IMPRESSION_1: 15000,
              OUTBOUND_CLICK_1: 320,
              TOTAL_CONVERSION: 22,
              TOTAL_CONVERSION_VALUE: 2200,
            },
          ],
        },
      } as any);

      const facts = await fetchPinterestAdsData("org", {
        access_token: "token",
        ad_account_id: "pin-789",
      });

      expect(facts).toHaveLength(1);
      expect(facts[0].source).toBe("pinterest_ads");
      expect(facts[0].spend).toBe(8.5); // 8500000 micros = $8.50
      expect(facts[0].impressions).toBe(15000);
      expect(facts[0].clicks).toBe(320);
      expect(facts[0].conversions).toBe(22);
      expect(facts[0].revenue).toBe(2200);
    });

    it("handles SPEND_IN_DOLLAR format", async () => {
      httpClient.mockResolvedValueOnce({
        data: {
          items: [
            {
              DATE: "2025-01-16",
              SPEND_IN_DOLLAR: 12.75,
              IMPRESSION_2: 8000,
              OUTBOUND_CLICK_2: 180,
              CHECKOUT: 10,
              CHECKOUT_VALUE: 1500,
            },
          ],
        },
      } as any);

      const facts = await fetchPinterestAdsData("org", {
        access_token: "token",
        advertiser_id: "adv-123", // Also accepts advertiser_id
      });

      expect(facts).toHaveLength(1);
      expect(facts[0].spend).toBe(12.75);
    });

    it("falls back to stub when the API fails", async () => {
      httpClient.mockRejectedValueOnce(new Error("API failure"));
      const facts = await fetchPinterestAdsData("org", {
        access_token: "token",
        ad_account_id: "pin-789",
      });
      expect(facts[0].source).toBe("pinterest_ads");
    });
  });

  describe("Reddit Ads", () => {
    it("throws when ad_account_id is missing", async () => {
      await expect(
        fetchRedditAdsData("org", { access_token: "token" })
      ).rejects.toThrow("Missing Reddit ad_account_id");
    });

    it("returns aggregated facts when the API responds", async () => {
      httpClient.mockResolvedValueOnce({
        data: {
          data: [
            {
              date: "2025-01-15",
              impressions: 25000,
              clicks: 450,
              spend: 7500,
              conversions: 18,
            },
            {
              date: "2025-01-16",
              impressions: 28000,
              clicks: 520,
              spend: 8200,
              conversions: 22,
            },
          ],
        },
      } as any);

      const facts = await fetchRedditAdsData("org", {
        access_token: "token",
        ad_account_id: "reddit-acct",
      });

      expect(facts).toHaveLength(2);
      expect(facts[0].source).toBe("reddit_ads");
      expect(facts[0].spend).toBe(75); // 7500 cents = $75
      expect(facts[0].impressions).toBe(25000);
      expect(facts[0].clicks).toBe(450);
      expect(facts[0].conversions).toBe(18);
      expect(facts[0].revenue).toBe(0); // Reddit doesn't provide revenue
    });

    it("falls back to stub when the API fails", async () => {
      httpClient.mockRejectedValueOnce(new Error("API failure"));
      const facts = await fetchRedditAdsData("org", {
        access_token: "token",
        ad_account_id: "reddit-acct",
      });
      expect(facts[0].source).toBe("reddit_ads");
    });
  });
});

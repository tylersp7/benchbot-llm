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
      response: { data: { data: [{ Closing_Date: "2025-01-01", Amount: 120 }] } },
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
      creds: { access_token: "token", api_url: "https://example.activehosted.com" },
      response: { data: { deals: [{ title: "dc", amount: 60, created_at: "2025-02-01" }] } },
      source: "activecampaign",
    },
    {
      name: "Constant Contact",
      fn: fetchConstantContactData,
      creds: { access_token: "token" },
      response: { data: { campaigns: [{ campaign_name: "summer", send_time: "2025-03-01", impressions: 300 }] } },
      source: "constant_contact",
    },
    {
      name: "QuickBooks",
      fn: fetchQuickBooksData,
      creds: { access_token: "token", realm_id: "realm-1" },
      response: { data: { Rows: [{ closing_date: "2025-04-01", amount: 400 }] } },
      source: "quickbooks",
    },
    {
      name: "Xero",
      fn: fetchXeroData,
      creds: { access_token: "token", tenant_id: "tenant-a" },
      response: { data: { Reports: [{ Rows: [{ Date: "2025-05-01", Amount: 500 }] }] } },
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
        await expect(testCase.fn("org", {} as Record<string, unknown>)).rejects.toThrow();
      });

      it("returns aggregated facts when the API responds", async () => {
        httpClient.mockResolvedValueOnce(testCase.response as any);
        const facts = await testCase.fn("org", testCase.creds as Record<string, unknown>);
        expect(facts).toHaveLength(1);
        expect(facts[0].source).toBe(testCase.source);
        expect(facts[0].revenue).toBeDefined();
      });

      it("falls back to stub when the API fails", async () => {
        httpClient.mockRejectedValueOnce(new Error("failure"));
        const facts = await testCase.fn("org", testCase.creds as Record<string, unknown>);
        expect(facts[0].source).toBe(testCase.source);
      });
    });
  });

  const stubConnectors = [
    {
      name: "Bing Ads",
      fn: fetchBingAdsData,
      creds: { access_token: "token", customer_id: "cid" },
      missing: "customer_id",
      source: "bing_ads",
    },
    {
      name: "Snapchat Ads",
      fn: fetchSnapchatAdsData,
      creds: { access_token: "token", advertiser_id: "adv-1" },
      missing: "advertiser_id",
      source: "snapchat_ads",
    },
    {
      name: "Pinterest Ads",
      fn: fetchPinterestAdsData,
      creds: { access_token: "token", advertiser_id: "adv-2" },
      missing: "advertiser_id",
      source: "pinterest_ads",
    },
    {
      name: "Reddit Ads",
      fn: fetchRedditAdsData,
      creds: { access_token: "token", ad_account_id: "acct-9" },
      missing: "ad_account_id",
      source: "reddit_ads",
    },
  ];

  stubConnectors.forEach(connector => {
    describe(connector.name, () => {
      it("throws when required metadata is missing", async () => {
        await expect(connector.fn("org", { access_token: "token" })).rejects.toThrow();
      });

      it("returns stub data when credentials are provided", async () => {
        const facts = await connector.fn("org", connector.creds as Record<string, unknown>);
        expect(facts[0].source).toBe(connector.source);
      });
    });
  });
});

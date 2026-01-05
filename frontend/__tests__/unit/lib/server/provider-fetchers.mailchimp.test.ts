import { fetchMailchimpData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchMailchimpData", () => {
  const orgId = "org-1";
  const creds = { api_key: "key-us1", server_prefix: "us1" };

  beforeEach(() => {
    httpRequest.mockReset();
  });

  it("requires API key and server prefix", async () => {
    await expect(
      fetchMailchimpData(orgId, { api_key: "key-us1" })
    ).rejects.toThrow("Missing Mailchimp server_prefix");
    await expect(
      fetchMailchimpData(orgId, { server_prefix: "us1" })
    ).rejects.toThrow("Missing Mailchimp api_key");
  });

  it("aggregates reports by send date", async () => {
    httpRequest
      .mockResolvedValueOnce({
        data: {
          reports: [
            {
              send_time: "2025-01-01T08:00:00Z",
              emails_sent: 100,
              clicks: { unique_clicks: 10 },
              opens: { unique_opens: 50 },
            },
            {
              send_time: "2025-01-01T15:00:00Z",
              emails_sent: 150,
              clicks: { unique_clicks: 15 },
              opens: { unique_opens: 70 },
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: { reports: [] },
      });

    const rows = await fetchMailchimpData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2025-01-01",
        source: "mailchimp",
        spend: 0,
        impressions: 250,
        clicks: 25,
        conversions: 120,
      },
    ]);
  });

  it("falls back when API returns nothing", async () => {
    httpRequest.mockResolvedValueOnce({ data: { reports: [] } });
    const rows = await fetchMailchimpData(orgId, creds);
    expect(rows[0].source).toBe("mailchimp");
  });
});

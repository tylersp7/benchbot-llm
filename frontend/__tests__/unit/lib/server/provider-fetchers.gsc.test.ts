import { fetchGscData } from "@/lib/server/provider-fetchers";

jest.mock("@/lib/server/http-client", () => ({
  httpRequest: jest.fn(),
}));

const { httpRequest } = jest.requireMock("@/lib/server/http-client") as {
  httpRequest: jest.Mock;
};

describe("fetchGscData", () => {
  const orgId = "org-gsc";
  const creds = { access_token: "token", site_url: "https://example.com" };

  beforeEach(() => httpRequest.mockReset());

  it("throws when required creds are missing", async () => {
    await expect(fetchGscData(orgId, { site_url: "x" })).rejects.toThrow(
      "Missing GSC access_token"
    );
    await expect(fetchGscData(orgId, { access_token: "t" })).rejects.toThrow(
      "Missing GSC site_url"
    );
  });

  it("maps rows into clicks/impressions facts", async () => {
    httpRequest.mockResolvedValue({
      data: {
        rows: [
          { keys: ["2024-02-01"], clicks: 10, impressions: 100 },
          { keys: ["2024-02-02"], clicks: 5, impressions: 50 },
        ],
      },
    });

    const rows = await fetchGscData(orgId, creds);
    expect(rows).toEqual([
      {
        orgId,
        date: "2024-02-01",
        source: "gsc",
        clicks: 10,
        impressions: 100,
      },
      { orgId, date: "2024-02-02", source: "gsc", clicks: 5, impressions: 50 },
    ]);
  });

  it("falls back to stub when empty", async () => {
    httpRequest.mockResolvedValue({ data: { rows: [] } });
    const rows = await fetchGscData(orgId, creds);
    expect(rows[0].source).toBe("gsc");
  });
});

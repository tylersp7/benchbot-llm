import {
  fetchGoogleAdsData,
  fetchMetaAdsData,
} from "../../../lib/server/provider-fetchers";

describe("provider fetchers", () => {
  it("throws when missing access token", async () => {
    await expect(fetchGoogleAdsData("org", {})).rejects.toThrow(
      /Missing access_token/
    );
    await expect(fetchMetaAdsData("org", {})).rejects.toThrow(
      /Missing access_token/
    );
  });
});

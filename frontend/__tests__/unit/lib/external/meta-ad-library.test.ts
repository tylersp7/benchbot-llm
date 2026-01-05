/**
 * Tests for Meta Ad Library API Adapter
 *
 * Tests the Meta Ad Library API integration for competitor ad monitoring.
 */

import {
  searchMetaAds,
  getPageAds,
  searchCompetitorAds,
  isMetaAdLibraryConfigured,
  getMetaAdLibraryConfig,
  type MetaAdLibraryConfig,
} from "@/lib/external/ad-libraries/meta-ad-library";

// Mock fetch for testing
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock environment variables
const originalEnv = process.env;

describe("meta-ad-library", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe("isMetaAdLibraryConfigured", () => {
    it("should return true when access token is set", () => {
      process.env.META_AD_LIBRARY_ACCESS_TOKEN = "test-token";
      expect(isMetaAdLibraryConfigured()).toBe(true);
    });

    it("should return false when access token is not set", () => {
      delete process.env.META_AD_LIBRARY_ACCESS_TOKEN;
      expect(isMetaAdLibraryConfigured()).toBe(false);
    });
  });

  describe("getMetaAdLibraryConfig", () => {
    it("should return config when access token is set", () => {
      process.env.META_AD_LIBRARY_ACCESS_TOKEN = "test-token";
      process.env.META_APP_ID = "test-app-id";

      const config = getMetaAdLibraryConfig();

      expect(config).toEqual({
        accessToken: "test-token",
        appId: "test-app-id",
      });
    });

    it("should return null when access token is not set", () => {
      delete process.env.META_AD_LIBRARY_ACCESS_TOKEN;
      expect(getMetaAdLibraryConfig()).toBeNull();
    });
  });

  describe("searchMetaAds", () => {
    const mockConfig: MetaAdLibraryConfig = {
      accessToken: "test-access-token",
      appId: "test-app-id",
    };

    it("should make correct API call with search terms", async () => {
      const mockResponse = {
        data: [
          {
            id: "123",
            ad_archive_id: "archive-123",
            page_id: "page-456",
            page_name: "Test Brand",
            ad_creative_bodies: ["Check out our new product!"],
            ad_creative_link_titles: ["Amazing Product"],
            ad_delivery_start_time: "2024-01-01",
            impressions: { lower_bound: "1000", upper_bound: "5000" },
            spend: { lower_bound: "100", upper_bound: "500" },
            publisher_platforms: ["facebook", "instagram"],
          },
        ],
        paging: {
          cursors: { after: "cursor123" },
        },
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await searchMetaAds(mockConfig, {
        searchTerms: "Test Brand",
        adReachedCountries: ["US"],
        limit: 10,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("https://graph.facebook.com/v18.0/ads_archive"),
        expect.any(Object)
      );

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("access_token=test-access-token");
      expect(calledUrl).toContain("search_terms=Test+Brand");
      expect(calledUrl).toContain("limit=10");

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toMatchObject({
        id: "123",
        adArchiveId: "archive-123",
        pageId: "page-456",
        pageName: "Test Brand",
        adCreativeBody: "Check out our new product!",
        adCreativeLinkTitle: "Amazing Product",
        impressionsLowerBound: 1000,
        impressionsUpperBound: 5000,
        spendLowerBound: 100,
        spendUpperBound: 500,
        publisherPlatforms: ["facebook", "instagram"],
      });
    });

    it("should handle search by page IDs", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      await searchMetaAds(mockConfig, {
        searchPageIds: ["page-123", "page-456"],
      });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("search_page_ids");
    });

    it("should handle date range filters", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      await searchMetaAds(mockConfig, {
        adDeliveryDateMin: "2024-01-01",
        adDeliveryDateMax: "2024-12-31",
      });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("ad_delivery_date_min=2024-01-01");
      expect(calledUrl).toContain("ad_delivery_date_max=2024-12-31");
    });

    it("should handle platform filters", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      await searchMetaAds(mockConfig, {
        publisherPlatforms: ["facebook", "instagram"],
      });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("publisher_platforms");
    });

    it("should throw on API errors", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: "Invalid token" } }),
      });

      await expect(
        searchMetaAds(mockConfig, { searchTerms: "test" })
      ).rejects.toThrow("Meta Ad Library API error");
    });

    it("should handle empty response gracefully", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: null }),
      });

      const result = await searchMetaAds(mockConfig, {
        searchTerms: "nonexistent",
      });

      expect(result.data).toEqual([]);
    });
  });

  describe("getPageAds", () => {
    const mockConfig: MetaAdLibraryConfig = {
      accessToken: "test-token",
    };

    it("should fetch ads for a specific page", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: "ad-1",
              ad_archive_id: "archive-1",
              page_id: "target-page",
              page_name: "Target Brand",
              ad_delivery_start_time: "2024-06-01",
            },
          ],
        }),
      });

      const ads = await getPageAds(mockConfig, "target-page", {
        activeOnly: true,
        limit: 25,
      });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("search_page_ids");
      expect(calledUrl).toContain("ad_active_status=ACTIVE");
      expect(calledUrl).toContain("limit=25");

      expect(ads).toHaveLength(1);
      expect(ads[0].pageId).toBe("target-page");
    });
  });

  describe("searchCompetitorAds", () => {
    const mockConfig: MetaAdLibraryConfig = {
      accessToken: "test-token",
    };

    it("should search ads by brand name", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: "ad-1",
              ad_archive_id: "archive-1",
              page_id: "brand-page",
              page_name: "Competitor Brand",
              ad_delivery_start_time: "2024-06-01",
              ad_creative_bodies: ["Buy now and save!"],
            },
          ],
        }),
      });

      const ads = await searchCompetitorAds(mockConfig, "Competitor Brand", {
        countries: ["US", "CA"],
        platforms: ["facebook"],
        limit: 10,
      });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("search_terms=Competitor+Brand");
      expect(calledUrl).toContain("ad_active_status=ACTIVE");

      expect(ads).toHaveLength(1);
      expect(ads[0].adCreativeBody).toBe("Buy now and save!");
    });

    it("should use default countries and limits", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      await searchCompetitorAds(mockConfig, "Some Brand");

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain("limit=25");
      // US should be in the countries list by default
      expect(calledUrl).toContain("US");
    });
  });

  describe("transformMetaAd", () => {
    it("should handle ads with missing optional fields", async () => {
      const mockConfig: MetaAdLibraryConfig = { accessToken: "test" };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: "minimal-ad",
              ad_archive_id: "archive-minimal",
              page_id: "page-1",
              page_name: "Minimal Page",
              ad_delivery_start_time: "2024-01-01",
              // No optional fields like impressions, spend, creative bodies
            },
          ],
        }),
      });

      const result = await searchMetaAds(mockConfig, { searchTerms: "test" });

      expect(result.data[0]).toMatchObject({
        id: "minimal-ad",
        adArchiveId: "archive-minimal",
        pageId: "page-1",
        pageName: "Minimal Page",
        adDeliveryStartTime: "2024-01-01",
      });

      expect(result.data[0].adCreativeBody).toBeUndefined();
      expect(result.data[0].impressionsLowerBound).toBeUndefined();
      expect(result.data[0].spendLowerBound).toBeUndefined();
    });
  });
});

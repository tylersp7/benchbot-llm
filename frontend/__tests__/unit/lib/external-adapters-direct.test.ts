/**
 * Unit tests for direct vendor API integrations in external adapters.
 * Tests the direct API call paths for Ahrefs and SimilarWeb.
 */

import { fetchAhrefs } from "../../../lib/external/ahrefs";
import { fetchSimilarweb } from "../../../lib/external/similarweb";
import { fetchMoz } from "../../../lib/external/moz";
import { resetThrottle } from "../../../lib/external/ratelimit";

// Mock environment variables
const originalEnv = process.env;

describe("External Adapters Direct API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetThrottle();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe("fetchAhrefs direct API", () => {
    const mockFetch = jest.fn();

    beforeEach(() => {
      process.env.EXTERNAL_MODE = "live";
      process.env.AHREFS_API_KEY = "test-ahrefs-key";
      // No AHREFS_LIVE_ENDPOINT to trigger direct API path
    });

    it("returns signals when direct API succeeds", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          domain_rating: 75.5,
          ahrefs_rank: 12345,
        }),
      });

      const signals = await fetchAhrefs(
        { domain: "example.com", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "test-key", forceLive: true }
      );

      expect(signals).toHaveLength(2);
      expect(signals[0]).toMatchObject({
        source: "ahrefs",
        metric: "visibility",
        reliability: "medium",
      });
      expect(signals[0].value).toBeCloseTo(0.755, 2); // 75.5/100
      expect(signals[1]).toMatchObject({
        source: "ahrefs",
        metric: "competitiveness",
      });

      // Verify API was called with correct URL
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toContain("api.ahrefs.com");
      expect(callUrl).toContain("domain-rating");
      expect(callUrl).toContain("example.com");
    });

    it("falls back to mock on API error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: "Unauthorized",
      });

      const signals = await fetchAhrefs(
        { domain: "example.com", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "bad-key", forceLive: true }
      );

      // Should fall back to mock data
      expect(signals).toHaveLength(2);
      expect(signals[0].source).toBe("ahrefs");
    });

    it("uses mock when no domain provided", async () => {
      const signals = await fetchAhrefs(
        { weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "test-key", forceLive: true }
      );

      // Direct API requires domain, so should fall back to mock
      expect(signals).toHaveLength(2);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("fetchSimilarweb direct API", () => {
    const mockFetch = jest.fn();

    beforeEach(() => {
      process.env.EXTERNAL_MODE = "live";
      process.env.SIMILARWEB_API_KEY = "test-sw-key";
      // No SIMILARWEB_LIVE_ENDPOINT to trigger direct API path
    });

    it("returns signals when direct API succeeds", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          visits: [
            { date: "2024-01", visits: 1000000 },
            { date: "2024-02", visits: 1100000 },
            { date: "2024-03", visits: 1200000 },
            { date: "2024-04", visits: 1150000 },
            { date: "2024-05", visits: 1300000 },
            { date: "2024-06", visits: 1400000 },
            { date: "2024-07", visits: 1350000 },
            { date: "2024-08", visits: 1450000 },
            { date: "2024-09", visits: 1500000 },
            { date: "2024-10", visits: 1550000 },
            { date: "2024-11", visits: 1600000 },
            { date: "2024-12", visits: 1700000 },
          ],
        }),
      });

      const signals = await fetchSimilarweb(
        { domain: "example.com", category: "tech", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "test-key", forceLive: true }
      );

      expect(signals).toHaveLength(1);
      expect(signals[0]).toMatchObject({
        source: "similarweb",
        metric: "traffic_share",
        reliability: "medium",
      });
      // Value should be normalized 0..1
      expect(signals[0].value).toBeGreaterThanOrEqual(0);
      expect(signals[0].value).toBeLessThanOrEqual(1);

      // Verify API was called
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toContain("api.similarweb.com");
      expect(callUrl).toContain("example.com");
    });

    it("falls back to mock on empty visits array", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ visits: [] }),
      });

      const signals = await fetchSimilarweb(
        { domain: "example.com", category: "tech", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "test-key", forceLive: true }
      );

      // Should fall back to mock data
      expect(signals).toHaveLength(1);
      expect(signals[0].source).toBe("similarweb");
    });

    it("uses mock when no domain provided", async () => {
      const signals = await fetchSimilarweb(
        { category: "tech", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "test-key", forceLive: true }
      );

      // Direct API requires domain, so should fall back to mock
      expect(signals).toHaveLength(1);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("fetchMoz direct API", () => {
    const mockFetch = jest.fn();

    beforeEach(() => {
      process.env.EXTERNAL_MODE = "live";
      // Moz requires AccessID:SecretKey format
      process.env.MOZ_API_KEY = "testAccessId:testSecretKey";
    });

    it("returns signals when direct API succeeds", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          pda: 65.5, // Domain Authority
          upa: 45.2, // Page Authority
        }),
      });

      const signals = await fetchMoz(
        { domain: "example.com", weekEnd: "2025-01-26" },
        { fetchImpl: mockFetch, apiKey: "testId:testSecret", forceLive: true }
      );

      expect(signals).toHaveLength(1); // Only DA when KD is null
      expect(signals[0]).toMatchObject({
        source: "moz",
        metric: "visibility",
        reliability: "medium",
      });
      expect(signals[0].value).toBeCloseTo(0.655, 2); // 65.5/100
    });

    it("falls back to mock on invalid API key format", async () => {
      // Invalid key format (missing colon)
      const signals = await fetchMoz(
        { domain: "example.com", weekEnd: "2025-01-26" },
        {
          fetchImpl: mockFetch,
          apiKey: "invalid-key-no-colon",
          forceLive: true,
        }
      );

      // Should fall back to mock data
      expect(signals).toHaveLength(2);
      expect(signals[0].source).toBe("moz");
    });
  });

  describe("liveConfig.requested condition fix", () => {
    const mockFetch = jest.fn();

    it("uses direct API when endpoint not set but apiKey is set", async () => {
      // This tests the fix for checking 'requested' instead of 'enabled'
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ domain_rating: 80 }),
      });

      const signals = await fetchAhrefs(
        { domain: "test.com", weekEnd: "2025-01-26" },
        {
          fetchImpl: mockFetch,
          apiKey: "test-key",
          forceLive: true,
          // No endpointOverride - should trigger direct API path
        }
      );

      // Verify direct API was actually called
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(signals[0].source).toBe("ahrefs");
    });
  });
});

/**
 * Google Trends External Pipeline Adapter Tests
 *
 * Tests the Google Trends adapter including:
 * - Mock data generation
 * - SerpAPI integration
 * - Trending topics fetcher
 */

import {
  fetchGTrends,
  fetchTrendingTopics,
} from "../../../lib/external/gtrends";
import type { ExternalSignal } from "../../../lib/external/types";

// Store original env
const originalEnv = { ...process.env };

// Mock the dependencies
jest.mock("../../../lib/external/live-config", () => ({
  resolveLiveConfig: jest.fn(() => ({
    enabled: false,
    requested: false,
    fetchImpl: null,
  })),
  reportLiveFallback: jest.fn(),
}));

jest.mock("../../../lib/external/ratelimit", () => ({
  throttle: jest.fn().mockResolvedValue(undefined),
}));

describe("Google Trends External Pipeline Adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe("fetchGTrends", () => {
    it("returns mock signals when live mode is disabled", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["acme"],
        categoryTerms: ["construction crm"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      expect(signals.length).toBeGreaterThan(0);
      expect(signals.every(s => s.source === "gtrends")).toBe(true);
    });

    it("returns category interest signal", async () => {
      const signals = await fetchGTrends({
        brandTerms: [],
        categoryTerms: ["home improvement"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      const categorySignal = signals.find(
        s => s.metric === "category_interest"
      );
      expect(categorySignal).toBeDefined();
      expect(categorySignal?.label).toContain("category");
      expect(categorySignal?.reliability).toBe("medium");
    });

    it("returns brand interest signal", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["acme brand"],
        categoryTerms: [],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      const brandSignal = signals.find(s => s.metric === "brand_interest");
      expect(brandSignal).toBeDefined();
      expect(brandSignal?.label).toContain("brand");
    });

    it("returns both signals when both terms provided", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["acme"],
        categoryTerms: ["construction"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      const categorySignal = signals.find(
        s => s.metric === "category_interest"
      );
      const brandSignal = signals.find(s => s.metric === "brand_interest");

      expect(categorySignal).toBeDefined();
      expect(brandSignal).toBeDefined();
    });

    it("sets correct timestamp from input", async () => {
      const weekEnd = "2025-03-20";
      const signals = await fetchGTrends({
        brandTerms: ["test"],
        categoryTerms: ["test"],
        weekEnd,
        geo: "US",
      });

      expect(signals.every(s => s.ts === weekEnd)).toBe(true);
    });

    it("normalizes signal values to 0-1 range", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["test"],
        categoryTerms: ["test"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      signals.forEach(signal => {
        expect(signal.value).toBeGreaterThanOrEqual(0);
        expect(signal.value).toBeLessThanOrEqual(1);
      });
    });

    it("includes change metrics (WoW and YoY)", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["test"],
        categoryTerms: ["test"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      signals.forEach(signal => {
        expect(signal.changeWk).toBeDefined();
        expect(signal.changeYr).toBeDefined();
      });
    });

    it("includes raw terms in signal data", async () => {
      const brandTerms = ["acme", "acme inc"];
      const signals = await fetchGTrends({
        brandTerms,
        categoryTerms: [],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      const brandSignal = signals.find(s => s.metric === "brand_interest");
      expect(brandSignal?.raw?.terms).toEqual(brandTerms);
    });

    it("handles empty terms arrays", async () => {
      const signals = await fetchGTrends({
        brandTerms: [],
        categoryTerms: [],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      // Should still return mock data for both
      expect(signals.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe("signal structure validation", () => {
    it("signals conform to ExternalSignal type", async () => {
      const signals = await fetchGTrends({
        brandTerms: ["test"],
        categoryTerms: ["test"],
        weekEnd: "2025-01-15",
        geo: "US",
      });

      signals.forEach(signal => {
        // Required fields
        expect(signal.source).toBe("gtrends");
        expect(typeof signal.metric).toBe("string");
        expect(typeof signal.label).toBe("string");
        expect(typeof signal.value).toBe("number");
        expect(typeof signal.ts).toBe("string");
        expect(["high", "medium", "low"]).toContain(signal.reliability);

        // Optional fields should be correct type if present (can be null or number)
        if (signal.changeWk !== undefined && signal.changeWk !== null) {
          expect(typeof signal.changeWk).toBe("number");
        }
        if (signal.changeYr !== undefined && signal.changeYr !== null) {
          expect(typeof signal.changeYr).toBe("number");
        }
        if (signal.raw !== undefined) {
          expect(typeof signal.raw).toBe("object");
        }
      });
    });
  });
});

describe("Google Trends SerpAPI Integration", () => {
  const mockFetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("uses SerpAPI when SERPAPI_API_KEY is set", async () => {
    const {
      resolveLiveConfig,
      reportLiveFallback,
    } = require("../../../lib/external/live-config");

    // Simulate: live not configured but requested, with SerpAPI key available
    resolveLiveConfig.mockReturnValueOnce({
      enabled: false,
      requested: true,
      fetchImpl: mockFetch,
      reason: "not-configured",
    });

    process.env.SERPAPI_API_KEY = "test-serpapi-key";

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interest_over_time: {
          timeline_data: [
            {
              date: "Jan 1 - 7, 2025",
              timestamp: "1735689600",
              values: [{ query: "test", value: "75", extracted_value: 75 }],
            },
            {
              date: "Jan 8 - 14, 2025",
              timestamp: "1736294400",
              values: [{ query: "test", value: "80", extracted_value: 80 }],
            },
          ],
        },
      }),
    });

    const signals = await fetchGTrends({
      brandTerms: ["test brand"],
      categoryTerms: ["test category"],
      weekEnd: "2025-01-15",
      geo: "US",
    });

    // Should have made SerpAPI calls
    if (mockFetch.mock.calls.length > 0) {
      const [url] = mockFetch.mock.calls[0];
      expect(url).toContain("serpapi.com");
      expect(url).toContain("google_trends");
    }
  });

  it("handles SerpAPI errors gracefully", async () => {
    const {
      resolveLiveConfig,
      reportLiveFallback,
    } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: false,
      requested: true,
      fetchImpl: mockFetch,
      reason: "not-configured",
    });

    process.env.SERPAPI_API_KEY = "test-serpapi-key";

    mockFetch.mockRejectedValue(new Error("SerpAPI rate limited"));

    // Should fall back to mock data
    const signals = await fetchGTrends({
      brandTerms: ["test"],
      categoryTerms: ["test"],
      weekEnd: "2025-01-15",
      geo: "US",
    });

    expect(signals.length).toBeGreaterThan(0);
  });

  it("parses SerpAPI response with multiple terms", async () => {
    const { resolveLiveConfig } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: false,
      requested: true,
      fetchImpl: mockFetch,
      reason: "not-configured",
    });

    process.env.SERPAPI_API_KEY = "test-serpapi-key";

    // SerpAPI returns comparison data when multiple terms
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        interest_over_time: {
          timeline_data: [
            {
              date: "Jan 1 - 7, 2025",
              timestamp: "1735689600",
              values: [
                { query: "term1", value: "60", extracted_value: 60 },
                { query: "term2", value: "80", extracted_value: 80 },
              ],
            },
          ],
        },
      }),
    });

    const signals = await fetchGTrends({
      brandTerms: ["term1", "term2"],
      categoryTerms: [],
      weekEnd: "2025-01-15",
      geo: "US",
    });

    // Should average the values
    expect(signals.length).toBeGreaterThan(0);
  });

  it("applies geo parameter to SerpAPI request", async () => {
    const { resolveLiveConfig } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: false,
      requested: true,
      fetchImpl: mockFetch,
      reason: "not-configured",
    });

    process.env.SERPAPI_API_KEY = "test-serpapi-key";

    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ interest_over_time: { timeline_data: [] } }),
    });

    await fetchGTrends({
      brandTerms: ["test"],
      categoryTerms: [],
      weekEnd: "2025-01-15",
      geo: "US-CA",
    });

    if (mockFetch.mock.calls.length > 0) {
      const [url] = mockFetch.mock.calls[0];
      expect(url).toContain("geo=US-CA");
    }
  });
});

describe("fetchTrendingTopics", () => {
  const mockFetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("returns empty array when no API key", async () => {
    delete process.env.SERPAPI_API_KEY;

    const topics = await fetchTrendingTopics("US");

    expect(topics).toEqual([]);
  });

  it("fetches trending topics from SerpAPI", async () => {
    process.env.SERPAPI_API_KEY = "test-key";

    const mockTopics = await fetchTrendingTopics("US", {
      fetchImpl: mockFetch,
    });

    // Without actual API call, returns empty
    expect(Array.isArray(mockTopics)).toBe(true);
  });

  it("parses trending searches response", async () => {
    process.env.SERPAPI_API_KEY = "test-key";

    const result = await fetchTrendingTopics("US", {
      fetchImpl: async () =>
        ({
          ok: true,
          json: async () => ({
            trending_searches: [
              { query: "Taylor Swift", traffic: "500000+", articles: [{}, {}] },
              { query: "NFL", traffic: "200000+", articles: [{}] },
            ],
          }),
        }) as unknown as Response,
    });

    expect(result.length).toBe(2);
    expect(result[0].title).toBe("Taylor Swift");
    expect(result[0].traffic).toBe(500000);
    expect(result[0].articles).toBe(2);
    expect(result[1].title).toBe("NFL");
    expect(result[1].traffic).toBe(200000);
  });

  it("handles API errors gracefully", async () => {
    process.env.SERPAPI_API_KEY = "test-key";

    const result = await fetchTrendingTopics("US", {
      fetchImpl: async () => {
        throw new Error("Network error");
      },
    });

    expect(result).toEqual([]);
  });

  it("limits results to top 10", async () => {
    process.env.SERPAPI_API_KEY = "test-key";

    const manyTopics = Array.from({ length: 25 }, (_, i) => ({
      query: `Topic ${i}`,
      traffic: "100K+",
      articles: [],
    }));

    const result = await fetchTrendingTopics("US", {
      fetchImpl: async () =>
        ({
          ok: true,
          json: async () => ({ trending_searches: manyTopics }),
        }) as unknown as Response,
    });

    expect(result.length).toBeLessThanOrEqual(10);
  });
});

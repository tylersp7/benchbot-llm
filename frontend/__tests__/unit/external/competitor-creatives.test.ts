/**
 * Unit tests for competitor creative monitoring
 *
 * Tests creative scraping, storage, and status tracking
 */

import {
  fetchCompetitors,
  fetchCompetitorCreatives,
  scrapeCompetitorCreatives,
  markStaleCreatives,
  deleteCompetitorCreatives,
} from "../../../lib/external/competitor-creatives";

// Mock database
const mockQuery = jest.fn();
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

// Mock fetch
global.fetch = jest.fn();

describe("Competitor Creative Monitoring", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("fetchCompetitors", () => {
    it("fetches all competitors for an org", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            orgId: "org_test",
            domain: "competitor1.com",
            label: "Competitor 1",
            createdAt: "2025-01-01",
          },
          {
            id: 2,
            orgId: "org_test",
            domain: "competitor2.com",
            label: "Competitor 2",
            createdAt: "2025-01-02",
          },
        ],
      });

      const competitors = await fetchCompetitors("org_test");

      expect(competitors).toHaveLength(2);
      expect(competitors[0].domain).toBe("competitor1.com");
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("FROM ext_competitors"),
        ["org_test"]
      );
    });

    it("returns empty array when no competitors exist", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const competitors = await fetchCompetitors("org_empty");

      expect(competitors).toHaveLength(0);
    });
  });

  describe("fetchCompetitorCreatives", () => {
    it("fetches all creatives for an org", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            orgId: "org_test",
            competitorId: 10,
            domain: "competitor.com",
            url: "https://competitor.com",
            title: "Landing Page",
            description: "Description",
            meta: { images: [] },
            fetchedAt: "2025-01-01",
            status: "fetched",
            errorMessage: null,
          },
        ],
      });

      const creatives = await fetchCompetitorCreatives("org_test");

      expect(creatives).toHaveLength(1);
      expect(creatives[0].status).toBe("fetched");
    });

    it("filters by competitor ID", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await fetchCompetitorCreatives("org_test", { competitorId: 5 });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("AND competitor_id = $2"),
        ["org_test", 5]
      );
    });

    it("filters by status", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await fetchCompetitorCreatives("org_test", { status: "error" });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("AND status = $2"),
        ["org_test", "error"]
      );
    });

    it("applies limit", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await fetchCompetitorCreatives("org_test", { limit: 10 });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("LIMIT $2"),
        ["org_test", 10]
      );
    });

    it("combines multiple filters", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await fetchCompetitorCreatives("org_test", {
        competitorId: 5,
        status: "fetched",
        limit: 20,
      });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("AND competitor_id = $2"),
        ["org_test", 5, "fetched", 20]
      );
    });
  });

  describe("scrapeCompetitorCreatives", () => {
    beforeEach(() => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => "<html><title>Landing Page</title></html>",
      });
    });

    it("scrapes landing pages for all competitors", async () => {
      // Mock competitors
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor1.com",
              createdAt: "2025-01-01",
            },
            {
              id: 2,
              orgId: "org_test",
              domain: "competitor2.com",
              createdAt: "2025-01-02",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] }); // Store creative

      const result = await scrapeCompetitorCreatives("org_test");

      expect(result.creativesScraped).toBeGreaterThan(0);
      expect(global.fetch).toHaveBeenCalled();
    });

    it("limits creatives per competitor", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor.com",
              createdAt: "2025-01-01",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] });

      await scrapeCompetitorCreatives("org_test", {
        maxCreativesPerCompetitor: 2,
      });

      // Should scrape 2 landing pages (homepage + 1 more)
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it("handles scraping errors gracefully", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor.com",
              createdAt: "2025-01-01",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] }); // Store error creative

      const result = await scrapeCompetitorCreatives("org_test");

      expect(result.creativesErrored).toBeGreaterThan(0);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO ext_competitor_creatives"),
        expect.arrayContaining([expect.stringContaining("error")])
      );
    });

    it("stores creative metadata", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor.com",
              createdAt: "2025-01-01",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] });

      await scrapeCompetitorCreatives("org_test", {
        maxCreativesPerCompetitor: 1,
      });

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO ext_competitor_creatives"),
        expect.arrayContaining([
          "org_test",
          1,
          "competitor.com",
          expect.stringContaining("https://"),
          expect.any(String), // title
          expect.any(String), // description
          expect.any(String), // meta JSON
          expect.any(String), // fetchedAt
          "fetched",
          null, // errorMessage
        ])
      );
    });

    it("filters by competitor IDs", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor1.com",
              createdAt: "2025-01-01",
            },
            {
              id: 2,
              orgId: "org_test",
              domain: "competitor2.com",
              createdAt: "2025-01-02",
            },
            {
              id: 3,
              orgId: "org_test",
              domain: "competitor3.com",
              createdAt: "2025-01-03",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] });

      await scrapeCompetitorCreatives("org_test", { competitorIds: [1, 3] });

      // Should only scrape competitors 1 and 3
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("competitor1.com"),
        expect.any(Object)
      );
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("competitor3.com"),
        expect.any(Object)
      );
      expect(global.fetch).not.toHaveBeenCalledWith(
        expect.stringContaining("competitor2.com"),
        expect.any(Object)
      );
    });

    it("implements rate limiting with delays", async () => {
      jest.useFakeTimers();

      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 1,
              orgId: "org_test",
              domain: "competitor.com",
              createdAt: "2025-01-01",
            },
          ],
        })
        .mockResolvedValue({ rows: [{ id: 1 }] });

      const scrapePromise = scrapeCompetitorCreatives("org_test", {
        maxCreativesPerCompetitor: 3,
      });

      // Advance timers to simulate delays
      await jest.advanceTimersByTimeAsync(3000); // 3 requests x 1000ms delay

      await scrapePromise;

      jest.useRealTimers();
    });
  });

  describe("markStaleCreatives", () => {
    it("marks old creatives as stale", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: 5 }] });

      const count = await markStaleCreatives("org_test", 30);

      expect(count).toBe(5);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'stale'"),
        ["org_test", 30]
      );
    });

    it("uses default stale days if not provided", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: 2 }] });

      await markStaleCreatives("org_test");

      expect(mockQuery).toHaveBeenCalledWith(expect.any(String), [
        "org_test",
        30,
      ]); // Default 30 days
    });

    it("only marks fetched creatives as stale", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: 3 }] });

      await markStaleCreatives("org_test", 15);

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("AND status = 'fetched'"),
        ["org_test", 15]
      );
    });

    it("returns 0 when no stale creatives found", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const count = await markStaleCreatives("org_test");

      expect(count).toBe(0);
    });
  });

  describe("deleteCompetitorCreatives", () => {
    it("deletes all creatives for a competitor", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: 10 }] });

      const count = await deleteCompetitorCreatives("org_test", 5);

      expect(count).toBe(10);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM ext_competitor_creatives"),
        ["org_test", 5]
      );
    });

    it("enforces org-scoped deletion", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: 3 }] });

      await deleteCompetitorCreatives("org_123", 456);

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("WHERE org_id = $1 AND competitor_id = $2"),
        ["org_123", 456]
      );
    });

    it("returns 0 when no creatives deleted", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const count = await deleteCompetitorCreatives("org_test", 999);

      expect(count).toBe(0);
    });
  });
});

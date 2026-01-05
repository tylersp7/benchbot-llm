/**
 * E2E tests for external-advance cron workflow
 *
 * Tests the complete advanced external signals workflow including:
 * - CRPS interval tuning
 * - Geo-weighted aggregation
 * - Category auto-discovery
 * - Competitor creative scraping
 */

import { createMocks } from "node-mocks-http";
import handler from "../../pages/api/cron/external-advance";

// Mock cron middleware
jest.mock("../../lib/cron-middleware", () => ({
  validateCronMethod: jest.fn(() => true),
  validateCronRequest: jest.fn(() => ({ authorized: true })),
  createCronTimer: jest.fn(() => ({
    logComplete: jest.fn(),
    getResult: jest.fn(() => ({ durationMs: 1000 })),
  })),
}));

// Mock database
const mockQuery = jest.fn();
jest.mock("../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

// Mock interval tuning
jest.mock("../../lib/server/forecast-interval-tuning", () => ({
  upsertIntervalTuning: jest.fn(async (rows: any[]) => rows.length),
}));

// Mock category discovery
jest.mock("../../lib/external/category-discovery", () => ({
  discoverCategories: jest.fn(async () => ({
    embeddingsGenerated: 5,
    proposalsCreated: 2,
    proposals: [
      {
        id: 1,
        terms: ["crm", "construction"],
        label: "Construction CRM",
        confidence: 0.85,
      },
      {
        id: 2,
        terms: ["real estate", "software"],
        label: "Real Estate Software",
        confidence: 0.78,
      },
    ],
  })),
}));

// Mock competitor creatives
jest.mock("../../lib/external/competitor-creatives", () => ({
  scrapeCompetitorCreatives: jest.fn(async () => ({
    creativesScraped: 10,
    creativesErrored: 1,
    creatives: [
      {
        id: 1,
        url: "https://competitor.com",
        title: "Landing Page",
        status: "fetched",
      },
    ],
  })),
}));

import { validateCronRequest } from "../../lib/cron-middleware";
import { upsertIntervalTuning } from "../../lib/server/forecast-interval-tuning";
import { discoverCategories } from "../../lib/external/category-discovery";
import { scrapeCompetitorCreatives } from "../../lib/external/competitor-creatives";

const mockValidateCron = validateCronRequest as jest.Mock;
const mockUpsertIntervalTuning = upsertIntervalTuning as jest.Mock;
const mockDiscoverCategories = discoverCategories as jest.Mock;
const mockScrapeCreatives = scrapeCompetitorCreatives as jest.Mock;

describe("External Advance Workflow E2E", () => {
  const originalEnv = process.env.EXTERNAL_ADVANCED;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXTERNAL_ADVANCED = "1"; // Enable feature flag
  });

  afterEach(() => {
    process.env.EXTERNAL_ADVANCED = originalEnv;
  });

  describe("Successful workflow", () => {
    it("completes full advanced external signals workflow", async () => {
      // Mock accuracy aggregates
      mockQuery
        .mockResolvedValueOnce({
          // Accuracy aggregates
          rows: [
            {
              org_id: "org_test",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 15.5,
              avg_coverage: 0.82,
              avg_crps: 12.3,
              avg_forecast_p50: 100,
              sample_count: 25,
            },
            {
              org_id: "org_test2",
              metric: "conversions",
              horizon_days: 14,
              avg_smape: 18.2,
              avg_coverage: 0.88,
              avg_crps: 10.5,
              avg_forecast_p50: 50,
              sample_count: 30,
            },
          ],
        })
        .mockResolvedValueOnce({
          // Geo weights
          rows: [
            { org_id: "org_test", metric: "leads", weight: 1.2 },
            { org_id: "org_test2", metric: "conversions", weight: 0.9 },
          ],
        })
        .mockResolvedValueOnce({
          // Competitor inserts
          rowCount: 3,
        })
        .mockResolvedValue({
          // Campaign texts for category discovery
          rows: [
            { text: "AI-powered construction CRM for contractors" },
            { text: "Real estate management software platform" },
          ],
        });

      const { req, res } = createMocks({
        method: "GET",
        headers: {
          authorization: `Bearer ${process.env.X_CRON_TOKEN}`,
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.processed).toBe(2); // 2 interval tuning updates
      expect(response.competitors).toBe(3); // 3 competitor inserts
      expect(response.categoryProposals).toBe(4); // 2 orgs x 2 proposals each
      expect(response.categoryEmbeddings).toBe(10); // 2 orgs x 5 embeddings each
      expect(response.creativesScraped).toBe(20); // 2 orgs x 10 creatives each
      expect(response.creativesErrored).toBe(2); // 2 orgs x 1 error each
      expect(response.durationMs).toBeDefined();

      // Verify interval tuning called
      expect(mockUpsertIntervalTuning).toHaveBeenCalledWith([
        {
          orgId: "org_test",
          metric: "leads",
          horizonDays: 7,
          crps: 12.3,
          intervalScale: expect.any(Number),
        },
        {
          orgId: "org_test2",
          metric: "conversions",
          horizonDays: 14,
          crps: 10.5,
          intervalScale: expect.any(Number),
        },
      ]);

      // Verify category discovery called for both orgs
      expect(mockDiscoverCategories).toHaveBeenCalledTimes(2);
      expect(mockDiscoverCategories).toHaveBeenCalledWith({
        orgId: "org_test",
        campaignTexts: expect.any(Array),
        minConfidence: 0.7,
        maxProposals: 5,
      });

      // Verify competitor scraping called for both orgs
      expect(mockScrapeCreatives).toHaveBeenCalledTimes(2);
      expect(mockScrapeCreatives).toHaveBeenCalledWith("org_test", {
        maxCreativesPerCompetitor: 3,
      });
    });

    it("handles orgs with no campaign data gracefully", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              org_id: "org_empty",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 15.5,
              avg_coverage: 0.82,
              avg_crps: 12.3,
              avg_forecast_p50: 100,
              sample_count: 25,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }) // No geo weights
        .mockResolvedValueOnce({ rowCount: 0 }) // No competitor inserts
        .mockResolvedValueOnce({ rows: [] }); // No campaign texts

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      // Category discovery should not be called if no campaign texts
      expect(mockDiscoverCategories).not.toHaveBeenCalled();

      // Competitor scraping should still be called
      expect(mockScrapeCreatives).toHaveBeenCalledTimes(1);
    });
  });

  describe("Feature flag disabled", () => {
    it("returns early when EXTERNAL_ADVANCED is not enabled", async () => {
      process.env.EXTERNAL_ADVANCED = "0"; // Disable

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.disabled).toBe(true);
      expect(response.processed).toBe(0);
      expect(response.competitors).toBe(0);

      // No database queries or processing should occur
      expect(mockQuery).not.toHaveBeenCalled();
      expect(mockUpsertIntervalTuning).not.toHaveBeenCalled();
      expect(mockDiscoverCategories).not.toHaveBeenCalled();
      expect(mockScrapeCreatives).not.toHaveBeenCalled();
    });
  });

  describe("Authorization", () => {
    it("rejects unauthorized requests", async () => {
      mockValidateCron.mockReturnValueOnce({
        authorized: false,
        status: 401,
        error: "Unauthorized",
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
    });
  });

  describe("Method validation", () => {
    it("rejects non-GET methods", async () => {
      const { validateCronMethod } = require("../../lib/cron-middleware");
      validateCronMethod.mockReturnValueOnce(false);

      const { req, res } = createMocks({
        method: "POST",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toBe("GET");
    });
  });

  describe("Error handling", () => {
    it("handles database errors gracefully", async () => {
      mockQuery.mockRejectedValueOnce(new Error("Database connection failed"));

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        ok: false,
        error: "Database connection failed",
      });
    });

    it("continues processing if category discovery fails for one org", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              org_id: "org_1",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 15,
              avg_coverage: 0.8,
              avg_crps: 10,
              avg_forecast_p50: 100,
              sample_count: 20,
            },
            {
              org_id: "org_2",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 16,
              avg_coverage: 0.85,
              avg_crps: 11,
              avg_forecast_p50: 110,
              sample_count: 22,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValue({ rows: [{ text: "campaign text" }] });

      mockDiscoverCategories
        .mockResolvedValueOnce({
          embeddingsGenerated: 5,
          proposalsCreated: 2,
          proposals: [],
        })
        .mockRejectedValueOnce(new Error("OpenAI rate limit")); // Fail for org_2

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      // Should have results from org_1 only
      expect(response.categoryProposals).toBe(2);
      expect(response.categoryEmbeddings).toBe(5);
    });

    it("continues processing if competitor scraping fails for one org", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              org_id: "org_1",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 15,
              avg_coverage: 0.8,
              avg_crps: 10,
              avg_forecast_p50: 100,
              sample_count: 20,
            },
            {
              org_id: "org_2",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 16,
              avg_coverage: 0.85,
              avg_crps: 11,
              avg_forecast_p50: 110,
              sample_count: 22,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValue({ rows: [] }); // No campaign texts

      mockScrapeCreatives
        .mockResolvedValueOnce({
          creativesScraped: 10,
          creativesErrored: 0,
          creatives: [],
        })
        .mockRejectedValueOnce(new Error("Network timeout")); // Fail for org_2

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      // Should have results from org_1 only
      expect(response.creativesScraped).toBe(10);
      expect(response.creativesErrored).toBe(0);
    });
  });

  describe("CRPS interval tuning", () => {
    it("computes interval scales with geo-weighting", async () => {
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              org_id: "org_test",
              metric: "leads",
              horizon_days: 7,
              avg_smape: 15.5,
              avg_coverage: 0.7, // Low coverage
              avg_crps: 25.0, // High CRPS
              avg_forecast_p50: 100,
              sample_count: 25,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ org_id: "org_test", metric: "leads", weight: 1.3 }], // Geo weight
        })
        .mockResolvedValueOnce({ rowCount: 0 })
        .mockResolvedValue({ rows: [] });

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);

      // Verify interval tuning called with scaled interval
      expect(mockUpsertIntervalTuning).toHaveBeenCalledWith([
        {
          orgId: "org_test",
          metric: "leads",
          horizonDays: 7,
          crps: 25.0,
          intervalScale: expect.any(Number), // Should be > 1 due to low coverage + high CRPS
        },
      ]);

      const intervalScale = (mockUpsertIntervalTuning as jest.Mock).mock
        .calls[0][0][0].intervalScale;
      expect(intervalScale).toBeGreaterThan(1); // Widened interval
    });
  });
});

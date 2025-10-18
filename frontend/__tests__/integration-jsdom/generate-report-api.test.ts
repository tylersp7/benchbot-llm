/**
 * Integration Tests for Generate Report API
 *
 * Tests the main report generation endpoint with file uploads,
 * CSV processing, AI integration, and forecasting capabilities
 */

import { createMocks } from "node-mocks-http";
import generateReportHandler, { requestCache } from "../../pages/api/generate-report";
import { promises as fs } from "fs";
import path from "path";

jest.mock("../../lib/db/client", () => ({
  __esModule: true,
  withPgClient: jest.fn(async (callback: any) => {
    const client = { query: jest.fn() };
    return callback(client);
  }),
}));

// Mock Clerk auth to return authenticated user for these tests
jest.mock('@clerk/nextjs/server', () => ({
  getAuth: jest.fn(),
  auth: jest.fn(() => ({
    userId: 'test-user-id-123',
    orgId: 'test-org-id-456',
  })),
  clerkClient: {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembership: jest.fn(),
    },
  },
}));

// Mock OpenAI
const mockOpenAI = {
  chat: {
    completions: {
      create: jest.fn(),
    },
  },
};

jest.mock("openai", () => {
  return jest.fn().mockImplementation(() => mockOpenAI);
});

// Create mockFormParse function that can be modified in tests
const mockFormParse = jest.fn((req: any, callback?: any) => {
  const defaultFields = {
    client_name: ["Test Client"],
    enable_forecasting: ["false"],
    industry: ["b2b_saas"],
  };
  const defaultFiles = {
    file: [
      {
        filepath: "/tmp/test.csv",
        originalFilename: "test.csv",
        mimetype: "text/csv",
        size: 1000,
      },
    ],
  };

  // Support both callback and promise-based API (formidable v3+)
  if (callback) {
    callback(null, defaultFields, defaultFiles);
  }
  return Promise.resolve([defaultFields, defaultFiles]);
});

// Mock formidable for file upload testing - uses promise-based API (formidable v3+)
jest.mock("formidable", () => ({
  __esModule: true,
  IncomingForm: jest.fn(() => ({
    parse: mockFormParse,
  })),
}));

// Mock forecasting service
jest.mock("../../lib/forecasting", () => ({
  ForecastingService: jest.fn().mockImplementation(() => ({
    generateForecast: jest.fn().mockReturnValue({
      trend_projections: [
        {
          metric_name: "CTR",
          period: "7_day",
          method: "moving_average",
          projected_values: [0.025, 0.026, 0.027],
          confidence: 0.8,
          trend_direction: "increasing",
          growth_rate: 10.5,
        },
      ],
      industry_benchmarks: [
        {
          metric_name: "CTR",
          industry: "b2b_saas",
          current_value: 0.025,
          percentile: 65,
          benchmark_data: { p25: 0.012, p50: 0.018, p75: 0.025, p90: 0.035 },
          performance_assessment: "good",
          recommendations: ["Continue current strategy"],
        },
      ],
      forecast_insights: [
        {
          type: "opportunity",
          title: "Growth Opportunity Detected",
          description: "CTR showing positive trend",
          metrics_involved: ["CTR"],
          confidence: 0.8,
          recommended_actions: [
            "Monitor closely",
            "Scale successful campaigns",
          ],
          time_horizon: "immediate",
        },
      ],
      danger_zones: [],
      growth_opportunities: ["CTR showing 10.5% growth potential"],
      overall_trend: "positive",
    }),
  })),
}));

// Mock cache manager to disable caching during tests
jest.mock("../../lib/cache-manager", () => ({
  cacheManager: {
    init: jest.fn().mockResolvedValue(undefined),
    get: jest.fn().mockResolvedValue(null), // Always return null (cache miss)
    set: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    getStats: jest.fn().mockReturnValue({ entries: 0, size: 0, hits: 0, expired: 0, hitRate: 0, utilizationPercent: 0 }),
  },
  CacheKeyGenerator: {
    forAPIRequest: jest.fn((namespace: string, params: any) => `test-cache-key-${namespace}`),
    forReport: jest.fn((clientName: string, startDate: string, endDate: string) => `test-cache-key-report-${clientName}`),
    forCSV: jest.fn((fileContent: string) => `test-cache-key-csv`),
    forPDF: jest.fn((reportId: string) => `test-cache-key-pdf-${reportId}`),
  },
  CACHE_CONFIG: {
    // Fixed: Use lowercase "ttl" to match actual implementation
    ttl: {
      apiResponse: 5 * 60 * 1000,
      reportData: 10 * 60 * 1000,
      csvProcessing: 3 * 60 * 1000,
      pdfGeneration: 15 * 60 * 1000,
      aiInsights: 30 * 60 * 1000,
      staticAssets: 24 * 60 * 60 * 1000,
      userPreferences: 7 * 24 * 60 * 60 * 1000,
    },
    limits: {
      maxMemorySize: 50 * 1024 * 1024,
      maxEntries: 1000,
      maxEntrySize: 5 * 1024 * 1024,
      evictionRatio: 0.2,
    },
    strategies: {
      networkFirst: ["api/health", "api/diagnostics"],
      cacheFirst: ["static", "fonts", "images"],
      staleWhileRevalidate: ["api/generate-report", "api/industry-benchmarks"],
      networkOnly: ["api/send-email", "api/auth"],
    },
  },
  // Mock classes to prevent singleton issues
  CacheManager: jest.fn().mockImplementation(() => ({
    init: jest.fn().mockResolvedValue(undefined),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    getStats: jest.fn().mockReturnValue({ entries: 0, size: 0, hits: 0, expired: 0, hitRate: 0, utilizationPercent: 0 }),
  })),
  LRUCache: jest.fn().mockImplementation(() => ({
    get: jest.fn().mockReturnValue(null),
    set: jest.fn().mockReturnValue(true),
    delete: jest.fn().mockReturnValue(true),
    clear: jest.fn(),
    getStats: jest.fn().mockReturnValue({ entries: 0, size: 0, hits: 0, expired: 0, hitRate: 0, utilizationPercent: 0 }),
  })),
  PersistentCache: jest.fn().mockImplementation(() => ({
    init: jest.fn().mockResolvedValue(undefined),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
    cleanup: jest.fn().mockResolvedValue(0),
  })),
}));

// Test counter for truly unique CSV data across all tests
let testCounter = 0;

import { withPgClient } from "../../lib/db/client";

describe("/api/generate-report Integration Tests", () => {
  beforeEach(() => {
    // Increment test counter for unique CSV data
    testCounter++;

    // Reset all mocks
    jest.clearAllMocks();
    (withPgClient as jest.Mock).mockClear();
    const mockQuery = jest.fn();
    (withPgClient as jest.Mock).mockImplementation(async (callback: any) => {
      const client = { query: mockQuery };
      return callback(client);
    });

    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SUM(clicks)")) {
        return { rows: [{ clicks: "250" }] };
      }
      if (sql.includes("FROM data_quality_flags")) {
        return { rows: [] };
      }
      if (sql.includes("forecast_accuracy_samples")) {
        return { rows: [{ smape: 0.15, coverage: 0.75 }] };
      }
      return { rows: [] };
    });

    // Clear the Map cache to prevent cross-test pollution
    requestCache.clear();

    // CRITICAL: Reset cacheManager.get to always return null (cache miss)
    const { cacheManager } = require('../../lib/cache-manager');
    cacheManager.get.mockResolvedValue(null);
    cacheManager.init.mockResolvedValue(undefined);
    cacheManager.set.mockResolvedValue(undefined);
    cacheManager.clear.mockResolvedValue(undefined);

    // Setup environment variables
    process.env.OPENAI_API_KEY = "sk-test-key-for-testing";

    // Setup getAuth mock
    const { getAuth } = require('@clerk/nextjs/server');
    (getAuth as jest.Mock).mockReturnValue({ userId: 'test-user-id-123' });

    // Reset mockFormParse to default behavior
    mockFormParse.mockImplementation((req: any, callback?: any) => {
      const defaultFields = {
        client_name: ["Test Client"],
        enable_forecasting: ["false"],
        industry: ["b2b_saas"],
      };
      const defaultFiles = {
        file: [
          {
            filepath: "/tmp/test.csv",
            originalFilename: "test.csv",
            mimetype: "text/csv",
            size: 1000,
          },
        ],
      };

      if (callback) {
        callback(null, defaultFields, defaultFiles);
      }
      return Promise.resolve([defaultFields, defaultFiles]);
    });

    // Default successful OpenAI response
    mockOpenAI.chat.completions.create.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify({
              executive_summary: {
                what_happened: [
                  "Spend increased by 11.1%",
                  "CTR improved by 4.2%",
                ],
                efficiency:
                  "Campaign efficiency remained stable with slight improvements",
                interpretation:
                  "Overall performance shows positive momentum with controlled spending",
              },
              recommendations: [
                {
                  horizon: "immediate",
                  title: "Monitor Performance Metrics",
                  actions: ["Track CTR daily", "Review spend efficiency"],
                  success_metric: "CTR > 2.5%",
                },
              ],
              monitoring_plan: {
                metrics: ["Spend", "CTR", "CVR"],
                alerts: ["CTR drops below 2%", "Spend increases >20%"],
              },
            }),
          },
        },
      ],
    });

    // Use unique CSV content with test counter to avoid cache hits across tests
    const testId = `test-${testCounter}`;
    const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions,TestID\n2023-01-01,1000,10000,500,50,10,${testId}\n2023-01-02,1100,11000,550,55,11,${testId}`;
    jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  describe("Authentication and Authorization", () => {
    test("accepts requests with valid Clerk session", async () => {
      const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,10000,500,50,10\n2023-01-02,1100,11000,550,55,11\n2023-01-03,900,9000,450,45,9\n2023-01-04,950,9500,475,48,10\n2023-01-05,1050,10500,525,53,11\n2023-01-06,1150,11500,575,58,12\n2023-01-07,1200,12000,600,60,12\n2023-01-08,1250,12500,625,63,13\n2023-01-09,1100,11000,550,55,11\n2023-01-10,1000,10000,500,50,10\n2023-01-11,1050,10500,525,53,11\n2023-01-12,1100,11000,550,55,11\n2023-01-13,1150,11500,575,58,12\n2023-01-14,1200,12000,600,60,12`;



      // Mock fs.readFile to return test CSV content
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });
  });

  describe("File Upload and CSV Processing", () => {
    

    test("processes valid CSV data correctly", async () => {
      const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,10000,500,50,10\n2023-01-02,1100,11000,550,55,11\n2023-01-03,900,9000,450,45,9\n2023-01-04,950,9500,475,48,10\n2023-01-05,1050,10500,525,53,11\n2023-01-06,1150,11500,575,58,12\n2023-01-07,1200,12000,600,60,12\n2023-01-08,1250,12500,625,63,13\n2023-01-09,1100,11000,550,55,11\n2023-01-10,1000,10000,500,50,10\n2023-01-11,1050,10500,525,53,11\n2023-01-12,1100,11000,550,55,11\n2023-01-13,1150,11500,575,58,12\n2023-01-14,1200,12000,600,60,12`;

      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(true);
      expect(responseData.report).toBeDefined();
      expect(responseData.report.client_name).toBe("Test Client");
      expect(responseData.report.high_level).toBeDefined();
      expect(responseData.report.high_level.length).toBeGreaterThan(0);
    expect(responseData.report.confidence_summary).toBeDefined();
    expect(responseData.report.confidence_summary.total_metrics).toBeGreaterThan(0);
    expect(Array.isArray(responseData.report.confidence_summary.reasons)).toBe(true);
    expect(responseData.report.confidence_summary.adjusted_score).toBeDefined();
    expect(Array.isArray(responseData.report.data_quality_flags)).toBe(true);
      expect(responseData.confidenceNarrative).toEqual(
        expect.stringContaining("Average confidence score")
      );

      // Check that KPIs are calculated correctly
      const spendMetric = responseData.report.high_level.find(
        (m: any) => m.label === "Spend"
      );
      expect(spendMetric).toBeDefined();
      expect(spendMetric.current).toBeGreaterThan(0);
      expect(spendMetric.previous).toBeGreaterThan(0);
      expect(spendMetric.confidence).toBeDefined();
      expect(spendMetric.confidence_score).toEqual(
        expect.any(Number)
      );
      const cvrMetric = responseData.report.high_level.find(
        (m: any) => m.label === "CVR"
      );
      expect(cvrMetric?.adjusted_value).toEqual(expect.any(Number));
      expect(Array.isArray(cvrMetric?.confidence_factors)).toBe(true);
    });

    test("handles CSV with missing columns", async () => {
      const csvContent = `Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550\n2023-01-03,900,450\n2023-01-04,950,475\n2023-01-05,1050,525\n2023-01-06,1150,575\n2023-01-07,1200,600\n2023-01-08,1250,625\n2023-01-09,1100,550\n2023-01-10,1000,500\n2023-01-11,1050,525\n2023-01-12,1100,550\n2023-01-13,1150,575\n2023-01-14,1200,600`;

      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(true);

      // Should handle missing columns gracefully
      const metrics = responseData.report.high_level;
      const spendMetric = metrics.find((m: any) => m.label === "Spend");
      expect(spendMetric).toBeDefined();
    });

    test("rejects invalid CSV format", async () => {
      const invalidCsv = "This is not a CSV file\nJust random text";

      jest.spyOn(fs, "readFile").mockResolvedValue(invalidCsv);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);

      const responseData = JSON.parse(res._getData());
      expect(responseData.error).toContain("Invalid CSV format");
    });

    test("handles empty CSV file", async () => {
      jest.spyOn(fs, "readFile").mockResolvedValue("");

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
    });

    test("handles file reading errors", async () => {
      jest.spyOn(fs, "readFile").mockRejectedValue(new Error("File not found"));

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(500);

      const responseData = JSON.parse(res._getData());
      expect(responseData.error).toBe("Failed to generate report");
    });
  });

  describe("OpenAI Integration", () => {
    beforeEach(() => {
      // Use unique CSV content and client name with test counter from main beforeEach
      const testId = `test-${testCounter}-openai`;  // Add suffix to ensure uniqueness
      const csvContent =
        `Date,Spend,Impressions,Clicks,Leads,Conversions,TestID\n2023-01-01,1000,10000,500,50,10,${testId}\n2023-01-02,1100,11000,550,55,11,${testId}\n2023-01-03,900,9000,450,45,9,${testId}\n2023-01-04,950,9500,475,48,10,${testId}\n2023-01-05,1050,10500,525,53,11,${testId}\n2023-01-06,1150,11500,575,58,12,${testId}\n2023-01-07,1200,12000,600,60,12,${testId}\n2023-01-08,1250,12500,625,63,13,${testId}\n2023-01-09,1100,11000,550,55,11,${testId}\n2023-01-10,1000,10000,500,50,10,${testId}\n2023-01-11,1050,10500,525,53,11,${testId}\n2023-01-12,1100,11000,550,55,11,${testId}\n2023-01-13,1150,11500,575,58,12,${testId}\n2023-01-14,1200,12000,600,60,12,${testId}`;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      // Override formidable mock with unique client name for this describe block
      mockFormParse.mockImplementation((req: any, callback?: any) => {
        const fields = {
          client_name: [`Test Client ${testId}`], // Unique client name
          enable_forecasting: ["false"],
          industry: ["b2b_saas"],
        };
        const files = {
          file: [
            {
              filepath: "/tmp/test.csv",
              originalFilename: "test.csv",
              mimetype: "text/csv",
              size: 1000,
            },
          ],
        };

        if (callback) {
          callback(null, fields, files);
        }
        return Promise.resolve([fields, files]);
      });
    });

    test("calls OpenAI with correct parameters", async () => {
      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You output only valid JSON." },
          {
            role: "user",
            content: expect.stringContaining(
              "marketing performance" // Match the dynamic client name pattern
            ),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      });
    });

    test("handles OpenAI API errors gracefully", async () => {
      mockOpenAI.chat.completions.create.mockRejectedValue(
        new Error("OpenAI API Error")
      );

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(true);
      expect(responseData.report.interpretation).toContain(
        "AI insights temporarily unavailable"
      );
    });

    test("handles malformed OpenAI JSON response", async () => {
      mockOpenAI.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: "This is not valid JSON",
            },
          },
        ],
      });

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.report.interpretation).toContain(
        "AI insights temporarily unavailable"
      );
    });

    test("uses GPT-4o-mini model for cost optimization", async () => {
      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      const openAICall = mockOpenAI.chat.completions.create.mock.calls[0][0];
      expect(openAICall.model).toBe("gpt-4o-mini");
    });
  });

  describe("Forecasting Integration", () => {
    test("generates forecasting data when enabled", async () => {
      mockFormParse.mockImplementation((req: any, callback?: any) => {
        if (callback) {
          callback(
            null,
            {
              client_name: ["Test Client"],
              enable_forecasting: ["true"], // Enable forecasting
              industry: ["b2b_saas"],
            },
            {
              file: [
                {
                  filepath: "/tmp/test.csv",
                  originalFilename: "test.csv",
                },
              ],
            }
          );
        }
        return Promise.resolve([
          {
            client_name: ["Test Client"],
            enable_forecasting: ["true"],
            industry: ["b2b_saas"],
          },
          {
            file: [
              {
                filepath: "/tmp/test.csv",
                originalFilename: "test.csv",
              },
            ],
          },
        ]);
      });

      // Use unique CSV content with test counter to avoid cache hits
      const testId = `test-${testCounter}`;
      const csvContent =
        `Date,Spend,Impressions,Clicks,Leads,Conversions,CTR,CVR,TestID\n2023-01-01,1000,10000,500,50,10,0.05,0.02,${testId}\n2023-01-02,1100,11000,550,55,11,0.05,0.02,${testId}\n2023-01-03,900,9000,450,45,9,0.05,0.02,${testId}\n2023-01-04,950,9500,475,48,10,0.05,0.02,${testId}\n2023-01-05,1050,10500,525,53,11,0.05,0.02,${testId}\n2023-01-06,1150,11500,575,58,12,0.05,0.02,${testId}\n2023-01-07,1200,12000,600,60,12,0.05,0.02,${testId}\n2023-01-08,1250,12500,625,63,13,0.05,0.02,${testId}\n2023-01-09,1100,11000,550,55,11,0.05,0.02,${testId}\n2023-01-10,1000,10000,500,50,10,0.05,0.02,${testId}\n2023-01-11,1050,10500,525,53,11,0.05,0.02,${testId}\n2023-01-12,1100,11000,550,55,11,0.05,0.02,${testId}\n2023-01-13,1150,11500,575,58,12,0.05,0.02,${testId}\n2023-01-14,1200,12000,600,60,12,0.05,0.02,${testId}`;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.report.forecasting_data).toBeDefined();
      expect(
        responseData.report.forecasting_data.trend_projections
      ).toBeDefined();
      expect(
        responseData.report.forecasting_data.industry_benchmarks
      ).toBeDefined();
    });

    test("skips forecasting when disabled", async () => {
      const csvContent = `Date,Spend,Impressions,Clicks\n2023-01-01,1000,10000,500\n2023-01-02,1100,11000,550\n2023-01-03,900,9000,450\n2023-01-04,950,9500,475\n2023-01-05,1050,10500,525\n2023-01-06,1150,11500,575\n2023-01-07,1200,12000,600\n2023-01-08,1250,12500,625\n2023-01-09,1100,11000,550\n2023-01-10,1000,10000,500\n2023-01-11,1050,10500,525\n2023-01-12,1100,11000,550\n2023-01-13,1150,11500,575\n2023-01-14,1200,12000,600`;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.report.forecasting_data).toBeUndefined();
    });

    test("handles forecasting service errors gracefully", async () => {
      const { ForecastingService } = require("../../lib/forecasting");
      ForecastingService.mockImplementation(() => ({
        generateForecast: jest.fn().mockImplementation(() => {
          throw new Error("Forecasting error");
        }),
      }));

      mockFormParse.mockImplementation((req: any, callback?: any) => {
        if (callback) {
          callback(
            null,
            {
              client_name: ["Test Client"],
              enable_forecasting: ["true"],
              industry: ["b2b_saas"],
            },
            {
              file: [
                {
                  filepath: "/tmp/test.csv",
                },
              ],
            }
          );
        }
        return Promise.resolve([
          {
            client_name: ["Test Client"],
            enable_forecasting: ["true"],
            industry: ["b2b_saas"],
          },
          {
            file: [{ filepath: "/tmp/test.csv" }],
          },
        ]);
      });

      const csvContent = `Date,Spend,CTR\n2023-01-01,1000,0.02\n2023-01-02,1100,0.025\n2023-01-03,900,0.022\n2023-01-04,950,0.023\n2023-01-05,1050,0.024\n2023-01-06,1150,0.026\n2023-01-07,1200,0.027\n2023-01-08,1250,0.028\n2023-01-09,1100,0.025\n2023-01-10,1000,0.02\n2023-01-11,1050,0.024\n2023-01-12,1100,0.025\n2023-01-13,1150,0.026\n2023-01-14,1200,0.027`;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      // Should still succeed without forecasting
      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.report.forecasting_data).toBeUndefined();
    });
  });

  describe("Caching", () => {
    test("caches results for identical requests", async () => {
      // Use static CSV content (no timestamp) so both requests get same cache key
      const staticCsvContent = `Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550\n2023-01-03,900,450\n2023-01-04,950,475\n2023-01-05,1050,525\n2023-01-06,1150,575\n2023-01-07,1200,600\n2023-01-08,1250,625\n2023-01-09,1100,550\n2023-01-10,1000,500\n2023-01-11,1050,525\n2023-01-12,1100,550\n2023-01-13,1150,575\n2023-01-14,1200,600`;

      // Clear cache and setup fresh for this specific test
      requestCache.clear();
      jest.clearAllMocks();

      // Re-set OpenAI mock after clearing to ensure it's called
      mockOpenAI.chat.completions.create.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                executive_summary: {
                  what_happened: [
                    "Spend increased by 11.1%",
                    "CTR improved by 4.2%",
                  ],
                  efficiency:
                    "Campaign efficiency remained stable with slight improvements",
                  interpretation:
                    "Overall performance shows positive momentum with controlled spending",
                },
                recommendations: [
                  {
                    horizon: "immediate",
                    title: "Monitor Performance Metrics",
                    actions: ["Track CTR daily", "Review spend efficiency"],
                    success_metric: "CTR > 2.5%",
                  },
                ],
                monitoring_plan: {
                  metrics: ["Spend", "CTR", "CVR"],
                  alerts: ["CTR drops below 2%", "Spend increases >20%"],
                },
              }),
            },
          },
        ],
      });

      jest.spyOn(fs, "readFile").mockResolvedValue(staticCsvContent);

      // First request
      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // Verify OpenAI was called once
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(1);

      // Second identical request (same CSV content = same cache key)
      const { req: req2, res: res2 } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);

      // Should still be called only once due to Map cache hit
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("Response Format", () => {
    test("returns correctly structured response", async () => {
      const csvContent =
        "Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,10000,500,50,10\n2023-01-02,1100,11000,550,55,11\n2023-01-03,900,9000,450,45,9\n2023-01-04,950,9500,475,48,10\n2023-01-05,1050,10500,525,53,11\n2023-01-06,1150,11500,575,58,12\n2023-01-07,1200,12000,600,60,12\n2023-01-08,1250,12500,625,63,13\n2023-01-09,1100,11000,550,55,11\n2023-01-10,1000,10000,500,50,10\n2023-01-11,1050,10500,525,53,11\n2023-01-12,1100,11000,550,55,11\n2023-01-13,1150,11500,575,58,12\n2023-01-14,1200,12000,600,60,12";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());

      // Check response structure
      expect(responseData).toMatchObject({
        success: true,
        report: expect.objectContaining({
          client_name: expect.any(String),
          period_label: expect.any(String),
          period_dates: expect.objectContaining({
            current: expect.any(String),
            previous: expect.any(String),
          }),
          high_level: expect.any(Array),
          interpretation: expect.any(String),
          spend_change_analysis: expect.any(Array),
          data_warnings: expect.any(Array),
        }),
        rawData: expect.any(Array),
        message: expect.any(String),
      });

      // Check metrics structure
      responseData.report.high_level.forEach((metric: any) => {
        expect(metric).toMatchObject({
          label: expect.any(String),
          current: expect.any(Number),
          previous: expect.any(Number),
          pct_change: expect.any(Number),
          definition: expect.any(String),
          confidence: expect.stringMatching(/high|medium|low/),
          trend_direction: expect.stringMatching(/up|down|flat/),
        });
      });
    });
  });

  describe("Performance and Load Testing", () => {
    test("handles concurrent requests efficiently", async () => {
      const csvContent =
        "Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const requests = Array.from({ length: 5 }, () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: {
            
          },
        });
        return generateReportHandler(req, res);
      });

      const startTime = Date.now();
      await Promise.all(requests);
      const duration = Date.now() - startTime;

      // Should handle concurrent requests within reasonable time
      expect(duration).toBeLessThan(10000); // 10 seconds
    });

    test("completes processing within acceptable time limits", async () => {
      // Large CSV dataset
      const csvRows = Array.from(
        { length: 100 },
        (_, i) =>
          `2023-01-${String((i % 30) + 1).padStart(2, "0")},${1000 + i * 10},${10000 + i * 100},${500 + i * 5},${50 + i},${10 + Math.floor(i / 5)}`
      );
      const csvContent = 
        "Date,Spend,Impressions,Clicks,Leads,Conversions\n" +
        csvRows.join("\n");

      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          
        },
      });

      const startTime = Date.now();
      await generateReportHandler(req, res);
      const duration = Date.now() - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(duration).toBeLessThan(30000); // 30 seconds for large dataset
    });
  });

  describe("Error Scenarios", () => {
    test("handles missing OpenAI API key", async () => {
      // Delete API key BEFORE setting up mocks to ensure error path is hit
      delete process.env.OPENAI_API_KEY;

      // Mock OpenAI to throw an error when called without API key
      mockOpenAI.chat.completions.create.mockRejectedValue(
        new Error("OpenAI API key is required")
      );

      const csvContent = `Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550\n2023-01-03,900,450\n2023-01-04,950,475\n2023-01-05,1050,525\n2023-01-06,1150,575\n2023-01-07,1200,600\n2023-01-08,1250,625\n2023-01-09,1100,550\n2023-01-10,1000,500\n2023-01-11,1050,525\n2023-01-12,1100,550\n2023-01-13,1150,575\n2023-01-14,1200,600`;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {

        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const responseData = JSON.parse(res._getData());
      expect(responseData.report.interpretation).toContain(
        "AI insights temporarily unavailable"
      );
    });

    test("handles non-POST requests", async () => {
      const { req, res } = createMocks({
        method: "GET",
        headers: {
          
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Method not allowed",
      });
    });
  });
});

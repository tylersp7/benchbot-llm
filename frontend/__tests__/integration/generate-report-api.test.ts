/**
 * Integration Tests for Generate Report API
 *
 * Tests the main report generation endpoint with file uploads,
 * CSV processing, AI integration, and forecasting capabilities
 */

import { createMocks } from "node-mocks-http";
import generateReportHandler from "../../pages/api/generate-report";
import { promises as fs } from "fs";
import path from "path";
import { IncomingForm } from "formidable";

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

// Mock formidable for file upload testing
jest.mock("formidable", () => ({
  IncomingForm: jest.fn().mockImplementation(() => ({
    parse: jest.fn(),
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

describe("/api/generate-report Integration Tests", () => {
  let mockFormParse: jest.MockedFunction<any>;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();

    // Setup environment variables
    process.env.OPENAI_API_KEY = "sk-test-key-for-testing";

    // Setup form parse mock
    mockFormParse = (IncomingForm as jest.Mock).mock.results[0].value.parse;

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
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  describe("Authentication and Authorization", () => {
    test("rejects requests without API key", async () => {
      const { req, res } = createMocks({
        method: "POST",
        headers: {},
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Invalid or missing API key",
      });
    });

    test("rejects requests with invalid API key", async () => {
      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "invalid-key",
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Invalid or missing API key",
      });
    });

    test("accepts requests with valid API key", async () => {
      const csvContent =
        "Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,10000,500,50,10\n2023-01-02,1100,11000,550,55,11";

      mockFormParse.mockImplementation((req: any, callback?: any) => {
        if (callback) {
          callback(
            null,
            {
              client_name: ["Test Client"],
              enable_forecasting: ["false"],
              industry: ["b2b_saas"],
            },
            {
              file: [
                {
                  filepath: "/tmp/test.csv",
                  originalFilename: "test.csv",
                  mimetype: "text/csv",
                },
              ],
            }
          );
        }
        return Promise.resolve([
          {
            client_name: ["Test Client"],
            enable_forecasting: ["false"],
            industry: ["b2b_saas"],
          },
          {
            file: [
              {
                filepath: "/tmp/test.csv",
                originalFilename: "test.csv",
                mimetype: "text/csv",
              },
            ],
          },
        ]);
      });

      // Mock fs.readFile to return test CSV content
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });
  });

  describe("File Upload and CSV Processing", () => {
    beforeEach(() => {
      mockFormParse.mockImplementation((req: any, callback?: any) => {
        if (callback) {
          callback(
            null,
            {
              client_name: ["Test Client"],
              enable_forecasting: ["false"],
              industry: ["b2b_saas"],
            },
            {
              file: [
                {
                  filepath: "/tmp/test.csv",
                  originalFilename: "test.csv",
                  mimetype: "text/csv",
                },
              ],
            }
          );
        }
        return Promise.resolve([
          {
            client_name: ["Test Client"],
            enable_forecasting: ["false"],
            industry: ["b2b_saas"],
          },
          {
            file: [
              {
                filepath: "/tmp/test.csv",
                originalFilename: "test.csv",
                mimetype: "text/csv",
              },
            ],
          },
        ]);
      });
    });

    test("processes valid CSV data correctly", async () => {
      const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions
2023-01-01,1000,10000,500,50,10
2023-01-02,1100,11000,550,55,11
2023-01-03,900,9000,450,45,9
2023-01-04,950,9500,475,48,10
2023-01-05,1050,10500,525,53,11
2023-01-06,1150,11500,575,58,12
2023-01-07,1200,12000,600,60,12
2023-01-08,1250,12500,625,63,13
2023-01-09,1100,11000,550,55,11
2023-01-10,1000,10000,500,50,10
2023-01-11,1050,10500,525,53,11
2023-01-12,1100,11000,550,55,11
2023-01-13,1150,11500,575,58,12
2023-01-14,1200,12000,600,60,12`;

      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
      const csvContent =
        "Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550";

      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
        },
      });

      await generateReportHandler(req, res);

      expect(res._getStatusCode()).toBe(400);

      const responseData = JSON.parse(res._getData());
      expect(responseData.error).toContain("Insufficient data");
    });

    test("handles empty CSV file", async () => {
      jest.spyOn(fs, "readFile").mockResolvedValue("");

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
      const csvContent =
        "Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,10000,500,50,10\n2023-01-02,1100,11000,550,55,11\n2023-01-03,900,9000,450,45,9\n2023-01-04,950,9500,475,48,10\n2023-01-05,1050,10500,525,53,11\n2023-01-06,1150,11500,575,58,12\n2023-01-07,1200,12000,600,60,12\n2023-01-08,1250,12500,625,63,13\n2023-01-09,1100,11000,550,55,11\n2023-01-10,1000,10000,500,50,10\n2023-01-11,1050,10500,525,53,11\n2023-01-12,1100,11000,550,55,11\n2023-01-13,1150,11500,575,58,12\n2023-01-14,1200,12000,600,60,12";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);
    });

    test("calls OpenAI with correct parameters", async () => {
      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
              "Analyze Test Client marketing performance"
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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

      const csvContent =
        "Date,Spend,Impressions,Clicks,Leads,Conversions,CTR,CVR\n2023-01-01,1000,10000,500,50,10,0.05,0.02\n2023-01-02,1100,11000,550,55,11,0.05,0.02\n2023-01-03,900,9000,450,45,9,0.05,0.02\n2023-01-04,950,9500,475,48,10,0.05,0.02\n2023-01-05,1050,10500,525,53,11,0.05,0.02\n2023-01-06,1150,11500,575,58,12,0.05,0.02\n2023-01-07,1200,12000,600,60,12,0.05,0.02\n2023-01-08,1250,12500,625,63,13,0.05,0.02\n2023-01-09,1100,11000,550,55,11,0.05,0.02\n2023-01-10,1000,10000,500,50,10,0.05,0.02\n2023-01-11,1050,10500,525,53,11,0.05,0.02\n2023-01-12,1100,11000,550,55,11,0.05,0.02\n2023-01-13,1150,11500,575,58,12,0.05,0.02\n2023-01-14,1200,12000,600,60,12,0.05,0.02";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
      const csvContent =
        "Date,Spend,Impressions,Clicks\n2023-01-01,1000,10000,500\n2023-01-02,1100,11000,550";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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

      const csvContent =
        "Date,Spend,CTR\n2023-01-01,1000,0.02\n2023-01-02,1100,0.025";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
      const csvContent =
        "Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-02,1100,550";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      // First request
      const { req: req1, res: res1 } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
        },
      });

      await generateReportHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // Second identical request
      const { req: req2, res: res2 } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
        },
      });

      await generateReportHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);

      // Should only call OpenAI once due to caching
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
            "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
      delete process.env.OPENAI_API_KEY;

      const csvContent = "Date,Spend,Clicks\n2023-01-01,1000,500";
      jest.spyOn(fs, "readFile").mockResolvedValue(csvContent);

      const { req, res } = createMocks({
        method: "POST",
        headers: {
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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
          "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH",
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

/**
 * Comprehensive Mock Configurations
 *
 * Centralized mocking strategies for external dependencies,
 * API services, and complex integrations used across test suites
 */

import type { ForecastingResult } from "../../lib/forecasting";

// OpenAI API Mock
export class MockOpenAI {
  private static instance: MockOpenAI;
  public chat = {
    completions: {
      create: jest.fn(),
    },
  };

  static getInstance(): MockOpenAI {
    if (!MockOpenAI.instance) {
      MockOpenAI.instance = new MockOpenAI();
    }
    return MockOpenAI.instance;
  }

  mockSuccessfulResponse(response: any = null) {
    const defaultResponse = {
      executive_summary: {
        what_happened: ["Spend increased by 10%", "CTR improved by 5%"],
        efficiency: "Campaign efficiency remained stable",
        interpretation: "Overall performance shows positive trends",
      },
      recommendations: [
        {
          horizon: "immediate",
          title: "Monitor Performance",
          actions: ["Track daily metrics", "Review spend patterns"],
          success_metric: "CTR > 2.5%",
        },
      ],
      monitoring_plan: {
        metrics: ["Spend", "CTR", "CVR"],
        alerts: ["CTR drops below 2%"],
      },
    };

    this.chat.completions.create.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify(response || defaultResponse),
          },
        },
      ],
    });
  }

  mockErrorResponse(error: string = "OpenAI API Error") {
    this.chat.completions.create.mockRejectedValue(new Error(error));
  }

  mockInvalidJsonResponse() {
    this.chat.completions.create.mockResolvedValue({
      choices: [
        {
          message: {
            content: "This is not valid JSON content",
          },
        },
      ],
    });
  }

  mockRateLimitError() {
    const rateLimitError = new Error("Rate limit exceeded");
    (rateLimitError as any).status = 429;
    this.chat.completions.create.mockRejectedValue(rateLimitError);
  }

  reset() {
    this.chat.completions.create.mockReset();
  }

  getCallHistory() {
    return this.chat.completions.create.mock.calls;
  }
}

// Forecasting Service Mock
export class MockForecastingService {
  public generateForecast = jest.fn<Promise<ForecastingResult>, any[]>();

  mockSuccessfulForecast(
    options: {
      trendProjections?: number;
      benchmarks?: number;
      insights?: number;
      overallTrend?: "positive" | "negative" | "stable";
    } = {}
  ) {
    const {
      trendProjections = 3,
      benchmarks = 2,
      insights = 2,
      overallTrend = "positive",
    } = options;

    this.generateForecast.mockResolvedValue({
      trend_projections: Array.from({ length: trendProjections }, (_, i) => ({
        metric_name: ["CTR", "CVR", "CPA"][i % 3],
        period: "7_day",
        method: "moving_average",
        projected_values: [
          0.025 + i * 0.001,
          0.026 + i * 0.001,
          0.027 + i * 0.001,
        ],
        confidence: 0.8 - i * 0.1,
        trend_direction: i % 2 === 0 ? "increasing" : "decreasing",
        growth_rate: (10 + i * 5) * (i % 2 === 0 ? 1 : -1),
      })),
      industry_benchmarks: Array.from({ length: benchmarks }, (_, i) => ({
        metric_name: ["CTR", "CVR"][i % 2],
        industry: "b2b_saas",
        current_value: 0.025 + i * 0.005,
        percentile: 65 + i * 10,
        benchmark_data: {
          p25: 0.012,
          p50: 0.018,
          p75: 0.025,
          p90: 0.035,
        },
        performance_assessment: ["good", "excellent"][i % 2] as
          | "good"
          | "excellent",
        recommendations: [`Recommendation ${i + 1}`, `Action ${i + 1}`],
      })),
      forecast_insights: Array.from({ length: insights }, (_, i) => ({
        type: ["opportunity", "warning"][i % 2] as "opportunity" | "warning",
        title: `Insight ${i + 1}`,
        description: `Description for insight ${i + 1}`,
        metrics_involved: ["CTR", "CVR"],
        confidence: 0.8,
        recommended_actions: [`Action ${i + 1}`, `Follow-up ${i + 1}`],
        time_horizon: ["immediate", "short_term"][i % 2] as
          | "immediate"
          | "short_term",
      })),
      danger_zones: ["CTR projected to decline 15% over 7 days"],
      growth_opportunities: ["CVR showing 12% growth potential"],
      overall_trend: overallTrend,
    });
  }

  mockForecastingError(error: string = "Forecasting service unavailable") {
    this.generateForecast.mockRejectedValue(new Error(error));
  }

  reset() {
    this.generateForecast.mockReset();
  }
}

// File System Mock
export class MockFileSystem {
  public readFile = jest.fn();
  public writeFile = jest.fn();
  public access = jest.fn();

  mockValidCsvContent(rows: number = 14) {
    const headers =
      "Date,Spend,Impressions,Clicks,Leads,Conversions,CTR,CVR,CPA";
    const dataRows = Array.from({ length: rows }, (_, i) => {
      const date = new Date(2023, 0, i + 1).toISOString().split("T")[0];
      const spend = 1000 + i * 50 + Math.random() * 100;
      const impressions = 10000 + i * 500 + Math.random() * 1000;
      const clicks = Math.floor(impressions * (0.02 + Math.random() * 0.01));
      const leads = Math.floor(clicks * (0.1 + Math.random() * 0.05));
      const conversions = Math.floor(leads * (0.2 + Math.random() * 0.1));
      const ctr = clicks / impressions;
      const cvr = conversions / clicks;
      const cpa = spend / conversions;

      return `${date},${spend.toFixed(2)},${impressions},${clicks},${leads},${conversions},${ctr.toFixed(4)},${cvr.toFixed(4)},${cpa.toFixed(2)}`;
    });

    const csvContent = [headers, ...dataRows].join("\n");
    this.readFile.mockResolvedValue(csvContent);
    return csvContent;
  }

  mockInvalidCsvContent() {
    this.readFile.mockResolvedValue("Invalid CSV content\nNot proper format");
  }

  mockEmptyFile() {
    this.readFile.mockResolvedValue("");
  }

  mockFileReadError(error: string = "File not found") {
    this.readFile.mockRejectedValue(new Error(error));
  }

  mockMinimalCsvContent() {
    const csvContent = `Date,Spend,Clicks
2023-01-01,1000,500
2023-01-02,1100,550
2023-01-03,900,450
2023-01-04,950,475
2023-01-05,1050,525
2023-01-06,1150,575
2023-01-07,1200,600
2023-01-08,1250,625
2023-01-09,1100,550
2023-01-10,1000,500
2023-01-11,1050,525
2023-01-12,1100,550
2023-01-13,1150,575
2023-01-14,1200,600`;
    this.readFile.mockResolvedValue(csvContent);
    return csvContent;
  }

  reset() {
    this.readFile.mockReset();
    this.writeFile.mockReset();
    this.access.mockReset();
  }
}

// Next.js API Mocks
export function createMockApiRequest(
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    query?: Record<string, any>;
    url?: string;
  } = {}
) {
  return {
    method: options.method || "GET",
    headers: {
      "content-type": "application/json",
      ...options.headers,
    },
    body: options.body || {},
    query: options.query || {},
    url: options.url || "/api/test",
    cookies: {},
  };
}

export function createMockApiResponse() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    end: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis(),
    getHeader: jest.fn(),
    send: jest.fn().mockReturnThis(),
    redirect: jest.fn().mockReturnThis(),
  };

  res.status.mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });

  res.json.mockImplementation((data: any) => {
    res.body = data;
    return res;
  });

  return res;
}

// Email Service Mock
export class MockEmailService {
  public send = jest.fn();
  public batch = jest.fn();

  mockSuccessfulSend(messageId: string = "msg_12345") {
    this.send.mockResolvedValue({
      id: messageId,
      to: "test@example.com",
      from: "noreply@benchbotreporting.ai",
      subject: "FunnelLIFT AI Report",
      created_at: new Date().toISOString(),
    });
  }

  mockSendError(error: string = "Email service unavailable") {
    this.send.mockRejectedValue(new Error(error));
  }

  mockRateLimitError() {
    const error = new Error("Rate limit exceeded");
    (error as any).statusCode = 429;
    this.send.mockRejectedValue(error);
  }

  mockInvalidEmailError() {
    const error = new Error("Invalid email address");
    (error as any).statusCode = 400;
    this.send.mockRejectedValue(error);
  }

  reset() {
    this.send.mockReset();
    this.batch.mockReset();
  }

  getCallHistory() {
    return this.send.mock.calls;
  }
}

// React Component Mocks
export const createMockComponent = (name: string, testId?: string) => {
  return function MockComponent(props: any) {
    return React.createElement(
      "div",
      {
        "data-testid": testId || name.toLowerCase(),
        "data-props": JSON.stringify(props),
      },
      `Mock ${name}`
    );
  };
};

// Dropzone Mock
export class MockDropzone {
  private onDrop: (files: File[]) => void = () => {};
  public isDragActive = false;
  public getRootProps = jest.fn(() => ({
    onDrop: this.onDrop,
    onClick: jest.fn(),
  }));
  public getInputProps = jest.fn(() => ({
    onChange: jest.fn(),
  }));

  setOnDrop(callback: (files: File[]) => void) {
    this.onDrop = callback;
  }

  simulateFileDrop(files: File[]) {
    this.onDrop(files);
  }

  setDragActive(active: boolean) {
    this.isDragActive = active;
  }

  reset() {
    this.onDrop = () => {};
    this.isDragActive = false;
    this.getRootProps.mockClear();
    this.getInputProps.mockClear();
  }
}

// System Monitor Mock
export class MockSystemMonitor {
  private static instance: MockSystemMonitor;
  public recordPerformance = jest.fn();
  public recordError = jest.fn();
  public getMetrics = jest.fn();
  public reset = jest.fn();
  public getHealthStatus = jest.fn();

  static getInstance(): MockSystemMonitor {
    if (!MockSystemMonitor.instance) {
      MockSystemMonitor.instance = new MockSystemMonitor();
    }
    return MockSystemMonitor.instance;
  }

  mockHealthySystem() {
    this.getHealthStatus.mockReturnValue({
      status: "healthy",
      memory: {
        used: 512 * 1024 * 1024,
        total: 1024 * 1024 * 1024,
        percent: 50,
      },
      uptime: 3600,
      errors: [],
      performance: {
        avgResponseTime: 1000,
        p95ResponseTime: 2000,
        successRate: 99.5,
        errorRate: 0.5,
        requestCount: 1000,
      },
      recommendations: ["System operating normally"],
    });
  }

  mockUnhealthySystem() {
    this.getHealthStatus.mockReturnValue({
      status: "unhealthy",
      memory: {
        used: 900 * 1024 * 1024,
        total: 1024 * 1024 * 1024,
        percent: 87.5,
      },
      uptime: 3600,
      errors: [
        {
          type: "memory_leak",
          count: 15,
          severity: "HIGH",
          message: "Memory usage consistently high",
          lastOccurrence: new Date().toISOString(),
        },
      ],
      performance: {
        avgResponseTime: 5000,
        p95ResponseTime: 10000,
        successRate: 85.2,
        errorRate: 14.8,
        requestCount: 500,
      },
      recommendations: [
        "URGENT: Investigate memory leak",
        "Review error patterns",
        "Consider scaling resources",
      ],
    });
  }

  mockWithErrors(errorCount: number = 5) {
    const errors = Array.from({ length: errorCount }, (_, i) => ({
      type: `error_type_${i}`,
      count: Math.floor(Math.random() * 10) + 1,
      severity: ["LOW", "MEDIUM", "HIGH", "CRITICAL"][
        Math.floor(Math.random() * 4)
      ],
      message: `Error message ${i + 1}`,
      lastOccurrence: new Date(
        Date.now() - Math.random() * 3600000
      ).toISOString(),
    }));

    this.getHealthStatus.mockReturnValue({
      status: "degraded",
      memory: {
        used: 600 * 1024 * 1024,
        total: 1024 * 1024 * 1024,
        percent: 58.6,
      },
      uptime: 3600,
      errors,
      performance: {
        avgResponseTime: 2500,
        p95ResponseTime: 5000,
        successRate: 92.3,
        errorRate: 7.7,
        requestCount: 750,
      },
      recommendations: ["Review error patterns", "Monitor system closely"],
    });
  }

  resetMocks() {
    this.recordPerformance.mockReset();
    this.recordError.mockReset();
    this.getMetrics.mockReset();
    this.reset.mockReset();
    this.getHealthStatus.mockReset();
  }
}

// Environment Mock
export class MockEnvironment {
  private originalEnv: NodeJS.ProcessEnv;

  constructor() {
    this.originalEnv = { ...process.env };
  }

  setTestEnvironment() {
    process.env.NODE_ENV = "test";
    process.env.OPENAI_API_KEY = "sk-test-key-12345";
    process.env.RESEND_API_KEY = "re_test_key_67890";
    process.env.AGENCY_EMAIL = "test-agency@example.com";
    process.env.DIAGNOSTICS_TOKEN = "test-diagnostics-token";
  }

  setProductionEnvironment() {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_GIT_COMMIT_SHA = "abc123def456";
    process.env.VERCEL_REGION = "iad1";
  }

  unsetApiKeys() {
    delete process.env.OPENAI_API_KEY;
    delete process.env.RESEND_API_KEY;
  }

  restore() {
    process.env = { ...this.originalEnv };
  }
}

// Global Test Data Generators
export const generateTestCsvData = (
  options: {
    rows?: number;
    columns?: string[];
    withTrend?: "increasing" | "decreasing" | "stable";
    withNoise?: boolean;
    withMissingData?: boolean;
  } = {}
) => {
  const {
    rows = 14,
    columns = [
      "Date",
      "Spend",
      "Impressions",
      "Clicks",
      "Leads",
      "Conversions",
    ],
    withTrend = "stable",
    withNoise = false,
    withMissingData = false,
  } = options;

  const headers = columns.join(",");
  const dataRows: string[] = [];

  for (let i = 0; i < rows; i++) {
    const row: string[] = [];

    for (const column of columns) {
      if (withMissingData && Math.random() < 0.1) {
        row.push(""); // Random missing data
        continue;
      }

      switch (column) {
        case "Date":
          row.push(new Date(2023, 0, i + 1).toISOString().split("T")[0]);
          break;
        case "Spend":
          let spend = 1000;
          if (withTrend === "increasing") spend += i * 50;
          else if (withTrend === "decreasing") spend -= i * 30;
          if (withNoise) spend += (Math.random() - 0.5) * 200;
          row.push(Math.max(0, spend).toFixed(2));
          break;
        case "CTR":
          let ctr = 0.025;
          if (withTrend === "increasing") ctr += i * 0.001;
          else if (withTrend === "decreasing") ctr -= i * 0.0005;
          if (withNoise) ctr += (Math.random() - 0.5) * 0.01;
          row.push(Math.max(0, ctr).toFixed(4));
          break;
        default:
          // Generate reasonable values for other metrics
          let value = 500 + Math.random() * 1000;
          if (withTrend === "increasing") value += i * 25;
          else if (withTrend === "decreasing") value -= i * 15;
          if (withNoise) value += (Math.random() - 0.5) * 100;
          row.push(Math.max(0, Math.floor(value)).toString());
      }
    }

    dataRows.push(row.join(","));
  }

  return [headers, ...dataRows].join("\n");
};

// Export all mock instances
export const mockOpenAI = MockOpenAI.getInstance();
export const mockForecastingService = new MockForecastingService();
export const mockFileSystem = new MockFileSystem();
export const mockEmailService = new MockEmailService();
export const mockDropzone = new MockDropzone();
export const mockSystemMonitor = MockSystemMonitor.getInstance();
export const mockEnvironment = new MockEnvironment();

// Convenience function to reset all mocks
export function resetAllMocks() {
  mockOpenAI.reset();
  mockForecastingService.reset();
  mockFileSystem.reset();
  mockEmailService.reset();
  mockDropzone.reset();
  mockSystemMonitor.resetMocks();
  mockEnvironment.restore();
  jest.clearAllMocks();
}

// Setup function for tests that need common mocks
export function setupCommonMocks() {
  mockEnvironment.setTestEnvironment();
  mockOpenAI.mockSuccessfulResponse();
  mockForecastingService.mockSuccessfulForecast();
  mockFileSystem.mockValidCsvContent();
  mockEmailService.mockSuccessfulSend();
  mockSystemMonitor.mockHealthySystem();
}

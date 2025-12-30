/**
 * Test Helper Functions
 *
 * Common utilities, data generators, and helper functions
 * used across all test suites to ensure consistency and reduce duplication
 */

import { NextApiRequest, NextApiResponse } from "next";

export interface MockApiRequest extends Partial<NextApiRequest> {
  method: string;
  body: any;
  headers: Record<string, string>;
  query: Record<string, string | string[]>;
  cookies: Record<string, string>;
  env: Record<string, string | undefined>;
}

export interface MockApiResponse extends Partial<NextApiResponse> {
  status: jest.MockedFunction<(code: number) => NextApiResponse>;
  json: jest.MockedFunction<(data: any) => NextApiResponse>;
  end: jest.MockedFunction<() => NextApiResponse>;
  setHeader: jest.MockedFunction<
    (name: string, value: string) => NextApiResponse
  >;
  getHeader: jest.MockedFunction<(name: string) => string | undefined>;
  statusCode: number;
  headers: Record<string, string>;
  body: any;
}

/**
 * Creates a mock Next.js API request object
 */
export function createMockApiRequest(
  method = "GET",
  body: any = {},
  headers: Record<string, string> = {}
): MockApiRequest {
  return {
    method,
    body,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    query: {},
    cookies: {},
    env: process.env as Record<string, string | undefined>,
  };
}

/**
 * Creates a mock Next.js API response object with Jest mocks
 */
export function createMockApiResponse(): MockApiResponse {
  const res: MockApiResponse = {
    statusCode: 200,
    headers: {},
    body: null,
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    end: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis(),
    getHeader: jest.fn(),
  };

  // Mock the fluent interface
  res.status!.mockImplementation((code: number) => {
    res.statusCode = code;
    return res as any;
  });

  res.json!.mockImplementation((data: any) => {
    res.body = data;
    return res as any;
  });

  return res;
}

/**
 * Sample report data generator with various configurations
 */
export class ReportDataGenerator {
  static createBasicReport(overrides: any = {}) {
    return {
      client_name: "Test Client",
      executive_summary:
        "This is a test executive summary showcasing performance improvements.",
      metrics: {
        Spend: { current: 1000, previous: 900, change: "+11.1%" },
        Clicks: { current: 500, previous: 450, change: "+11.1%" },
        Leads: { current: 50, previous: 45, change: "+11.1%" },
        CTR: { current: 0.05, previous: 0.048, change: "+4.2%" },
        CVR: { current: 0.1, previous: 0.1, change: "0.0%" },
        CPL: { current: 20, previous: 20, change: "0.0%" },
      },
      insights: [
        "Spend increased by 11.1% with proportional improvements in key metrics",
        "Click-through rate improved by 4.2% indicating better ad relevance",
        "Cost per lead remained stable despite increased spend volume",
      ],
      recommendations: [
        "Continue current campaign strategy with gradual budget increases",
        "Test new ad creative variations to maintain engagement rates",
        "Monitor competitor activity and adjust bidding strategy accordingly",
      ],
      ...overrides,
    };
  }

  static createReportWithNaNValues() {
    return this.createBasicReport({
      client_name: "NaN Test Client",
      metrics: {
        Spend: { current: NaN, previous: 1000, change: undefined },
        Clicks: { current: 500, previous: NaN, change: undefined },
        Leads: { current: 0, previous: 0, change: undefined },
        CTR: { current: Infinity, previous: 0.05, change: undefined },
        CVR: { current: 0.1, previous: -Infinity, change: undefined },
      },
    });
  }

  static createMinimalReport() {
    return {
      client_name: "Minimal Client",
      metrics: {},
      insights: [],
      recommendations: [],
    };
  }

  static createLargeReport() {
    const metrics = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [
        `Metric_${i + 1}`,
        {
          current: Math.round(Math.random() * 10000),
          previous: Math.round(Math.random() * 10000),
          change: `${Math.random() > 0.5 ? "+" : "-"}${(Math.random() * 50).toFixed(1)}%`,
        },
      ])
    );

    const insights = Array.from(
      { length: 15 },
      (_, i) =>
        `Detailed insight ${i + 1}: This is a comprehensive analysis of performance trends and patterns observed in the data, providing actionable recommendations for optimization.`
    );

    const recommendations = Array.from(
      { length: 12 },
      (_, i) =>
        `Strategic recommendation ${i + 1}: Implement advanced optimization strategies to enhance performance across multiple channels and touchpoints.`
    );

    return this.createBasicReport({
      client_name: "Large Data Test Client",
      executive_summary: "x".repeat(2000), // Very long summary
      metrics,
      insights,
      recommendations,
    });
  }

  static createUnicodeReport() {
    return this.createBasicReport({
      client_name: "Unicöde Tëst Çlient 🚀",
      executive_summary:
        "Résumé exécutif avec des caractères spéciaux: àáâãäåæçèéêë €£¥¢",
      insights: [
        "Insîght with émojis 📊📈: Performance has been exçellent",
        "Spëcial characters tëst: äöüß αβγδ 中文测试 🎯",
      ],
      recommendations: [
        "Recommandation avec açcents: Continuez là stratégie âçtuelle",
        "Unicode test récommendation: ñáéíóú 🎉",
      ],
    });
  }

  static createEdgeCaseReports() {
    return [
      // Zero values
      {
        name: "zero-values",
        data: this.createBasicReport({
          metrics: {
            Spend: { current: 0, previous: 0, change: "0.0%" },
            Clicks: { current: 0, previous: 100, change: "-100.0%" },
          },
        }),
      },
      // Very large numbers
      {
        name: "large-numbers",
        data: this.createBasicReport({
          metrics: {
            Spend: {
              current: 999999999,
              previous: 888888888,
              change: "+12.5%",
            },
            Impressions: {
              current: 1000000000,
              previous: 950000000,
              change: "+5.3%",
            },
          },
        }),
      },
      // Very small decimal values
      {
        name: "small-decimals",
        data: this.createBasicReport({
          metrics: {
            CTR: { current: 0.0001, previous: 0.0002, change: "-50.0%" },
            CVR: { current: 0.00001, previous: 0.00002, change: "-50.0%" },
          },
        }),
      },
      // Mixed valid and invalid data
      {
        name: "mixed-validity",
        data: this.createBasicReport({
          metrics: {
            Spend: { current: 1000, previous: 900, change: "+11.1%" },
            Clicks: { current: NaN, previous: "invalid", change: null },
            Leads: { current: undefined, previous: 50, change: "N/A" },
          },
        }),
      },
    ];
  }
}

/**
 * Performance testing utilities
 */
export class PerformanceTestUtils {
  static async measureExecutionTime<T>(
    operation: () => Promise<T>
  ): Promise<{ result: T; duration: number }> {
    const startTime = Date.now();
    const result = await operation();
    const duration = Date.now() - startTime;

    return { result, duration };
  }

  static async measureMultipleExecutions<T>(
    operation: () => Promise<T>,
    iterations: number = 5
  ): Promise<{
    results: T[];
    durations: number[];
    avgDuration: number;
    minDuration: number;
    maxDuration: number;
  }> {
    const results: T[] = [];
    const durations: number[] = [];

    for (let i = 0; i < iterations; i++) {
      const { result, duration } = await this.measureExecutionTime(operation);
      results.push(result);
      durations.push(duration);
    }

    return {
      results,
      durations,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      minDuration: Math.min(...durations),
      maxDuration: Math.max(...durations),
    };
  }

  static validatePerformanceThresholds(
    duration: number,
    thresholds: {
      good?: number;
      acceptable?: number;
      maximum?: number;
    }
  ): {
    isGood: boolean;
    isAcceptable: boolean;
    withinMaximum: boolean;
    level: "excellent" | "good" | "acceptable" | "slow" | "timeout";
  } {
    const isGood = thresholds.good ? duration <= thresholds.good : false;
    const isAcceptable = thresholds.acceptable
      ? duration <= thresholds.acceptable
      : false;
    const withinMaximum = thresholds.maximum
      ? duration <= thresholds.maximum
      : true;

    let level: "excellent" | "good" | "acceptable" | "slow" | "timeout";
    if (isGood) {
      level = "excellent";
    } else if (isAcceptable) {
      level = "good";
    } else if (withinMaximum) {
      level = "acceptable";
    } else if (thresholds.maximum && duration <= thresholds.maximum * 2) {
      level = "slow";
    } else {
      level = "timeout";
    }

    return { isGood, isAcceptable, withinMaximum, level };
  }
}

/**
 * Email testing utilities
 */
export class EmailTestUtils {
  static createValidEmailRequest(overrides: any = {}) {
    return {
      to: "test@example.com",
      report: ReportDataGenerator.createBasicReport(),
      sendCopy: false,
      ...overrides,
    };
  }

  static createInvalidEmailRequests() {
    return [
      {
        name: "missing-to",
        request: { report: ReportDataGenerator.createBasicReport() },
        expectedError: "Missing required fields",
      },
      {
        name: "missing-report",
        request: { to: "test@example.com" },
        expectedError: "Missing required fields",
      },
      {
        name: "invalid-email",
        request: {
          to: "invalid-email-format",
          report: ReportDataGenerator.createBasicReport(),
        },
        expectedError: "Invalid email address format",
      },
      {
        name: "empty-email",
        request: { to: "", report: ReportDataGenerator.createBasicReport() },
        expectedError: "Invalid email address format",
      },
      {
        name: "null-report",
        request: { to: "test@example.com", report: null },
        expectedError: "Missing required fields",
      },
    ];
  }

  static validateEmailFormat(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  static sanitizeForReportId(clientName: string): string {
    return clientName.toLowerCase().replace(/[^a-z0-9]/g, "");
  }
}

/**
 * Data validation utilities
 */
export class DataValidationUtils {
  static isValidNumber(value: any): boolean {
    return typeof value === "number" && !isNaN(value) && isFinite(value);
  }

  static isValidPercentage(value: any): boolean {
    return this.isValidNumber(value) && value >= 0 && value <= 100;
  }

  static isValidCurrency(value: any): boolean {
    return this.isValidNumber(value) && value >= 0;
  }

  static validateMetricStructure(metric: any): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!metric || typeof metric !== "object") {
      errors.push("Metric must be an object");
      return { isValid: false, errors };
    }

    if (!("current" in metric)) {
      errors.push("Missing current value");
    }

    if (!("previous" in metric)) {
      errors.push("Missing previous value");
    }

    if (
      "current" in metric &&
      metric.current !== null &&
      metric.current !== undefined
    ) {
      if (
        typeof metric.current !== "number" &&
        typeof metric.current !== "string"
      ) {
        errors.push("Current value must be number or string");
      }
    }

    if (
      "previous" in metric &&
      metric.previous !== null &&
      metric.previous !== undefined
    ) {
      if (
        typeof metric.previous !== "number" &&
        typeof metric.previous !== "string"
      ) {
        errors.push("Previous value must be number or string");
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  static sanitizeMetricValue(value: any): number | null {
    if (value === null || value === undefined) return null;

    if (typeof value === "number") {
      if (isNaN(value) || !isFinite(value)) return null;
      return value;
    }

    if (typeof value === "string") {
      // Remove currency symbols and commas
      const cleaned = value.replace(/[$,%]/g, "");
      const parsed = parseFloat(cleaned);

      if (isNaN(parsed) || !isFinite(parsed)) return null;
      return parsed;
    }

    return null;
  }
}

/**
 * System monitoring test utilities
 */
export class MonitoringTestUtils {
  static createMockSystemHealth(overrides: any = {}) {
    return {
      status: "healthy" as const,
      timestamp: new Date().toISOString(),
      uptime: 3600,
      memory: {
        used: 512,
        total: 1024,
        percent: 50,
      },
      services: {
        openai: "operational" as const,
        resend: "operational" as const,
      },
      errors: [],
      performance: {
        avgResponseTime: 1000,
        p95ResponseTime: 2000,
        successRate: 99.5,
        errorRate: 0.5,
        requestCount: 1000,
      },
      recommendations: ["System is operating normally"],
      ...overrides,
    };
  }

  static createErrorPattern(overrides: any = {}) {
    return {
      type: "test_error",
      count: 1,
      lastOccurrence: new Date().toISOString(),
      severity: "MEDIUM" as const,
      message: "Test error message",
      suggestedFix: "Test suggested fix",
      ...overrides,
    };
  }

  static validateSystemHealthStructure(health: any): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    const required = [
      "status",
      "timestamp",
      "uptime",
      "memory",
      "services",
      "errors",
      "performance",
    ];

    required.forEach(field => {
      if (!(field in health)) {
        errors.push(`Missing required field: ${field}`);
      }
    });

    if (health.memory) {
      const memoryRequired = ["used", "total", "percent"];
      memoryRequired.forEach(field => {
        if (!(field in health.memory)) {
          errors.push(`Missing memory field: ${field}`);
        }
      });
    }

    if (health.performance) {
      const perfRequired = [
        "avgResponseTime",
        "p95ResponseTime",
        "successRate",
        "errorRate",
        "requestCount",
      ];
      perfRequired.forEach(field => {
        if (!(field in health.performance)) {
          errors.push(`Missing performance field: ${field}`);
        }
      });
    }

    return { isValid: errors.length === 0, errors };
  }
}

/**
 * Test assertion helpers
 */
export class AssertionHelpers {
  static expectValidTimestamp(timestamp: string) {
    expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    const date = new Date(timestamp);
    expect(date.getTime()).not.toBeNaN();

    // Should be recent (within last 30 seconds)
    const age = Date.now() - date.getTime();
    expect(age).toBeLessThan(30000);
  }

  static expectValidMemoryMetrics(memory: any) {
    expect(memory).toMatchObject({
      used: expect.any(Number),
      total: expect.any(Number),
      percent: expect.any(Number),
    });

    expect(memory.used).toBeGreaterThan(0);
    expect(memory.total).toBeGreaterThan(memory.used);
    expect(memory.percent).toBeGreaterThanOrEqual(0);
    expect(memory.percent).toBeLessThanOrEqual(100);
    expect(memory.percent).toBeCloseTo((memory.used / memory.total) * 100, 1);
  }

  static expectValidApiResponse(response: any, requiredFields: string[] = []) {
    expect(response).toBeDefined();
    expect(typeof response).toBe("object");

    requiredFields.forEach(field => {
      expect(response).toHaveProperty(field);
    });
  }

  static expectWithinPercentage(
    actual: number,
    expected: number,
    percentage: number
  ) {
    const diff = Math.abs(actual - expected);
    const threshold = Math.abs(expected * (percentage / 100));
    expect(diff).toBeLessThanOrEqual(threshold);
  }
}

/**
 * Extend Jest matchers
 */
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeOneOf(expected: any[]): R;
      toBeValidTimestamp(): R;
      toBeWithinPercentage(expected: number, percentage: number): R;
    }
  }
}

// Add custom Jest matchers
expect.extend({
  toBeOneOf(received: any, expected: any[]) {
    const pass = expected.includes(received);
    const message = () =>
      pass
        ? `Expected ${received} not to be one of ${expected.join(", ")}`
        : `Expected ${received} to be one of ${expected.join(", ")}`;

    return { pass, message };
  },

  toBeValidTimestamp(received: string) {
    const timestampRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    const matchesFormat = timestampRegex.test(received);
    const date = new Date(received);
    const isValidDate = !isNaN(date.getTime());
    const isRecent = Date.now() - date.getTime() < 30000; // Within 30 seconds

    const pass = matchesFormat && isValidDate && isRecent;
    const message = () =>
      pass
        ? `Expected ${received} not to be a valid recent timestamp`
        : `Expected ${received} to be a valid recent timestamp (ISO format, within 30 seconds)`;

    return { pass, message };
  },

  toBeWithinPercentage(received: number, expected: number, percentage: number) {
    const diff = Math.abs(received - expected);
    const threshold = Math.abs(expected * (percentage / 100));
    const pass = diff <= threshold;

    const message = () =>
      pass
        ? `Expected ${received} not to be within ${percentage}% of ${expected}`
        : `Expected ${received} to be within ${percentage}% of ${expected} (difference: ${diff}, threshold: ${threshold})`;

    return { pass, message };
  },
});

export {
  ReportDataGenerator,
  PerformanceTestUtils,
  EmailTestUtils,
  DataValidationUtils,
  MonitoringTestUtils,
  AssertionHelpers,
};

/**
 * Cron Routes Integration Tests
 *
 * REASONING:
 * Verifies cron endpoints are idempotent, secure, and return structured JSON.
 * Tests authentication, timing, logging, and error handling.
 *
 * COVERAGE:
 * - /api/cron/refresh-metrics
 * - /api/cron/forecast-accuracy
 * - /api/cron/process-report-queue
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

type RequestMethod = NonNullable<NextApiRequest["method"]>;

// Import handlers
import refreshMetricsHandler from "../../pages/api/cron/refresh-metrics";
import forecastAccuracyHandler from "../../pages/api/cron/forecast-accuracy";
import processReportQueueHandler from "../../pages/api/cron/process-report-queue";

// Mock the maintenance functions
jest.mock("../../pages/api/maintenance/refresh-metrics", () => ({
  runRefreshMetricsJob: jest.fn().mockResolvedValue({ jobId: "job-1" }),
}));

jest.mock("../../pages/api/maintenance/run-forecast-accuracy", () => ({
  runForecastAccuracyJob: jest.fn().mockResolvedValue({
    jobId: "job-2",
    result: { processed: 5, completed: 5, skipped: 0 },
  }),
}));

jest.mock("../../pages/api/maintenance/process-report-queue", () => ({
  runReportQueueBatch: jest.fn().mockResolvedValue({
    processed: 3,
    errors: [],
  }),
}));

const runHandler = async (
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>,
  options: {
    method?: RequestMethod;
    headers?: Record<string, string>;
  } = {}
) => {
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
    method: options.method ?? ("GET" as RequestMethod),
    headers: options.headers || {},
  });

  await handler(req, res);

  return {
    status: res._getStatusCode(),
    data: res._isJSON() ? JSON.parse(res._getData()) : res._getData(),
  };
};

describe("Cron Routes Integration", () => {
  let consoleLogSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    jest.clearAllMocks();
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
  });

  describe("Authentication", () => {
    it("accepts Vercel cron header", async () => {
      const response = await runHandler(refreshMetricsHandler, {
        headers: { "x-vercel-cron": "1" },
      });

      expect(response.status).toBe(200);
      expect(response.data.ok).toBe(true);
    });

    it("accepts valid MAINTENANCE_API_KEY", async () => {
      process.env.MAINTENANCE_API_KEY = "test-key-123";

      const response = await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer test-key-123" },
      });

      expect(response.status).toBe(200);
      expect(response.data.ok).toBe(true);

      delete process.env.MAINTENANCE_API_KEY;
    });

    it("rejects missing credentials", async () => {
      const response = await runHandler(refreshMetricsHandler);

      expect(response.status).toBe(401);
      expect(response.data.error).toContain("Unauthorized");
    });

    it("rejects invalid API key", async () => {
      process.env.MAINTENANCE_API_KEY = "correct-key";

      const response = await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer wrong-key" },
      });

      expect(response.status).toBe(401);

      delete process.env.MAINTENANCE_API_KEY;
    });
  });

  describe("Method Validation", () => {
    it("rejects POST requests", async () => {
      const response = await runHandler(refreshMetricsHandler, {
        method: "POST",
      });

      expect(response.status).toBe(405);
      expect(response.data.error).toContain("Method not allowed");
    });

    it("rejects PUT requests", async () => {
      const response = await runHandler(forecastAccuracyHandler, {
        method: "PUT",
      });

      expect(response.status).toBe(405);
    });

    it("rejects DELETE requests", async () => {
      const response = await runHandler(processReportQueueHandler, {
        method: "DELETE",
      });

      expect(response.status).toBe(405);
    });
  });

  describe("Structured JSON Responses", () => {
    beforeEach(() => {
      process.env.MAINTENANCE_API_KEY = "test-key";
    });

    afterEach(() => {
      delete process.env.MAINTENANCE_API_KEY;
    });

    it("returns structured success for refresh-metrics", async () => {
      const response = await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      expect(response.status).toBe(200);
      expect(response.data).toMatchObject({
        ok: true,
        jobId: expect.any(String),
        processed: expect.any(Number),
        durationMs: expect.any(Number),
      });
    });

    it("returns structured success for forecast-accuracy", async () => {
      const response = await runHandler(forecastAccuracyHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      expect(response.status).toBe(200);
      expect(response.data).toMatchObject({
        ok: true,
        jobId: expect.any(String),
        durationMs: expect.any(Number),
        processed: expect.any(Number),
      });
    });

    it("returns structured success for process-report-queue", async () => {
      const response = await runHandler(processReportQueueHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      expect(response.status).toBe(200);
      expect(response.data).toMatchObject({
        ok: true,
        durationMs: expect.any(Number),
        processed: expect.any(Number),
        errors: expect.any(Array),
      });
    });
  });

  describe("Logging", () => {
    beforeEach(() => {
      process.env.MAINTENANCE_API_KEY = "test-key";
    });

    afterEach(() => {
      delete process.env.MAINTENANCE_API_KEY;
    });

    it("logs structured JSON for refresh-metrics", async () => {
      await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('"evt":"cron_run"')
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('"kind":"refresh-metrics"')
      );
    });

    it("logs duration_ms for all routes", async () => {
      await runHandler(forecastAccuracyHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);

      // Logger wraps data in context object
      const durationMs = parsed.context?.duration_ms ?? parsed.duration_ms;
      expect(durationMs).toBeGreaterThanOrEqual(0);
    });

    it("logs processed count", async () => {
      await runHandler(processReportQueueHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);

      // Logger wraps data in context object
      const processed = parsed.context?.processed ?? parsed.processed;
      expect(processed).toBeDefined();
      expect(typeof processed).toBe("number");
    });
  });

  describe("Idempotency", () => {
    beforeEach(() => {
      process.env.MAINTENANCE_API_KEY = "test-key";
    });

    afterEach(() => {
      delete process.env.MAINTENANCE_API_KEY;
    });

    it("can be called multiple times safely", async () => {
      const response1 = await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      const response2 = await runHandler(refreshMetricsHandler, {
        headers: { authorization: "Bearer test-key" },
      });

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);
      expect(response1.data.ok).toBe(true);
      expect(response2.data.ok).toBe(true);
    });
  });
});

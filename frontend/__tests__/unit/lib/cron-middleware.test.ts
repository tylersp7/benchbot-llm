import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "../../../lib/cron-middleware";
import type { NextApiRequest } from "next";

// Mock telemetry to prevent secondary console.log calls
jest.mock("../../../lib/telemetry", () => ({
  emitCronRun: jest.fn(),
  emitCronError: jest.fn(),
}));

describe("cron-middleware", () => {
  describe("validateCronRequest", () => {
    const createMockRequest = (
      headers: Record<string, string | string[] | undefined>
    ): NextApiRequest => {
      return {
        headers,
      } as NextApiRequest;
    };

    beforeEach(() => {
      delete process.env.CRON_SECRET;
      delete process.env.MAINTENANCE_API_KEY;
    });

    afterEach(() => {
      delete process.env.CRON_SECRET;
      delete process.env.MAINTENANCE_API_KEY;
    });

    it("authorizes Vercel cron header", () => {
      const req = createMockRequest({ "x-vercel-cron": "1" });
      const result = validateCronRequest(req);

      expect(result).toEqual({
        authorized: true,
        status: 200,
        source: "vercel-cron",
      });
    });

    it("rejects invalid Vercel cron header value", () => {
      const req = createMockRequest({ "x-vercel-cron": "0" });
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
      expect(result.error).toContain("Unauthorized");
    });

    it("authorizes with CRON_SECRET token", () => {
      process.env.CRON_SECRET = "test-cron-secret";
      const req = createMockRequest({ "x-cron-token": "test-cron-secret" });
      const result = validateCronRequest(req);

      expect(result).toEqual({
        authorized: true,
        status: 200,
        source: "maintenance-key",
      });
    });

    it("rejects invalid CRON_SECRET token", () => {
      process.env.CRON_SECRET = "test-cron-secret";
      const req = createMockRequest({ "x-cron-token": "wrong-secret" });
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
    });

    it("authorizes with MAINTENANCE_API_KEY Bearer token", () => {
      process.env.MAINTENANCE_API_KEY = "test-maintenance-key";
      const req = createMockRequest({
        authorization: "Bearer test-maintenance-key",
      });
      const result = validateCronRequest(req);

      expect(result).toEqual({
        authorized: true,
        status: 200,
        source: "maintenance-key",
      });
    });

    it("rejects invalid MAINTENANCE_API_KEY", () => {
      process.env.MAINTENANCE_API_KEY = "test-maintenance-key";
      const req = createMockRequest({ authorization: "Bearer wrong-key" });
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
    });

    it("rejects malformed Bearer token", () => {
      process.env.MAINTENANCE_API_KEY = "test-maintenance-key";
      const req = createMockRequest({ authorization: "test-maintenance-key" });
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
    });

    it("rejects request with no credentials", () => {
      const req = createMockRequest({});
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
      expect(result.error).toContain("Unauthorized");
    });

    it("prioritizes Vercel cron header over other auth", () => {
      process.env.MAINTENANCE_API_KEY = "test-key";
      const req = createMockRequest({
        "x-vercel-cron": "1",
        authorization: "Bearer wrong-key",
      });
      const result = validateCronRequest(req);

      expect(result.authorized).toBe(true);
      expect(result.source).toBe("vercel-cron");
    });

    it("handles array header values gracefully", () => {
      const req = createMockRequest({ "x-cron-token": ["token1", "token2"] });
      const result = validateCronRequest(req);

      // Array headers should not match (type guard should prevent)
      expect(result.authorized).toBe(false);
    });

    it("handles undefined CRON_SECRET gracefully", () => {
      delete process.env.CRON_SECRET;
      const req = createMockRequest({ "x-cron-token": "any-token" });
      const result = validateCronRequest(req);

      // Without CRON_SECRET set, token auth should fail
      expect(result.authorized).toBe(false);
    });

    it("handles undefined MAINTENANCE_API_KEY gracefully", () => {
      delete process.env.MAINTENANCE_API_KEY;
      const req = createMockRequest({ authorization: "Bearer any-key" });
      const result = validateCronRequest(req);

      // Without MAINTENANCE_API_KEY set, bearer auth should fail
      expect(result.authorized).toBe(false);
    });
  });

  describe("createCronTimer", () => {
    let consoleLogSpy: jest.SpyInstance;

    beforeEach(() => {
      consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
      jest.useFakeTimers({ now: Date.now() });
    });

    afterEach(() => {
      consoleLogSpy.mockRestore();
      jest.useRealTimers();
    });

    it("tracks duration from creation", () => {
      const timer = createCronTimer();
      jest.advanceTimersByTime(1500);

      const result = timer.getResult();
      expect(result.durationMs).toBe(1500);
    });

    it("logs completion with structured JSON", () => {
      const timer = createCronTimer();
      jest.advanceTimersByTime(2500);

      timer.logComplete("test-job", { processed: 10, errors: 2 });

      expect(consoleLogSpy).toHaveBeenCalledTimes(1);
      const loggedData = JSON.parse(consoleLogSpy.mock.calls[0][0]);
      expect(loggedData.message).toBe("Cron job completed");
      expect(loggedData.tags).toEqual(["cron", "timer"]);
      expect(loggedData.context).toMatchObject({
        evt: "cron_run",
        kind: "test-job",
        duration_ms: 2500,
        processed: 10,
        errors: 2,
      });
      expect(loggedData.context.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it("logs completion without metadata", () => {
      const timer = createCronTimer();
      jest.advanceTimersByTime(500);

      timer.logComplete("simple-job");

      expect(consoleLogSpy).toHaveBeenCalledTimes(1);
      const loggedData = JSON.parse(consoleLogSpy.mock.calls[0][0]);
      expect(loggedData.message).toBe("Cron job completed");
      expect(loggedData.context).toMatchObject({
        evt: "cron_run",
        kind: "simple-job",
        duration_ms: 500,
      });
    });

    it("multiple timers track independently", () => {
      const timer1 = createCronTimer();
      jest.advanceTimersByTime(1000);
      const timer2 = createCronTimer();
      jest.advanceTimersByTime(500);

      expect(timer1.getResult().durationMs).toBe(1500);
      expect(timer2.getResult().durationMs).toBe(500);
    });

    it("handles zero duration edge case", () => {
      const timer = createCronTimer();
      const result = timer.getResult();

      expect(result.durationMs).toBe(0);
    });

    it("logs valid JSON for log aggregators", () => {
      const timer = createCronTimer();
      jest.advanceTimersByTime(1234);

      timer.logComplete("aggregator-test", {
        nested: { value: 123 },
        array: [1, 2, 3],
        nullValue: null,
      });

      const loggedJson = consoleLogSpy.mock.calls[0][0];
      expect(() => JSON.parse(loggedJson)).not.toThrow();

      const parsed = JSON.parse(loggedJson);
      expect(parsed.context.nested.value).toBe(123);
      expect(parsed.context.array).toEqual([1, 2, 3]);
      expect(parsed.context.nullValue).toBeNull();
    });
  });

  describe("validateCronMethod", () => {
    const createMockRequest = (method: string): NextApiRequest => {
      return { method } as NextApiRequest;
    };

    it("returns true for GET method", () => {
      const req = createMockRequest("GET");
      expect(validateCronMethod(req)).toBe(true);
    });

    it("returns false for POST method", () => {
      const req = createMockRequest("POST");
      expect(validateCronMethod(req)).toBe(false);
    });

    it("returns false for PUT method", () => {
      const req = createMockRequest("PUT");
      expect(validateCronMethod(req)).toBe(false);
    });

    it("returns false for DELETE method", () => {
      const req = createMockRequest("DELETE");
      expect(validateCronMethod(req)).toBe(false);
    });

    it("returns false for PATCH method", () => {
      const req = createMockRequest("PATCH");
      expect(validateCronMethod(req)).toBe(false);
    });

    it("is case-sensitive", () => {
      const req = createMockRequest("get");
      expect(validateCronMethod(req)).toBe(false);
    });

    it("returns false for undefined method", () => {
      const req = {} as NextApiRequest;
      expect(validateCronMethod(req)).toBe(false);
    });
  });
});

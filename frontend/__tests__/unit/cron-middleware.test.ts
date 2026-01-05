/**
 * Cron Middleware Unit Tests
 *
 * Tests centralized cron authentication and timing utilities.
 */

import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "../../lib/cron-middleware";
import type { NextApiRequest } from "next";

describe("Cron Middleware", () => {
  describe("validateCronRequest", () => {
    it("authorizes Vercel cron requests", () => {
      const req = {
        headers: { "x-vercel-cron": "1" },
      } as NextApiRequest;

      const result = validateCronRequest(req);

      expect(result.authorized).toBe(true);
      expect(result.source).toBe("vercel-cron");
      expect(result.status).toBe(200);
    });

    it("authorizes valid maintenance API key", () => {
      process.env.MAINTENANCE_API_KEY = "test-key-123";

      const req = {
        headers: { authorization: "Bearer test-key-123" },
      } as NextApiRequest;

      const result = validateCronRequest(req);

      expect(result.authorized).toBe(true);
      expect(result.source).toBe("maintenance-key");
      expect(result.status).toBe(200);

      delete process.env.MAINTENANCE_API_KEY;
    });

    it("rejects missing credentials", () => {
      const req = {
        headers: {},
      } as NextApiRequest;

      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);
      expect(result.error).toContain("Unauthorized");
    });

    it("rejects invalid maintenance key", () => {
      process.env.MAINTENANCE_API_KEY = "correct-key";

      const req = {
        headers: { authorization: "Bearer wrong-key" },
      } as NextApiRequest;

      const result = validateCronRequest(req);

      expect(result.authorized).toBe(false);
      expect(result.status).toBe(401);

      delete process.env.MAINTENANCE_API_KEY;
    });

    it("prefers Vercel cron header over maintenance key", () => {
      process.env.MAINTENANCE_API_KEY = "test-key";

      const req = {
        headers: {
          "x-vercel-cron": "1",
          authorization: "Bearer test-key",
        },
      } as NextApiRequest;

      const result = validateCronRequest(req);

      expect(result.source).toBe("vercel-cron");

      delete process.env.MAINTENANCE_API_KEY;
    });
  });

  describe("createCronTimer", () => {
    beforeEach(() => {
      jest.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("tracks duration accurately", async () => {
      const timer = createCronTimer();

      await new Promise(resolve => setTimeout(resolve, 50));

      const result = timer.getResult();

      expect(result.durationMs).toBeGreaterThanOrEqual(50);
      expect(result.durationMs).toBeLessThan(100);
    });

    it("logs structured JSON on completion", () => {
      const timer = createCronTimer();

      timer.logComplete("test-job", { processed: 10, errors: 0 });

      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining('"evt":"cron_run"')
      );
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining('"kind":"test-job"')
      );
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining('"processed":10')
      );
    });

    it("includes timestamp in log", () => {
      const timer = createCronTimer();

      timer.logComplete("test-job");

      const logCall = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(logCall);

      expect(parsed.timestamp).toBeDefined();
      expect(new Date(parsed.timestamp).getTime()).toBeGreaterThan(0);
    });
  });

  describe("validateCronMethod", () => {
    it("accepts GET requests", () => {
      const req = { method: "GET" } as NextApiRequest;

      expect(validateCronMethod(req)).toBe(true);
    });

    it("rejects POST requests", () => {
      const req = { method: "POST" } as NextApiRequest;

      expect(validateCronMethod(req)).toBe(false);
    });

    it("rejects other methods", () => {
      const methods = ["PUT", "DELETE", "PATCH", "OPTIONS"];

      methods.forEach(method => {
        const req = { method } as NextApiRequest;
        expect(validateCronMethod(req)).toBe(false);
      });
    });
  });
});

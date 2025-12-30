/**
 * Integration tests for deployment health check endpoints
 *
 * Tests the complete health check system used by post-deployment workflows
 */

import { createMocks } from "node-mocks-http";
import healthHandler from "../../pages/api/health";
import dbHealthHandler from "../../pages/api/health/db";

// Mock database
const mockQuery = jest.fn();
jest.mock("../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
  getPoolStats: jest.fn(() => ({
    totalCount: 5,
    idleCount: 3,
    waitingCount: 0,
    status: "active",
  })),
}));

describe("Deployment Health Checks Integration", () => {
  // Mock process functions to return healthy values
  const originalMemoryUsage = process.memoryUsage;
  const originalUptime = process.uptime;

  beforeAll(() => {
    (process as any).memoryUsage = jest.fn(() => ({
      rss: 100 * 1024 * 1024,
      heapTotal: 100 * 1024 * 1024,
      heapUsed: 50 * 1024 * 1024, // 50% usage (healthy)
      external: 0,
      arrayBuffers: 0,
    }));

    (process as any).uptime = jest.fn(() => 12345); // Healthy uptime in seconds

    // Set required environment variables
    process.env.OPENAI_API_KEY = "test-key";
    process.env.DATABASE_URL = "postgresql://test";
  });

  afterAll(() => {
    process.memoryUsage = originalMemoryUsage;
    process.uptime = originalUptime;
    delete process.env.OPENAI_API_KEY;
    delete process.env.DATABASE_URL;
  });

  beforeEach(() => {
    // Don't clear mocks - this was clearing process.memoryUsage and process.uptime mocks
    mockQuery.mockClear();
  });

  describe("/api/health - Basic Health Check", () => {
    it("returns healthy status when all systems are operational", async () => {
      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response).toMatchObject({
        ok: true,
        status: "healthy",
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        memory: {
          used: expect.any(Number),
          total: expect.any(Number),
          percent: expect.any(Number),
        },
        database: {
          pool: {
            totalConnections: 5,
            idleConnections: 3,
            waitingRequests: 0,
            status: "active",
          },
        },
        services: expect.any(Object),
      });

      expect(response.memory.percent).toBeLessThan(90);
    });

    it("returns degraded status when memory usage is high", async () => {
      // Temporarily mock high memory usage (>90%)
      const memoryUsageMock = (process as any).memoryUsage as jest.Mock;
      memoryUsageMock.mockReturnValueOnce({
        rss: 100_000_000,
        heapTotal: 100_000_000,
        heapUsed: 95_000_000, // 95% memory usage
        external: 0,
        arrayBuffers: 0,
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(503);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.status).toBe("degraded");
      expect(response.memory.percent).toBeGreaterThan(90);

      // Mock will automatically reset to beforeAll value for next test
    });

    it("returns degraded status when database connections are exhausted", async () => {
      // Mock exhausted pool
      const { getPoolStats } = require("../../lib/server/db");
      getPoolStats.mockReturnValueOnce({
        totalCount: 5,
        idleCount: 0,
        waitingCount: 10, // Many waiting requests
        status: "active",
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(503);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(true);
      expect(response.status).toBe("degraded");
      expect(response.database.pool.waitingRequests).toBe(10);
    });

    it("indicates service configuration status", async () => {
      // Set environment variables
      const originalEnv = process.env;
      process.env = {
        ...originalEnv,
        OPENAI_API_KEY: "sk-test",
        RESEND_API_KEY: "re-test",
        BENCHBOT_DATABASE_URL: "postgresql://test",
      };

      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response.services).toEqual({
        openai: "configured",
        resend: "configured",
        database: "configured",
      });

      // Restore
      process.env = originalEnv;
    });

    it("indicates missing service configuration", async () => {
      // Clear environment variables
      const originalEnv = process.env;
      process.env = {
        ...originalEnv,
        OPENAI_API_KEY: undefined,
        RESEND_API_KEY: undefined,
        BENCHBOT_DATABASE_URL: undefined,
        DATABASE_URL: undefined,
        POSTGRES_URL: undefined,
      };

      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      const response = JSON.parse(res._getData());
      expect(response.services.openai).toBe("missing");
      expect(response.services.resend).toBe("missing");
      expect(response.services.database).toBe("missing");

      // Restore
      process.env = originalEnv;
    });

    it("handles errors gracefully", async () => {
      // Force an error in pool stats
      const { getPoolStats } = require("../../lib/server/db");
      getPoolStats.mockImplementationOnce(() => {
        throw new Error("Pool stats error");
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await healthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      // Should still return data with pool status as not_configured
      expect(response.database.pool.status).toBe("not_configured");
    });
  });

  describe("/api/health/db - Database Health Check", () => {
    it("returns healthy status with low latency", async () => {
      // Mock fast database query
      mockQuery.mockResolvedValueOnce({ rows: [{ value: 1 }] });

      const { req, res } = createMocks({
        method: "GET",
      });

      await dbHealthHandler(req, res);

      expect(res._getStatusCode()).toBe(200);

      const response = JSON.parse(res._getData());
      expect(response).toMatchObject({
        ok: true,
        status: "healthy",
        latencyMs: expect.any(Number),
      });

      expect(response.latencyMs).toBeLessThan(200);
    });

    it("returns degraded status with high latency", async () => {
      // Mock slow database query
      mockQuery.mockImplementationOnce(async () => {
        await new Promise(resolve => setTimeout(resolve, 250));
        return { rows: [{ value: 1 }] };
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await dbHealthHandler(req, res);

      expect(res._getStatusCode()).toBe(503);

      const response = JSON.parse(res._getData());
      expect(response).toMatchObject({
        ok: true,
        status: "degraded",
        latencyMs: expect.any(Number),
      });

      expect(response.latencyMs).toBeGreaterThan(200);
    });

    it("returns down status when database is unreachable", async () => {
      // Mock database error
      mockQuery.mockRejectedValueOnce(new Error("Connection refused"));

      const { req, res } = createMocks({
        method: "GET",
      });

      await dbHealthHandler(req, res);

      expect(res._getStatusCode()).toBe(503);

      const response = JSON.parse(res._getData());
      expect(response).toMatchObject({
        ok: false,
        status: "down",
        error: expect.stringContaining("Connection refused"),
      });

      expect(response.latencyMs).toBeUndefined();
    });

    it("handles query timeout errors", async () => {
      // Mock timeout error
      mockQuery.mockRejectedValueOnce(new Error("Query timeout"));

      const { req, res } = createMocks({
        method: "GET",
      });

      await dbHealthHandler(req, res);

      expect(res._getStatusCode()).toBe(503);

      const response = JSON.parse(res._getData());
      expect(response.ok).toBe(false);
      expect(response.status).toBe("down");
      expect(response.error).toContain("Query timeout");
    });

    it("measures actual database latency accurately", async () => {
      let queryExecutionTime = 0;

      mockQuery.mockImplementationOnce(async () => {
        const start = Date.now();
        await new Promise(resolve => setTimeout(resolve, 50));
        queryExecutionTime = Date.now() - start;
        return { rows: [{ value: 1 }] };
      });

      const { req, res } = createMocks({
        method: "GET",
      });

      await dbHealthHandler(req, res);

      const response = JSON.parse(res._getData());

      // Latency should be close to actual query execution time
      expect(response.latencyMs).toBeGreaterThanOrEqual(
        queryExecutionTime - 10
      );
      expect(response.latencyMs).toBeLessThanOrEqual(queryExecutionTime + 10);
    });
  });

  describe("Health Check Workflow Simulation", () => {
    it("simulates successful deployment health check sequence", async () => {
      // Simulate the sequence of checks in the GitHub Action

      // 1. Basic health check
      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await healthHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);
      const basicHealth = JSON.parse(res1._getData());
      expect(basicHealth.status).toBe("healthy");

      // 2. Database health check
      mockQuery.mockResolvedValueOnce({ rows: [{ value: 1 }] });
      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await dbHealthHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);
      const dbHealth = JSON.parse(res2._getData());
      expect(dbHealth.status).toBe("healthy");

      // 3. Verify all critical checks passed
      expect(basicHealth.ok).toBe(true);
      expect(dbHealth.ok).toBe(true);
    });

    it("simulates failed deployment health check sequence", async () => {
      // Simulate the sequence when database is down

      // 1. Basic health check - might pass
      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await healthHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // 2. Database health check - fails
      mockQuery.mockRejectedValueOnce(new Error("Database down"));
      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await dbHealthHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(503);
      const dbHealth = JSON.parse(res2._getData());
      expect(dbHealth.ok).toBe(false);
      expect(dbHealth.status).toBe("down");

      // 3. Deployment should fail due to database check
      expect(dbHealth.ok).toBe(false);
    });

    it("simulates degraded deployment (warns but doesn't fail)", async () => {
      // Simulate degraded state (high latency but functional)

      // 1. Basic health check
      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await healthHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // 2. Database health check - degraded
      mockQuery.mockImplementationOnce(async () => {
        await new Promise(resolve => setTimeout(resolve, 250));
        return { rows: [{ value: 1 }] };
      });

      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await dbHealthHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(503);

      const dbHealth = JSON.parse(res2._getData());
      expect(dbHealth.ok).toBe(true); // Still ok, just degraded
      expect(dbHealth.status).toBe("degraded");
      expect(dbHealth.latencyMs).toBeGreaterThan(200);
    });
  });

  describe("Retry Logic Validation", () => {
    it("should succeed on retry after initial failure", async () => {
      // First attempt fails, second succeeds
      mockQuery
        .mockRejectedValueOnce(new Error("Temporary network error"))
        .mockResolvedValueOnce({ rows: [{ value: 1 }] });

      // First attempt
      const { req: req1, res: res1 } = createMocks({ method: "GET" });
      await dbHealthHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(503);

      // Retry (second attempt)
      const { req: req2, res: res2 } = createMocks({ method: "GET" });
      await dbHealthHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(200);

      const response = JSON.parse(res2._getData());
      expect(response.ok).toBe(true);
      expect(response.status).toBe("healthy");
    });

    it("should provide consistent results across multiple checks", async () => {
      mockQuery.mockResolvedValue({ rows: [{ value: 1 }] });

      // Run 5 consecutive health checks
      const results = [];
      for (let i = 0; i < 5; i++) {
        const { req, res } = createMocks({ method: "GET" });
        await dbHealthHandler(req, res);
        results.push(JSON.parse(res._getData()));
      }

      // All should be healthy
      results.forEach(result => {
        expect(result.ok).toBe(true);
        expect(result.status).toBe("healthy");
        expect(result.latencyMs).toBeLessThan(200);
      });
    });
  });

  describe("Response Format Validation", () => {
    it("basic health response matches expected schema", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await healthHandler(req, res);

      const response = JSON.parse(res._getData());

      // Validate required fields
      expect(response).toHaveProperty("ok");
      expect(response).toHaveProperty("status");
      expect(response).toHaveProperty("timestamp");
      expect(response).toHaveProperty("uptime");
      expect(response).toHaveProperty("memory");
      expect(response).toHaveProperty("database");
      expect(response).toHaveProperty("services");

      // Validate timestamp format (ISO 8601)
      expect(new Date(response.timestamp).toISOString()).toBe(
        response.timestamp
      );
    });

    it("database health response matches expected schema", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ value: 1 }] });

      const { req, res } = createMocks({ method: "GET" });
      await dbHealthHandler(req, res);

      const response = JSON.parse(res._getData());

      // Validate required fields
      expect(response).toHaveProperty("ok");
      expect(response).toHaveProperty("status");
      expect(response).toHaveProperty("latencyMs");

      // Validate types
      expect(typeof response.ok).toBe("boolean");
      expect(typeof response.status).toBe("string");
      expect(typeof response.latencyMs).toBe("number");

      // Validate status enum
      expect(["healthy", "degraded", "down"]).toContain(response.status);
    });
  });
});

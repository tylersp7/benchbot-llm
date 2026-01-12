import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/keepalive";
import { validateCronRequest, createCronTimer } from "../../../../lib/cron-middleware";
import { redisSet, redisHealthCheck } from "../../../../lib/redis/client";
import { isRedisAvailable } from "../../../../lib/redis/config";

// Mock cron middleware
jest.mock("../../../../lib/cron-middleware", () => ({
  validateCronRequest: jest.fn(),
  createCronTimer: jest.fn(),
}));

// Mock Postgres client
jest.mock("../../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: (client: { query: jest.Mock }) => Promise<unknown>) => cb({ query })),
    __query: query,
  };
});

// Mock Upstash Redis
jest.mock("../../../../lib/redis/client", () => ({
  redisSet: jest.fn(),
  redisHealthCheck: jest.fn(),
}));

jest.mock("../../../../lib/redis/config", () => ({
  isRedisAvailable: jest.fn(),
}));

// Mock ioredis for Redis Cloud
jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => ({
    connect: jest.fn().mockResolvedValue(undefined),
    ping: jest.fn().mockResolvedValue("PONG"),
    set: jest.fn().mockResolvedValue("OK"),
    quit: jest.fn().mockResolvedValue("OK"),
  }));
});

// Type assertions for mocks
const mockValidateCronRequest = validateCronRequest as jest.Mock;
const mockCreateCronTimer = createCronTimer as jest.Mock;
const mockRedisSet = redisSet as jest.Mock;
const mockRedisHealthCheck = redisHealthCheck as jest.Mock;
const mockIsRedisAvailable = isRedisAvailable as jest.Mock;

const clientModule = jest.requireMock("../../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const query = clientModule.__query;

// Helper to invoke the handler
const invoke = async (method = "GET") => {
  const { req, res } = createMocks({ method });
  await handler(req, res);
  return res;
};

describe("/api/cron/keepalive", () => {
  const originalRedisUrl = process.env.REDIS_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    query.mockReset();
    process.env.REDIS_URL = "redis://localhost:6379";

    // Default successful mocks
    mockValidateCronRequest.mockReturnValue({ authorized: true, status: 200 });
    mockCreateCronTimer.mockReturnValue({
      logComplete: jest.fn(),
      getResult: () => ({ durationMs: 100 }),
    });

    // Postgres success
    query.mockResolvedValue({
      rows: [{ ping_count: 42, last_ping: new Date("2024-01-01") }],
    });

    // Upstash Redis success
    mockIsRedisAvailable.mockReturnValue(true);
    mockRedisHealthCheck.mockResolvedValue({ available: true, latencyMs: 5 });
    mockRedisSet.mockResolvedValue({ success: true, latencyMs: 10 });
  });

  afterAll(() => {
    process.env.REDIS_URL = originalRedisUrl;
  });

  describe("HTTP method validation", () => {
    it("allows GET requests", async () => {
      const res = await invoke("GET");
      expect(res._getStatusCode()).toBe(200);
    });

    it("allows POST requests", async () => {
      const res = await invoke("POST");
      expect(res._getStatusCode()).toBe(200);
    });

    it("rejects other methods with 405", async () => {
      const res = await invoke("DELETE");
      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toBe("GET, POST");
    });
  });

  describe("authorization", () => {
    it("rejects unauthorized requests", async () => {
      mockValidateCronRequest.mockReturnValue({
        authorized: false,
        status: 401,
        error: "Unauthorized",
      });

      const res = await invoke();
      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
    });

    it("handles custom auth errors", async () => {
      mockValidateCronRequest.mockReturnValue({
        authorized: false,
        status: 403,
        error: "Forbidden",
      });

      const res = await invoke();
      expect(res._getStatusCode()).toBe(403);
      expect(JSON.parse(res._getData())).toEqual({ error: "Forbidden" });
    });
  });

  describe("Postgres ping", () => {
    it("pings Postgres successfully", async () => {
      query.mockResolvedValue({
        rows: [{ ping_count: 100, last_ping: new Date("2024-01-15T12:00:00Z") }],
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(data.ok).toBe(true);
      const postgresResult = data.results.find(
        (r: { database: string }) => r.database === "postgres"
      );
      expect(postgresResult.status).toBe("success");
      expect(postgresResult.details.pingCount).toBe(100);
    });

    it("handles Postgres errors gracefully", async () => {
      query.mockRejectedValue(new Error("Connection refused"));

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(data.ok).toBe(false);
      const postgresResult = data.results.find(
        (r: { database: string }) => r.database === "postgres"
      );
      expect(postgresResult.status).toBe("error");
      expect(postgresResult.error).toBe("Connection refused");
    });
  });

  describe("Upstash Redis ping", () => {
    it("pings Upstash successfully when available", async () => {
      const res = await invoke();
      const data = JSON.parse(res._getData());

      const upstashResult = data.results.find(
        (r: { database: string }) => r.database === "upstash-redis"
      );
      expect(upstashResult.status).toBe("success");
      expect(mockRedisSet).toHaveBeenCalledWith(
        "benchbot:keepalive",
        expect.objectContaining({ source: "cron-keepalive" }),
        172800 // 48 hours in seconds
      );
    });

    it("skips when Redis is not configured", async () => {
      mockIsRedisAvailable.mockReturnValue(false);

      const res = await invoke();
      const data = JSON.parse(res._getData());

      const upstashResult = data.results.find(
        (r: { database: string }) => r.database === "upstash-redis"
      );
      expect(upstashResult.status).toBe("skipped");
      expect(mockRedisSet).not.toHaveBeenCalled();
    });

    it("handles health check failures", async () => {
      mockRedisHealthCheck.mockResolvedValue({
        available: false,
        latencyMs: 100,
        error: "Connection timeout",
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      const upstashResult = data.results.find(
        (r: { database: string }) => r.database === "upstash-redis"
      );
      expect(upstashResult.status).toBe("error");
      expect(upstashResult.error).toBe("Connection timeout");
    });

    it("handles SET failures", async () => {
      mockRedisSet.mockResolvedValue({
        success: false,
        error: "Redis write failed",
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      const upstashResult = data.results.find(
        (r: { database: string }) => r.database === "upstash-redis"
      );
      expect(upstashResult.status).toBe("error");
      expect(upstashResult.error).toBe("Redis write failed");
    });
  });

  describe("Redis Cloud ping", () => {
    it("pings Redis Cloud successfully when REDIS_URL is set", async () => {
      const res = await invoke();
      const data = JSON.parse(res._getData());

      const redisCloudResult = data.results.find(
        (r: { database: string }) => r.database === "redis-cloud"
      );
      expect(redisCloudResult.status).toBe("success");
    });

    it("skips when REDIS_URL is not configured", async () => {
      delete process.env.REDIS_URL;

      const res = await invoke();
      const data = JSON.parse(res._getData());

      const redisCloudResult = data.results.find(
        (r: { database: string }) => r.database === "redis-cloud"
      );
      expect(redisCloudResult.status).toBe("skipped");
      expect(redisCloudResult.details.reason).toBe("REDIS_URL not configured");
    });
  });

  describe("overall response", () => {
    it("returns ok=true when all databases succeed", async () => {
      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(data.ok).toBe(true);
      expect(data.results).toHaveLength(3);
      expect(typeof data.totalDurationMs).toBe("number");
    });

    it("returns ok=false when Postgres fails", async () => {
      query.mockRejectedValue(new Error("DB error"));

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(data.ok).toBe(false);
    });

    it("returns ok=false when any database has errors", async () => {
      mockRedisSet.mockResolvedValue({ success: false, error: "Write failed" });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(data.ok).toBe(false);
    });

    it("still returns ok=true when Redis is skipped but Postgres succeeds", async () => {
      mockIsRedisAvailable.mockReturnValue(false);
      delete process.env.REDIS_URL;

      const res = await invoke();
      const data = JSON.parse(res._getData());

      // Postgres success + Redis skips = ok
      expect(data.ok).toBe(true);
    });
  });
});

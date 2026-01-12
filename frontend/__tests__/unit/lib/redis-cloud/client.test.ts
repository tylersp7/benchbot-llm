/**
 * Redis Cloud Client Tests
 *
 * Tests TCP-based Redis client with connection pooling,
 * graceful fallback, and health checks.
 */

import { isRedisCloudAvailable, REDIS_CLOUD_CONFIG } from "../../../../lib/redis-cloud/config";

// Mock the config module first
jest.mock("../../../../lib/redis-cloud/config", () => ({
  isRedisCloudAvailable: jest.fn(),
  REDIS_CLOUD_CONFIG: {
    enabled: true,
    url: "redis://localhost:6379",
    keyPrefix: "benchbot:test",
    env: "test",
    connection: {
      connectTimeoutMs: 5000,
      commandTimeoutMs: 3000,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      keepAlive: 30000,
    },
    logging: {
      enabled: false,
      level: "error",
    },
  },
}));

// Mock ioredis
const mockPing = jest.fn().mockResolvedValue("PONG");
const mockQuit = jest.fn().mockResolvedValue("OK");
const mockDisconnect = jest.fn();

const mockRedisInstance = {
  status: "ready",
  ping: mockPing,
  quit: mockQuit,
  disconnect: mockDisconnect,
  on: jest.fn(),
};

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => mockRedisInstance);
});

const mockIsRedisCloudAvailable = isRedisCloudAvailable as jest.Mock;

// Import after mocking
import {
  getRedisCloudClient,
  closeRedisCloudConnection,
  withRedisCloud,
  buildKey,
  redisCloudHealthCheck,
} from "../../../../lib/redis-cloud/client";

describe("Redis Cloud Client", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisCloudAvailable.mockReturnValue(true);
    mockRedisInstance.status = "ready";
    // Clear global singleton
    (global as Record<string, unknown>).__benchbot_redis_cloud = null;
  });

  describe("getRedisCloudClient", () => {
    it("returns null when Redis Cloud is unavailable", () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);
      const client = getRedisCloudClient();
      expect(client).toBeNull();
    });

    it("creates a new client when none exists", () => {
      const client = getRedisCloudClient();
      expect(client).toBeDefined();
      expect(client).not.toBeNull();
    });

    it("reuses existing client in ready state", () => {
      const client1 = getRedisCloudClient();
      const client2 = getRedisCloudClient();
      expect(client1).toBe(client2);
    });

    it("recreates client when existing is in bad state", () => {
      // First call creates client
      const client1 = getRedisCloudClient();
      expect(client1).not.toBeNull();

      // Simulate bad state
      mockRedisInstance.status = "end";

      // Second call should attempt to recreate
      const client2 = getRedisCloudClient();
      expect(mockDisconnect).toHaveBeenCalled();
    });
  });

  describe("closeRedisCloudConnection", () => {
    it("does nothing when no client exists", async () => {
      await closeRedisCloudConnection();
      expect(mockQuit).not.toHaveBeenCalled();
    });

    it("closes existing connection gracefully", async () => {
      // Create a client first
      getRedisCloudClient();

      await closeRedisCloudConnection();
      expect(mockQuit).toHaveBeenCalled();
    });

    it("handles quit errors gracefully", async () => {
      getRedisCloudClient();
      mockQuit.mockRejectedValueOnce(new Error("Quit failed"));

      // Should not throw
      await expect(closeRedisCloudConnection()).resolves.not.toThrow();
    });
  });

  describe("withRedisCloud", () => {
    it("returns null when client unavailable", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const result = await withRedisCloud(async () => "test");
      expect(result).toBeNull();
    });

    it("executes operation and returns result", async () => {
      const result = await withRedisCloud(async () => "success");
      expect(result).toBe("success");
    });

    it("returns null on operation error", async () => {
      const result = await withRedisCloud(async () => {
        throw new Error("Operation failed");
      });
      expect(result).toBeNull();
    });
  });

  describe("buildKey", () => {
    it("builds namespaced key with single part", () => {
      const key = buildKey("test");
      expect(key).toBe("benchbot:test:test");
    });

    it("builds namespaced key with multiple parts", () => {
      const key = buildKey("queue", "reports", "job:123");
      expect(key).toBe("benchbot:test:queue:reports:job:123");
    });
  });

  describe("redisCloudHealthCheck", () => {
    it("returns unavailable when Redis Cloud not configured", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const result = await redisCloudHealthCheck();

      expect(result.available).toBe(false);
      expect(result.error).toBe("Redis Cloud is not configured");
    });

    it("returns available with latency on successful ping", async () => {
      const result = await redisCloudHealthCheck();

      expect(result.available).toBe(true);
      expect(typeof result.latencyMs).toBe("number");
      expect(result.error).toBeUndefined();
    });

    it("returns unavailable on ping failure", async () => {
      mockPing.mockRejectedValueOnce(new Error("Connection refused"));

      const result = await redisCloudHealthCheck();

      expect(result.available).toBe(false);
      expect(result.error).toBe("Connection refused");
    });

    it("returns unavailable on unexpected ping response", async () => {
      mockPing.mockResolvedValueOnce("WRONG");

      const result = await redisCloudHealthCheck();

      expect(result.available).toBe(false);
      expect(result.error).toContain("Unexpected PING response");
    });
  });
});

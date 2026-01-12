/**
 * Redis Cloud Queue Tests
 *
 * Tests job queue implementation with priority, retry,
 * delayed jobs, and dead letter queue functionality.
 */

// Mock config first
jest.mock("../../../../lib/redis-cloud/config", () => ({
  isRedisCloudAvailable: jest.fn(),
  REDIS_CLOUD_CONFIG: {
    enabled: true,
    url: "redis://localhost:6379",
    keyPrefix: "benchbot:test",
    env: "test",
    connection: {},
    logging: { enabled: false, level: "error" },
  },
}));

// Mock ioredis
const mockMulti = {
  set: jest.fn().mockReturnThis(),
  zadd: jest.fn().mockReturnThis(),
  zrem: jest.fn().mockReturnThis(),
  del: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue([]),
};

const mockRedisClient = {
  status: "ready",
  multi: jest.fn().mockReturnValue(mockMulti),
  get: jest.fn(),
  zrangebyscore: jest.fn().mockResolvedValue([]),
  zpopmin: jest.fn(),
  zcard: jest.fn().mockResolvedValue(0),
};

jest.mock("../../../../lib/redis-cloud/client", () => ({
  getRedisCloudClient: jest.fn(() => mockRedisClient),
  withRedisCloud: jest.fn(async (cb: (client: typeof mockRedisClient) => Promise<unknown>) =>
    cb(mockRedisClient)
  ),
  buildKey: jest.fn((...parts: string[]) => `benchbot:test:${parts.join(":")}`),
}));

import { isRedisCloudAvailable } from "../../../../lib/redis-cloud/config";
import { getRedisCloudClient, withRedisCloud } from "../../../../lib/redis-cloud/client";
import {
  QUEUES,
  addJob,
  claimJob,
  completeJob,
  failJob,
  getQueueStats,
} from "../../../../lib/redis-cloud/queue";

const mockIsRedisCloudAvailable = isRedisCloudAvailable as jest.Mock;
const mockGetRedisCloudClient = getRedisCloudClient as jest.Mock;
const mockWithRedisCloud = withRedisCloud as jest.Mock;

describe("Redis Cloud Queue", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisCloudAvailable.mockReturnValue(true);
    mockGetRedisCloudClient.mockReturnValue(mockRedisClient);
    mockWithRedisCloud.mockImplementation(async (cb) => cb(mockRedisClient));
    mockRedisClient.get.mockReset();
    mockRedisClient.zpopmin.mockReset();
    mockRedisClient.zrangebyscore.mockResolvedValue([]);
    mockMulti.exec.mockResolvedValue([]);
  });

  describe("QUEUES", () => {
    it("defines standard queue names", () => {
      expect(QUEUES.REPORTS).toBe("reports");
      expect(QUEUES.FORECASTS).toBe("forecasts");
      expect(QUEUES.SYNC).toBe("sync");
      expect(QUEUES.EMAIL).toBe("email");
      expect(QUEUES.WEBHOOKS).toBe("webhooks");
      expect(QUEUES.DEFAULT).toBe("default");
    });
  });

  describe("addJob", () => {
    it("returns null when Redis Cloud unavailable", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const result = await addJob(QUEUES.REPORTS, { test: true });

      expect(result).toBeNull();
    });

    it("adds immediate job with default priority", async () => {
      const result = await addJob(QUEUES.REPORTS, { reportId: "123" });

      expect(result).not.toBeNull();
      expect(result).toMatch(/^job_/);
      expect(mockMulti.set).toHaveBeenCalled();
      expect(mockMulti.zadd).toHaveBeenCalled();
    });

    it("adds job with custom priority", async () => {
      await addJob(QUEUES.REPORTS, { data: "test" }, { priority: 10 });

      expect(mockMulti.zadd).toHaveBeenCalled();
    });

    it("adds delayed job with processAfter timestamp", async () => {
      await addJob(QUEUES.REPORTS, { data: "test" }, { delay: 60000 });

      // Delayed jobs go to different sorted set
      expect(mockMulti.zadd).toHaveBeenCalled();
    });

    it("uses custom jobId when provided", async () => {
      const customId = "custom_job_id";
      const result = await addJob(QUEUES.EMAIL, {}, { jobId: customId });

      expect(result).toBe(customId);
    });

    it("sets maxAttempts from options", async () => {
      await addJob(QUEUES.WEBHOOKS, {}, { maxAttempts: 5 });

      expect(mockMulti.set).toHaveBeenCalled();
      // Job data includes maxAttempts
      const setCall = mockMulti.set.mock.calls[0];
      const jobData = JSON.parse(setCall[1]);
      expect(jobData.maxAttempts).toBe(5);
    });
  });

  describe("claimJob", () => {
    it("returns null when Redis Cloud unavailable", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const result = await claimJob(QUEUES.REPORTS);

      expect(result).toBeNull();
    });

    it("returns null when queue is empty", async () => {
      mockRedisClient.zpopmin.mockResolvedValue([]);

      const result = await claimJob(QUEUES.REPORTS);

      expect(result).toBeNull();
    });

    it("claims job and moves to processing set", async () => {
      const mockJob = {
        id: "job_123",
        queue: "reports",
        data: { reportId: "r1" },
        priority: 0,
        attempts: 0,
        maxAttempts: 3,
        createdAt: new Date().toISOString(),
      };

      mockRedisClient.zpopmin.mockResolvedValue(["job_123"]);
      mockRedisClient.get.mockResolvedValue(JSON.stringify(mockJob));

      const result = await claimJob(QUEUES.REPORTS);

      expect(result).not.toBeNull();
      expect(result?.id).toBe("job_123");
      expect(result?.attempts).toBe(1); // Incremented
      expect(mockMulti.zadd).toHaveBeenCalled(); // Added to processing set
    });

    it("returns null when job data not found", async () => {
      mockRedisClient.zpopmin.mockResolvedValue(["job_123"]);
      mockRedisClient.get.mockResolvedValue(null);

      const result = await claimJob(QUEUES.REPORTS);

      expect(result).toBeNull();
    });

    it("moves ready delayed jobs to pending", async () => {
      mockRedisClient.zrangebyscore.mockResolvedValue(["delayed_job_1"]);
      mockRedisClient.zpopmin.mockResolvedValue([]);

      await claimJob(QUEUES.REPORTS);

      // Should have attempted to move delayed job
      expect(mockMulti.zrem).toHaveBeenCalled();
      expect(mockMulti.zadd).toHaveBeenCalled();
    });
  });

  describe("completeJob", () => {
    it("removes job from processing and deletes job data", async () => {
      const result = await completeJob(QUEUES.REPORTS, "job_123");

      expect(result).toBe(true);
      expect(mockMulti.zrem).toHaveBeenCalled();
      expect(mockMulti.del).toHaveBeenCalled();
    });

    it("returns false when client unavailable", async () => {
      mockWithRedisCloud.mockResolvedValue(null);

      const result = await completeJob(QUEUES.REPORTS, "job_123");

      expect(result).toBe(false);
    });
  });

  describe("failJob", () => {
    const createMockJob = (attempts: number, maxAttempts = 3) => ({
      id: "job_fail",
      queue: "reports",
      data: {},
      priority: 0,
      attempts,
      maxAttempts,
      createdAt: new Date().toISOString(),
    });

    it("returns false when client unavailable", async () => {
      mockGetRedisCloudClient.mockReturnValue(null);

      const result = await failJob(QUEUES.REPORTS, "job_123", "Error");

      expect(result).toBe(false);
    });

    it("returns false when job not found", async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await failJob(QUEUES.REPORTS, "job_123", "Error");

      expect(result).toBe(false);
    });

    it("retries job with backoff when under max attempts", async () => {
      const job = createMockJob(1, 3);
      mockRedisClient.get.mockResolvedValue(JSON.stringify(job));

      const result = await failJob(QUEUES.REPORTS, job.id, "Temporary error");

      expect(result).toBe(true);
      // Should re-add to pending with backoff score
      expect(mockMulti.zadd).toHaveBeenCalled();
    });

    it("moves job to dead letter queue at max attempts", async () => {
      const job = createMockJob(3, 3); // At max
      mockRedisClient.get.mockResolvedValue(JSON.stringify(job));

      const result = await failJob(QUEUES.REPORTS, job.id, "Fatal error");

      expect(result).toBe(true);
      // Should add to failed set
      expect(mockMulti.zadd).toHaveBeenCalled();
    });
  });

  describe("getQueueStats", () => {
    it("returns queue statistics", async () => {
      mockRedisClient.zcard.mockResolvedValueOnce(5); // pending
      mockRedisClient.zcard.mockResolvedValueOnce(2); // delayed
      mockRedisClient.zcard.mockResolvedValueOnce(1); // processing
      mockRedisClient.zcard.mockResolvedValueOnce(0); // failed

      const stats = await getQueueStats(QUEUES.REPORTS);

      expect(stats).toEqual({
        pending: 5,
        delayed: 2,
        processing: 1,
        failed: 0,
      });
    });

    it("returns null when client unavailable", async () => {
      mockWithRedisCloud.mockResolvedValue(null);

      const stats = await getQueueStats(QUEUES.REPORTS);

      expect(stats).toBeNull();
    });
  });
});

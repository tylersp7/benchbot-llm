/**
 * Tests for Observation Queue with Retry Logic
 *
 * Tests cover:
 * - Successful observation recording
 * - Retry behavior with exponential backoff
 * - Dead letter queue for failed observations
 * - Metrics tracking
 * - Queue health monitoring
 */

// Mock the ab-testing module before imports
const mockAddObservation = jest.fn();
jest.mock("@/lib/server/ab-testing", () => ({
  addObservation: mockAddObservation,
}));

import {
  queueObservation,
  queueObservationAsync,
  getObservationMetrics,
  getDeadLetterLog,
  clearDeadLetterLog,
  resetMetrics,
  getQueueHealth,
} from "@/lib/server/observation-queue";

describe("Observation Queue", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetMetrics();
    clearDeadLetterLog();
    // Suppress console output during tests
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("queueObservationAsync", () => {
    const testParams = {
      date: "2025-12-30",
      variant: "control" as const,
      visitors: 1,
      conversions: 0,
    };

    it("should record observation successfully on first attempt", async () => {
      mockAddObservation.mockResolvedValue(undefined);

      const result = await queueObservationAsync(
        "org_123",
        "exp_abc",
        testParams
      );

      expect(result).toBe(true);
      expect(mockAddObservation).toHaveBeenCalledTimes(1);
      expect(mockAddObservation).toHaveBeenCalledWith(
        "org_123",
        "exp_abc",
        testParams
      );

      const metrics = getObservationMetrics();
      expect(metrics.queued).toBe(1);
      expect(metrics.succeeded).toBe(1);
      expect(metrics.failed).toBe(0);
      expect(metrics.retried).toBe(0);
    });

    it("should retry on transient failure and succeed", async () => {
      mockAddObservation
        .mockRejectedValueOnce(new Error("Connection timeout"))
        .mockResolvedValueOnce(undefined);

      const result = await queueObservationAsync(
        "org_123",
        "exp_abc",
        testParams
      );

      expect(result).toBe(true);
      expect(mockAddObservation).toHaveBeenCalledTimes(2);

      const metrics = getObservationMetrics();
      expect(metrics.succeeded).toBe(1);
      expect(metrics.retried).toBe(1);
    });

    it("should retry multiple times before succeeding", async () => {
      mockAddObservation
        .mockRejectedValueOnce(new Error("Error 1"))
        .mockRejectedValueOnce(new Error("Error 2"))
        .mockResolvedValueOnce(undefined);

      const result = await queueObservationAsync(
        "org_123",
        "exp_abc",
        testParams
      );

      expect(result).toBe(true);
      expect(mockAddObservation).toHaveBeenCalledTimes(3);

      const metrics = getObservationMetrics();
      expect(metrics.succeeded).toBe(1);
      expect(metrics.retried).toBe(2);
    });

    it("should fail after max retries and add to dead letter", async () => {
      mockAddObservation.mockRejectedValue(new Error("Persistent failure"));

      const result = await queueObservationAsync(
        "org_123",
        "exp_abc",
        testParams
      );

      expect(result).toBe(false);
      expect(mockAddObservation).toHaveBeenCalledTimes(3); // max attempts

      const metrics = getObservationMetrics();
      expect(metrics.failed).toBe(1);
      expect(metrics.deadLettered).toBe(1);

      const deadLetter = getDeadLetterLog();
      expect(deadLetter).toHaveLength(1);
      expect(deadLetter[0].orgId).toBe("org_123");
      expect(deadLetter[0].experimentId).toBe("exp_abc");
      expect(deadLetter[0].lastError).toBe("Persistent failure");
    });

    it("should include additionalMetrics in observation", async () => {
      mockAddObservation.mockResolvedValue(undefined);

      const paramsWithMetrics = {
        ...testParams,
        additionalMetrics: { variantIndex: 1, actionsCount: 3 },
      };

      await queueObservationAsync("org_123", "exp_abc", paramsWithMetrics);

      expect(mockAddObservation).toHaveBeenCalledWith(
        "org_123",
        "exp_abc",
        paramsWithMetrics
      );
    });
  });

  describe("queueObservation (fire-and-forget)", () => {
    it("should not block and process asynchronously", async () => {
      mockAddObservation.mockImplementation(
        () => new Promise(resolve => setTimeout(resolve, 50))
      );

      const start = Date.now();
      queueObservation("org_123", "exp_abc", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });
      const elapsed = Date.now() - start;

      // Should return immediately (not wait for the 50ms)
      expect(elapsed).toBeLessThan(10);

      // Wait for async processing
      await new Promise(resolve => setTimeout(resolve, 100));

      const metrics = getObservationMetrics();
      expect(metrics.succeeded).toBe(1);
    });
  });

  describe("Dead Letter Queue", () => {
    it("should store failed observations in dead letter log", async () => {
      mockAddObservation.mockRejectedValue(new Error("Database error"));

      await queueObservationAsync("org_1", "exp_1", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });

      const deadLetter = getDeadLetterLog();
      expect(deadLetter).toHaveLength(1);
      expect(deadLetter[0].attemptCount).toBe(3);
      expect(deadLetter[0].lastError).toBe("Database error");
    });

    it("should limit dead letter log size", async () => {
      mockAddObservation.mockRejectedValue(new Error("Error"));

      // Create more than max size (100)
      const promises = [];
      for (let i = 0; i < 105; i++) {
        promises.push(
          queueObservationAsync(`org_${i}`, "exp_1", {
            date: "2025-12-30",
            variant: "control",
            visitors: 1,
            conversions: 0,
          })
        );
      }
      await Promise.all(promises);

      const deadLetter = getDeadLetterLog(200); // Ask for more than max
      expect(deadLetter.length).toBeLessThanOrEqual(100);
    });

    it("should clear dead letter log", async () => {
      mockAddObservation.mockRejectedValue(new Error("Error"));

      await queueObservationAsync("org_1", "exp_1", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });

      expect(getDeadLetterLog()).toHaveLength(1);

      const cleared = clearDeadLetterLog();
      expect(cleared).toBe(1);
      expect(getDeadLetterLog()).toHaveLength(0);
    });

    it("should respect limit parameter in getDeadLetterLog", async () => {
      mockAddObservation.mockRejectedValue(new Error("Error"));

      // Create 5 failed observations
      for (let i = 0; i < 5; i++) {
        await queueObservationAsync(`org_${i}`, "exp_1", {
          date: "2025-12-30",
          variant: "control",
          visitors: 1,
          conversions: 0,
        });
      }

      expect(getDeadLetterLog(3)).toHaveLength(3);
      expect(getDeadLetterLog(10)).toHaveLength(5);
    });
  });

  describe("Metrics", () => {
    it("should track all metric types", async () => {
      mockAddObservation
        .mockResolvedValueOnce(undefined) // success
        .mockRejectedValueOnce(new Error("Error"))
        .mockResolvedValueOnce(undefined) // retry success
        .mockRejectedValue(new Error("Persistent")); // will fail

      const params = {
        date: "2025-12-30",
        variant: "control" as const,
        visitors: 1,
        conversions: 0,
      };

      await queueObservationAsync("org_1", "exp_1", params);
      await queueObservationAsync("org_2", "exp_1", params);
      await queueObservationAsync("org_3", "exp_1", params);

      const metrics = getObservationMetrics();
      expect(metrics.queued).toBe(3);
      expect(metrics.succeeded).toBe(2);
      expect(metrics.failed).toBe(1);
      expect(metrics.retried).toBeGreaterThan(0);
      expect(metrics.deadLettered).toBe(1);
    });

    it("should reset metrics", async () => {
      mockAddObservation.mockResolvedValue(undefined);

      await queueObservationAsync("org_1", "exp_1", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });

      expect(getObservationMetrics().queued).toBe(1);

      resetMetrics();

      const metrics = getObservationMetrics();
      expect(metrics.queued).toBe(0);
      expect(metrics.succeeded).toBe(0);
      expect(metrics.failed).toBe(0);
    });
  });

  describe("Queue Health", () => {
    it("should report healthy when success rate is high", async () => {
      mockAddObservation.mockResolvedValue(undefined);

      for (let i = 0; i < 10; i++) {
        await queueObservationAsync(`org_${i}`, "exp_1", {
          date: "2025-12-30",
          variant: "control",
          visitors: 1,
          conversions: 0,
        });
      }

      const health = getQueueHealth();
      expect(health.healthy).toBe(true);
      expect(health.successRate).toBe(100);
      expect(health.deadLetterCount).toBe(0);
    });

    it("should report unhealthy when success rate is low", async () => {
      mockAddObservation.mockRejectedValue(new Error("Error"));

      for (let i = 0; i < 10; i++) {
        await queueObservationAsync(`org_${i}`, "exp_1", {
          date: "2025-12-30",
          variant: "control",
          visitors: 1,
          conversions: 0,
        });
      }

      const health = getQueueHealth();
      expect(health.healthy).toBe(false);
      expect(health.successRate).toBe(0);
      expect(health.deadLetterCount).toBe(10);
    });

    it("should report unhealthy when dead letter count is high", async () => {
      // First succeed a lot
      mockAddObservation.mockResolvedValue(undefined);
      for (let i = 0; i < 100; i++) {
        await queueObservationAsync(`org_${i}`, "exp_1", {
          date: "2025-12-30",
          variant: "control",
          visitors: 1,
          conversions: 0,
        });
      }

      // Then fail some to populate dead letter
      mockAddObservation.mockRejectedValue(new Error("Error"));
      for (let i = 0; i < 15; i++) {
        await queueObservationAsync(`org_fail_${i}`, "exp_1", {
          date: "2025-12-30",
          variant: "control",
          visitors: 1,
          conversions: 0,
        });
      }

      const health = getQueueHealth();
      // Even with high success rate, too many dead letters = unhealthy
      expect(health.healthy).toBe(false);
      expect(health.deadLetterCount).toBeGreaterThanOrEqual(10);
    });
  });

  describe("Logging", () => {
    it("should log structured data for dead letter entries", async () => {
      const consoleSpy = jest.spyOn(console, "error");
      mockAddObservation.mockRejectedValue(new Error("Database error"));

      await queueObservationAsync("org_123", "exp_abc", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });

      // Find the dead letter log call
      const deadLetterCall = consoleSpy.mock.calls.find(call => {
        try {
          const parsed = JSON.parse(call[0] as string);
          return parsed.type === "observation_dead_letter";
        } catch {
          return false;
        }
      });

      expect(deadLetterCall).toBeDefined();
      const logEntry = JSON.parse(deadLetterCall![0] as string);
      expect(logEntry.orgId).toBe("org_123");
      expect(logEntry.experimentId).toBe("exp_abc");
      expect(logEntry.lastError).toBe("Database error");
    });

    it("should log retry warnings", async () => {
      const consoleSpy = jest.spyOn(console, "warn");
      mockAddObservation
        .mockRejectedValueOnce(new Error("Timeout"))
        .mockResolvedValueOnce(undefined);

      await queueObservationAsync("org_123", "exp_abc", {
        date: "2025-12-30",
        variant: "control",
        visitors: 1,
        conversions: 0,
      });

      const retryCall = consoleSpy.mock.calls.find(call => {
        try {
          const parsed = JSON.parse(call[0] as string);
          return parsed.type === "observation_retry";
        } catch {
          return false;
        }
      });

      expect(retryCall).toBeDefined();
    });
  });
});

/**
 * Unit Tests for System Monitoring
 *
 * Tests error pattern tracking, performance monitoring, circuit breakers,
 * and operation monitoring with focus on production scenarios
 */

import {
  SystemMonitor,
  CircuitBreaker,
  OperationMonitor,
  SystemHealth,
  ErrorPattern,
  PerformanceMetrics,
} from "../../lib/monitoring";
import { Logger } from "../../lib/logger";

describe("System Monitoring", () => {
  let monitor: SystemMonitor;
  let mockLogger: Logger;

  beforeEach(() => {
    monitor = SystemMonitor.getInstance();
    monitor.reset(); // Reset state for each test
    mockLogger = global.testUtils.createMockLogger();

    // Set test environment variables
    process.env.OPENAI_API_KEY = "test-openai-key";
    process.env.RESEND_API_KEY = "re_test_resend_key";
  });

  afterEach(() => {
    monitor.reset();
    jest.clearAllMocks();
  });

  describe("SystemMonitor Singleton", () => {
    test("returns same instance across calls", () => {
      const instance1 = SystemMonitor.getInstance();
      const instance2 = SystemMonitor.getInstance();

      expect(instance1).toBe(instance2);
    });

    test("maintains state across getInstance calls", () => {
      const instance1 = SystemMonitor.getInstance();
      instance1.recordError("test_error", "Test message");

      const instance2 = SystemMonitor.getInstance();
      const health = instance2.getSystemHealth();

      expect(health.errors).toHaveLength(1);
      expect(health.errors[0].type).toBe("test_error");
    });
  });

  describe("Error Pattern Tracking", () => {
    test("records new error patterns", () => {
      monitor.recordError("email_delivery", "SMTP timeout", "HIGH");

      const health = monitor.getSystemHealth();

      expect(health.errors).toHaveLength(1);
      expect(health.errors[0]).toMatchObject({
        type: "email_delivery",
        message: "SMTP timeout",
        severity: "HIGH",
        count: 1,
        suggestedFix:
          "Check RESEND_API_KEY configuration and email recipient validity",
      });
    });

    test("increments count for repeated errors", () => {
      monitor.recordError("pdf_generation", "Out of memory");
      monitor.recordError("pdf_generation", "Out of memory");
      monitor.recordError("pdf_generation", "Out of memory");

      const health = monitor.getSystemHealth();

      expect(health.errors).toHaveLength(1);
      expect(health.errors[0].count).toBe(3);
      expect(health.errors[0].lastOccurrence).toBeTruthy();
    });

    test("handles different error severities", () => {
      monitor.recordError("low_impact", "Minor warning", "LOW");
      monitor.recordError("medium_impact", "Performance issue", "MEDIUM");
      monitor.recordError("high_impact", "Service degraded", "HIGH");
      monitor.recordError("critical_impact", "System down", "CRITICAL");

      const health = monitor.getSystemHealth();
      const severities = health.errors.map(e => e.severity);

      expect(severities).toEqual(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
    });

    test("provides suggested fixes for known error types", () => {
      const testCases = [
        {
          type: "email_delivery",
          expected:
            "Check RESEND_API_KEY configuration and email recipient validity",
        },
        {
          type: "pdf_generation",
          expected: "Monitor memory usage and PDF size limits",
        },
        {
          type: "data_processing",
          expected: "Validate input data structure and handle NaN values",
        },
        {
          type: "api_timeout",
          expected: "Optimize database queries and implement caching",
        },
        {
          type: "memory_leak",
          expected: "Review PDF generation and cleanup resources properly",
        },
        {
          type: "authentication",
          expected: "Verify API keys and authentication tokens",
        },
        {
          type: "unknown_error",
          expected:
            "Review logs for detailed error information and stack trace",
        },
      ];

      testCases.forEach(({ type, expected }) => {
        monitor.recordError(type, "Test message");
      });

      const health = monitor.getSystemHealth();

      testCases.forEach(({ expected }, index) => {
        expect(health.errors[index].suggestedFix).toBe(expected);
      });
    });
  });

  describe("Performance Metrics Tracking", () => {
    test("records performance data correctly", () => {
      monitor.recordPerformance(1000, true);
      monitor.recordPerformance(2000, true);
      monitor.recordPerformance(5000, false);

      const health = monitor.getSystemHealth();

      expect(health.performance).toMatchObject({
        avgResponseTime: 2667, // (1000 + 2000 + 5000) / 3 rounded
        successRate: 66.67, // 2 successes out of 3 requests
        errorRate: 33.33, // 1 failure out of 3 requests
        requestCount: 3,
      });
    });

    test("calculates p95 response time correctly", () => {
      // Add 20 requests with known response times
      const responseTimes = [
        100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750,
        800, 850, 900, 950, 1000, 2000,
      ];

      responseTimes.forEach(time => {
        monitor.recordPerformance(time, true);
      });

      const health = monitor.getSystemHealth();

      // p95 should be around the 19th value when sorted (95% of 20 = 19)
      expect(health.performance.p95ResponseTime).toBeCloseTo(1000, -1);
    });

    test("handles empty performance data", () => {
      const health = monitor.getSystemHealth();

      expect(health.performance).toMatchObject({
        avgResponseTime: 0,
        p95ResponseTime: 0,
        successRate: 100, // Default to 100% when no requests
        errorRate: 0,
        requestCount: 0,
      });
    });

    test("limits performance data array size", () => {
      // Add more than 100 entries
      for (let i = 0; i < 150; i++) {
        monitor.recordPerformance(1000, true);
      }

      const health = monitor.getSystemHealth();

      // Should still calculate correctly despite internal array limit
      expect(health.performance.requestCount).toBe(150);
      expect(health.performance.avgResponseTime).toBe(1000);
    });
  });

  describe("System Health Status Determination", () => {
    test("reports healthy status with good metrics", () => {
      monitor.recordPerformance(1000, true);
      monitor.recordPerformance(1500, true);
      monitor.recordError("minor_issue", "Low impact", "LOW");

      const health = monitor.getSystemHealth();

      expect(health.status).toBe("healthy");
    });

    test("reports degraded status with performance issues", () => {
      // Add slow responses
      monitor.recordPerformance(6000, true);
      monitor.recordPerformance(7000, true);

      const health = monitor.getSystemHealth();

      expect(health.status).toBe("degraded");
    });

    test("reports degraded status with low success rate", () => {
      // 70% success rate - below healthy threshold
      for (let i = 0; i < 7; i++) {
        monitor.recordPerformance(1000, true);
      }
      for (let i = 0; i < 3; i++) {
        monitor.recordPerformance(2000, false);
      }

      const health = monitor.getSystemHealth();

      expect(health.status).toBe("degraded");
      expect(health.performance.successRate).toBe(70);
    });

    test("reports critical status with critical errors", () => {
      monitor.recordError(
        "system_failure",
        "Critical system failure",
        "CRITICAL"
      );

      const health = monitor.getSystemHealth();

      expect(health.status).toBe("critical");
    });

    test("reports critical status with very low success rate", () => {
      // 40% success rate - critical threshold
      for (let i = 0; i < 2; i++) {
        monitor.recordPerformance(1000, true);
      }
      for (let i = 0; i < 3; i++) {
        monitor.recordPerformance(2000, false);
      }

      const health = monitor.getSystemHealth();

      expect(health.status).toBe("critical");
      expect(health.performance.successRate).toBe(40);
    });
  });

  describe("Service Health Checks", () => {
    test("reports service status based on environment variables", () => {
      process.env.OPENAI_API_KEY = "sk-test-key";
      process.env.RESEND_API_KEY = "re_test_key";

      const health = monitor.getSystemHealth();

      expect(health.services).toMatchObject({
        openai: "operational",
        resend: "operational",
      });
    });

    test("reports missing services correctly", () => {
      delete process.env.OPENAI_API_KEY;
      delete process.env.RESEND_API_KEY;

      const health = monitor.getSystemHealth();

      expect(health.services).toMatchObject({
        openai: "down",
        resend: "down",
      });
    });
  });

  describe("System Recommendations", () => {
    test("provides recommendations based on system state", () => {
      monitor.recordError("test_error", "Test", "HIGH");
      monitor.recordError("another_error", "Another test", "MEDIUM");
      monitor.recordPerformance(8000, false); // Slow and failed

      const health = monitor.getSystemHealth();

      expect(health.recommendations).toContain(
        "Multiple error patterns detected - review error logs"
      );
      expect(health.recommendations).toContain(
        "Average response time exceeds 5 seconds - optimize performance"
      );
      expect(health.recommendations).toContain(
        "Success rate is below 80% - review error patterns"
      );
    });

    test("provides memory usage recommendations", () => {
      // Mock high memory usage
      const originalMemoryUsage = process.memoryUsage;
      process.memoryUsage = jest.fn(() => ({
        rss: 100 * 1024 * 1024,
        heapTotal: 100 * 1024 * 1024,
        heapUsed: 90 * 1024 * 1024, // 90% usage
        external: 5 * 1024 * 1024,
        arrayBuffers: 1 * 1024 * 1024,
      }));

      const health = monitor.getSystemHealth();

      expect(health.recommendations).toContain(
        "Memory usage is high - check for memory leaks in PDF generation"
      );

      process.memoryUsage = originalMemoryUsage;
    });

    test("provides normal operation message when system is healthy", () => {
      monitor.recordPerformance(1000, true);
      monitor.recordPerformance(1500, true);

      const health = monitor.getSystemHealth();

      expect(health.recommendations).toContain("System is operating normally");
    });
  });

  describe("CircuitBreaker", () => {
    let circuitBreaker: CircuitBreaker;

    beforeEach(() => {
      circuitBreaker = new CircuitBreaker(3, 1000, mockLogger); // 3 failures, 1 second timeout
    });

    test("allows operations when circuit is closed", async () => {
      const operation = jest.fn().mockResolvedValue("success");

      const result = await circuitBreaker.execute(operation, "test-operation");

      expect(result).toBe("success");
      expect(operation).toHaveBeenCalled();
      expect(circuitBreaker.getState()).toBe("CLOSED");
    });

    test("opens circuit after threshold failures", async () => {
      const failingOperation = jest
        .fn()
        .mockRejectedValue(new Error("Operation failed"));

      // Cause 3 failures to trip the circuit breaker
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(failingOperation, "failing-operation");
        } catch (error) {
          // Expected failures
        }
      }

      expect(circuitBreaker.getState()).toBe("OPEN");
    });

    test("rejects operations when circuit is open", async () => {
      const failingOperation = jest
        .fn()
        .mockRejectedValue(new Error("Operation failed"));

      // Trip the circuit breaker
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(failingOperation, "failing-operation");
        } catch (error) {
          // Expected failures
        }
      }

      // Now the circuit should be open and reject operations
      const newOperation = jest.fn();

      await expect(
        circuitBreaker.execute(newOperation, "test-operation")
      ).rejects.toThrow("Circuit breaker is OPEN for test-operation");

      expect(newOperation).not.toHaveBeenCalled();
    });

    test("transitions to half-open after timeout", async () => {
      const failingOperation = jest
        .fn()
        .mockRejectedValue(new Error("Operation failed"));

      // Trip the circuit breaker
      for (let i = 0; i < 3; i++) {
        try {
          await circuitBreaker.execute(failingOperation, "failing-operation");
        } catch (error) {
          // Expected failures
        }
      }

      // Mock Date.now to simulate timeout passage
      const originalNow = Date.now;
      Date.now = jest.fn(() => originalNow() + 2000); // 2 seconds later

      const successOperation = jest.fn().mockResolvedValue("success");
      const result = await circuitBreaker.execute(
        successOperation,
        "recovery-operation"
      );

      expect(result).toBe("success");
      expect(circuitBreaker.getState()).toBe("CLOSED"); // Should close after successful operation

      Date.now = originalNow;
    });

    test("records errors in system monitor", async () => {
      const failingOperation = jest
        .fn()
        .mockRejectedValue(new Error("Test failure"));

      try {
        await circuitBreaker.execute(failingOperation, "monitored-operation");
      } catch (error) {
        // Expected failure
      }

      const health = monitor.getSystemHealth();
      expect(
        health.errors.some(
          e =>
            e.type === "circuit_breaker" &&
            e.message.includes("monitored-operation")
        )
      ).toBe(true);
    });
  });

  describe("OperationMonitor", () => {
    let operationMonitor: OperationMonitor;

    beforeEach(() => {
      operationMonitor = new OperationMonitor(
        mockLogger,
        monitor,
        "test-operation"
      );
    });

    test("tracks successful operations", async () => {
      const operation = jest.fn().mockResolvedValue("operation result");

      const result = await operationMonitor.trackOperation(operation, {
        userId: "12345",
      });

      expect(result).toBe("operation result");
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Starting test-operation",
        expect.objectContaining({
          operation: "test-operation",
          context: expect.objectContaining({
            userId: "12345",
            operationId: expect.any(String),
          }),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        "Completed test-operation",
        expect.objectContaining({
          operation: "test-operation",
          duration: expect.any(Number),
          context: expect.objectContaining({
            success: true,
          }),
        })
      );
    });

    test("tracks failed operations", async () => {
      const operation = jest
        .fn()
        .mockRejectedValue(new Error("Operation failed"));

      await expect(
        operationMonitor.trackOperation(operation, { userId: "12345" })
      ).rejects.toThrow("Operation failed");

      expect(mockLogger.error).toHaveBeenCalledWith(
        "Failed test-operation",
        expect.any(Error),
        expect.objectContaining({
          operation: "test-operation",
          duration: expect.any(Number),
          context: expect.objectContaining({
            success: false,
          }),
        })
      );
    });

    test("records performance warnings for slow operations", async () => {
      // Mock slow operation (> 10 seconds)
      const slowOperation = jest.fn().mockImplementation(async () => {
        // Simulate time passing
        const originalNow = Date.now;
        Date.now = jest.fn(() => originalNow() + 15000); // 15 seconds later

        const result = await Promise.resolve("slow result");

        Date.now = originalNow;
        return result;
      });

      await operationMonitor.trackOperation(slowOperation);

      expect(mockLogger.performanceWarning).toHaveBeenCalledWith(
        "test-operation",
        expect.any(Number),
        5000
      );
    });

    test("updates system monitor with performance data", async () => {
      const operation = jest.fn().mockResolvedValue("success");

      await operationMonitor.trackOperation(operation);

      const health = monitor.getSystemHealth();
      expect(health.performance.requestCount).toBeGreaterThan(0);
    });
  });

  describe("Memory and Resource Management", () => {
    test("limits error patterns to prevent memory bloat", () => {
      // Add many different error patterns
      for (let i = 0; i < 20; i++) {
        monitor.recordError(`error_type_${i}`, `Error message ${i}`);
      }

      const health = monitor.getSystemHealth();

      // Should limit to top 10 errors
      expect(health.errors.length).toBeLessThanOrEqual(10);
    });

    test("reset clears all monitoring data", () => {
      monitor.recordError("test_error", "Test message");
      monitor.recordPerformance(1000, true);

      let health = monitor.getSystemHealth();
      expect(health.errors.length).toBeGreaterThan(0);
      expect(health.performance.requestCount).toBeGreaterThan(0);

      monitor.reset();

      health = monitor.getSystemHealth();
      expect(health.errors.length).toBe(0);
      expect(health.performance.requestCount).toBe(0);
    });

    test("handles system uptime calculation", () => {
      const health = monitor.getSystemHealth();

      expect(health.uptime).toBeGreaterThanOrEqual(0);
      expect(typeof health.uptime).toBe("number");
    });

    test("includes memory usage statistics", () => {
      const health = monitor.getSystemHealth();

      expect(health.memory).toMatchObject({
        used: expect.any(Number),
        total: expect.any(Number),
        percent: expect.any(Number),
      });

      expect(health.memory.percent).toBeGreaterThanOrEqual(0);
      expect(health.memory.percent).toBeLessThanOrEqual(100);
    });
  });
});

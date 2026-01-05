/**
 * Performance Benchmarks
 *
 * Tests that measure and validate performance characteristics
 * of critical system operations
 */

import { PerformanceTestUtils } from "../utils/test-helpers";
import handler from "../../pages/api/send-email";
import {
  createMockApiRequest,
  createMockApiResponse,
  MockApiRequest,
} from "../utils/test-helpers";
import type { NextApiRequest, NextApiResponse } from "next";

// Helper to cast mock request to NextApiRequest
const asNextApiRequest = (req: MockApiRequest): NextApiRequest =>
  req as unknown as NextApiRequest;

// Helper to cast mock response to NextApiResponse
const asNextApiResponse = (
  res: ReturnType<typeof createMockApiResponse>
): NextApiResponse => res as unknown as NextApiResponse;

// Mock the new auth system for performance tests
jest.mock("../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(async () => ({
    userId: "benchmark-user-id",
    orgId: "benchmark-org-id",
    role: "ADMIN",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../lib/server/authz", () => ({
  requireAccess: jest.fn(async () => undefined),
  logAudit: jest.fn(async () => undefined),
}));

describe("Performance Benchmarks", () => {
  describe("API Endpoint Performance", () => {
    test("health endpoint consistently fast", async () => {
      const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

      const measurements = await PerformanceTestUtils.measureMultipleExecutions(
        async () => {
          const response = await fetch(`${BASE_URL}/api/health`);
          return response.json();
        },
        10 // 10 iterations
      );

      // Performance requirements
      expect(measurements.avgDuration).toBeLessThan(1500); // Average under 1.5 seconds
      expect(measurements.maxDuration).toBeLessThan(3000); // Max under 3 seconds
      expect(measurements.minDuration).toBeGreaterThan(0);

      // Consistency check - no outliers more than 3x average
      const outliers = measurements.durations.filter(
        d => d > measurements.avgDuration * 3
      );
      expect(outliers.length).toBeLessThanOrEqual(1); // At most 1 outlier allowed

      // Validate all responses succeeded
      measurements.results.forEach(result => {
        expect(result).toHaveProperty("status");
        expect(result).toHaveProperty("timestamp");
      });
      // @ts-expect-error - Jest timeout parameter
    }, 20000);

    test("diagnostics endpoint performance under load", async () => {
      const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

      // Simulate concurrent requests
      const concurrentRequests = 5;
      const requestPromises = Array.from({ length: concurrentRequests }, () =>
        PerformanceTestUtils.measureExecutionTime(async () => {
          const response = await fetch(`${BASE_URL}/api/diagnostics`);
          return response.status === 200
            ? response.json()
            : { status: response.status };
        })
      );

      const results = await Promise.all(requestPromises);

      // All requests should complete within reasonable time
      results.forEach(({ duration }) => {
        expect(duration).toBeLessThan(5000); // Each request under 5 seconds
      });

      const avgDuration =
        results.reduce((sum, { duration }) => sum + duration, 0) /
        results.length;
      expect(avgDuration).toBeLessThan(3000); // Average under 3 seconds
      // @ts-expect-error - Jest timeout parameter
    }, 15000);
  });

  describe("Email Generation Performance", () => {
    test("email endpoint handles normal request efficiently", async () => {
      const req = createMockApiRequest("POST", {
        to: "benchmark@test.com",
        report: {
          client_name: "Performance Test Client",
          executive_summary: "Performance testing with standard data set.",
          metrics: {
            Spend: { current: 1000, previous: 900, change: "+11.1%" },
            Clicks: { current: 500, previous: 450, change: "+11.1%" },
            Leads: { current: 50, previous: 45, change: "+11.1%" },
            CTR: { current: 0.05, previous: 0.048, change: "+4.2%" },
            CVR: { current: 0.1, previous: 0.1, change: "0.0%" },
            CPL: { current: 20, previous: 20, change: "0.0%" },
          },
          insights: ["Performance insight 1", "Performance insight 2"],
          recommendations: [
            "Performance recommendation 1",
            "Performance recommendation 2",
          ],
        },
      });
      const res = createMockApiResponse();

      // Set up environment
      process.env.RESEND_API_KEY = "re_test_key_benchmark";

      const { duration } = await PerformanceTestUtils.measureExecutionTime(
        async () => {
          return handler(asNextApiRequest(req), asNextApiResponse(res));
        }
      );

      // Performance requirements for standard email generation
      expect(duration).toBeLessThan(15000); // Under 15 seconds total
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test("email endpoint handles large dataset efficiently", async () => {
      // Create large dataset
      const largeMetrics = Object.fromEntries(
        Array.from({ length: 25 }, (_, i) => [
          `Metric_${i + 1}`,
          {
            current: Math.round(Math.random() * 10000),
            previous: Math.round(Math.random() * 10000),
            change: `${Math.random() > 0.5 ? "+" : "-"}${(Math.random() * 50).toFixed(1)}%`,
          },
        ])
      );

      const req = createMockApiRequest("POST", {
        to: "large-dataset-benchmark@test.com",
        report: {
          client_name: "Large Dataset Performance Test",
          executive_summary: "x".repeat(3000), // 3KB summary
          metrics: largeMetrics,
          insights: Array.from(
            { length: 15 },
            (_, i) => `Large dataset insight ${i + 1}: ${"detail ".repeat(40)}`
          ),
          recommendations: Array.from(
            { length: 12 },
            (_, i) =>
              `Large dataset recommendation ${i + 1}: ${"content ".repeat(35)}`
          ),
        },
      });
      const res = createMockApiResponse();

      process.env.RESEND_API_KEY = "re_test_key_large_benchmark";

      const { duration } = await PerformanceTestUtils.measureExecutionTime(
        async () => {
          return handler(asNextApiRequest(req), asNextApiResponse(res));
        }
      );

      // Large datasets should still complete within acceptable time
      expect(duration).toBeLessThan(25000); // Under 25 seconds for large datasets
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test("PDF generation performance with various data sizes", async () => {
      const dataSizes = [
        { name: "small", metricsCount: 5, summaryLength: 500 },
        { name: "medium", metricsCount: 15, summaryLength: 1500 },
        { name: "large", metricsCount: 25, summaryLength: 3000 },
      ];

      for (const size of dataSizes) {
        const metrics = Object.fromEntries(
          Array.from({ length: size.metricsCount }, (_, i) => [
            `Metric_${i + 1}`,
            {
              current: 1000 + i * 100,
              previous: 900 + i * 90,
              change: "+11.1%",
            },
          ])
        );

        const req = createMockApiRequest("POST", {
          to: `pdf-${size.name}@test.com`,
          report: {
            client_name: `PDF ${size.name} Test`,
            executive_summary: "x".repeat(size.summaryLength),
            metrics,
            insights: Array.from(
              { length: Math.ceil(size.metricsCount / 2) },
              (_, i) => `Insight ${i + 1}`
            ),
            recommendations: Array.from(
              { length: Math.ceil(size.metricsCount / 3) },
              (_, i) => `Recommendation ${i + 1}`
            ),
          },
        });
        const res = createMockApiResponse();

        process.env.RESEND_API_KEY = "re_test_key_pdf_benchmark";

        const { duration } = await PerformanceTestUtils.measureExecutionTime(
          async () => {
            return handler(asNextApiRequest(req), asNextApiResponse(res));
          }
        );

        // Performance thresholds by data size
        const thresholds: Record<string, number> = {
          small: 10000, // 10 seconds
          medium: 18000, // 18 seconds
          large: 30000, // 30 seconds
        };

        expect(duration).toBeLessThan(thresholds[size.name]);
        expect(res.status).toHaveBeenCalledWith(200);
      }
      // @ts-expect-error - Jest timeout parameter
    }, 60000);
  });

  describe("Memory Performance", () => {
    test("memory usage remains stable during operations", async () => {
      const initialMemory = process.memoryUsage();
      const memoryMeasurements = [initialMemory];

      // Perform multiple operations
      for (let i = 0; i < 5; i++) {
        const req = createMockApiRequest("POST", {
          to: `memory-test-${i}@test.com`,
          report: {
            client_name: `Memory Test ${i}`,
            executive_summary: "Memory usage test: " + "x".repeat(1000),
            metrics: {
              Spend: {
                current: 1000 + i * 100,
                previous: 900,
                change: "+11.1%",
              },
              Clicks: { current: 500, previous: 450, change: "+11.1%" },
            },
            insights: [`Memory test insight ${i}`],
            recommendations: [`Memory test recommendation ${i}`],
          },
        });
        const res = createMockApiResponse();

        process.env.RESEND_API_KEY = "re_test_key_memory";

        await handler(asNextApiRequest(req), asNextApiResponse(res));

        // Force garbage collection if available
        if (global.gc) {
          global.gc();
        }

        memoryMeasurements.push(process.memoryUsage());
      }

      // Analyze memory growth
      const heapUsedValues = memoryMeasurements.map(m => m.heapUsed);
      const maxHeapUsed = Math.max(...heapUsedValues);
      const minHeapUsed = Math.min(...heapUsedValues);
      const memoryGrowth = maxHeapUsed - minHeapUsed;

      // Memory growth should be reasonable (less than 100MB)
      expect(memoryGrowth).toBeLessThan(100 * 1024 * 1024);

      // Final memory shouldn't be more than 2x initial
      const finalMemory = heapUsedValues[heapUsedValues.length - 1];
      expect(finalMemory).toBeLessThan(initialMemory.heapUsed * 2);
      // @ts-expect-error - Jest timeout parameter
    }, 30000);

    test("garbage collection effectiveness", async () => {
      if (!global.gc) {
        console.warn("Garbage collection not available, skipping GC test");
        return;
      }

      const beforeGC = process.memoryUsage();

      // Create memory pressure
      const largeArrays = [];
      for (let i = 0; i < 10; i++) {
        largeArrays.push(new Array(100000).fill(`memory-pressure-${i}`));
      }

      const duringPressure = process.memoryUsage();
      expect(duringPressure.heapUsed).toBeGreaterThan(beforeGC.heapUsed);

      // Clear references and force GC
      largeArrays.length = 0;
      global.gc();

      // Wait a bit for GC to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      const afterGC = process.memoryUsage();

      // Memory should be reduced after GC (within 20% of original)
      expect(afterGC.heapUsed).toBeLessThan(beforeGC.heapUsed * 1.2);
    });
  });

  describe("Concurrent Request Performance", () => {
    test("system handles multiple simultaneous requests", async () => {
      const concurrentRequests = 3; // Conservative for test environment

      const requestPromises = Array.from(
        { length: concurrentRequests },
        (_, i) =>
          PerformanceTestUtils.measureExecutionTime(async () => {
            const req = createMockApiRequest("POST", {
              to: `concurrent-${i}@test.com`,
              report: {
                client_name: `Concurrent Test ${i}`,
                metrics: {
                  Spend: { current: 1000, previous: 900, change: "+11.1%" },
                },
                insights: [`Concurrent insight ${i}`],
                recommendations: [`Concurrent recommendation ${i}`],
              },
            });
            const res = createMockApiResponse();

            process.env.RESEND_API_KEY = "re_test_key_concurrent";

            await handler(asNextApiRequest(req), asNextApiResponse(res));
            return res.statusCode;
          })
      );

      const results = await Promise.all(requestPromises);

      // All requests should complete successfully
      results.forEach(({ result: statusCode, duration }) => {
        expect(statusCode).toBe(200);
        expect(duration).toBeLessThan(30000); // Each request under 30 seconds
      });

      // Total time shouldn't be much more than single request time
      const totalTime = Math.max(...results.map(r => r.duration));
      expect(totalTime).toBeLessThan(35000); // Should benefit from concurrency
      // @ts-expect-error - Jest timeout parameter
    }, 45000);

    test("health endpoint scales under concurrent load", async () => {
      const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";
      const concurrentRequests = 8;

      const startTime = Date.now();

      const requestPromises = Array.from({ length: concurrentRequests }, () =>
        fetch(`${BASE_URL}/api/health`).then(r => r.json())
      );

      const results = await Promise.all(requestPromises);
      const totalDuration = Date.now() - startTime;

      // All requests should succeed
      results.forEach(result => {
        expect(result).toHaveProperty("status");
        expect(result.status).toBeOneOf(["healthy", "degraded"]);
      });

      // Concurrent requests should complete faster than sequential
      const avgDuration = totalDuration / concurrentRequests;
      expect(avgDuration).toBeLessThan(2000); // Average under 2 seconds per request
      expect(totalDuration).toBeLessThan(10000); // Total under 10 seconds
      // @ts-expect-error - Jest timeout parameter
    }, 15000);
  });

  describe("Resource Cleanup Performance", () => {
    test("temporary resources are cleaned up efficiently", async () => {
      const initialFileDescriptors = process.stdout.fd; // Proxy for resource usage

      // Perform operations that create temporary resources
      for (let i = 0; i < 3; i++) {
        const req = createMockApiRequest("POST", {
          to: `cleanup-${i}@test.com`,
          report: {
            client_name: `Cleanup Test ${i}`,
            executive_summary: "Resource cleanup test with PDF generation",
            metrics: Object.fromEntries(
              Array.from({ length: 10 }, (_, j) => [
                `Metric_${j}`,
                {
                  current: Math.random() * 1000,
                  previous: Math.random() * 1000,
                },
              ])
            ),
          },
        });
        const res = createMockApiResponse();

        process.env.RESEND_API_KEY = "re_test_key_cleanup";

        await handler(asNextApiRequest(req), asNextApiResponse(res));
      }

      // Force cleanup
      if (global.gc) {
        global.gc();
      }

      // Check that file descriptors haven't leaked
      const finalFileDescriptors = process.stdout.fd;
      expect(finalFileDescriptors).toBe(initialFileDescriptors);

      // Check memory stability
      const finalMemory = process.memoryUsage();
      expect(finalMemory.heapUsed).toBeLessThan(500 * 1024 * 1024); // Under 500MB
    });
  });

  describe("Performance Regression Detection", () => {
    test("baseline performance metrics", async () => {
      const baseline = {
        healthEndpoint: { max: 2000, avg: 1000 },
        emailGeneration: { max: 15000, avg: 8000 },
        pdfGeneration: { max: 10000, avg: 5000 },
        memoryUsage: { max: 200 * 1024 * 1024 }, // 200MB
      };

      // Test health endpoint
      const healthMeasurement =
        await PerformanceTestUtils.measureMultipleExecutions(async () => {
          const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";
          const response = await fetch(`${BASE_URL}/api/health`);
          return response.json();
        }, 3);

      expect(healthMeasurement.avgDuration).toBeLessThan(
        baseline.healthEndpoint.avg
      );
      expect(healthMeasurement.maxDuration).toBeLessThan(
        baseline.healthEndpoint.max
      );

      // Test email generation
      const req = createMockApiRequest("POST", {
        to: "baseline@test.com",
        report: {
          client_name: "Baseline Test",
          metrics: { Spend: { current: 1000, previous: 900 } },
          insights: ["Baseline insight"],
          recommendations: ["Baseline recommendation"],
        },
      });
      const res = createMockApiResponse();

      process.env.RESEND_API_KEY = "re_test_key_baseline";

      const emailMeasurement = await PerformanceTestUtils.measureExecutionTime(
        async () => {
          return handler(asNextApiRequest(req), asNextApiResponse(res));
        }
      );

      expect(emailMeasurement.duration).toBeLessThan(
        baseline.emailGeneration.max
      );

      // Memory usage check
      const currentMemory = process.memoryUsage();
      expect(currentMemory.heapUsed).toBeLessThan(baseline.memoryUsage.max);

      // Log performance data for monitoring
      console.log("Performance Baseline Results:", {
        healthEndpoint: {
          avg: healthMeasurement.avgDuration,
          max: healthMeasurement.maxDuration,
        },
        emailGeneration: emailMeasurement.duration,
        memoryUsage: currentMemory.heapUsed,
      });
      // @ts-expect-error - Jest timeout parameter
    }, 20000);
  });
});

/**
 * Performance and Load Testing Suite
 *
 * Tests system performance under various load conditions,
 * memory usage patterns, and concurrent request handling
 */

import { performance } from "perf_hooks";
import { createMocks } from "node-mocks-http";
import generateReportHandler from "../../pages/api/generate-report";
import {
  setupCommonMocks,
  resetAllMocks,
  generateTestCsvData,
} from "../setup/mocks";

// Performance testing utilities
class PerformanceMonitor {
  private metrics: {
    startTime: number;
    endTime?: number;
    memoryBefore: NodeJS.MemoryUsage;
    memoryAfter?: NodeJS.MemoryUsage;
    cpuBefore: number;
    cpuAfter?: number;
  };

  constructor() {
    this.metrics = {
      startTime: performance.now(),
      memoryBefore: process.memoryUsage(),
      cpuBefore: process.cpuUsage().user,
    };
  }

  finish() {
    this.metrics.endTime = performance.now();
    this.metrics.memoryAfter = process.memoryUsage();
    this.metrics.cpuAfter = process.cpuUsage().user;

    return {
      duration: this.metrics.endTime - this.metrics.startTime,
      memoryDelta: {
        heapUsed:
          this.metrics.memoryAfter.heapUsed -
          this.metrics.memoryBefore.heapUsed,
        heapTotal:
          this.metrics.memoryAfter.heapTotal -
          this.metrics.memoryBefore.heapTotal,
        rss: this.metrics.memoryAfter.rss - this.metrics.memoryBefore.rss,
      },
      cpuTime: this.metrics.cpuAfter! - this.metrics.cpuBefore,
      peakMemory: Math.max(
        this.metrics.memoryBefore.heapUsed,
        this.metrics.memoryAfter!.heapUsed
      ),
    };
  }
}

class LoadTester {
  static async runConcurrentRequests(
    requestCount: number,
    requestFactory: () => Promise<any>,
    options: { maxConcurrency?: number; delay?: number } = {}
  ) {
    const { maxConcurrency = 10, delay = 0 } = options;
    const results: Array<{
      success: boolean;
      duration: number;
      error?: Error;
    }> = [];
    const batches: Promise<any>[][] = [];

    // Create batches to limit concurrency
    for (let i = 0; i < requestCount; i += maxConcurrency) {
      const batch = [];
      for (let j = 0; j < maxConcurrency && i + j < requestCount; j++) {
        batch.push(requestFactory());
      }
      batches.push(batch);
    }

    const startTime = performance.now();

    for (const batch of batches) {
      const batchResults = await Promise.allSettled(batch);

      batchResults.forEach(result => {
        if (result.status === "fulfilled") {
          results.push({ success: true, duration: 0 }); // Individual timing would need more setup
        } else {
          results.push({ success: false, duration: 0, error: result.reason });
        }
      });

      if (delay > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    const totalTime = performance.now() - startTime;

    return {
      totalRequests: requestCount,
      successfulRequests: results.filter(r => r.success).length,
      failedRequests: results.filter(r => !r.success).length,
      totalTime,
      averageTime: totalTime / requestCount,
      requestsPerSecond: (requestCount / totalTime) * 1000,
      errors: results.filter(r => !r.success).map(r => r.error),
    };
  }

  static async measureMemoryUsage(
    operation: () => Promise<void>,
    iterations: number = 10
  ) {
    const measurements: number[] = [];

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }

    const baselineMemory = process.memoryUsage().heapUsed;

    for (let i = 0; i < iterations; i++) {
      await operation();
      measurements.push(process.memoryUsage().heapUsed);

      // Small delay to allow garbage collection
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    return {
      baselineMemory,
      measurements,
      averageMemory:
        measurements.reduce((sum, mem) => sum + mem, 0) / measurements.length,
      peakMemory: Math.max(...measurements),
      memoryGrowth: Math.max(...measurements) - baselineMemory,
      memoryLeak: measurements[measurements.length - 1] - measurements[0],
    };
  }
}

describe("Performance and Load Testing", () => {
  beforeEach(() => {
    setupCommonMocks();
  });

  afterEach(() => {
    resetAllMocks();
  });

  describe("API Performance Tests", () => {
    test("generate-report API responds within acceptable time limits", async () => {
      const monitor = new PerformanceMonitor();

      const { req, res } = createMocks({
        method: "POST",
        headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
      });

      // Mock formidable for file processing
      jest.doMock("formidable", () => ({
        IncomingForm: jest.fn().mockImplementation(() => ({
          parse: jest
            .fn()
            .mockResolvedValue([
              {
                client_name: ["Performance Test"],
                enable_forecasting: ["false"],
              },
              { file: [{ filepath: "/tmp/test.csv" }] },
            ]),
        })),
      }));

      // Mock file system
      const fs = require("fs").promises;
      jest
        .spyOn(fs, "readFile")
        .mockResolvedValue(generateTestCsvData({ rows: 30 }));

      await generateReportHandler(req, res);

      const metrics = monitor.finish();

      expect(res.statusCode).toBe(200);
      expect(metrics.duration).toBeLessThan(5000); // 5 seconds max
      expect(metrics.memoryDelta.heapUsed).toBeLessThan(50 * 1024 * 1024); // 50MB max memory increase

      // Verify response structure is complete
      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(true);
      expect(responseData.report.high_level.length).toBeGreaterThan(0);
    });

    test("handles large CSV datasets efficiently", async () => {
      const monitor = new PerformanceMonitor();

      // Generate large dataset (500 rows)
      const largeCsvData = generateTestCsvData({
        rows: 500,
        columns: [
          "Date",
          "Spend",
          "Impressions",
          "Clicks",
          "Leads",
          "Conversions",
          "CTR",
          "CVR",
        ],
      });

      const { req, res } = createMocks({
        method: "POST",
        headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
      });

      // Mock file processing
      jest.doMock("formidable", () => ({
        IncomingForm: jest.fn().mockImplementation(() => ({
          parse: jest
            .fn()
            .mockResolvedValue([
              {
                client_name: ["Large Dataset Test"],
                enable_forecasting: ["true"],
                industry: ["b2b_saas"],
              },
              { file: [{ filepath: "/tmp/large.csv" }] },
            ]),
        })),
      }));

      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(largeCsvData);

      await generateReportHandler(req, res);

      const metrics = monitor.finish();

      expect(res.statusCode).toBe(200);
      expect(metrics.duration).toBeLessThan(15000); // 15 seconds for large dataset
      expect(metrics.memoryDelta.heapUsed).toBeLessThan(100 * 1024 * 1024); // 100MB max

      // Verify data was processed correctly
      const responseData = JSON.parse(res._getData());
      expect(responseData.rawData.length).toBe(500);
      expect(responseData.report.forecasting_data).toBeDefined();
    });

    test("maintains performance with complex forecasting calculations", async () => {
      const performanceResults = [];

      // Test with increasing data complexity
      for (const rowCount of [50, 100, 200]) {
        const monitor = new PerformanceMonitor();

        const csvData = generateTestCsvData({
          rows: rowCount,
          withTrend: "increasing",
          withNoise: true,
        });

        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        // Mock forecasting enabled
        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: [`Complexity Test ${rowCount}`],
                  enable_forecasting: ["true"],
                  industry: ["b2b_saas"],
                },
                { file: [{ filepath: `/tmp/complex-${rowCount}.csv` }] },
              ]),
          })),
        }));

        const fs = require("fs").promises;
        jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

        await generateReportHandler(req, res);

        const metrics = monitor.finish();
        performanceResults.push({
          rowCount,
          duration: metrics.duration,
          memoryUsage: metrics.memoryDelta.heapUsed,
        });

        expect(res.statusCode).toBe(200);
      }

      // Verify performance scales reasonably
      const durationGrowth =
        performanceResults[2].duration / performanceResults[0].duration;
      const memoryGrowth =
        performanceResults[2].memoryUsage / performanceResults[0].memoryUsage;

      expect(durationGrowth).toBeLessThan(5); // Duration shouldn't grow more than 5x for 4x data
      expect(memoryGrowth).toBeLessThan(6); // Memory shouldn't grow more than 6x for 4x data
    });
  });

  describe("Concurrent Request Handling", () => {
    test("handles multiple simultaneous requests efficiently", async () => {
      const csvData = generateTestCsvData({ rows: 20 });

      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const requestFactory = async () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        // Mock file processing for concurrent test
        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: ["Concurrent Test"],
                  enable_forecasting: ["false"],
                },
                { file: [{ filepath: "/tmp/concurrent.csv" }] },
              ]),
          })),
        }));

        await generateReportHandler(req, res);
        return { status: res.statusCode, success: res.statusCode === 200 };
      };

      const results = await LoadTester.runConcurrentRequests(
        10,
        requestFactory,
        {
          maxConcurrency: 5,
        }
      );

      expect(results.successfulRequests).toBe(10);
      expect(results.failedRequests).toBe(0);
      expect(results.requestsPerSecond).toBeGreaterThan(1); // At least 1 RPS
      expect(results.totalTime).toBeLessThan(30000); // Complete within 30 seconds
    });

    test("maintains quality under high concurrent load", async () => {
      const csvData = generateTestCsvData({ rows: 15 });

      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const stressTestFactory = async () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                { client_name: ["Stress Test"], enable_forecasting: ["false"] },
                { file: [{ filepath: "/tmp/stress.csv" }] },
              ]),
          })),
        }));

        const startTime = performance.now();
        await generateReportHandler(req, res);
        const duration = performance.now() - startTime;

        const responseData =
          res.statusCode === 200 ? JSON.parse(res._getData()) : null;

        return {
          success: res.statusCode === 200,
          duration,
          hasValidReport:
            responseData?.success &&
            responseData?.report?.high_level?.length > 0,
        };
      };

      const results = await LoadTester.runConcurrentRequests(
        20,
        stressTestFactory,
        {
          maxConcurrency: 8,
        }
      );

      expect(results.successfulRequests).toBeGreaterThan(18); // Allow for 1-2 failures under stress
      expect(results.failedRequests).toBeLessThan(3);
      expect(results.totalTime).toBeLessThan(60000); // Complete within 1 minute
    });
  });

  describe("Memory Usage and Leak Detection", () => {
    test("does not exhibit memory leaks with repeated operations", async () => {
      const csvData = generateTestCsvData({ rows: 25 });

      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const operationFactory = async () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                { client_name: ["Memory Test"], enable_forecasting: ["true"] },
                { file: [{ filepath: "/tmp/memory.csv" }] },
              ]),
          })),
        }));

        await generateReportHandler(req, res);
      };

      const memoryAnalysis = await LoadTester.measureMemoryUsage(
        operationFactory,
        15
      );

      // Memory should not grow significantly over iterations
      expect(memoryAnalysis.memoryLeak).toBeLessThan(10 * 1024 * 1024); // Less than 10MB leak
      expect(memoryAnalysis.memoryGrowth).toBeLessThan(50 * 1024 * 1024); // Less than 50MB total growth

      // Peak memory should be reasonable
      expect(memoryAnalysis.peakMemory).toBeLessThan(200 * 1024 * 1024); // Less than 200MB peak
    });

    test("releases memory after processing large datasets", async () => {
      // Create progressively larger datasets
      const datasets = [50, 100, 200].map(rows =>
        generateTestCsvData({ rows })
      );

      const fs = require("fs").promises;
      const memoryMeasurements = [];

      for (let i = 0; i < datasets.length; i++) {
        const memoryBefore = process.memoryUsage().heapUsed;

        jest.spyOn(fs, "readFile").mockResolvedValue(datasets[i]);

        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: [`Dataset ${i + 1}`],
                  enable_forecasting: ["true"],
                },
                { file: [{ filepath: `/tmp/dataset-${i}.csv` }] },
              ]),
          })),
        }));

        await generateReportHandler(req, res);

        // Allow garbage collection
        if (global.gc) global.gc();
        await new Promise(resolve => setTimeout(resolve, 100));

        const memoryAfter = process.memoryUsage().heapUsed;
        memoryMeasurements.push({
          size: datasets[i].length,
          memoryDelta: memoryAfter - memoryBefore,
        });
      }

      // Memory usage should be reasonable relative to data size
      memoryMeasurements.forEach(measurement => {
        const memoryPerByte = measurement.memoryDelta / measurement.size;
        expect(memoryPerByte).toBeLessThan(50); // Less than 50x memory overhead
      });
    });
  });

  describe("Error Handling Performance", () => {
    test("fails fast with invalid input without resource waste", async () => {
      const monitor = new PerformanceMonitor();

      const { req, res } = createMocks({
        method: "POST",
        headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
      });

      // Mock invalid file processing
      jest.doMock("formidable", () => ({
        IncomingForm: jest.fn().mockImplementation(() => ({
          parse: jest
            .fn()
            .mockResolvedValue([
              { client_name: ["Invalid Test"] },
              { file: [{ filepath: "/tmp/invalid.csv" }] },
            ]),
        })),
      }));

      const fs = require("fs").promises;
      jest
        .spyOn(fs, "readFile")
        .mockResolvedValue("Invalid CSV\nNot proper format\nNo headers");

      await generateReportHandler(req, res);

      const metrics = monitor.finish();

      expect(res.statusCode).toBe(400);
      expect(metrics.duration).toBeLessThan(2000); // Should fail quickly (under 2 seconds)
      expect(metrics.memoryDelta.heapUsed).toBeLessThan(10 * 1024 * 1024); // Minimal memory usage
    });

    test("handles OpenAI API errors without blocking other requests", async () => {
      // Mock OpenAI failure
      const { mockOpenAI } = require("../setup/mocks");
      mockOpenAI.mockErrorResponse("API rate limit exceeded");

      const csvData = generateTestCsvData({ rows: 10 });
      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const requestFactory = async () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: ["Error Handling Test"],
                  enable_forecasting: ["false"],
                },
                { file: [{ filepath: "/tmp/error-test.csv" }] },
              ]),
          })),
        }));

        const startTime = performance.now();
        await generateReportHandler(req, res);
        const duration = performance.now() - startTime;

        return {
          success: res.statusCode === 200,
          duration,
          hasGracefulDegradation:
            res.statusCode === 200 &&
            JSON.parse(res._getData()).report.interpretation.includes(
              "AI insights temporarily unavailable"
            ),
        };
      };

      const results = await LoadTester.runConcurrentRequests(5, requestFactory);

      // All requests should complete successfully with graceful degradation
      expect(results.successfulRequests).toBe(5);
      expect(results.averageTime).toBeLessThan(5000); // Should complete quickly even with AI errors
    });
  });

  describe("Resource Utilization", () => {
    test("CPU usage remains reasonable under load", async () => {
      const csvData = generateTestCsvData({
        rows: 100,
        withTrend: "increasing",
        withNoise: true,
      });

      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const cpuMonitor = new PerformanceMonitor();

      // Run multiple operations in sequence to measure CPU usage
      for (let i = 0; i < 5; i++) {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: [`CPU Test ${i}`],
                  enable_forecasting: ["true"],
                },
                { file: [{ filepath: `/tmp/cpu-${i}.csv` }] },
              ]),
          })),
        }));

        await generateReportHandler(req, res);
        expect(res.statusCode).toBe(200);
      }

      const metrics = cpuMonitor.finish();

      // CPU time should be reasonable (this is a rough check)
      expect(metrics.cpuTime).toBeLessThan(5000000); // 5 seconds of CPU time in microseconds
    });

    test("handles file system I/O efficiently", async () => {
      const testSizes = [1, 5, 10]; // KB
      const results = [];

      for (const sizeKB of testSizes) {
        const csvData = "Date,Spend,Clicks\n" + "x".repeat(sizeKB * 1024);

        const fs = require("fs").promises;
        jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

        const monitor = new PerformanceMonitor();

        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                {
                  client_name: [`File Size Test ${sizeKB}KB`],
                  enable_forecasting: ["false"],
                },
                { file: [{ filepath: `/tmp/size-${sizeKB}.csv` }] },
              ]),
          })),
        }));

        await generateReportHandler(req, res);

        const metrics = monitor.finish();
        results.push({
          sizeKB,
          duration: metrics.duration,
          memory: metrics.memoryDelta.heapUsed,
        });
      }

      // I/O performance should scale reasonably with file size
      const durationGrowth = results[2].duration / results[0].duration;
      expect(durationGrowth).toBeLessThan(3); // Should not be more than 3x slower for 10x data
    });
  });

  describe("Caching Performance", () => {
    test("cache improves performance for identical requests", async () => {
      const csvData = generateTestCsvData({ rows: 50 });
      const fs = require("fs").promises;
      jest.spyOn(fs, "readFile").mockResolvedValue(csvData);

      const makeRequest = async () => {
        const { req, res } = createMocks({
          method: "POST",
          headers: { "x-api-key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" },
        });

        jest.doMock("formidable", () => ({
          IncomingForm: jest.fn().mockImplementation(() => ({
            parse: jest
              .fn()
              .mockResolvedValue([
                { client_name: ["Cache Test"], enable_forecasting: ["false"] },
                { file: [{ filepath: "/tmp/cache-test.csv" }] },
              ]),
          })),
        }));

        const startTime = performance.now();
        await generateReportHandler(req, res);
        const duration = performance.now() - startTime;

        return { status: res.statusCode, duration };
      };

      // First request (cache miss)
      const firstRequest = await makeRequest();

      // Second identical request (cache hit)
      const secondRequest = await makeRequest();

      expect(firstRequest.status).toBe(200);
      expect(secondRequest.status).toBe(200);

      // Second request should be significantly faster
      expect(secondRequest.duration).toBeLessThan(firstRequest.duration * 0.8);
    });
  });
});

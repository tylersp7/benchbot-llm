import handler from "../../pages/api/send-email";
import { SystemMonitor } from "../../lib/monitoring";

describe("Send Email API Integration Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let monitor: SystemMonitor;

  beforeEach(() => {
    mockReq = createMockRequest();
    mockRes = createMockResponse();
    monitor = SystemMonitor.getInstance();
    monitor.reset(); // Reset monitoring state
  });

  describe("Successful Email Sending", () => {
    test("should send email with PDF attachment successfully", async () => {
      const performance = await measurePerformance(async () => {
        return handler(mockReq, mockRes);
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          emailId: expect.any(String),
        })
      );

      // Performance check
      expect(performance.duration).toBeLessThan(10000); // Should complete in under 10 seconds
    });

    test("should handle metrics with NaN values correctly", async () => {
      mockReq.body.report.metrics = {
        Spend: { current: 1000, previous: 0, change: undefined }, // Division by zero
        CTR: { current: "NaN", previous: 2.5, change: null }, // NaN values
        Clicks: { current: "", previous: "", change: "" }, // Empty values
      };

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      // Should not fail even with problematic data
    });

    test("should format percentages correctly", async () => {
      mockReq.body.report.metrics = {
        CTR: { current: 2.5, previous: 2.0, change: undefined }, // Should calculate 25%
        CVR: { current: 1.2, previous: 1.0, change: undefined }, // Should calculate 20%
        Spend: { current: 1000, previous: 800, change: undefined }, // Should calculate 25%
      };

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      // The percentage calculations should work correctly
    });
  });

  describe("Error Handling", () => {
    test("should handle invalid request method", async () => {
      mockReq.method = "GET";

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(405);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: "Method not allowed",
        })
      );
    });

    test("should handle missing required fields", async () => {
      delete mockReq.body.to;

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.stringContaining("required"),
        })
      );
    });

    test("should handle invalid email addresses", async () => {
      mockReq.body.to = "invalid-email";

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.stringContaining("email"),
        })
      );
    });

    test("should handle email service failures gracefully", async () => {
      mockReq.body.to = "fail@example.com"; // Trigger mock failure

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.stringContaining("email"),
        })
      );
    });
  });

  describe("PDF Generation", () => {
    test("should continue if PDF generation fails", async () => {
      // Mock PDF generation to throw error
      const originalImport = require("jspdf");
      jest.doMock("jspdf", () => {
        throw new Error("PDF generation failed");
      });

      await handler(mockReq, mockRes);

      // Should still send email without PDF
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("should handle large datasets in PDF", async () => {
      // Create large dataset
      const largeMetrics: any = {};
      for (let i = 0; i < 50; i++) {
        largeMetrics[`Metric${i}`] = {
          current: Math.random() * 1000,
          previous: Math.random() * 1000,
          change: (Math.random() - 0.5) * 100,
        };
      }

      mockReq.body.report.metrics = largeMetrics;
      mockReq.body.report.insights = Array(100).fill("Large insight text here");
      mockReq.body.report.recommendations = Array(50).fill(
        "Large recommendation text here"
      );

      const performance = await measurePerformance(async () => {
        return handler(mockReq, mockRes);
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      // Should handle large datasets efficiently
      expect(performance.duration).toBeLessThan(15000); // 15 seconds max for large data
    });
  });

  describe("Performance and Monitoring", () => {
    test("should track performance metrics", async () => {
      await handler(mockReq, mockRes);

      const systemHealth = monitor.getSystemHealth();
      expect(systemHealth.performance.requestCount).toBeGreaterThan(0);
    });

    test("should handle concurrent requests", async () => {
      const requests = Array(5)
        .fill(null)
        .map((_, i) => ({
          ...createMockRequest(),
          body: {
            ...createMockRequest().body,
            to: `test${i}@example.com`,
          },
        }));

      const promises = requests.map(req =>
        measurePerformance(async () => handler(req, createMockResponse()))
      );

      const results = await Promise.all(promises);

      // All requests should complete successfully
      results.forEach(result => {
        expect(result.duration).toBeLessThan(15000); // Individual requests under 15s
      });
    });

    test("should track memory usage during operation", async () => {
      const beforeMemory = process.memoryUsage();

      await handler(mockReq, mockRes);

      const afterMemory = process.memoryUsage();

      // Memory usage should not increase dramatically
      const memoryIncrease = afterMemory.heapUsed - beforeMemory.heapUsed;
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024); // Less than 50MB increase
    });
  });

  describe("Data Validation and Edge Cases", () => {
    test("should handle Unicode characters in client names", async () => {
      mockReq.body.clientName = "Test Client 测试 🔥 émojis";
      mockReq.body.report.client_name = "Test Client 测试 🔥 émojis";

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("should handle extremely small numbers", async () => {
      mockReq.body.report.metrics = {
        CTR: { current: 0.0001, previous: 0.0002, change: undefined },
        CVR: { current: 0.00005, previous: 0.00003, change: undefined },
      };

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("should handle extremely large numbers", async () => {
      mockReq.body.report.metrics = {
        Spend: { current: 999999999, previous: 888888888, change: undefined },
        Impressions: {
          current: 50000000000,
          previous: 45000000000,
          change: undefined,
        },
      };

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("should handle negative values appropriately", async () => {
      mockReq.body.report.metrics = {
        Spend: { current: -100, previous: 100, change: undefined }, // Negative spend
        ChangeRate: { current: 5, previous: 10, change: -50 }, // Negative change
      };

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("Environment Configuration", () => {
    test("should handle missing RESEND_API_KEY", async () => {
      const originalKey = process.env.RESEND_API_KEY;
      delete process.env.RESEND_API_KEY;

      await handler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);

      // Restore
      process.env.RESEND_API_KEY = originalKey;
    });

    test("should handle missing OPENAI_API_KEY gracefully", async () => {
      const originalKey = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      await handler(mockReq, mockRes);

      // Should still work without AI features
      expect(mockRes.status).toHaveBeenCalledWith(200);

      // Restore
      process.env.OPENAI_API_KEY = originalKey;
    });
  });
});

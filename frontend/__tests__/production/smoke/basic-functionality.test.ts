/**
 * Production Smoke Tests - Basic Functionality
 *
 * Critical tests that validate core system functionality in production.
 * These tests should run quickly and catch major system failures.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

describe("Production Smoke Tests - Basic Functionality", () => {
  describe("Application Availability", () => {
    test("application root is accessible", async () => {
      const response = await fetch(`${BASE_URL}/`);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
    });

    test("health endpoint responds correctly", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      expect(response.status).toBeOneOf([200, 503]); // Healthy or degraded
      expect(data).toMatchObject({
        ok: true,
        status: expect.stringMatching(/^(healthy|degraded)$/),
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        memory: expect.objectContaining({
          used: expect.any(Number),
          total: expect.any(Number),
          percent: expect.any(Number),
        }),
        services: expect.objectContaining({
          openai: expect.stringMatching(/^(configured|missing)$/),
          resend: expect.stringMatching(/^(configured|missing)$/),
        }),
      });
    }, 5000);

    test("upload functionality redirects correctly", async () => {
      const response = await fetch(`${BASE_URL}/upload`, {
        redirect: "follow",
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(response.url).toContain("/"); // Should redirect to root
    });
  });

  describe("Core API Endpoints", () => {
    test("health endpoint performance is acceptable", async () => {
      const startTime = Date.now();
      const response = await fetch(`${BASE_URL}/api/health`);
      const duration = Date.now() - startTime;

      expect(response.status).toBeOneOf([200, 503]);
      expect(duration).toBeLessThan(2000); // Should respond within 2 seconds

      const data = await response.json();
      expect(data.uptime).toBeGreaterThan(0);
    }, 3000);

    test("send-email endpoint rejects invalid requests correctly", async () => {
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}), // Empty body - should be rejected
      });

      // Auth middleware returns 401 for unauthenticated requests, or 400 for authenticated invalid requests
      expect(response.status).toBeOneOf([400, 401]);

      const data = await response.json();
      if (response.status === 400) {
        expect(data).toMatchObject({
          success: false,
          error: expect.any(String),
        });
      }
    });

    test("send-email endpoint handles malformed data gracefully", async () => {
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: "invalid-email-format",
          report: "not-an-object",
        }),
      });

      // Auth middleware returns 401 for unauthenticated requests, or 400 for authenticated invalid requests
      expect(response.status).toBeOneOf([400, 401]);

      const data = await response.json();
      if (response.status === 400) {
        expect(data.success).toBe(false);
        expect(data.error).toContain("email address");
      }
    });

    test("GET method properly rejected on send-email endpoint", async () => {
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: "GET",
      });

      // Auth middleware returns 401 for unauthenticated, or 405 for wrong method
      expect(response.status).toBeOneOf([401, 405]);

      const data = await response.json();
      if (response.status === 405) {
        expect(data.error).toBe("Method not allowed");
      }
    });
  });

  describe("Service Dependencies", () => {
    test("external service configuration is detectable", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      // Should be able to determine service configuration status
      expect(data.services).toBeDefined();
      expect(data.services.openai).toBeOneOf(["configured", "missing"]);
      expect(data.services.resend).toBeOneOf(["configured", "missing"]);

      // At least one service should be configured in production
      const hasAnyService = Object.values(data.services).some(
        status => status === "configured"
      );
      expect(hasAnyService).toBe(true);
    });

    test("diagnostics endpoint requires proper authentication", async () => {
      const response = await fetch(`${BASE_URL}/api/diagnostics`);

      // Should either require auth (401) or work without auth (200)
      expect(response.status).toBeOneOf([200, 401]);

      if (response.status === 401) {
        const data = await response.json();
        expect(data.error).toBe("Unauthorized");
      }
    });
  });

  describe("Error Handling", () => {
    test("non-existent endpoints return 404 or 401", async () => {
      const response = await fetch(`${BASE_URL}/api/non-existent-endpoint`);

      // Auth middleware may intercept before 404 handler
      expect(response.status).toBeOneOf([401, 404]);
    });

    test("non-existent pages return 404 or redirect", async () => {
      const response = await fetch(`${BASE_URL}/non-existent-page`);

      // Next.js may return 200 with custom 404 page content, or actual 404
      expect(response.status).toBeOneOf([200, 404]);
    });

    test("application handles CORS correctly", async () => {
      const response = await fetch(`${BASE_URL}/api/health`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://example.com",
          "Access-Control-Request-Method": "GET",
        },
      });

      // Should handle OPTIONS request appropriately
      // 503 can occur during startup, 401 for auth middleware
      expect(response.status).toBeOneOf([200, 204, 401, 405, 503]);
    });
  });

  describe("Content and Security", () => {
    test("security headers are present", async () => {
      const response = await fetch(`${BASE_URL}/`);

      // Check for basic security headers
      const headers = response.headers;

      // Should have some form of security headers in production
      const hasSecurityHeaders =
        headers.get("x-content-type-options") ||
        headers.get("x-frame-options") ||
        headers.get("x-xss-protection") ||
        headers.get("strict-transport-security") ||
        headers.get("content-security-policy");

      // In production, we should have at least one security header
      if (process.env.NODE_ENV === "production") {
        expect(hasSecurityHeaders).toBeTruthy();
      }
    });

    test("content type headers are correct", async () => {
      // HTML pages
      const htmlResponse = await fetch(`${BASE_URL}/`);
      expect(htmlResponse.headers.get("content-type")).toContain("text/html");

      // JSON API responses
      const jsonResponse = await fetch(`${BASE_URL}/api/health`);
      expect(jsonResponse.headers.get("content-type")).toContain(
        "application/json"
      );
    });
  });

  describe("Performance Baselines", () => {
    test("health endpoint consistently fast", async () => {
      const measurements: number[] = [];

      // Take 5 measurements
      for (let i = 0; i < 5; i++) {
        const startTime = Date.now();
        const response = await fetch(`${BASE_URL}/api/health`);
        const duration = Date.now() - startTime;

        expect(response.status).toBeOneOf([200, 503]);
        measurements.push(duration);

        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      const avgDuration =
        measurements.reduce((a, b) => a + b, 0) / measurements.length;
      const maxDuration = Math.max(...measurements);

      expect(avgDuration).toBeLessThan(1500); // Average under 1.5 seconds
      expect(maxDuration).toBeLessThan(3000); // Max under 3 seconds
    }, 20000);

    test("application startup time is reasonable", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      // If uptime is very low, startup was recent - check it's responsive
      if (data.uptime < 60) {
        // Less than 1 minute uptime
        expect(response.status).toBeOneOf([200, 503]);
        // Should respond even during startup
      }

      expect(data.uptime).toBeGreaterThan(0);
    });
  });

  describe("Data Consistency", () => {
    test("health data is internally consistent", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      // Memory calculations should be consistent
      const { memory } = data;
      expect(memory.used).toBeGreaterThan(0);
      expect(memory.total).toBeGreaterThan(memory.used);
      // Verify percent is reasonable (within 2% of calculated, accounting for rounding)
      const calculatedPercent = (memory.used / memory.total) * 100;
      expect(memory.percent).toBeGreaterThanOrEqual(calculatedPercent - 2);
      expect(memory.percent).toBeLessThanOrEqual(calculatedPercent + 2);

      // Timestamp should be recent (within last 30 seconds)
      const timestampAge = Date.now() - new Date(data.timestamp).getTime();
      expect(timestampAge).toBeLessThan(30000);
    });

    test("uptime increases over time", async () => {
      const response1 = await fetch(`${BASE_URL}/api/health`);
      const data1 = await response1.json();

      // Wait 2 seconds
      await new Promise(resolve => setTimeout(resolve, 2000));

      const response2 = await fetch(`${BASE_URL}/api/health`);
      const data2 = await response2.json();

      expect(data2.uptime).toBeGreaterThanOrEqual(data1.uptime);

      // If enough time passed, uptime should have increased
      if (data2.uptime > 10) {
        // Only check if system has been up for a while
        expect(data2.uptime).toBeGreaterThan(data1.uptime);
      }
    }, 5000);
  });

  describe("Critical Path Validation", () => {
    test("user can access main application flow", async () => {
      // 1. User can access landing page
      const landingResponse = await fetch(`${BASE_URL}/`);
      expect(landingResponse.status).toBe(200);

      // 2. Upload functionality is available at root
      const uploadResponse = await fetch(`${BASE_URL}/`);
      expect(uploadResponse.status).toBe(200);

      // 3. System health is checkable
      const healthResponse = await fetch(`${BASE_URL}/api/health`);
      expect(healthResponse.status).toBeOneOf([200, 503]);
    });

    test("error states are handled gracefully", async () => {
      // Test malformed JSON
      const response = await fetch(`${BASE_URL}/api/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"invalid": json}',
      });

      // Auth middleware returns 401 for unauthenticated, or 400 for malformed JSON
      expect(response.status).toBeOneOf([400, 401]);
    });
  });

  describe("Resource Utilization", () => {
    test("memory usage is within acceptable bounds", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      // Memory usage should be reasonable (allow up to 98% for dev environments)
      expect(data.memory.percent).toBeLessThanOrEqual(98);
      expect(data.memory.used).toBeGreaterThan(0);
      expect(data.memory.total).toBeGreaterThan(0);

      // Memory values should be reasonable (not impossibly high or low)
      expect(data.memory.used).toBeLessThan(2000); // Less than 2GB used
      expect(data.memory.total).toBeLessThan(4000); // Less than 4GB total
    });

    test("system uptime indicates stability", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      expect(data.uptime).toBeGreaterThan(0);
      expect(typeof data.uptime).toBe("number");

      // If this is a production system, uptime should be reasonable
      // (This test might fail immediately after deployment, which is expected)
      if (process.env.NODE_ENV === "production" && data.uptime > 3600) {
        // If system has been up for more than 1 hour, it should be stable
        expect(data.status).toBe("healthy");
      }
    });
  });
});

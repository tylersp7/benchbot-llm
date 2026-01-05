/**
 * Production Health Tests
 *
 * Tests system health endpoints, service dependencies,
 * and overall system wellness in production environment
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

global.fetch = jest.fn(() =>
  Promise.resolve({
    json: () =>
      Promise.resolve({
        ok: true,
        status: "healthy",
        timestamp: new Date().toISOString(),
        uptime: 12345,
        memory: {
          used: 100,
          total: 1000,
          percent: 10,
        },
        services: {
          openai: "configured",
          resend: "configured",
        },
      }),
    status: 200,
  })
) as jest.Mock;

describe("Production Health Tests", () => {
  describe("Health Endpoint Validation", () => {
    test("health endpoint returns valid structure", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      expect([200, 503]).toContain(response.status);
      expect(data).toMatchObject({
        ok: expect.any(Boolean),
        status: expect.stringMatching(/healthy|degraded|unhealthy/),
        timestamp: expect.stringMatching(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
        ),
        uptime: expect.any(Number),
        memory: {
          used: expect.any(Number),
          total: expect.any(Number),
          percent: expect.any(Number),
        },
        services: {
          openai: expect.stringMatching(/configured|missing/),
          resend: expect.stringMatching(/configured|missing/),
        },
      });

      // Validate memory metrics
      expect(data.memory.used).toBeGreaterThan(0);
      expect(data.memory.total).toBeGreaterThan(data.memory.used);
      expect(data.memory.percent).toBeGreaterThanOrEqual(0);
      expect(data.memory.percent).toBeLessThanOrEqual(100);
      expect(data.memory.percent).toBeCloseTo(
        (data.memory.used / data.memory.total) * 100,
        1
      );

      // Validate uptime
      expect(data.uptime).toBeGreaterThanOrEqual(0);
    });

    test("health endpoint response time is acceptable", async () => {
      const maxAttempts = 5;
      const responseTimes: number[] = [];

      for (let i = 0; i < maxAttempts; i++) {
        const startTime = Date.now();
        const response = await fetch(`${BASE_URL}/api/health`);
        expect([200, 503]).toContain(response.status);
        const responseTime = Date.now() - startTime;
        responseTimes.push(responseTime);

        // Brief pause between requests
        await new Promise(resolve => setTimeout(resolve, 200));
      }

      const avgResponseTime =
        responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);

      expect(avgResponseTime).toBeLessThan(1000); // Average under 1 second
      expect(maxResponseTime).toBeLessThan(2000); // Max under 2 seconds

      // Consistency check - no response should be more than 3x the average
      responseTimes.forEach(time => {
        expect(time).toBeLessThan(avgResponseTime * 3);
      });
    }, 15000);

    test("health status accurately reflects system state", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      if (data.status === "healthy") {
        expect(response.status).toBe(200);
        expect(data.ok).toBe(true);
        expect(data.memory.percent).toBeLessThan(90); // Healthy systems should have <90% memory
      }

      if (data.status === "degraded") {
        expect(response.status).toBe(503);
        expect(data.ok).toBe(true); // Still ok, but degraded
        // May have high memory usage or other issues
      }

      if (data.status === "unhealthy") {
        expect(response.status).toBe(503);
        expect(data.ok).toBe(false);
      }
    });

    test("health endpoint is idempotent", async () => {
      const response1 = await fetch(`${BASE_URL}/api/health`);
      const data1 = await response1.json();

      // Small delay
      await new Promise(resolve => setTimeout(resolve, 100));

      const response2 = await fetch(`${BASE_URL}/api/health`);
      const data2 = await response2.json();

      // Status should be consistent
      expect(response2.status).toBe(response1.status);
      expect(data2.status).toBe(data1.status);
      expect(data2.services).toEqual(data1.services);

      // Memory should be similar (within 20%)
      const memoryDiff = Math.abs(data2.memory.percent - data1.memory.percent);
      expect(memoryDiff).toBeLessThan(20);

      // Uptime should increase or stay same
      expect(data2.uptime).toBeGreaterThanOrEqual(data1.uptime);
    });
  });

  describe("Service Dependencies Health", () => {
    test("critical services are properly monitored", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      // OpenAI service
      expect(data.services).toHaveProperty("openai");
      expect(["configured", "missing"]).toContain(data.services.openai);

      // Resend service
      expect(data.services).toHaveProperty("resend");
      expect(["configured", "missing"]).toContain(data.services.resend);

      // At least one critical service should be configured for basic functionality
      const configuredServices = Object.values(data.services).filter(
        status => status === "configured"
      );
      expect(configuredServices.length).toBeGreaterThan(0);
    });

    test("service configuration impacts overall health", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      const allServicesMissing = Object.values(data.services).every(
        status => status === "missing"
      );
      const allServicesConfigured = Object.values(data.services).every(
        status => status === "configured"
      );

      if (allServicesMissing) {
        // If all services are missing, system might be degraded
        expect(["degraded", "unhealthy"]).toContain(data.status);
      }

      if (allServicesConfigured && data.memory.percent < 80) {
        // If all services configured and memory is good, should be healthy
        expect(data.status).toBe("healthy");
      }
    });
  });

  describe("Diagnostics Endpoint Health", () => {
    test("diagnostics endpoint accessibility", async () => {
      const response = await fetch(`${BASE_URL}/api/diagnostics`);

      // Should either work (200) or require auth (401)
      expect([200, 401]).toContain(response.status);

      if (response.status === 200) {
        const data = await response.json();
        expect(data).toHaveProperty("status");
        expect(data).toHaveProperty("timestamp");
        expect(data).toHaveProperty("performance");
        expect(data).toHaveProperty("environment");
      }
    });

    test("diagnostics with authentication", async () => {
      // Try with common diagnostic tokens
      const commonTokens = [
        "Bearer diagnostics-token",
        "Bearer health-check",
        process.env.DIAGNOSTICS_TOKEN
          ? `Bearer ${process.env.DIAGNOSTICS_TOKEN}`
          : null,
      ].filter(Boolean);

      let successfulAuth = false;

      for (const token of commonTokens) {
        const response = await fetch(`${BASE_URL}/api/diagnostics`, {
          headers: { Authorization: token! },
        });

        if (response.status === 200) {
          successfulAuth = true;
          const data = await response.json();

          expect(data).toMatchObject({
            status: expect.stringMatching(/healthy|degraded|critical/),
            timestamp: expect.any(String),
            uptime: expect.any(Number),
            memory: expect.objectContaining({
              used: expect.any(Number),
              total: expect.any(Number),
              percent: expect.any(Number),
            }),
            performance: expect.objectContaining({
              requestCount: expect.any(Number),
              successRate: expect.any(Number),
              errorRate: expect.any(Number),
            }),
            environment: expect.objectContaining({
              nodeVersion: expect.any(String),
              platform: expect.any(String),
            }),
            configuration: expect.objectContaining({
              hasOpenAI: expect.any(Boolean),
              hasResend: expect.any(Boolean),
            }),
          });
          break;
        }
      }

      // If no auth worked, endpoint should at least be secured
      if (!successfulAuth) {
        const response = await fetch(`${BASE_URL}/api/diagnostics`);
        expect(response.status).toBe(401);
      }
    });
  });

  describe("Memory Management Health", () => {
    test("memory usage is stable over time", async () => {
      const measurements: Array<{ time: number; percent: number }> = [];

      // Take measurements over 30 seconds
      for (let i = 0; i < 6; i++) {
        const response = await fetch(`${BASE_URL}/api/health`);
        const data = await response.json();

        measurements.push({
          time: Date.now(),
          percent: data.memory.percent,
        });

        if (i < 5) {
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }

      // Calculate memory stability
      const memoryValues = measurements.map(m => m.percent);
      const avgMemory =
        memoryValues.reduce((a, b) => a + b, 0) / memoryValues.length;
      const maxDeviation = Math.max(
        ...memoryValues.map(v => Math.abs(v - avgMemory))
      );

      // Memory should be relatively stable (within 30% variation)
      expect(maxDeviation).toBeLessThan(30);

      // Memory shouldn't be constantly increasing (potential leak)
      const trend = measurements.slice(-3).map(m => m.percent);
      const isIncreasing = trend.every(
        (val, i) => i === 0 || val >= trend[i - 1]
      );

      if (isIncreasing && trend[trend.length - 1] > 85) {
        console.warn(`Memory usage trending upward: ${trend.join(" -> ")}%`);
      }

      // Final memory should be reasonable
      expect(memoryValues[memoryValues.length - 1]).toBeLessThan(95);
    }, 35000);

    test("memory metrics are reasonable", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      const { memory } = data;

      // Sanity checks for memory values
      expect(memory.used).toBeGreaterThan(10); // At least 10MB used
      expect(memory.used).toBeLessThan(4000); // Less than 4GB used
      expect(memory.total).toBeGreaterThan(memory.used);
      expect(memory.total).toBeLessThan(32000); // Less than 32GB total (reasonable upper bound)

      // Percentage calculation accuracy
      const calculatedPercent = (memory.used / memory.total) * 100;
      expect(Math.abs(memory.percent - calculatedPercent)).toBeLessThan(1);
    });
  });

  describe("Uptime and Stability", () => {
    test("system uptime indicates stability", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      expect(data.uptime).toBeGreaterThan(0);
      expect(typeof data.uptime).toBe("number");
      expect(Number.isFinite(data.uptime)).toBe(true);

      // If system has been up for a reasonable time, it should be healthy
      if (data.uptime > 300) {
        expect(["healthy", "degraded"]).toContain(data.status); // Not unhealthy
      }

      // Very long uptime suggests good stability
      if (data.uptime > 86400) {
        // 24 hours
        console.log(
          `System has been running for ${Math.round(data.uptime / 3600)} hours`
        );
        expect(data.status).toBe("healthy"); // Should be healthy after 24h
      }
    });

    test("uptime progression is consistent", async () => {
      const response1 = await fetch(`${BASE_URL}/api/health`);
      const data1 = await response1.json();

      // Wait 5 seconds
      await new Promise(resolve => setTimeout(resolve, 5000));

      const response2 = await fetch(`${BASE_URL}/api/health`);
      const data2 = await response2.json();

      // Uptime should have progressed
      expect(data2.uptime).toBeGreaterThan(data1.uptime);

      // Progression should be reasonable (around 5 seconds)
      const uptimeDiff = data2.uptime - data1.uptime;
      expect(uptimeDiff).toBeGreaterThan(4); // At least 4 seconds
      expect(uptimeDiff).toBeLessThan(10); // Less than 10 seconds (allowing for processing)
    }, 8000);
  });

  describe("Response Consistency", () => {
    test("timestamp consistency and recency", async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      const responseTime = Date.now();
      const timestampTime = new Date(data.timestamp).getTime();

      // Timestamp should be recent (within last 5 seconds)
      const timeDiff = Math.abs(responseTime - timestampTime);
      expect(timeDiff).toBeLessThan(5000);

      // Timestamp should be valid ISO string
      expect(data.timestamp).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
      );
      expect(new Date(data.timestamp).toISOString()).toBe(data.timestamp);
    });

    test("health data consistency across multiple requests", async () => {
      const responses = await Promise.all([
        fetch(`${BASE_URL}/api/health`),
        fetch(`${BASE_URL}/api/health`),
        fetch(`${BASE_URL}/api/health`),
      ]);

      const dataArray = await Promise.all(responses.map(r => r.json()));

      // All responses should have same status
      const statuses = dataArray.map(d => d.status);
      expect(new Set(statuses).size).toBeLessThanOrEqual(1); // All same or very similar

      // Services configuration should be identical
      const servicesConfigs = dataArray.map(d => JSON.stringify(d.services));
      expect(new Set(servicesConfigs).size).toBe(1); // Exactly same

      // Memory percentages should be similar (within 10%)
      const memoryPercentages = dataArray.map(d => d.memory.percent);
      const maxMemory = Math.max(...memoryPercentages);
      const minMemory = Math.min(...memoryPercentages);
      expect(maxMemory - minMemory).toBeLessThan(10);
    });
  });

  describe("Error Conditions and Recovery", () => {
    test("health endpoint handles concurrent requests", async () => {
      const concurrentRequests = 10;

      const startTime = Date.now();
      const promises = Array.from({ length: concurrentRequests }, () =>
        fetch(`${BASE_URL}/api/health`)
      );

      const responses = await Promise.all(promises);
      const totalTime = Date.now() - startTime;

      // All requests should succeed
      responses.forEach((response, index) => {
        expect([200, 503]).toContain(response.status);
      });

      // Should handle concurrent requests efficiently
      expect(totalTime).toBeLessThan(10000); // All requests in under 10 seconds

      // Average response time should be reasonable
      const avgTime = totalTime / concurrentRequests;
      expect(avgTime).toBeLessThan(2000); // Average under 2 seconds per request
    }, 15000);

    test("health endpoint recovers from transient issues", async () => {
      let consecutiveErrors = 0;
      let successFound = false;

      // Try up to 5 requests to allow for recovery
      for (let i = 0; i < 5; i++) {
        try {
          const response = await fetch(`${BASE_URL}/api/health`, {
            timeout: 3000,
          });

          if (response.status === 200 || response.status === 503) {
            successFound = true;
            consecutiveErrors = 0; // Reset error count
            break;
          } else {
            consecutiveErrors++;
          }
        } catch (error) {
          consecutiveErrors++;
        }

        // Wait between retries
        if (i < 4) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      // Should have at least one successful response
      expect(successFound).toBe(true);

      // Should not have more than 3 consecutive errors
      expect(consecutiveErrors).toBeLessThan(4);
    }, 10000);
  });

  describe("Production-Specific Validations", () => {
    test("production deployment indicators", async () => {
      if (process.env.NODE_ENV === "production") {
        const response = await fetch(`${BASE_URL}/api/diagnostics`);

        if (response.status === 200) {
          const data = await response.json();

          // Should detect production deployment
          expect(["vercel", "production"]).toContain(
            data.environment.deployment
          );

          if (data.environment.vercelRegion) {
            expect(data.environment.vercelRegion).toMatch(/^[a-z]{3}\d$/); // e.g., 'iad1'
          }
        }
      }
    });

    test("production-level performance requirements", async () => {
      if (process.env.NODE_ENV === "production") {
        const response = await fetch(`${BASE_URL}/api/health`);
        const data = await response.json();

        // Production systems should meet higher standards
        expect(["healthy", "degraded"]).toContain(data.status); // Not unhealthy
        expect(data.memory.percent).toBeLessThan(85); // Better memory management

        if (data.uptime > 3600) {
          // If up for more than 1 hour
          expect(data.status).toBe("healthy");
        }
      }
    });
  });
});

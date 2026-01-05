/**
 * Production Smoke Tests - Dashboard Enhancements
 *
 * Validates Goal Progress, Smart Alerts, and Cohort Benchmarking
 * endpoints are functional in production.
 *
 * These tests validate endpoint availability and response structure
 * without requiring authentication (expects 401 or valid response).
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

describe("Production Smoke Tests - Dashboard Enhancements", () => {
  describe("Goal Progress Endpoint", () => {
    test("goal-progress endpoint responds appropriately", async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/goal-progress`);

      // Should require auth (401) or return data (200)
      expect(response.status).toBeOneOf([200, 401, 403]);

      if (response.status === 200) {
        const data = await response.json();
        expect(data).toHaveProperty("goals");
        expect(Array.isArray(data.goals)).toBe(true);
      }
    });

    test("goal-progress rejects invalid methods", async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/goal-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(405);
    });

    test("goal-progress performance is acceptable", async () => {
      const startTime = Date.now();
      const response = await fetch(`${BASE_URL}/api/dashboard/goal-progress`);
      const duration = Date.now() - startTime;

      expect(response.status).toBeOneOf([200, 401, 403]);
      expect(duration).toBeLessThan(3000); // Should respond within 3 seconds
    }, 5000);
  });

  describe("Smart Alerts Endpoint", () => {
    test("smart-alerts endpoint responds appropriately", async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/smart-alerts`);

      // Should require auth (401) or return data (200)
      expect(response.status).toBeOneOf([200, 401, 403]);

      if (response.status === 200) {
        const data = await response.json();
        expect(data).toHaveProperty("alerts");
        expect(data).toHaveProperty("summary");
        expect(Array.isArray(data.alerts)).toBe(true);

        // Validate alert structure if any exist
        if (data.alerts.length > 0) {
          const alert = data.alerts[0];
          expect(alert).toHaveProperty("id");
          expect(alert).toHaveProperty("severity");
          expect(alert).toHaveProperty("category");
          expect(alert).toHaveProperty("title");
        }

        // Validate summary structure
        expect(data.summary).toHaveProperty("total");
        expect(data.summary).toHaveProperty("overallStatus");
      }
    });

    test("smart-alerts rejects invalid methods", async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/smart-alerts`, {
        method: "DELETE",
      });

      expect(response.status).toBe(405);
    });

    test("smart-alerts performance is acceptable", async () => {
      const startTime = Date.now();
      const response = await fetch(`${BASE_URL}/api/dashboard/smart-alerts`);
      const duration = Date.now() - startTime;

      expect(response.status).toBeOneOf([200, 401, 403]);
      expect(duration).toBeLessThan(3000);
    }, 5000);
  });

  describe("Cohort Benchmarks Endpoint", () => {
    test("cohort-benchmarks endpoint responds appropriately", async () => {
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks`
      );

      // Should require auth (401) or return data (200)
      expect(response.status).toBeOneOf([200, 401, 403]);

      if (response.status === 200) {
        const data = await response.json();
        expect(data).toHaveProperty("industry");
        expect(data).toHaveProperty("industryLabel");
        expect(data).toHaveProperty("metrics");
        expect(data).toHaveProperty("overallPerformance");
        expect(Array.isArray(data.metrics)).toBe(true);

        // Validate metric structure if any exist
        if (data.metrics.length > 0) {
          const metric = data.metrics[0];
          expect(metric).toHaveProperty("metric");
          expect(metric).toHaveProperty("userValue");
          expect(metric).toHaveProperty("industryMedian");
          expect(metric).toHaveProperty("percentile");
        }
      }
    });

    test("cohort-benchmarks accepts industry parameter", async () => {
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks?industry=ecommerce`
      );

      expect(response.status).toBeOneOf([200, 401, 403]);

      if (response.status === 200) {
        const data = await response.json();
        expect(data.industry).toBe("ecommerce");
      }
    });

    test("cohort-benchmarks handles unknown industry gracefully", async () => {
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks?industry=unknown_industry_xyz`
      );

      expect(response.status).toBeOneOf([200, 401, 403]);

      if (response.status === 200) {
        const data = await response.json();
        // Should fall back to 'general' industry
        expect(data.industry).toBe("general");
      }
    });

    test("cohort-benchmarks rejects invalid methods", async () => {
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      expect(response.status).toBe(405);
    });

    test("cohort-benchmarks performance is acceptable", async () => {
      const startTime = Date.now();
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks`
      );
      const duration = Date.now() - startTime;

      expect(response.status).toBeOneOf([200, 401, 403]);
      expect(duration).toBeLessThan(3000);
    }, 5000);
  });

  describe("Response Consistency", () => {
    test("all enhancement endpoints return consistent JSON format", async () => {
      const endpoints = [
        "/api/dashboard/goal-progress",
        "/api/dashboard/smart-alerts",
        "/api/dashboard/cohort-benchmarks",
      ];

      for (const endpoint of endpoints) {
        const response = await fetch(`${BASE_URL}${endpoint}`);

        expect(response.status).toBeOneOf([200, 401, 403, 405]);

        // If 200, should return valid JSON
        if (response.status === 200) {
          const contentType = response.headers.get("content-type");
          expect(contentType).toContain("application/json");

          const data = await response.json();
          expect(typeof data).toBe("object");
          expect(data).not.toBeNull();
        }

        // If 401/403, should return error object
        if (response.status === 401 || response.status === 403) {
          const data = await response.json();
          expect(data).toHaveProperty("error");
        }
      }
    });

    test("endpoints handle concurrent requests", async () => {
      const endpoints = [
        "/api/dashboard/goal-progress",
        "/api/dashboard/smart-alerts",
        "/api/dashboard/cohort-benchmarks",
      ];

      // Make concurrent requests
      const responses = await Promise.all(
        endpoints.map(endpoint => fetch(`${BASE_URL}${endpoint}`))
      );

      // All should respond appropriately
      responses.forEach(response => {
        expect(response.status).toBeOneOf([200, 401, 403]);
      });
    });
  });

  describe("Error Handling", () => {
    test("endpoints handle malformed query parameters gracefully", async () => {
      const response = await fetch(
        `${BASE_URL}/api/dashboard/cohort-benchmarks?industry[]=injection`
      );

      // Should not crash - either handle gracefully or return error
      expect(response.status).toBeOneOf([200, 400, 401, 403]);
    });

    test("endpoints handle empty auth token gracefully", async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/goal-progress`, {
        headers: {
          Authorization: "",
        },
      });

      // Should handle gracefully
      expect(response.status).toBeOneOf([200, 401, 403]);
    });
  });
});

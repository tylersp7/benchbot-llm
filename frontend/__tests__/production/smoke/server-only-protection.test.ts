/**
 * Production Smoke Tests - Server-Only Module Protection
 *
 * Validates that server-only modules are properly isolated
 * and cannot leak into client bundles.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

describe("Production Smoke Tests - Server-Only Protection", () => {
  describe("API Routes Using Server Modules", () => {
    test("GET /api/jobs/recent returns 200 (no server-only bundle errors)", async () => {
      const response = await fetch(`${BASE_URL}/api/jobs/recent`, {
        headers: {
          Cookie: process.env.TEST_AUTH_COOKIE || "",
        },
      });

      // Should return either 200 (authenticated) or 401 (not authenticated)
      // but NOT 500 (server-only import error)
      expect([200, 401]).toContain(response.status);

      if (response.status === 500) {
        const text = await response.text();
        // Fail if we see the server-only error
        expect(text).not.toContain("server-only");
        expect(text).not.toContain("Client Component module");
      }
    }, 10000);

    test("GET /api/reports/history returns 200 (no server-only bundle errors)", async () => {
      const response = await fetch(`${BASE_URL}/api/reports/history`, {
        headers: {
          Cookie: process.env.TEST_AUTH_COOKIE || "",
        },
      });

      // Should return either 200 (authenticated) or 401 (not authenticated)
      // but NOT 500 (server-only import error)
      expect([200, 401]).toContain(response.status);

      if (response.status === 500) {
        const text = await response.text();
        // Fail if we see the server-only error
        expect(text).not.toContain("server-only");
        expect(text).not.toContain("Client Component module");
      }
    }, 10000);

    test("POST /api/generate-report handles requests (no server-only bundle errors)", async () => {
      const response = await fetch(`${BASE_URL}/api/generate-report`, {
        method: "POST",
        headers: {
          "Content-Type": "multipart/form-data",
          Cookie: process.env.TEST_AUTH_COOKIE || "",
        },
      });

      // If we get 500, check it's not a server-only import error
      if (response.status === 500) {
        const text = await response.text();
        // Fail if we see the server-only error
        expect(text).not.toContain("server-only");
        expect(text).not.toContain("Client Component module");
        // 500 for other reasons (e.g., malformed request) is acceptable for this test
      } else {
        // Should return 400 (bad request) or 401 (not authenticated) or 405 (wrong method)
        expect([400, 401, 405]).toContain(response.status);
      }
    }, 10000);
  });

  describe("Client Bundle Validation", () => {
    test("main page loads without server-only errors in client bundle", async () => {
      const response = await fetch(`${BASE_URL}/`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // Check that no server-only error messages appear in the HTML
      expect(html).not.toContain(
        "This module cannot be imported from a Client Component"
      );
      expect(html).not.toContain("server-only/index.js");
    }, 10000);

    test("JavaScript bundles are properly separated (no server imports in client)", async () => {
      const response = await fetch(`${BASE_URL}/`);
      const html = await response.text();

      // Extract script src URLs
      const scriptMatches = html.matchAll(/<script[^>]+src="([^"]+)"/g);
      const scriptUrls = Array.from(scriptMatches).map(match => match[1]);

      expect(scriptUrls.length).toBeGreaterThan(0);

      // Test a sample of the client bundles
      for (const scriptUrl of scriptUrls.slice(0, 3)) {
        const fullUrl = scriptUrl.startsWith("http")
          ? scriptUrl
          : `${BASE_URL}${scriptUrl}`;

        const scriptResponse = await fetch(fullUrl);
        expect(scriptResponse.status).toBe(200);

        const scriptContent = await scriptResponse.text();

        // Client bundles should not contain server-only module references
        expect(scriptContent).not.toContain("lib/server/db");
        expect(scriptContent).not.toContain("lib/server/auth");
        expect(scriptContent).not.toContain("lib/server/authz");
      }
    }, 30000);
  });

  describe("Error Handling", () => {
    test("production errors do not expose server-only stack traces", async () => {
      // Try to trigger an error by sending invalid data
      const response = await fetch(`${BASE_URL}/api/generate-report`, {
        method: "GET", // Wrong method
      });

      // Auth middleware may return 401 before 405 is checked
      expect([401, 405]).toContain(response.status);

      const data = await response.json();

      // Verify error response doesn't leak server internals
      const errorString = JSON.stringify(data).toLowerCase();
      expect(errorString).not.toContain("server-only");
      expect(errorString).not.toContain("node_modules");
      expect(errorString).not.toContain("/home/");
      expect(errorString).not.toContain("webpack");
    }, 10000);
  });
});

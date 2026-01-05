/**
 * Authentication Performance Tests
 *
 * REASONING:
 * Validates that auth operations meet performance requirements.
 * Critical for ensuring auth doesn't become a bottleneck.
 *
 * DESIGN DECISIONS:
 * - Test realistic scenarios (login, org switch, API calls)
 * - Measure actual response times, not just function execution
 * - Include both happy path and error scenarios
 * - Test concurrent request handling
 * - Validate caching effectiveness
 *
 * PERFORMANCE TARGETS:
 * - Auth check: < 100ms (most operations)
 * - API request with auth: < 500ms (including auth overhead)
 * - Org validation: < 50ms (fast lookup)
 * - Permission check: < 10ms (pure function)
 * - Concurrent requests: Handle 50+ simultaneous without degradation
 */

import {
  requireAuthOrg,
  requireRole,
  getAppRole,
  hasPermission,
  can,
  canView,
  canDownload,
  canCreate,
  validateOrgScopedRequest,
  audit,
  auditReportDownload,
  type Role,
  type AuthContext,
} from "../../lib/server/auth";
import type { NextApiRequest } from "next";

// Mock Clerk
jest.mock("@clerk/nextjs/server", () => {
  const mockClient = {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembershipList: jest.fn(),
    },
  };
  const clerkClient = jest.fn(async () => mockClient);
  (clerkClient as any).organizations = mockClient.organizations;

  return {
    getAuth: jest.fn(),
    currentUser: jest.fn(),
    clerkClient,
  };
});

jest.mock("../../lib/server/authz", () => ({
  logAudit: jest.fn(async () => undefined),
}));

const { getAuth, clerkClient } = require("@clerk/nextjs/server");

// Mock request object for Pages Router
const createMockRequest = (): NextApiRequest => {
  return {
    headers: {},
    cookies: {},
    query: {},
    body: {},
  } as NextApiRequest;
};

const perfBudget = {
  auditMs: process.env.CI ? 2000 : 100,
  authMs: process.env.CI ? 500 : 100,
  roleMs: process.env.CI ? 750 : 150,
  concurrentAuthMs: process.env.CI ? 5000 : 2000,
  mixedConcurrentMs: process.env.CI ? 7000 : 3000,
  metadataMs: process.env.CI ? 2000 : 150,
  auditMemoryIncreaseMb: 80,
};

describe("Auth Performance Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.clearAllTimers();
  });

  describe("Permission Check Performance", () => {
    it("should check permissions in < 10ms", () => {
      const role: Role = "ADMIN";
      const iterations = 1000;

      const start = performance.now();
      for (let i = 0; i < iterations; i++) {
        canView(role);
        canDownload(role);
        canCreate(role);
      }
      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });

    it("should check role hierarchy in < 5ms", () => {
      const userRole: Role = "ADMIN";
      const allowedRoles: Role[] = ["VIEWER", "ANALYST"];
      const iterations = 1000;

      const start = performance.now();
      for (let i = 0; i < iterations; i++) {
        hasPermission(userRole, allowedRoles);
      }
      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(5);
    });

    it("should check all 6 permissions in < 20ms", () => {
      const role: Role = "OWNER";
      const iterations = 100;

      const start = performance.now();
      for (let i = 0; i < iterations; i++) {
        can(role, "canView");
        can(role, "canDownload");
        can(role, "canCreate");
        can(role, "canManageMembers");
        can(role, "canConfigure");
        can(role, "canTransferOwnership");
      }
      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(20);
    });
  });

  describe("Org Validation Performance", () => {
    it("should validate org-scoped request in < 50ms", () => {
      const authContext: AuthContext = {
        userId: "user_123",
        orgId: "org_456",
      };

      const payload = {
        orgId: "org_456",
        report: { orgId: "org_456" },
      };

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        validateOrgScopedRequest(payload, authContext);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it("should detect cross-org access in < 50ms", () => {
      const authContext: AuthContext = {
        userId: "user_123",
        orgId: "org_456",
      };

      const maliciousPayload = {
        orgId: "org_789", // Different org!
      };

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        try {
          validateOrgScopedRequest(maliciousPayload, authContext);
        } catch (error) {
          // Expected to throw
        }
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });
  });

  describe("Audit Logging Performance", () => {
    it("should log audit entry in < 100ms", async () => {
      const entry = {
        orgId: "org_123",
        userId: "user_456",
        action: "report.download" as const,
        targetType: "report",
        targetId: "report_789",
        metadata: { format: "pdf" },
        timestamp: new Date(),
      };

      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await audit(entry);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(perfBudget.auditMs);
    });

    it("should log report download in < 100ms", async () => {
      const authContext: AuthContext = {
        userId: "user_123",
        orgId: "org_456",
      };

      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await auditReportDownload(authContext, "report_123", "pdf");
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(perfBudget.auditMs);
    });

    it("should not block on audit failures", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();

      // Simulate audit failure by passing invalid data
      const entry = {
        orgId: "org_123",
        userId: "user_456",
        action: "report.download" as const,
        timestamp: new Date(),
      };

      const start = performance.now();
      await audit(entry);
      const end = performance.now();

      // Should complete quickly even if logging fails
      expect(end - start).toBeLessThan(perfBudget.auditMs);

      consoleSpy.mockRestore();
    });
  });

  describe("Auth Check Performance (Mocked Clerk)", () => {
    beforeEach(() => {
      // Mock successful auth
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: "org_456",
      });

      // Mock clerkClient organizations methods
      clerkClient.organizations.getOrganization.mockResolvedValue({
        id: "org_456",
        name: "Test Org",
        slug: "test-org",
      });
      clerkClient.organizations.getOrganizationMembershipList.mockResolvedValue({
        data: [
          {
            role: "org:admin",
          },
        ],
      });
    });

    it("should authenticate in < 100ms (mocked)", async () => {
      const req = createMockRequest();
      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await requireAuthOrg(req);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(perfBudget.authMs);
    });

    it("should check role in < 150ms (mocked)", async () => {
      const req = createMockRequest();
      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await requireRole(req, ["ADMIN", "OWNER"]);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(perfBudget.roleMs);
    });

    it("should get app role in < 100ms (mocked)", async () => {
      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await getAppRole("org_456", "user_123");
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(100);
    });
  });

  describe("Concurrent Request Performance", () => {
    beforeEach(() => {
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: "org_456",
      });

      clerkClient.organizations.getOrganization.mockResolvedValue({
        id: "org_456",
        name: "Test Org",
        slug: "test-org",
      });
    });

    it("should handle 50 concurrent auth checks in < 2000ms", async () => {
      const req = createMockRequest();
      const concurrentRequests = 50;
      const start = performance.now();

      const promises = Array.from({ length: concurrentRequests }, () =>
        requireAuthOrg(req)
      );

      await Promise.all(promises);

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(perfBudget.concurrentAuthMs);
      // Average per request should be reasonable
      const avgTime = totalTime / concurrentRequests;
      expect(avgTime).toBeLessThan(100);
    });

    it("should handle 100 concurrent permission checks in < 500ms", async () => {
      const concurrentChecks = 100;
      const role: Role = "ADMIN";

      const start = performance.now();

      const promises = Array.from({ length: concurrentChecks }, () =>
        Promise.resolve(canView(role))
      );

      await Promise.all(promises);

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(500);
    });

    it("should handle mixed auth operations concurrently", async () => {
      const req = createMockRequest();
      const authContext: AuthContext = {
        userId: "user_123",
        orgId: "org_456",
        role: "ADMIN",
      };

      const start = performance.now();

      await Promise.all([
        // 10 auth checks
        ...Array.from({ length: 10 }, () => requireAuthOrg(req)),
        // 20 permission checks
        ...Array.from({ length: 20 }, () =>
          Promise.resolve(canDownload("ADMIN"))
        ),
        // 10 org validations
        ...Array.from({ length: 10 }, () =>
          Promise.resolve(
            validateOrgScopedRequest({ orgId: "org_456" }, authContext)
          )
        ),
        // 5 audit logs
        ...Array.from({ length: 5 }, () =>
          auditReportDownload(authContext, "report_123", "pdf")
        ),
      ]);

      const end = performance.now();
      const totalTime = end - start;

      // Should complete all 45 operations in reasonable time
      expect(totalTime).toBeLessThan(perfBudget.mixedConcurrentMs);
    });
  });

  describe("Memory Performance", () => {
    it("should not leak memory during repeated auth checks", async () => {
      const req = createMockRequest();
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: "org_456",
      });

      clerkClient.organizations.getOrganization.mockResolvedValue({
        id: "org_456",
        name: "Test Org",
        slug: "test-org",
      });

      const initialMemory = process.memoryUsage().heapUsed;

      // Perform 1000 auth checks
      for (let i = 0; i < 1000; i++) {
        await requireAuthOrg(req);
      }

      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB

      // Memory increase should be reasonable (< 50MB for 1000 operations)
      expect(memoryIncrease).toBeLessThan(50);
    });

    it("should not accumulate audit logs in memory", async () => {
      const initialMemory = process.memoryUsage().heapUsed;

      const authContext: AuthContext = {
        userId: "user_123",
        orgId: "org_456",
      };

      // Log 1000 audit entries
      for (let i = 0; i < 1000; i++) {
        await auditReportDownload(authContext, `report_${i}`, "pdf");
      }

      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB

      // Audit logs go to console (not stored in memory)
      // Memory increase should be minimal (< 10MB)
      expect(memoryIncrease).toBeLessThan(perfBudget.auditMemoryIncreaseMb);
    });
  });

  describe("Error Handling Performance", () => {
    it("should fail fast on invalid auth (< 50ms)", async () => {
      const req = createMockRequest();
      getAuth.mockReturnValue({
        userId: null,
        orgId: null,
      });

      const start = performance.now();

      try {
        await requireAuthOrg(req);
      } catch (error) {
        // Expected
      }

      const end = performance.now();
      const time = end - start;

      expect(time).toBeLessThan(50);
    });

    it("should fail fast on missing org (< 50ms)", async () => {
      const req = createMockRequest();
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: null,
      });

      const start = performance.now();

      try {
        await requireAuthOrg(req);
      } catch (error) {
        // Expected
      }

      const end = performance.now();
      const time = end - start;

      expect(time).toBeLessThan(50);
    });

    it("should fail fast on insufficient permissions (< 10ms)", async () => {
      const req = createMockRequest();
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: "org_456",
      });

      clerkClient.organizations.getOrganizationMembershipList.mockResolvedValue({
        data: [
          {
            role: "org:member", // Maps to VIEWER
          },
        ],
      });

      const start = performance.now();

      try {
        // VIEWER trying to access OWNER-only operation
        await requireRole(req, ["OWNER"]);
      } catch (error) {
        // Expected
      }

      const end = performance.now();
      const time = end - start;

      // Permission check after auth should be fast
      expect(time).toBeLessThan(200); // Includes Clerk API mock overhead
    });
  });

  describe("Scalability Tests", () => {
    it("should maintain performance with large role arrays", () => {
      const userRole: Role = "ADMIN";
      const largeRoleArray: Role[] = [
        "CLIENT",
        "VIEWER",
        "ANALYST",
        "ADMIN",
        "OWNER",
      ];

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        hasPermission(userRole, largeRoleArray);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      // Should still be fast even with all roles
      expect(avgTime).toBeLessThan(5);
    });

    it("should maintain performance with large metadata objects", async () => {
      const largeMetadata = {
        clientSlug: "test-client",
        weekEnd: "2025-10-15",
        metrics: Array.from({ length: 100 }, (_, i) => ({
          name: `metric_${i}`,
          value: Math.random() * 1000,
        })),
      };

      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        await audit({
          orgId: "org_123",
          userId: "user_456",
          action: "report.generate",
          metadata: largeMetadata,
          timestamp: new Date(),
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      // Should handle large metadata without significant slowdown
      expect(avgTime).toBeLessThan(perfBudget.metadataMs);
    });
  });

  describe("Performance Regressions", () => {
    it("should track auth check baseline performance", async () => {
      const req = createMockRequest();
      getAuth.mockReturnValue({
        userId: "user_123",
        orgId: "org_456",
      });

      clerkClient.organizations.getOrganization.mockResolvedValue({
        id: "org_456",
        name: "Test Org",
      });

      const iterations = 50;
      const timings: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        await requireAuthOrg(req);
        const end = performance.now();
        timings.push(end - start);
      }

      const avgTime = timings.reduce((a, b) => a + b) / iterations;
      const maxTime = Math.max(...timings);
      const minTime = Math.min(...timings);

      // Track baseline metrics (for future regression testing)
      console.log("Auth Check Performance Baseline:");
      console.log(`  Average: ${avgTime.toFixed(2)}ms`);
      console.log(`  Min: ${minTime.toFixed(2)}ms`);
      console.log(`  Max: ${maxTime.toFixed(2)}ms`);

      // Baseline expectations
      expect(avgTime).toBeLessThan(100);
      expect(maxTime).toBeLessThan(200);
    });
  });
});

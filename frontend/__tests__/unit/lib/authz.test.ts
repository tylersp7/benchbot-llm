import {
  requireAccess,
  logAudit,
  clearPolicyCache,
  ForbiddenError,
  BadRequestError,
} from "../../../lib/server/authz";
import type { Role } from "../../../lib/shared/types";
import { withPgClient } from "../../../lib/server/db";

// Store original env for cleanup
const originalEnv = process.env.AUTH_DB_POLICIES;

jest.mock("../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

const clientModule = jest.requireMock("../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};

const query = clientModule.__query;

describe("authz.requireAccess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache(); // Clear cache before each test
    // Enable DB policies for these tests
    process.env.AUTH_DB_POLICIES = "true";
  });

  afterEach(() => {
    // Restore original env
    if (originalEnv === undefined) {
      delete process.env.AUTH_DB_POLICIES;
    } else {
      process.env.AUTH_DB_POLICIES = originalEnv;
    }
  });

  const context = {
    orgId: "org_1",
    userId: "user_1",
    role: "ADMIN" as Role,
  };

  it("grants access when policy allows", async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    await expect(
      requireAccess(context, "admin.jobs", "read")
    ).resolves.toBeUndefined();
    expect(query).toHaveBeenCalled();
  });

  it("denies access when policy denies", async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ allowed: false }],
    });

    await expect(requireAccess(context, "admin.jobs", "read")).rejects.toThrow(
      ForbiddenError
    );
  });

  it("falls back to default roles when no policy row exists", async () => {
    query.mockResolvedValueOnce({
      rowCount: 0,
      rows: [],
    });

    await expect(
      requireAccess(context, "admin.jobs", "read")
    ).resolves.toBeUndefined();
  });

  it("honours custom fallback roles", async () => {
    query.mockResolvedValueOnce({
      rowCount: 0,
      rows: [],
    });

    await expect(
      requireAccess(
        { orgId: "org_1", userId: "user_2", role: "ANALYST" },
        "jobs.ledger",
        "view",
        { fallbackRoles: ["ANALYST", "ADMIN"] }
      )
    ).resolves.toBeUndefined();
  });

  it("denies when no policy and role not allowed", async () => {
    query.mockResolvedValueOnce({
      rowCount: 0,
      rows: [],
    });

    await expect(
      requireAccess(
        { orgId: "org_1", userId: "user_3", role: "VIEWER" },
        "admin.jobs",
        "read"
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it("surfaces database errors when policy lookup fails unexpectedly", async () => {
    query.mockRejectedValueOnce(new Error("DB connection error"));

    await expect(
      requireAccess(
        { orgId: "org_1", userId: "user_2", role: "ANALYST" },
        "jobs.ledger",
        "view",
        { fallbackRoles: ["ANALYST", "ADMIN"] }
      )
    ).rejects.toThrow("DB connection error");
  });

  it("throws BadRequestError when orgId is missing", async () => {
    await expect(
      requireAccess(
        { orgId: "", userId: "user_1", role: "ADMIN" },
        "admin.jobs",
        "read"
      )
    ).rejects.toThrow(BadRequestError);
  });
});

describe("authz.customErrorClasses", () => {
  it("ForbiddenError has correct properties", () => {
    const error = new ForbiddenError("Access denied");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.name).toBe("ForbiddenError");
    expect(error.message).toBe("Access denied");
  });

  it("ForbiddenError uses default message", () => {
    const error = new ForbiddenError();
    expect(error.message).toBe("Forbidden");
  });

  it("BadRequestError has correct properties", () => {
    const error = new BadRequestError("Invalid input");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(400);
    expect(error.name).toBe("BadRequestError");
    expect(error.message).toBe("Invalid input");
  });

  it("BadRequestError uses default message", () => {
    const error = new BadRequestError();
    expect(error.message).toBe("Bad Request");
  });
});

describe("authz.policyCache", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache(); // Clear cache between tests
    // Enable DB policies for these tests
    process.env.AUTH_DB_POLICIES = "true";
  });

  afterEach(() => {
    // Restore original env
    if (originalEnv === undefined) {
      delete process.env.AUTH_DB_POLICIES;
    } else {
      process.env.AUTH_DB_POLICIES = originalEnv;
    }
  });

  const context = {
    orgId: "org_cache_test",
    userId: "user_1",
    role: "ADMIN" as Role,
  };

  it("caches policy allow decisions", async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    // First call - should query database
    await requireAccess(context, "jobs.ledger", "read");
    expect(query).toHaveBeenCalledTimes(1);

    // Second call - should use cache (no database query)
    await requireAccess(context, "jobs.ledger", "read");
    expect(query).toHaveBeenCalledTimes(1); // Still 1, not 2
  });

  it("caches policy deny decisions", async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ allowed: false }],
    });

    // First call - should query database
    await expect(
      requireAccess(context, "admin.delete", "execute")
    ).rejects.toThrow(ForbiddenError);
    expect(query).toHaveBeenCalledTimes(1);

    // Second call - should use cache
    await expect(
      requireAccess(context, "admin.delete", "execute")
    ).rejects.toThrow(ForbiddenError);
    expect(query).toHaveBeenCalledTimes(1); // Cached
  });

  it("caches fallback role decisions", async () => {
    query.mockResolvedValue({
      rowCount: 0,
      rows: [],
    });

    // First call - should query database, then use fallback
    await requireAccess(context, "new.resource", "access");
    expect(query).toHaveBeenCalledTimes(1);

    // Second call - should use cached fallback decision
    await requireAccess(context, "new.resource", "access");
    expect(query).toHaveBeenCalledTimes(1); // Cached
  });

  it("respects cache TTL expiration", async () => {
    jest.useFakeTimers({ now: Date.now() });

    query.mockResolvedValue({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    // First call
    await requireAccess(context, "jobs.view", "read");
    expect(query).toHaveBeenCalledTimes(1);

    // Second call within TTL - uses cache
    jest.advanceTimersByTime(4 * 60 * 1000); // 4 minutes
    await requireAccess(context, "jobs.view", "read");
    expect(query).toHaveBeenCalledTimes(1);

    // Third call after TTL expires - queries database
    jest.advanceTimersByTime(2 * 60 * 1000); // 2 more minutes (total 6 minutes, > 5 min TTL)
    await requireAccess(context, "jobs.view", "read");
    expect(query).toHaveBeenCalledTimes(2);

    jest.useRealTimers();
  });

  it("clearPolicyCache clears all policies", async () => {
    query.mockResolvedValue({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    // Populate cache
    await requireAccess(context, "resource1", "action1");
    await requireAccess(context, "resource2", "action2");
    expect(query).toHaveBeenCalledTimes(2);

    // Clear cache
    clearPolicyCache();

    // Next calls should query database
    await requireAccess(context, "resource1", "action1");
    await requireAccess(context, "resource2", "action2");
    expect(query).toHaveBeenCalledTimes(4); // 2 initial + 2 after clear
  });

  it("clearPolicyCache clears org-specific policies", async () => {
    query.mockResolvedValue({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    const org1Context = { ...context, orgId: "org_1" };
    const org2Context = { ...context, orgId: "org_2" };

    // Populate cache for both orgs
    await requireAccess(org1Context, "resource", "action");
    await requireAccess(org2Context, "resource", "action");
    expect(query).toHaveBeenCalledTimes(2);

    // Clear only org_1 cache
    clearPolicyCache("org_1");

    // org_1 should query database, org_2 should use cache
    await requireAccess(org1Context, "resource", "action");
    await requireAccess(org2Context, "resource", "action");
    expect(query).toHaveBeenCalledTimes(3); // org_1 re-queried, org_2 cached
  });

  it("cache keys are org-scoped to prevent cross-org leakage", async () => {
    query.mockResolvedValue({
      rowCount: 1,
      rows: [{ allowed: true }],
    });

    const org1 = { ...context, orgId: "org_1" };
    const org2 = { ...context, orgId: "org_2" };

    // Cache policy for org_1
    await requireAccess(org1, "resource", "action");
    expect(query).toHaveBeenCalledTimes(1);

    // org_2 should query database (not use org_1's cache)
    await requireAccess(org2, "resource", "action");
    expect(query).toHaveBeenCalledTimes(2);
  });
});

describe("authz.logAudit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache(); // Clear cache before each test
  });

  it("persists audit entry to database", async () => {
    query.mockResolvedValueOnce({ rowCount: 1 });

    await logAudit({
      orgId: "org_1",
      userId: "user_1",
      action: "job.retry",
      resource: "job",
      refId: "job_123",
      meta: { strategy: "clone" },
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO audit_log"),
      expect.arrayContaining(["org_1", "user_1", "job.retry", "job", "job_123"])
    );
  });

  it("swallows errors in non-production environments", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    query.mockRejectedValueOnce(new Error("db failure"));

    await expect(
      logAudit({
        orgId: "org_1",
        action: "job.retry",
      })
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe("authz.auditLogFallback", () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("falls back to structured JSON logging when database fails", async () => {
    query.mockRejectedValueOnce(new Error("Database connection timeout"));

    await logAudit({
      orgId: "org_1",
      userId: "user_1",
      action: "job.retry",
      resource: "job",
      refId: "job_123",
      meta: { strategy: "clone" },
    });

    // Should have logged structured JSON to stderr
    expect(errorSpy).toHaveBeenCalled();
    const loggedData = JSON.parse(errorSpy.mock.calls[0][0]);

    expect(loggedData).toMatchObject({
      severity: "ERROR",
      message:
        "Audit log database write failed - fallback to structured logging",
      audit: {
        orgId: "org_1",
        userId: "user_1",
        action: "job.retry",
        resource: "job",
        refId: "job_123",
        meta: { strategy: "clone" },
      },
      source: "authz.logAudit",
    });

    expect(loggedData.timestamp).toBeDefined();
    expect(loggedData.error).toMatchObject({
      name: "Error",
      message: "Database connection timeout",
    });
  });

  it("includes stack trace in non-production environments", async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";

    const testError = new Error("Test error");
    query.mockRejectedValueOnce(testError);

    await logAudit({
      orgId: "org_1",
      action: "test.action",
    });

    const loggedData = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(loggedData.error.stack).toBeDefined();

    process.env.NODE_ENV = originalEnv;
  });

  it("excludes stack trace in production", async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    const testError = new Error("Production error");
    query.mockRejectedValueOnce(testError);

    await logAudit({
      orgId: "org_1",
      action: "test.action",
    });

    const loggedData = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(loggedData.error.stack).toBeUndefined();

    process.env.NODE_ENV = originalEnv;
  });

  it("handles non-Error error objects in fallback", async () => {
    query.mockRejectedValueOnce("String error");

    await logAudit({
      orgId: "org_1",
      action: "test.action",
    });

    const loggedData = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(loggedData.error).toBe("String error");
  });

  it("handles null and undefined metadata in fallback", async () => {
    query.mockRejectedValueOnce(new Error("DB error"));

    await logAudit({
      orgId: "org_1",
      action: "test.action",
      // userId, resource, refId, meta all undefined/null
    });

    const loggedData = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(loggedData.audit).toMatchObject({
      orgId: "org_1",
      userId: null,
      action: "test.action",
      resource: null,
      refId: null,
      meta: {},
    });
  });

  it("structured fallback logs are valid JSON for log aggregators", async () => {
    query.mockRejectedValueOnce(new Error("Test error"));

    await logAudit({
      orgId: "org_test",
      userId: "user_test",
      action: "document.delete",
      resource: "document",
      refId: "doc_456",
      meta: { reason: "expired", deletedBy: "admin" },
    });

    // Should be able to parse the logged JSON
    const loggedJson = errorSpy.mock.calls[0][0];
    expect(() => JSON.parse(loggedJson)).not.toThrow();

    const parsed = JSON.parse(loggedJson);

    // Verify it has all required fields for log aggregation
    expect(parsed.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(parsed.severity).toBe("ERROR");
    expect(parsed.message).toContain("Audit log database write failed");
    expect(parsed.source).toBe("authz.logAudit");
    expect(parsed.audit.orgId).toBe("org_test");
  });

  it("100% reliability - does not throw on database errors", async () => {
    // logAudit should not throw even if database fails
    // (console.error may throw but that's caught internally)
    query.mockRejectedValueOnce(new Error("DB error"));

    await expect(
      logAudit({
        orgId: "org_1",
        action: "critical.action",
      })
    ).resolves.toBeUndefined(); // Should not throw
  });
});

describe("authz.inlinePermissions", () => {
  // These tests verify inline permission behavior when AUTH_DB_POLICIES=false
  // Since the module reads env at load time, we test via DB error fallback path

  beforeEach(() => {
    jest.clearAllMocks();
    clearPolicyCache();
  });

  afterEach(() => {
    // Restore original env
    if (originalEnv === undefined) {
      delete process.env.AUTH_DB_POLICIES;
    } else {
      process.env.AUTH_DB_POLICIES = originalEnv;
    }
  });

  describe("inline permission matrix", () => {
    // Test the fallback path when database is unavailable
    // This exercises the checkInlinePermission function

    it("allows OWNER to view reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "OWNER" },
          "report",
          "view"
        )
      ).resolves.toBeUndefined();
    });

    it("allows VIEWER to view reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "VIEWER" },
          "report",
          "view"
        )
      ).resolves.toBeUndefined();
    });

    it("allows ANALYST to create reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ANALYST" },
          "report",
          "create"
        )
      ).resolves.toBeUndefined();
    });

    it("denies VIEWER from creating reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "VIEWER" },
          "report",
          "create"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("allows ADMIN to manage members when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ADMIN" },
          "member",
          "manage"
        )
      ).resolves.toBeUndefined();
    });

    it("denies ANALYST from managing members when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ANALYST" },
          "member",
          "manage"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("only allows OWNER to manage org when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "OWNER" },
          "org",
          "manage"
        )
      ).resolves.toBeUndefined();

      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ADMIN" },
          "org",
          "manage"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("falls back to OWNER/ADMIN for unknown permissions when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      // Unknown permission - ADMIN should be allowed (fallback role)
      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ADMIN" },
          "unknown_resource",
          "unknown_action"
        )
      ).resolves.toBeUndefined();

      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      // Unknown permission - VIEWER should be denied
      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "VIEWER" },
          "unknown_resource",
          "unknown_action"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("denies access when no role is provided", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: undefined },
          "report",
          "view"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("logs warning when falling back to inline permissions", async () => {
      // Enable DB policies so we test the fallback path when DB is unavailable
      process.env.AUTH_DB_POLICIES = "true";
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await requireAccess(
        { orgId: "org_1", userId: "user_1", role: "OWNER" },
        "report",
        "view"
      );

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("auth_policies table not found")
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("072_auth_policies_audit_log.sql")
      );
      warnSpy.mockRestore();
    });
  });

  describe("CLIENT role permissions", () => {
    it("allows CLIENT to view reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "CLIENT" },
          "report",
          "view"
        )
      ).resolves.toBeUndefined();
    });

    it("allows CLIENT to download reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "CLIENT" },
          "report",
          "download"
        )
      ).resolves.toBeUndefined();
    });

    it("denies CLIENT from creating reports when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "CLIENT" },
          "report",
          "create"
        )
      ).rejects.toThrow(ForbiddenError);
    });

    it("allows CLIENT to view dashboard when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "CLIENT" },
          "dashboard",
          "view"
        )
      ).resolves.toBeUndefined();
    });
  });

  describe("settings permissions", () => {
    it("allows ADMIN to view settings when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ADMIN" },
          "settings",
          "view"
        )
      ).resolves.toBeUndefined();
    });

    it("allows ADMIN to update settings when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ADMIN" },
          "settings",
          "update"
        )
      ).resolves.toBeUndefined();
    });

    it("denies ANALYST from updating settings when DB unavailable", async () => {
      query.mockRejectedValueOnce(
        new Error('relation "auth_policies" does not exist')
      );

      await expect(
        requireAccess(
          { orgId: "org_1", userId: "user_1", role: "ANALYST" },
          "settings",
          "update"
        )
      ).rejects.toThrow(ForbiddenError);
    });
  });
});

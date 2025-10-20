import { requireAccess, logAudit } from "../../../lib/authz";
import type { Role } from "../../../lib/auth";
import { withPgClient } from "../../../lib/db/client";

jest.mock("../../../lib/db/client", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

const clientModule = jest.requireMock("../../../lib/db/client") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};

const query = clientModule.__query;

describe("authz.requireAccess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

    await expect(requireAccess(context, "admin.jobs", "read")).resolves.toBeUndefined();
    expect(query).toHaveBeenCalled();
  });

  it("denies access when policy denies", async () => {
    query.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ allowed: false }],
    });

    await expect(
      requireAccess(context, "admin.jobs", "read")
    ).rejects.toEqual({ status: 403, message: "Forbidden" });
  });

  it("falls back to default roles when no policy row exists", async () => {
    query.mockResolvedValueOnce({
      rowCount: 0,
      rows: [],
    });

    await expect(requireAccess(context, "admin.jobs", "read")).resolves.toBeUndefined();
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
    ).rejects.toEqual({ status: 403, message: "Forbidden" });
  });
});

describe("authz.logAudit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

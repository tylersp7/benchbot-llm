import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/send-email";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

jest.mock("@/lib/server/auth", () => ({
  __esModule: true,
  authenticateApiRequest: jest.fn(() => ({
    orgId: "org_123",
    userId: "user_123",
    role: "ADMIN",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("@/lib/server/authz", () => ({
  __esModule: true,
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("node-fetch", () => jest.fn());

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

describe("API /send-email", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.RESEND_API_KEY = "re_test_key";
    // @ts-expect-error
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "email_123" }),
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("sends an email and records audit when payload is valid", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        to: "user@example.com",
        report: {
          client_name: "Acme",
          metrics: {},
        },
      },
    });

    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(200);
    expect(mockAuth).toHaveBeenCalled();
    expect(mockRequireAccess).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_123" }),
      "report",
      "download",
      expect.objectContaining({
        fallbackRoles: expect.arrayContaining(["ADMIN"]),
      })
    );
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: "org_123",
        userId: "user_123",
        action: "report.email",
        meta: expect.objectContaining({ to: "user@example.com" }),
      })
    );
  });

  it("rejects requests without authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "POST",
      body: { to: "user@example.com", report: {} },
    });

    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(401);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});

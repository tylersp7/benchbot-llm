import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/accuracy/summary";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess } from "../../../lib/server/authz";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
}));

// Mock database client
const mockQuery = jest.fn();
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;

describe("/api/accuracy/summary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_viewer",
      orgId: "org_accuracy",
      role: "VIEWER",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockQuery.mockResolvedValue({
      rows: [],
    });
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
      query: { metric: "leads" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("requires authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "leads" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("requires policy access to forecast.read", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "leads" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    expect(mockRequireAccess).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_accuracy" }),
      "forecast",
      "read",
      { fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"] }
    );
  });

  it("SECURITY: uses authenticated user's orgId instead of query param", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const { req, res } = createMocks({
      method: "GET",
      query: {
        metric: "leads",
        orgId: "org_attacker", // Should be IGNORED
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);

    // Verify query uses authenticated orgId, not query param
    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining([
        "leads",
        8,
        "org_accuracy", // From mockAuth, NOT from query param
      ])
    );
  });

  it("validates metric parameter", async () => {
    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "invalid_metric" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });

  it("returns empty array when no data exists", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "leads" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const response = JSON.parse(res._getData());
    expect(response.points).toEqual([]);
    expect(response.count).toBe(0);
  });
});

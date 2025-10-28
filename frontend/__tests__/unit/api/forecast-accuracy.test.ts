import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/forecast/accuracy";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";
import { processForecastAccuracy } from "../../../lib/ingest/accuracy";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("../../../lib/ingest/accuracy", () => ({
  processForecastAccuracy: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;
const mockProcess = processForecastAccuracy as jest.Mock;

describe("/api/forecast/accuracy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_admin",
      orgId: "org_789",
      role: "ADMIN",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("POST");
  });

  it("requires authentication", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("requires ADMIN or OWNER role", async () => {
    mockAuth.mockResolvedValueOnce({
      userId: "user_viewer",
      orgId: "org_789",
      role: "VIEWER",
    });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    // Should still call mockAuth with required roles
    expect(mockAuth).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
  });

  it("requires policy access to forecast.write", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    const [accessCtx, resource, action, options] = mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(expect.objectContaining({ orgId: "org_789" }));
    expect(resource).toBe("forecast");
    expect(action).toBe("write");
    if (options?.fallbackRoles) {
      expect(Array.isArray(options.fallbackRoles)).toBe(true);
    }
  });

  it("successfully processes forecast accuracy and logs audit", async () => {
    mockProcess.mockResolvedValueOnce({
      samplesProcessed: 42,
      forecastRunsAnalyzed: 10,
      metricsComputed: ["leads", "conversions"],
    });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockProcess).toHaveBeenCalled();

    expect(mockLogAudit).toHaveBeenCalledWith({
      orgId: "org_789",
      userId: "user_admin",
      action: "forecast.accuracy.process",
      resource: "forecast",
      meta: {
        samplesProcessed: 42,
      },
    });

    const response = JSON.parse(res._getData());
    expect(response.samplesProcessed).toBe(42);
    expect(response.forecastRunsAnalyzed).toBe(10);
  });

  it("handles processing errors gracefully", async () => {
    mockProcess.mockRejectedValueOnce(
      new Error("Failed to compute CRPS metrics")
    );

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Forecast accuracy job failed",
    });

    // Should not log audit on failure
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("handles result without samplesProcessed field", async () => {
    mockProcess.mockResolvedValueOnce({
      // Missing samplesProcessed
      forecastRunsAnalyzed: 5,
    });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        meta: {
          samplesProcessed: null, // Should default to null
        },
      })
    );
  });

  it("logs audit even with empty result", async () => {
    mockProcess.mockResolvedValueOnce({});

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockLogAudit).toHaveBeenCalledWith({
      orgId: "org_789",
      userId: "user_admin",
      action: "forecast.accuracy.process",
      resource: "forecast",
      meta: {
        samplesProcessed: null,
      },
    });
  });
});

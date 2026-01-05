import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/external/signals";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";
import { saveExternalSignals } from "../../../lib/external/signals-db";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("../../../lib/external/signals-db", () => ({
  saveExternalSignals: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;
const mockSave = saveExternalSignals as jest.Mock;

describe("/api/external/signals", () => {
  const validPayload = {
    source: "gtrends",
    weekEnd: "2025-01-26",
    signals: [
      {
        metric: "search_volume" as const,
        label: "Brand Interest",
        value: 0.75,
        changeWk: 0.05,
        reliability: "high" as const,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({
      userId: "user_analyst",
      orgId: "org_signals",
      role: "ANALYST",
    });
    mockRequireAccess.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
    mockSave.mockResolvedValue({ success: true });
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
      body: validPayload,
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });

  it("requires policy access to external.write", async () => {
    mockRequireAccess.mockRejectedValueOnce({
      status: 403,
      message: "Forbidden",
    });

    const { req, res } = createMocks({
      method: "POST",
      body: validPayload,
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(403);
    const [accessCtx, resource, action, options] =
      mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(
      expect.objectContaining({ orgId: "org_signals" })
    );
    expect(resource).toBe("external");
    expect(action).toBe("write");
    if (options?.fallbackRoles) {
      expect(Array.isArray(options.fallbackRoles)).toBe(true);
    }
  });

  it("validates source is required", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        weekEnd: "2025-01-26",
        signals: [{ metric: "search_volume", label: "Test", value: 0.5 }],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "source is required",
    });
  });

  it("validates weekEnd is required", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        source: "gtrends",
        signals: [{ metric: "search_volume", label: "Test", value: 0.5 }],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "weekEnd is required",
    });
  });

  it("validates signals array is required", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        source: "gtrends",
        weekEnd: "2025-01-26",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "signals array is required",
    });
  });

  it("validates signals array is not empty", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        source: "gtrends",
        weekEnd: "2025-01-26",
        signals: [],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "signals array is required",
    });
  });

  it("successfully saves signals and logs audit", async () => {
    mockSave.mockResolvedValueOnce({ signalIds: ["sig_1", "sig_2"] });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        ...validPayload,
        reportId: "report_123",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: "org_signals",
        userId: "user_analyst",
        source: "gtrends",
        weekEnd: "2025-01-26",
        signals: expect.arrayContaining([
          expect.objectContaining({
            metric: "search_volume",
            label: "Brand Interest",
            value: 0.75,
          }),
        ]),
        reportId: "report_123",
      })
    );

    expect(mockLogAudit).toHaveBeenCalledWith({
      orgId: "org_signals",
      userId: "user_analyst",
      action: "external.signals.ingest",
      resource: "external",
      refId: "gtrends:2025-01-26",
      meta: {
        source: "gtrends",
        signalsCount: 1,
        reportId: "report_123",
      },
    });
  });

  it("handles term set payload correctly", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        ...validPayload,
        termSet: {
          kind: "brand",
          terms: ["Nike", "Adidas"],
          geo: "US",
          categoryLabel: "Sportswear",
        },
      },
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        termSet: {
          kind: "brand",
          terms: ["Nike", "Adidas"],
          geo: "US",
          categoryLabel: "Sportswear",
        },
      })
    );
  });

  it("handles series data correctly", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        ...validPayload,
        series: [
          { ts: "2025-01-19", value: 0.65 },
          { ts: "2025-01-26", value: 0.75 },
        ],
      },
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        series: [
          { ts: "2025-01-19", value: 0.65 },
          { ts: "2025-01-26", value: 0.75 },
        ],
      })
    );
  });

  it("handles annotations correctly", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        ...validPayload,
        annotations: ["Seasonal spike detected", "Data quality: high"],
      },
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        annotations: ["Seasonal spike detected", "Data quality: high"],
      })
    );
  });

  it("normalizes null signal values", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        source: "wikipedia",
        weekEnd: "2025-01-26",
        signals: [
          {
            metric: "pageviews",
            label: "Brand Awareness",
            value: null,
            changeWk: NaN,
          },
        ],
      },
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signals: [
          expect.objectContaining({
            value: null,
            changeWk: null,
          }),
        ],
      })
    );
  });

  it("handles ingestion errors gracefully", async () => {
    mockSave.mockRejectedValueOnce(new Error("Database write failed"));

    const { req, res } = createMocks({
      method: "POST",
      body: validPayload,
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Failed to persist external signals",
    });

    // Should not log audit on failure
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("ignores invalid termSet formats", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        ...validPayload,
        termSet: {
          kind: "invalid_kind", // Not 'brand' or 'category'
          terms: ["test"],
        },
      },
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        termSet: undefined, // Should be ignored
      })
    );
  });

  it("handles missing optional fields", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: validPayload, // Only required fields
    });

    await handler(req, res);

    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        termSet: undefined,
        params: undefined,
        rawSample: undefined,
        series: undefined,
        annotations: undefined,
        reportId: undefined,
      })
    );
  });
});

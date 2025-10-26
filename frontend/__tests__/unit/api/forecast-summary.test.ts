/**
 * Tests for Forecast Summary API Endpoint
 *
 * Tests /api/forecast/summary with:
 * - Model selection logic
 * - Explainability features
 * - Authentication/authorization
 * - Input validation
 */

import { NextApiRequest, NextApiResponse } from "next";
import handler from "@/pages/api/forecast/summary";

// Mock dependencies
jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("@/lib/server/authz", () => ({
  requireAccess: jest.fn(),
}));

import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";

const mockAuthenticateApiRequest = authenticateApiRequest as jest.MockedFunction<
  typeof authenticateApiRequest
>;
const mockRequireAccess = requireAccess as jest.MockedFunction<typeof requireAccess>;

describe("POST /api/forecast/summary", () => {
  let req: Partial<NextApiRequest>;
  let res: Partial<NextApiResponse>;
  let jsonMock: jest.Mock;
  let statusMock: jest.Mock;

  beforeEach(() => {
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });

    req = {
      method: "POST",
      body: {},
    };

    res = {
      status: statusMock,
      setHeader: jest.fn(),
    };

    // Default: successful authentication
    mockAuthenticateApiRequest.mockResolvedValue({
      userId: "user_123",
      orgId: "org_abc",
      role: "ANALYST",
    });

    mockRequireAccess.mockResolvedValue(undefined);

    jest.clearAllMocks();
  });

  describe("Authentication & Authorization", () => {
    test("requires authentication", async () => {
      mockAuthenticateApiRequest.mockRejectedValue({
        status: 401,
        message: "Unauthorized",
      });

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith({ error: "Unauthorized" });
    });

    test("requires forecast:read access", async () => {
      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRequireAccess).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "user_123", orgId: "org_abc" }),
        "forecast",
        "read",
        { fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"] }
      );
    });

    test("rejects unauthorized users", async () => {
      mockRequireAccess.mockRejectedValue({
        status: 403,
        message: "Forbidden",
      });

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith({ error: "Forbidden" });
    });
  });

  describe("Input Validation", () => {
    test("rejects missing series", async () => {
      req.body = { metric: "conversions" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(400);
      expect(jsonMock).toHaveBeenCalledWith({
        error: expect.stringContaining("series must be non-empty array"),
      });
    });

    test("rejects empty series", async () => {
      req.body = { series: [], metric: "conversions" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(400);
    });

    test("rejects non-array series", async () => {
      req.body = { series: "not-an-array", metric: "conversions" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(400);
    });
  });

  describe("Model Selection", () => {
    test("selects MovingAverage for continuous series", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model_used: "MovingAverage",
          metadata: expect.objectContaining({
            is_intermittent: false,
          }),
        })
      );
    });

    test("selects Croston for moderately intermittent series", async () => {
      req.body = {
        series: [100, 0, 0, 150, 0, 200, 0],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model_used: "Croston",
          metadata: expect.objectContaining({
            is_intermittent: true,
          }),
        })
      );
    });

    test("selects SBA for highly intermittent series", async () => {
      req.body = {
        series: [100, 0, 0, 0, 0, 150, 0, 0, 0, 0],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          model_used: "SBA",
          metadata: expect.objectContaining({
            is_intermittent: true,
            zero_rate: expect.any(Number),
          }),
        })
      );
    });
  });

  describe("Explainability Features", () => {
    test("provides trend reasoning", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          trend_reason: expect.any(String),
        })
      );

      const response = jsonMock.mock.calls[0][0];
      expect(response.trend_reason.length).toBeGreaterThan(0);
      expect(response.trend_reason).toMatch(/increasing/i);
    });

    test("provides seasonality comment", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150, 100, 110, 120, 130, 140, 150, 100, 110, 120, 130, 140, 150, 100, 110, 120],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          seasonality_comment: expect.stringContaining("Weekly seasonality detected"),
        })
      );
    });

    test("includes data quality metrics", async () => {
      req.body = {
        series: [100, 0, 0, 150, 0, 200],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data_quality: expect.objectContaining({
            score: expect.any(Number),
            missingness: expect.any(Number),
            variance: expect.any(Number),
            sampleSize: expect.any(Number),
            zeroRate: expect.any(Number),
            isIntermittent: expect.any(Boolean),
          }),
        })
      );

      const response = jsonMock.mock.calls[0][0];
      expect(response.data_quality.score).toBeLessThan(1);
      expect(response.data_quality.isIntermittent).toBe(true);
    });

    test("provides confidence intervals", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          confidence_interval: expect.arrayContaining([
            expect.any(Number),
            expect.any(Number),
          ]),
        })
      );

      const response = jsonMock.mock.calls[0][0];
      const [p10, p90] = response.confidence_interval;
      expect(p10).toBeLessThanOrEqual(p90);
    });

    test("returns forecast points array", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.forecast_points).toHaveLength(7);
      response.forecast_points.forEach((val: number) => {
        expect(typeof val).toBe("number");
        expect(val).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe("Horizon Configuration", () => {
    test("defaults to 7 days if not specified", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.horizon_days).toBe(7);
      expect(response.forecast_points).toHaveLength(7);
    });

    test("accepts custom horizon", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 14,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.horizon_days).toBe(14);
      expect(response.forecast_points).toHaveLength(14);
    });
  });

  describe("HTTP Methods", () => {
    test("rejects GET requests", async () => {
      req.method = "GET";

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(res.setHeader).toHaveBeenCalledWith("Allow", "POST");
      expect(statusMock).toHaveBeenCalledWith(405);
      expect(jsonMock).toHaveBeenCalledWith({ error: "Method not allowed" });
    });

    test("rejects PUT requests", async () => {
      req.method = "PUT";

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(405);
    });
  });

  describe("Ensemble Models (Phase 2)", () => {
    test("uses ensemble when use_ensemble=true", async () => {
      req.body = {
        series: [100, 0, 0, 150, 0, 200, 0], // Intermittent series
        metric: "conversions",
        horizon_days: 7,
        use_ensemble: true,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      const response = jsonMock.mock.calls[0][0];
      expect(response.model_used).toBe("Ensemble");
      expect(response.metadata.ensemble_weights).toBeDefined();
      expect(typeof response.metadata.ensemble_weights).toBe("object");
    });

    test("ensemble provides weighted model contributions", async () => {
      req.body = {
        series: [100, 0, 0, 150, 0, 200, 0],
        metric: "conversions",
        horizon_days: 7,
        use_ensemble: true,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      const weights = response.metadata.ensemble_weights;

      // Check weights sum to 1 (approximately)
      const weightSum = Object.values(weights).reduce(
        (sum: number, w: number) => sum + w,
        0
      );
      expect(weightSum).toBeCloseTo(1.0, 1);
    });

    test("ensemble for continuous series uses moving average", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
        use_ensemble: true,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.model_used).toBe("Ensemble");
      expect(response.forecast_points).toHaveLength(7);
    });
  });

  describe("Data Augmentation (Phase 2)", () => {
    test("applies noise augmentation when requested", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
        augment_policy: "noise",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(200);
      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.augmentation_policy).toBe("noise");
    });

    test("applies bootstrap augmentation when requested", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
        augment_policy: "bootstrap",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.augmentation_policy).toBe("bootstrap");
    });

    test("applies jitter augmentation when requested", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
        augment_policy: "jitter",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.augmentation_policy).toBe("jitter");
    });

    test("defaults to no augmentation", async () => {
      req.body = {
        series: [100, 110, 120, 130, 140, 150],
        metric: "conversions",
        horizon_days: 7,
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.metadata.augmentation_policy).toBeUndefined();
    });

    test("combines ensemble with augmentation", async () => {
      req.body = {
        series: [100, 0, 0, 150, 0, 200, 0],
        metric: "conversions",
        horizon_days: 7,
        use_ensemble: true,
        augment_policy: "noise",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.model_used).toBe("Ensemble");
      expect(response.metadata.augmentation_policy).toBe("noise");
      expect(response.metadata.ensemble_weights).toBeDefined();
    });
  });

  describe("Error Handling", () => {
    test("handles internal errors gracefully", async () => {
      // Force an error by providing invalid data that will crash processing
      req.body = {
        series: [NaN, undefined, null],
        metric: "conversions",
      };

      await handler(req as NextApiRequest, res as NextApiResponse);

      // Should either validate and return 400, or catch error and return 500
      expect(statusMock).toHaveBeenCalledWith(expect.any(Number));
      expect([400, 500]).toContain(statusMock.mock.calls[0][0]);
    });
  });
});

/**
 * Tests for Forecast Retraining Cron Endpoint
 *
 * Tests /api/cron/forecast-retrain with:
 * - Cron authentication
 * - Trigger type handling
 * - Augmentation policy support
 * - Org-specific retraining
 * - Batch processing
 * - Error handling
 */

import { NextApiRequest, NextApiResponse } from "next";
import handler from "@/pages/api/cron/forecast-retrain";

// Mock dependencies
jest.mock("@/lib/cron-middleware", () => ({
  validateCronRequest: jest.fn(),
}));

jest.mock("@/lib/server/forecast-retraining", () => ({
  retrainAllActiveSeries: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(callback => callback(mockPgClient)),
}));

import { validateCronRequest } from "@/lib/cron-middleware";
import { retrainAllActiveSeries } from "@/lib/server/forecast-retraining";

const mockValidateCronRequest = validateCronRequest as jest.MockedFunction<
  typeof validateCronRequest
>;
const mockRetrainAllActiveSeries =
  retrainAllActiveSeries as jest.MockedFunction<typeof retrainAllActiveSeries>;

// Mock PostgreSQL client
const mockPgClient = {
  query: jest.fn(),
};

describe("POST /api/cron/forecast-retrain", () => {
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

    // Default: valid cron token
    mockValidateCronRequest.mockReturnValue(undefined);

    // Default: successful retraining
    mockRetrainAllActiveSeries.mockResolvedValue([
      {
        org_id: "org_123",
        campaign_id: "campaign_1",
        metric: "conversions",
        previous_model: "MovingAverage",
        new_model: "Croston",
        previous_mae: 50,
        new_mae: 35,
        improvement_percent: 30,
        data_quality_score: 0.75,
        sample_size: 30,
        trigger: "scheduled_daily",
        switched: true,
        notes: "Improved",
      },
    ]);

    // Default: active orgs
    mockPgClient.query.mockResolvedValue({
      rows: [{ org_id: "org_123" }, { org_id: "org_456" }],
    });

    jest.clearAllMocks();
  });

  describe("Authentication", () => {
    test("requires valid cron token", async () => {
      mockValidateCronRequest.mockImplementation(() => {
        throw { status: 401, message: "Unauthorized" };
      });

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(401);
      expect(jsonMock).toHaveBeenCalledWith({ error: "Unauthorized" });
    });

    test("allows valid cron token", async () => {
      mockValidateCronRequest.mockReturnValue(undefined);

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockValidateCronRequest).toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(200);
    });
  });

  describe("Trigger Types", () => {
    test("defaults to scheduled_daily trigger", async () => {
      req.body = {};

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        "scheduled_daily",
        "none"
      );
    });

    test("accepts custom trigger type", async () => {
      req.body = { trigger: "scheduled_weekly" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        "scheduled_weekly",
        "none"
      );

      const response = jsonMock.mock.calls[0][0];
      expect(response.trigger).toBe("scheduled_weekly");
    });

    test("supports manual trigger", async () => {
      req.body = { trigger: "manual" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        "manual",
        "none"
      );
    });
  });

  describe("Augmentation Policies", () => {
    test("defaults to no augmentation", async () => {
      req.body = {};

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        "none"
      );
    });

    test("accepts noise augmentation", async () => {
      req.body = { augment_policy: "noise" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        "noise"
      );
    });

    test("accepts bootstrap augmentation", async () => {
      req.body = { augment_policy: "bootstrap" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        "bootstrap"
      );
    });

    test("accepts jitter augmentation", async () => {
      req.body = { augment_policy: "jitter" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        "jitter"
      );
    });
  });

  describe("Org-Specific Retraining", () => {
    test("retrains all active orgs by default", async () => {
      req.body = {};

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.orgs_processed).toBe(2); // org_123 and org_456
    });

    test("retrains specific org when org_id provided", async () => {
      req.body = { org_id: "org_specific" };

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(mockRetrainAllActiveSeries).toHaveBeenCalledWith(
        "org_specific",
        expect.any(String),
        expect.any(String)
      );
    });

    test("handles no active orgs gracefully", async () => {
      mockPgClient.query.mockResolvedValue({
        rows: [],
      });

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.success).toBe(true);
      expect(response.orgs_processed).toBe(0);
      expect(response.series_retrained).toBe(0);
    });
  });

  describe("Batch Processing", () => {
    test("tracks total improvements across all orgs", async () => {
      mockRetrainAllActiveSeries
        .mockResolvedValueOnce([
          {
            org_id: "org_123",
            campaign_id: "campaign_1",
            metric: "conversions",
            previous_model: "MovingAverage",
            new_model: "Croston",
            previous_mae: 50,
            new_mae: 35,
            improvement_percent: 30,
            data_quality_score: 0.75,
            sample_size: 30,
            trigger: "scheduled_daily",
            switched: true,
            notes: "Improved",
          },
          {
            org_id: "org_123",
            campaign_id: "campaign_2",
            metric: "clicks",
            previous_model: "SBA",
            new_model: "SBA",
            previous_mae: 40,
            new_mae: 45,
            improvement_percent: -12.5, // Regression
            data_quality_score: 0.65,
            sample_size: 25,
            trigger: "scheduled_daily",
            switched: false,
            notes: "No improvement",
          },
        ])
        .mockResolvedValueOnce([
          {
            org_id: "org_456",
            campaign_id: "campaign_3",
            metric: "conversions",
            previous_model: "Croston",
            new_model: "SBA",
            previous_mae: 60,
            new_mae: 50,
            improvement_percent: 16.7,
            data_quality_score: 0.8,
            sample_size: 35,
            trigger: "scheduled_daily",
            switched: true,
            notes: "Improved",
          },
        ]);

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.series_retrained).toBe(3);
      expect(response.total_improvements).toBe(2); // Only positive improvements
      expect(response.average_mae_improvement).toBeCloseTo(
        (30 - 12.5 + 16.7) / 3
      );
    });

    test("calculates duration correctly", async () => {
      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.duration_ms).toBeGreaterThanOrEqual(0);
    });
  });

  describe("Error Handling", () => {
    test("continues processing orgs when one fails", async () => {
      mockRetrainAllActiveSeries
        .mockRejectedValueOnce(new Error("Database connection lost"))
        .mockResolvedValueOnce([
          {
            org_id: "org_456",
            campaign_id: "campaign_1",
            metric: "conversions",
            previous_model: "MovingAverage",
            new_model: "Croston",
            previous_mae: 50,
            new_mae: 35,
            improvement_percent: 30,
            data_quality_score: 0.75,
            sample_size: 30,
            trigger: "scheduled_daily",
            switched: true,
            notes: "Improved",
          },
        ]);

      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];
      expect(response.success).toBe(true);
      expect(response.series_retrained).toBe(1); // Only org_456 succeeded
      expect(response.errors.length).toBe(1);
      expect(response.errors[0]).toContain("org_123");
    });

    test("handles internal errors gracefully", async () => {
      mockRetrainAllActiveSeries.mockRejectedValue(
        new Error("Unexpected error")
      );

      // Trigger error by rejecting all org queries
      mockPgClient.query.mockRejectedValue(new Error("Database error"));

      await handler(req as NextApiRequest, res as NextApiResponse);

      expect(statusMock).toHaveBeenCalledWith(500);
      expect(jsonMock).toHaveBeenCalledWith({
        error: expect.stringContaining("Database error"),
      });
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

  describe("Response Format", () => {
    test("returns comprehensive response on success", async () => {
      await handler(req as NextApiRequest, res as NextApiResponse);

      const response = jsonMock.mock.calls[0][0];

      expect(response).toMatchObject({
        success: true,
        trigger: expect.any(String),
        orgs_processed: expect.any(Number),
        series_retrained: expect.any(Number),
        total_improvements: expect.any(Number),
        average_mae_improvement: expect.any(Number),
        errors: expect.any(Array),
        duration_ms: expect.any(Number),
      });
    });
  });
});

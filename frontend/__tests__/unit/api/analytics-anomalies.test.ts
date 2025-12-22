import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/analytics/anomalies";
import { getAuth } from "@clerk/nextjs/server";
import {
  runAnomalyDetection,
  loadRecentAnomalies,
} from "../../../lib/server/anomaly-detection";
import { trackServerEvent } from "../../../lib/analytics";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("../../../lib/server/anomaly-detection", () => ({
  runAnomalyDetection: jest.fn(),
  loadRecentAnomalies: jest.fn(),
}));

jest.mock("../../../lib/analytics", () => ({
  trackServerEvent: jest.fn(),
}));

const mockGetAuth = getAuth as jest.Mock;
const mockRunAnomalyDetection = runAnomalyDetection as jest.Mock;
const mockLoadRecentAnomalies = loadRecentAnomalies as jest.Mock;
const mockTrackServerEvent = trackServerEvent as jest.Mock;

describe("/api/analytics/anomalies", () => {
  const mockAnomalies = [
    {
      metric: "spend",
      date: "2025-12-20",
      value: 1500,
      expectedValue: 1000,
      deviation: 50,
      anomalyType: "spike",
      severity: "warning",
      score: 75,
      algorithm: "z_score",
    },
    {
      metric: "conversions",
      date: "2025-12-19",
      value: 10,
      expectedValue: 50,
      deviation: -80,
      anomalyType: "drop",
      severity: "critical",
      score: 90,
      algorithm: "iqr",
    },
    {
      metric: "clicks",
      date: "2025-12-18",
      value: 500,
      expectedValue: 400,
      deviation: 25,
      anomalyType: "outlier",
      severity: "info",
      score: 45,
      algorithm: "moving_average",
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({
      userId: "user_test",
      orgId: "org_test",
    });
    mockLoadRecentAnomalies.mockResolvedValue(mockAnomalies);
    mockRunAnomalyDetection.mockResolvedValue([
      { metric: "spend", anomalies: mockAnomalies.slice(0, 1) },
    ]);
  });

  describe("GET requests", () => {
    it("returns 401 when not authenticated", async () => {
      mockGetAuth.mockReturnValue({ userId: null, orgId: null });

      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
    });

    it("fetches anomalies successfully", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.anomalies).toHaveLength(3);
      expect(data.data.summary).toEqual({
        critical: 1,
        warning: 1,
        info: 1,
        total: 3,
      });
    });

    it("filters by severity", async () => {
      const { req, res } = createMocks({
        method: "GET",
        query: { severity: "critical" },
      });

      await handler(req, res);

      expect(mockLoadRecentAnomalies).toHaveBeenCalledWith("org_test", {
        metric: undefined,
        severity: "critical",
        limit: 50,
      });
    });

    it("filters by metric", async () => {
      const { req, res } = createMocks({
        method: "GET",
        query: { metric: "spend" },
      });

      await handler(req, res);

      expect(mockLoadRecentAnomalies).toHaveBeenCalledWith("org_test", {
        metric: "spend",
        severity: undefined,
        limit: 50,
      });
    });

    it("respects limit parameter", async () => {
      const { req, res } = createMocks({
        method: "GET",
        query: { limit: "10" },
      });

      await handler(req, res);

      expect(mockLoadRecentAnomalies).toHaveBeenCalledWith("org_test", {
        metric: undefined,
        severity: undefined,
        limit: 10,
      });
    });

    it("tracks view event", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(mockTrackServerEvent).toHaveBeenCalledWith("anomalies_viewed", {
        orgId: "org_test",
        anomalyCount: 3,
      });
    });

    it("handles errors gracefully", async () => {
      mockLoadRecentAnomalies.mockRejectedValue(new Error("Database error"));

      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to fetch anomalies",
      });
    });
  });

  describe("POST requests", () => {
    it("runs anomaly detection with default settings", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {},
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockRunAnomalyDetection).toHaveBeenCalledWith("org_test", {
        metrics: undefined,
        config: { sensitivityLevel: "medium" },
        saveResults: true,
      });
    });

    it("runs anomaly detection with custom metrics", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          metrics: ["spend", "conversions"],
          sensitivity: "high",
        },
      });

      await handler(req, res);

      expect(mockRunAnomalyDetection).toHaveBeenCalledWith("org_test", {
        metrics: ["spend", "conversions"],
        config: { sensitivityLevel: "high" },
        saveResults: true,
      });
    });

    it("returns detection summary", async () => {
      mockRunAnomalyDetection.mockResolvedValue([
        {
          metric: "spend",
          anomalies: [
            { ...mockAnomalies[0], severity: "critical" },
            { ...mockAnomalies[1], severity: "critical" },
          ],
        },
        { metric: "clicks", anomalies: [mockAnomalies[2]] },
      ]);

      const { req, res } = createMocks({
        method: "POST",
        body: { sensitivity: "high" },
      });

      await handler(req, res);

      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.summary).toEqual({
        metricsAnalyzed: 2,
        totalAnomalies: 3,
        criticalCount: 2,
      });
    });

    it("tracks detection run event", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {},
      });

      await handler(req, res);

      expect(mockTrackServerEvent).toHaveBeenCalledWith(
        "anomaly_detection_run",
        expect.objectContaining({
          orgId: "org_test",
          metricsAnalyzed: 1,
        })
      );
    });

    it("handles detection errors", async () => {
      mockRunAnomalyDetection.mockRejectedValue(new Error("Detection failed"));

      const { req, res } = createMocks({
        method: "POST",
        body: {},
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Anomaly detection failed",
      });
    });
  });

  describe("unsupported methods", () => {
    it("rejects PUT requests", async () => {
      const { req, res } = createMocks({ method: "PUT" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toEqual(["GET", "POST"]);
    });

    it("rejects DELETE requests", async () => {
      const { req, res } = createMocks({ method: "DELETE" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });
});

/**
 * Unit Tests: Accuracy Summary API (Spec #4)
 *
 * REASONING:
 * Tests the accuracy summary API route for correct data aggregation,
 * badge classification, and error handling.
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import handler from "../../../pages/api/accuracy/summary";

// Mock database client
jest.mock("../../../lib/db/client", () => ({
  withPgClient: jest.fn((callback) => {
    const mockClient = {
      query: jest.fn(),
    };
    return callback(mockClient);
  }),
}));

import { withPgClient } from "../../../lib/db/client";

describe("GET /api/accuracy/summary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 405 for non-GET requests", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Method not allowed",
    });
  });

  it("validates metric parameter", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "invalid_metric" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData()).error).toContain("Invalid metric");
  });

  it("validates window parameter", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "999" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData()).error).toContain("Invalid window");
  });

  it("returns empty response when no samples exist", async () => {
    const mockQuery = jest.fn().mockResolvedValue({ rows: [] });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.count).toBe(0);
    expect(data.points).toEqual([]);
    expect(data.badge).toBe("unknown");
  });

  it("returns accuracy data with good badge for strong performance", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-01"), smape: 0.15, interval_coverage: 0.85 },
      { computed_at: new Date("2025-01-02"), smape: 0.12, interval_coverage: 0.88 },
      { computed_at: new Date("2025-01-03"), smape: 0.18, interval_coverage: 0.82 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    expect(data.metric).toBe("leads");
    expect(data.count).toBe(3);
    expect(data.badge).toBe("good"); // sMAPE < 20%, coverage 70-95%
    expect(data.averageSmape).toBeCloseTo(15, 0); // (15 + 12 + 18) / 3
    expect(data.averageCoverage).toBeCloseTo(85, 0); // (85 + 88 + 82) / 3
  });

  it("returns fair badge for moderate performance", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-01"), smape: 0.25, interval_coverage: 0.75 },
      { computed_at: new Date("2025-01-02"), smape: 0.30, interval_coverage: 0.72 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "conversions", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    expect(data.badge).toBe("fair"); // sMAPE 20-40%, coverage >= 60%
  });

  it("returns poor badge for weak performance", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-01"), smape: 0.50, interval_coverage: 0.50 },
      { computed_at: new Date("2025-01-02"), smape: 0.60, interval_coverage: 0.45 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "spend", window: "4" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    expect(data.badge).toBe("poor"); // sMAPE > 40%, coverage < 60%
  });

  it("handles null values gracefully", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-01"), smape: 0.15, interval_coverage: null },
      { computed_at: new Date("2025-01-02"), smape: null, interval_coverage: 0.80 },
      { computed_at: new Date("2025-01-03"), smape: 0.20, interval_coverage: 0.85 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    expect(data.count).toBe(3);
    // Averages should only include non-null values
    expect(data.averageSmape).toBeCloseTo(17.5, 0); // (15 + 20) / 2
    expect(data.averageCoverage).toBeCloseTo(82.5, 0); // (80 + 85) / 2
  });

  it("returns points in chronological order (oldest to newest)", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-03"), smape: 0.18, interval_coverage: 0.82 },
      { computed_at: new Date("2025-01-02"), smape: 0.12, interval_coverage: 0.88 },
      { computed_at: new Date("2025-01-01"), smape: 0.15, interval_coverage: 0.85 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    // Should be reversed to chronological order
    expect(new Date(data.points[0].computedAt)).toEqual(new Date("2025-01-01"));
    expect(new Date(data.points[1].computedAt)).toEqual(new Date("2025-01-02"));
    expect(new Date(data.points[2].computedAt)).toEqual(new Date("2025-01-03"));
  });

  it("converts decimal values to percentages", async () => {
    const mockData = [
      { computed_at: new Date("2025-01-01"), smape: 0.1234, interval_coverage: 0.8567 },
    ];

    const mockQuery = jest.fn().mockResolvedValue({ rows: mockData });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());

    // Values should be converted to percentages
    expect(data.points[0].smape).toBeCloseTo(12.34, 2);
    expect(data.points[0].coverage).toBeCloseTo(85.67, 2);
  });

  it("respects orgId filter when provided", async () => {
    const mockQuery = jest.fn().mockResolvedValue({ rows: [] });
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback({ query: mockQuery })
    );

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
      query: { metric: "leads", window: "8", orgId: "org_123" },
    });

    await handler(req, res);

    // Verify SQL query includes orgId filter
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("AND fr.org_id = $3"),
      expect.arrayContaining(["leads", 8, "org_123"])
    );
  });
});

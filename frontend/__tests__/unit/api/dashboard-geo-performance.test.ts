import handler from "../../../pages/api/dashboard/geo-performance";
import { createMocks } from "node-mocks-http";

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

jest.mock("@/lib/logger", () => ({
  createLogger: jest.fn(() => ({
    setContext: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  })),
}));

import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";

describe("/api/dashboard/geo-performance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticateApiRequest as jest.Mock).mockResolvedValue({
      orgId: "org_1",
      userId: "user_1",
    });
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({ method: "POST" });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(405);
  });

  it("returns sample data when no geo column exists", async () => {
    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      return fn({
        query: jest.fn().mockResolvedValue({ rows: [] }), // No geo column found
      });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.ok).toBe(true);
    expect(body.isSampleData).toBe(true);
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data[0]).toHaveProperty("code");
    expect(body.data[0]).toHaveProperty("name");
    expect(body.data[0]).toHaveProperty("leads");
    expect(body.data[0]).toHaveProperty("spend");
    expect(body.data[0]).toHaveProperty("costPerLead");
    expect(body.data[0]).toHaveProperty("roas");
  });

  it("returns real data when geo column exists", async () => {
    const mockGeoData = [
      {
        region: "CA",
        leads: "100",
        spend: "1500",
        conversions: "100",
        revenue: "5000",
      },
      {
        region: "TX",
        leads: "80",
        spend: "1200",
        conversions: "80",
        revenue: "4000",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] }) // Geo column check
        .mockResolvedValueOnce({ rows: mockGeoData }); // Actual geo data
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.ok).toBe(true);
    expect(body.isSampleData).toBe(false);
    expect(body.data).toHaveLength(2);
    expect(body.data[0].code).toBe("CA");
    expect(body.data[0].name).toBe("California");
    expect(body.data[0].leads).toBe(100);
  });

  it("accepts days query parameter", async () => {
    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      return fn({
        query: jest.fn().mockResolvedValue({ rows: [] }),
      });
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { days: "60" },
    });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
  });

  it("accepts metric query parameter", async () => {
    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      return fn({
        query: jest.fn().mockResolvedValue({ rows: [] }),
      });
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { metric: "roas" },
    });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
  });

  it("calculates costPerLead correctly", async () => {
    const mockGeoData = [
      {
        region: "FL",
        leads: "50",
        spend: "1000",
        conversions: "50",
        revenue: "3000",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].costPerLead).toBe(20); // 1000 / 50 = 20
  });

  it("calculates ROAS correctly", async () => {
    const mockGeoData = [
      {
        region: "NY",
        leads: "40",
        spend: "800",
        conversions: "40",
        revenue: "2400",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].roas).toBe(3); // 2400 / 800 = 3
  });

  it("handles zero leads gracefully", async () => {
    const mockGeoData = [
      {
        region: "WY",
        leads: "0",
        spend: "100",
        conversions: "0",
        revenue: "0",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].costPerLead).toBe(0); // Should not divide by zero
  });

  it("handles zero spend gracefully", async () => {
    const mockGeoData = [
      {
        region: "MT",
        leads: "10",
        spend: "0",
        conversions: "10",
        revenue: "500",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].roas).toBe(0); // Should not divide by zero
  });

  it("maps state names from codes", async () => {
    const mockGeoData = [
      {
        region: "CA",
        leads: "10",
        spend: "100",
        conversions: "10",
        revenue: "500",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].code).toBe("CA");
    expect(body.data[0].name).toBe("California");
  });

  it("handles full state names", async () => {
    const mockGeoData = [
      {
        region: "California",
        leads: "10",
        spend: "100",
        conversions: "10",
        revenue: "500",
      },
    ];

    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ column_name: "region" }] })
        .mockResolvedValueOnce({ rows: mockGeoData });
      return fn({ query: mockQuery });
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    const body = JSON.parse(res._getData());
    expect(body.data[0].code).toBe("CA");
    expect(body.data[0].name).toBe("California");
  });

  it("returns 500 on database error", async () => {
    (withPgClient as jest.Mock).mockRejectedValue(
      new Error("Database connection failed")
    );

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    const body = JSON.parse(res._getData());
    expect(body.ok).toBe(false);
    expect(body.error).toBe("Database connection failed");
  });
});

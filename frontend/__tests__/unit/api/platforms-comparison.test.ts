import handler from "../../../pages/api/platforms/comparison";
import { createMocks } from "node-mocks-http";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "../../../lib/server/db";

describe("/api/platforms/comparison", () => {
  const mockQuery = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });
  });

  it("rejects unauthorized requests", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: null, orgId: null });
    const { req, res } = createMocks({ method: "GET" });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });

  it("returns platform comparison data with status calculations", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });
    mockQuery.mockResolvedValue({
      rows: [
        {
          platform: "google",
          total_spend: "1000",
          total_leads: "40",
          cost_per_lead: "25",
          roas: "4.0",
          impressions: "100000",
          clicks: "5000",
          conversions: "200",
        },
      ],
    });

    const { req, res } = createMocks({
      method: "GET",
      query: {
        startDate: "2024-01-01",
        endDate: "2024-01-31",
        platforms: "google,meta",
      },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM reports r"),
      expect.arrayContaining(["org_1"])
    );
    const body = JSON.parse(res._getData());
    expect(res._getStatusCode()).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.platforms[0]).toMatchObject({
      platform: "google",
      totalSpend: 1000,
      totalLeads: 40,
      costPerLead: 25,
      roas: 4,
      status: "excellent",
    });
  });

  it("returns empty list with date range metadata when no rows", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });
    mockQuery.mockResolvedValue({ rows: [] });

    const { req, res } = createMocks({ method: "GET" });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.success).toBe(true);
    expect(body.data.platforms).toEqual([]);
    expect(body.data.dateRange).toMatchObject({ start: "all", end: "all" });
  });

  it("rejects non-GET methods", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });
    const { req, res } = createMocks({ method: "POST" });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
  });
});

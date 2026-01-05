import handler from "../../../pages/api/geo-metrics";
import { createMocks } from "node-mocks-http";

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(async () => ({ orgId: "org_1" })),
}));

jest.mock("@/lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { getPool } from "@/lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";

describe("/api/geo-metrics (pro dashboard feed)", () => {
  const mockQuery = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({ method: "POST" });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(405);
  });

  it("returns DB rows when present", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          geo_level: "state",
          geo_code: "CA",
          geo_name: "California",
          spend: 1000,
          clicks: 100,
          conversions: 10,
          roi: 2.5,
          conversion_rate: 10,
          data_points: 50,
          date: "2025-01-01",
        },
      ],
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(authenticateApiRequest).toHaveBeenCalled();
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM geo_metrics"),
      ["org_1"]
    );
    const body = JSON.parse(res._getData());
    expect(res._getStatusCode()).toBe(200);
    expect(body.data[0].geo_name).toBe("California");
  });

  it("falls back when no rows", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);
    const body = JSON.parse(res._getData());
    expect(body.data.length).toBe(1);
    expect(body.data[0].geo_code).toBe("ZZ");
  });
});

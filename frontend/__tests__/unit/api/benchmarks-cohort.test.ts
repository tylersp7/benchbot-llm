import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/benchmarks/cohort";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/benchmarks/cohort", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({
      userId: "user_123",
      orgId: "org_456",
    } as ReturnType<typeof getAuth>);
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("returns 401 when user is not authenticated", async () => {
    mockGetAuth.mockReturnValue({
      userId: null,
      orgId: null,
    } as unknown as ReturnType<typeof getAuth>);

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("returns null cohort when no data available", async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.cohort).toBeNull();
    expect(data.message).toContain("not yet available");
  });

  it("returns cohort benchmark data successfully", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          // get_cohort_benchmark result
          rows: [
            {
              cohort_key: "ecommerce|10k-50k|both|purchases",
              org_count: 45,
              cpa_p25: "15.00",
              cpa_p50: "22.00",
              cpa_p75: "35.00",
              cpa_p90: "50.00",
              roas_p25: "2.00",
              roas_p50: "3.50",
              roas_p75: "5.00",
              roas_p90: "7.50",
              ctr_p25: "1.50",
              ctr_p50: "2.50",
              ctr_p75: "3.50",
              ctr_p90: "4.50",
              cvr_p25: "2.00",
              cvr_p50: "3.00",
              cvr_p75: "4.50",
              cvr_p90: "6.00",
              your_cpa_percentile: 35,
              your_roas_percentile: 72,
            },
          ],
        })
        .mockResolvedValueOnce({
          // org metrics result
          rows: [{ cpa: "20.00", roas: "4.50" }],
        }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.cohort).toBeDefined();
    expect(data.cohort.cohortKey).toBe("ecommerce|10k-50k|both|purchases");
    expect(data.cohort.orgCount).toBe(45);
    expect(data.cohort.benchmarks.cpa.p50).toBe(22);
    expect(data.cohort.benchmarks.roas.p75).toBe(5);
    expect(data.cohort.yourPosition.cpaPercentile).toBe(35);
    expect(data.cohort.yourPosition.roasPercentile).toBe(72);
  });

  it("generates insights for top performers", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              cohort_key: "ecommerce|10k-50k|both|purchases",
              org_count: 45,
              cpa_p25: "15.00",
              cpa_p50: "22.00",
              cpa_p75: "35.00",
              cpa_p90: "50.00",
              roas_p25: "2.00",
              roas_p50: "3.50",
              roas_p75: "5.00",
              roas_p90: "7.50",
              ctr_p25: "1.50",
              ctr_p50: "2.50",
              ctr_p75: "3.50",
              ctr_p90: "4.50",
              cvr_p25: "2.00",
              cvr_p50: "3.00",
              cvr_p75: "4.50",
              cvr_p90: "6.00",
              your_cpa_percentile: 20, // Top 20% CPA (excellent)
              your_roas_percentile: 85, // Top 15% ROAS (excellent)
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ cpa: "12.00", roas: "6.00" }],
        }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.cohort.insights).toContain(
      "Your CPA is in the top 25% of similar organizations - excellent efficiency!"
    );
    expect(data.cohort.insights).toContain(
      "Your ROAS is in the top 25% of your cohort - you're outperforming peers!"
    );
  });

  it("generates insights for underperformers", async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              cohort_key: "ecommerce|10k-50k|both|purchases",
              org_count: 45,
              cpa_p25: "15.00",
              cpa_p50: "22.00",
              cpa_p75: "35.00",
              cpa_p90: "50.00",
              roas_p25: "2.00",
              roas_p50: "3.50",
              roas_p75: "5.00",
              roas_p90: "7.50",
              ctr_p25: "1.50",
              ctr_p50: "2.50",
              ctr_p75: "3.50",
              ctr_p90: "4.50",
              cvr_p25: "2.00",
              cvr_p50: "3.00",
              cvr_p75: "4.50",
              cvr_p90: "6.00",
              your_cpa_percentile: 80, // Bottom 20% CPA (poor)
              your_roas_percentile: 20, // Bottom 20% ROAS (poor)
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ cpa: "40.00", roas: "1.80" }],
        }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(
      data.cohort.insights.some((i: string) => i.includes("Consider reviewing"))
    ).toBe(true);
    expect(
      data.cohort.insights.some((i: string) => i.includes("room to optimize"))
    ).toBe(true);
  });

  it("handles database errors gracefully", async () => {
    mockWithPgClient.mockRejectedValue(new Error("Database connection failed"));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Failed to fetch cohort benchmarks",
    });
  });
});

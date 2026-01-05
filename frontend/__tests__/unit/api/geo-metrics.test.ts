import { createMocks } from "node-mocks-http";
import handler from "@/pages/api/geo/metrics";

jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: jest.fn(async () => ({ orgId: "org_1" })),
}));

jest.mock("@/lib/server/geo", () => ({
  fetchGeoMetrics: jest.fn(async () => [
    {
      geoType: "state",
      geoCode: "06",
      metric: "spend",
      value: 100,
      date: "2025-01-01",
    },
  ]),
  fetchPublicOverlays: jest.fn(async () => [
    { geo: "06", category: "census_income", value: 75000, date: "2024-12-31" },
  ]),
}));
const { fetchGeoMetrics, fetchPublicOverlays } =
  jest.requireMock("@/lib/server/geo");

const invoke = async (query: Record<string, string> = {}) => {
  const { req, res } = createMocks({ method: "GET", query });
  await handler(req, res);
  return res;
};

describe("/api/geo/metrics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes metric and geoPrefix to geo fetcher", async () => {
    const res = await invoke({
      metric: "conversions",
      geoPrefix: "06",
      resolution: "county",
    });
    expect(res._getStatusCode()).toBe(200);
    expect(fetchGeoMetrics).toHaveBeenCalledWith(
      "org_1",
      "county",
      200,
      "conversions",
      "06"
    );
  });

  it("skips overlays when no category provided", async () => {
    await invoke({});
    expect(fetchPublicOverlays).not.toHaveBeenCalled();
  });

  it("returns overlays when category provided", async () => {
    const res = await invoke({ category: "census_income" });
    expect(res._getStatusCode()).toBe(200);
    expect(fetchPublicOverlays).toHaveBeenCalledWith(
      "census_income",
      undefined
    );
  });
});

import handler from "../../../pages/api/forecast/v2";
import { createMocks } from "node-mocks-http";

jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: jest.fn(),
}));

jest.mock("@/lib/server/forecasting-v2", () => ({
  runForecastV2: jest.fn(),
}));

import { requireAuthOrg } from "@/lib/server/auth";
import { runForecastV2 } from "@/lib/server/forecasting-v2";

describe("/api/forecast/v2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireAuthOrg as jest.Mock).mockResolvedValue({ orgId: "org_1" });
    (runForecastV2 as jest.Mock).mockResolvedValue({
      metric: "spend",
      projections: [],
    });
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(405);
  });

  it("validates body schema", async () => {
    const { req, res } = createMocks({ method: "POST", body: {} });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
  });

  it("returns forecast payload", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        metric: "spend",
        horizonDays: 7,
        series: [{ date: "2024-01-01", value: 10 }],
      },
    });

    await handler(req, res);

    expect(requireAuthOrg).toHaveBeenCalled();
    expect(runForecastV2).toHaveBeenCalledWith(
      "org_1",
      "spend",
      expect.any(Array),
      "pro",
      7
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).forecast).toBeDefined();
  });
});

import handler from "../../../pages/api/dashboard/simplified-data";
import { createMocks } from "node-mocks-http";

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

jest.mock("@/lib/server/reporting", () => ({
  runReportGeneration: jest.fn().mockResolvedValue({ simplified_report: null }),
}));

import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { runReportGeneration } from "@/lib/server/reporting";

describe("/api/dashboard/simplified-data", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticateApiRequest as jest.Mock).mockResolvedValue({
      orgId: "org_1",
      userId: "user_1",
    });
    (withPgClient as jest.Mock).mockImplementation(async (fn: any) => {
      return fn({ query: jest.fn().mockResolvedValue({ rows: [] }) });
    });
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({ method: "POST" });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(405);
  });

  it("returns fallback simplified data when none generated", async () => {
    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.ok).toBe(true);
    expect(body.data.performanceSummary).toBeDefined();
    expect(body.data.forecastBlock).toBeDefined();
    expect(body.data.recommendations).toEqual([]);
  });
});

import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/alerts/[id]/dismiss";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "../../../lib/server/db";

describe("/api/alerts/[id]/dismiss", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 400 when id is missing", async () => {
    (getAuth as jest.Mock).mockReturnValue({ orgId: "org_1" });

    const { req, res } = createMocks({
      method: "POST",
      query: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });

  it("dismisses alert for the org", async () => {
    (getAuth as jest.Mock).mockReturnValue({ orgId: "org_1" });

    const mockQuery = jest.fn().mockResolvedValue({
      rows: [{ alert_id: "alert_123" }],
    });
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "POST",
      query: { id: "alert_123" },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE alerts"),
      ["alert_123", "org_1"]
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData())).toEqual({
      success: true,
      alertId: "alert_123",
    });
  });
});

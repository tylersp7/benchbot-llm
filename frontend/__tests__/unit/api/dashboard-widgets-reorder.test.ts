import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/dashboard/widgets/reorder";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "../../../lib/server/db";

describe("/api/dashboard/widgets/reorder", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when no org is present", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: null, orgId: null });

    const { req, res } = createMocks({
      method: "POST",
      body: { positions: [] },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });

  it("saves widget positions (string ids) for the org", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const mockQuery = jest.fn().mockResolvedValue({
      rows: [
        { widget_id: "widget_1", row: 0, col: 0, width: 400, height: 300 },
      ],
    });
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        positions: [
          { widget_id: "widget_1", row: 0, col: 0, width: 400, height: 300 },
        ],
      },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_widget_positions"),
      ["org_1", "widget_1", 0, 0, 400, 300]
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).data.updatedCount).toBe(1);
  });

  it("rejects missing widget_id entries", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const mockQuery = jest.fn();
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        positions: [{ row: 0, col: 0, width: 400, height: 300 }],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("returns positions on GET", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const mockQuery = jest.fn().mockResolvedValue({
      rows: [{ widget_id: 2, row: 1, col: 1, width: 500, height: 350 }],
    });
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("SELECT widget_id"),
      ["org_1"]
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).data.positions[0].widget_id).toBe(2);
  });
});

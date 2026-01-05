import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/dashboard/config/save";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { getAuth } from "@clerk/nextjs/server";
import { getPool } from "../../../lib/server/db";

describe("/api/dashboard/config/save (simplified payload)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("stores simplified selection/order in config JSON and persists string widget ids", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });
    const mockQuery = jest.fn().mockImplementation((sql: string) => {
      if (sql.startsWith("INSERT INTO user_dashboard_config")) {
        return Promise.resolve({
          rows: [
            {
              org_id: "org_1",
              mode: "essentials",
              config: {},
              theme: "default",
              layout: "stack",
            },
          ],
        });
      }
      return Promise.resolve({ rows: [], rowCount: 1 });
    });
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        config: {
          mode: "essentials",
          widgets: [{ id: "a", name: "a" }],
          selection: ["a", "b"],
          order: ["b", "a"],
          positions: [{ id: "a", row: 0, col: 0 }],
        },
        layout: "stack",
        widgets: [{ id: "a" }],
      },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_dashboard_config"),
      expect.arrayContaining([
        "org_1",
        "essentials",
        expect.stringContaining('"selection":["a","b"]'),
      ])
    );
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM user_widget_positions"),
      ["org_1"]
    );
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_widget_positions"),
      expect.arrayContaining([
        "org_1",
        "a",
        0,
        0,
        expect.any(Number),
        expect.any(Number),
      ])
    );
    expect(res._getStatusCode()).toBe(200);
  });
});

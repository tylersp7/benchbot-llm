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

describe("/api/dashboard/config/save", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 400 when config is missing", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });

  it("upserts config and widget positions", async () => {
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
              layout: "grid",
              updated_at: "now",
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
        config: { mode: "essentials", widgets: [] },
        widgets: [1, 2],
        theme: "default",
        layout: "grid",
      },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith("BEGIN");
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_dashboard_config"),
      expect.arrayContaining(["org_1", "essentials"])
    );
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM user_widget_positions"),
      ["org_1"]
    );
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_widget_positions"),
      ["org_1", "1", 0, 0, 400, 300]
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).data.widgetsCount).toBe(2);
  });

  it("honors provided row/col/size for widgets", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const mockQuery = jest
      .fn()
      .mockImplementation((sql: string, params: any[]) => {
        if (sql.startsWith("INSERT INTO user_dashboard_config")) {
          return Promise.resolve({
            rows: [
              {
                org_id: "org_1",
                mode: "essentials",
                config: {},
                theme: "default",
                layout: "grid",
                updated_at: "now",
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
        config: { mode: "essentials", widgets: [] },
        widgets: [{ id: 5, row: 2, col: 3, width: 500, height: 350 }],
        theme: "default",
        layout: "grid",
      },
    });

    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_widget_positions"),
      ["org_1", "5", 2, 3, 500, 350]
    );
    expect(res._getStatusCode()).toBe(200);
  });

  it("rejects widgets payload without widget ids", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_1",
      orgId: "org_1",
    });

    const mockQuery = jest.fn();
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        config: { mode: "essentials", widgets: [] },
        widgets: [{ row: 1, col: 1 }],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/dashboard/widgets";

jest.mock("@/lib/server/tenancy", () => ({
  resolveOrgContext: jest.fn(),
  handleOrgContextError: jest.fn((err: any, res: any) =>
    res.status(401).json({ error: "Unauthorized" })
  ),
}));

jest.mock("../../../lib/server/db", () => ({
  getPool: jest.fn(),
}));

import { resolveOrgContext } from "@/lib/server/tenancy";
import { getPool } from "../../../lib/server/db";

describe("/api/dashboard/widgets", () => {
  const mockQuery = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (getPool as jest.Mock).mockReturnValue({ query: mockQuery });
  });

  it("returns 401 when org context is missing", async () => {
    (resolveOrgContext as jest.Mock).mockImplementation(() => {
      throw new Error("Unauthorized");
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(401);
  });

  it("lists widgets for the org", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    mockQuery.mockResolvedValue({
      rows: [{ id: 1, widget_name: "Test", widget_type: "chart", config: {} }],
    });

    const { req, res } = createMocks({ method: "GET" });
    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM dashboard_widgets"),
      ["org_1"]
    );
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.success).toBe(true);
    expect(payload.data[0].widget_name).toBe("Test");
  });

  it("validates POST payload", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    const { req, res } = createMocks({ method: "POST", body: {} });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
  });

  it("rejects non-object config on POST", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    const { req, res } = createMocks({
      method: "POST",
      body: {
        widget_name: "Bad Widget",
        widget_type: "chart",
        config: "not-an-object",
      },
    });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData()).error).toMatch(
      /Config must be an object/
    );
  });

  it("creates widget on POST", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: 9,
          widget_name: "New Widget",
          widget_type: "chart",
          config: {},
          created_at: "now",
          updated_at: "now",
        },
      ],
    });

    const { req, res } = createMocks({
      method: "POST",
      body: {
        widget_name: "New Widget",
        widget_type: "chart",
        config: { foo: "bar" },
      },
    });
    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO dashboard_widgets"),
      ["org_1", "New Widget", "chart", JSON.stringify({ foo: "bar" })]
    );
    expect(res._getStatusCode()).toBe(201);
  });

  it("updates widget on PUT", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: 1,
          widget_name: "Updated",
          widget_type: "chart",
          config: { a: 1 },
        },
      ],
    });

    const { req, res } = createMocks({
      method: "PUT",
      body: {
        id: 1,
        widget_name: "Updated",
        widget_type: "chart",
        config: { a: 1 },
      },
    });
    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE dashboard_widgets"),
      ["Updated", "chart", JSON.stringify({ a: 1 }), 1, "org_1"]
    );
    expect(res._getStatusCode()).toBe(200);
  });

  it("rejects invalid config on PUT", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    const { req, res } = createMocks({
      method: "PUT",
      body: {
        id: 1,
        widget_name: "Updated",
        widget_type: "chart",
        config: "nope",
      },
    });
    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData()).error).toMatch(
      /Config must be an object/
    );
  });

  it("deletes widget on DELETE", async () => {
    (resolveOrgContext as jest.Mock).mockReturnValue({
      orgId: "org_1",
      userId: "user_1",
    });
    mockQuery.mockResolvedValue({ rows: [{ id: 5 }] });

    const { req, res } = createMocks({ method: "DELETE", query: { id: "5" } });
    await handler(req, res);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM dashboard_widgets"),
      [5, "org_1"]
    );
    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).data.deleted).toBe(true);
  });
});

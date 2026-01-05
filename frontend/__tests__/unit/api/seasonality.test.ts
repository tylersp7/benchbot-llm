import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/org/[orgId]/settings/seasonality";
import { requireAuthOrg, requireRole } from "../../../lib/server/auth";
import { handleOrgContextError } from "../../../lib/server/tenancy";
import { withPgClient } from "../../../lib/server/db";

jest.mock("../../../lib/server/auth", () => ({
  requireAuthOrg: jest.fn(),
  requireRole: jest.fn(),
}));

jest.mock("../../../lib/server/tenancy", () => ({
  handleOrgContextError: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockRequireAuthOrg = requireAuthOrg as jest.Mock;
const mockRequireRole = requireRole as jest.Mock;
const mockHandleOrgContextError = handleOrgContextError as jest.Mock;
const mockWithPgClient = withPgClient as jest.Mock;

describe("/api/org/[orgId]/settings/seasonality", () => {
  const mockOrgId = "org_seasonality_test";

  const mockCustomEvents = [
    {
      id: "evt_1",
      name: "Black Friday",
      start_date: "11-23",
      end_date: "11-30",
      impact_factor: "1.5",
      impact: "very_high",
      category: "retail_peak",
      recurring: true,
      enabled: true,
    },
    {
      id: "evt_2",
      name: "Summer Sale",
      start_date: "07-01",
      end_date: "07-15",
      impact_factor: "1.2",
      impact: "moderate",
      category: "promotion",
      recurring: true,
      enabled: true,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequireAuthOrg.mockResolvedValue({
      userId: "user_test",
      orgId: mockOrgId,
      role: "VIEWER",
    });
    mockRequireRole.mockResolvedValue({
      userId: "user_admin",
      orgId: mockOrgId,
      role: "ADMIN",
    });
  });

  describe("GET requests", () => {
    it("returns custom events when configured", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({ rows: mockCustomEvents }),
        };
        return callback(mockClient);
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { orgId: mockOrgId },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.isDefault).toBe(false);
      expect(data.events).toHaveLength(2);
      expect(data.events[0]).toEqual({
        id: "evt_1",
        name: "Black Friday",
        startDate: "11-23",
        endDate: "11-30",
        impactFactor: 1.5,
        impact: "very_high",
        category: "retail_peak",
        recurring: true,
        enabled: true,
      });
    });

    it("returns default events when none configured", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const mockClient = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return callback(mockClient);
      });

      const { req, res } = createMocks({
        method: "GET",
        query: { orgId: mockOrgId },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.isDefault).toBe(true);
      expect(data.events.length).toBeGreaterThan(0);
      // Check default events include Black Friday
      expect(
        data.events.some((e: any) => e.name.includes("Black Friday"))
      ).toBe(true);
    });

    it("requires authentication", async () => {
      const authError = { status: 401, message: "Unauthorized" };
      mockRequireAuthOrg.mockRejectedValue(authError);

      const { req, res } = createMocks({
        method: "GET",
        query: { orgId: mockOrgId },
      });

      await handler(req, res);

      expect(mockHandleOrgContextError).toHaveBeenCalledWith(authError, res);
    });

    it("rejects mismatched org ID", async () => {
      const { req, res } = createMocks({
        method: "GET",
        query: { orgId: "different_org" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(403);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Forbidden: Org ID mismatch",
      });
    });

    it("handles database errors", async () => {
      mockWithPgClient.mockRejectedValue(new Error("Database error"));

      const { req, res } = createMocks({
        method: "GET",
        query: { orgId: mockOrgId },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to retrieve seasonality settings",
      });
    });
  });

  describe("POST requests", () => {
    const newEvents = [
      {
        name: "Custom Event",
        startDate: "03-01",
        endDate: "03-07",
        impactFactor: 1.1,
        impact: "moderate" as const,
        category: "custom",
        recurring: true,
        enabled: true,
      },
    ];

    it("requires admin/owner role", async () => {
      const authError = { status: 403, message: "Forbidden" };
      mockRequireRole.mockRejectedValue(authError);

      const { req, res } = createMocks({
        method: "POST",
        query: { orgId: mockOrgId },
        body: { events: newEvents },
      });

      await handler(req, res);

      expect(mockRequireRole).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
      expect(mockHandleOrgContextError).toHaveBeenCalledWith(authError, res);
    });

    it("saves events successfully", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      const { req, res } = createMocks({
        method: "POST",
        query: { orgId: mockOrgId },
        body: { events: newEvents },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(JSON.parse(res._getData())).toEqual({
        message: "Seasonality settings saved successfully",
      });

      // Verify DELETE was called first
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM org_seasonal_events"),
        [mockOrgId]
      );
      // Verify INSERT was called
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO org_seasonal_events"),
        expect.arrayContaining([mockOrgId, "Custom Event"])
      );
    });

    it("validates events array format", async () => {
      const { req, res } = createMocks({
        method: "POST",
        query: { orgId: mockOrgId },
        body: { events: "not an array" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Invalid events format",
      });
    });

    it("handles save errors", async () => {
      mockWithPgClient.mockRejectedValue(new Error("Save failed"));

      const { req, res } = createMocks({
        method: "POST",
        query: { orgId: mockOrgId },
        body: { events: newEvents },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to save seasonality settings",
      });
    });
  });

  describe("PUT requests", () => {
    const updatedEvent = {
      id: "evt_1",
      name: "Updated Black Friday",
      startDate: "11-20",
      endDate: "12-01",
      impactFactor: 1.6,
      impact: "very_high" as const,
      category: "retail_peak",
      recurring: true,
      enabled: true,
    };

    it("updates single event", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      const { req, res } = createMocks({
        method: "PUT",
        query: { orgId: mockOrgId },
        body: { event: updatedEvent },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(JSON.parse(res._getData())).toEqual({
        message: "Event updated successfully",
      });
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE org_seasonal_events"),
        expect.arrayContaining(["evt_1", "Updated Black Friday", mockOrgId])
      );
    });

    it("validates event has id", async () => {
      const { req, res } = createMocks({
        method: "PUT",
        query: { orgId: mockOrgId },
        body: { event: { name: "No ID Event" } },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Invalid event format",
      });
    });

    it("validates event is provided", async () => {
      const { req, res } = createMocks({
        method: "PUT",
        query: { orgId: mockOrgId },
        body: {},
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Invalid event format",
      });
    });
  });

  describe("DELETE requests", () => {
    it("deletes single event", async () => {
      const queryMock = jest.fn().mockResolvedValue({ rows: [] });
      mockWithPgClient.mockImplementation(async callback => {
        return callback({ query: queryMock });
      });

      const { req, res } = createMocks({
        method: "DELETE",
        query: { orgId: mockOrgId },
        body: { eventId: "evt_1" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(JSON.parse(res._getData())).toEqual({
        message: "Event deleted successfully",
      });
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining(
          "DELETE FROM org_seasonal_events WHERE id = $1"
        ),
        ["evt_1", mockOrgId]
      );
    });

    it("requires eventId", async () => {
      const { req, res } = createMocks({
        method: "DELETE",
        query: { orgId: mockOrgId },
        body: {},
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({ error: "Missing eventId" });
    });
  });

  describe("unsupported methods", () => {
    it("rejects PATCH requests", async () => {
      const { req, res } = createMocks({
        method: "PATCH",
        query: { orgId: mockOrgId },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toEqual(["GET", "POST", "PUT", "DELETE"]);
    });
  });
});

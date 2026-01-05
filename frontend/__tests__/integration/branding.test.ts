import { createMocks } from "node-mocks-http";
import handler from "../../pages/api/org/[orgId]/settings/branding";
import { withPgClient } from "../../lib/server/db";
import { requireRole } from "../../lib/server/auth";

// Mock dependencies
jest.mock("../../lib/server/db");
jest.mock("../../lib/server/auth");

describe("/api/org/[orgId]/settings/branding", () => {
  const mockOrgId = "org_123";
  const mockUserId = "user_456";

  beforeEach(() => {
    jest.clearAllMocks();
    (requireRole as jest.Mock).mockResolvedValue({
      userId: mockUserId,
      orgId: mockOrgId,
    });
  });

  it("should return 403 if orgId in path does not match auth context", async () => {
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

  it("should return branding settings on GET", async () => {
    const mockSettings = {
      logo_url: "https://example.com/logo.png",
      brand_primary_color: "#FF0000",
    };

    // Mock database response
    (withPgClient as jest.Mock).mockImplementation(async callback => {
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [mockSettings] }),
      };
      return callback(client);
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { orgId: mockOrgId },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData())).toEqual(mockSettings);
  });

  it("should update branding settings on POST", async () => {
    const newSettings = {
      logo_url: "https://new-logo.com",
      brand_primary_color: "#00FF00",
    };

    // Mock database response for update and fetch
    (withPgClient as jest.Mock)
      .mockImplementationOnce(async callback => {
        // First call for INSERT/UPDATE
        const client = {
          query: jest.fn().mockResolvedValue({ rowCount: 1 }),
        };
        return callback(client);
      })
      .mockImplementationOnce(async callback => {
        // Second call for fetching updated settings
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [newSettings] }),
        };
        return callback(client);
      });

    const { req, res } = createMocks({
      method: "POST",
      query: { orgId: mockOrgId },
      body: newSettings,
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData())).toEqual({
      message: "Branding settings updated successfully",
      settings: newSettings,
    });
  });

  it("should validate input on POST", async () => {
    const { req, res } = createMocks({
      method: "POST",
      query: { orgId: mockOrgId },
      body: { logo_url: 123 }, // Invalid type
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Invalid logo_url format",
    });
  });
});

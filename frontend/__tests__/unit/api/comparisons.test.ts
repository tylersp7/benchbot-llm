/**
 * Multi-Client Comparisons API Tests
 *
 * Tests for comparison config management and data retrieval.
 */

import { createMocks } from "node-mocks-http";

// Mock dependencies before importing handler
jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: jest.fn().mockResolvedValue({
    orgId: "test-org-123",
    userId: "test-user-456",
  }),
}));

const mockDbResults: unknown[] = [];
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(
    (callback: (client: { query: jest.Mock }) => Promise<unknown>) => {
      const mockClient = {
        query: jest.fn().mockImplementation(() => {
          return mockDbResults.shift() || { rows: [] };
        }),
      };
      return callback(mockClient);
    }
  ),
}));

import handler from "../../../pages/api/comparisons/index";

describe("GET /api/comparisons", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
  });

  it("returns list of comparison configs and available accounts", async () => {
    mockDbResults.push(
      // List configs
      {
        rows: [
          {
            id: "config-001",
            name: "Brand Comparison",
            description: "Compare all brands",
            account_ids: [1, 2, 3],
            metrics: ["spend", "leads", "roas"],
            date_range_preset: "7d",
            chart_type: "bar",
            normalize_data: false,
            is_default: true,
            created_at: "2024-01-10T10:00:00Z",
          },
        ],
      },
      // List accounts
      {
        rows: [
          {
            id: 1,
            platform: "google_ads",
            external_account_id: "GA-001",
            account_name: "Google Main",
          },
          {
            id: 2,
            platform: "meta_ads",
            external_account_id: "FB-001",
            account_name: "Facebook Brand",
          },
          {
            id: 3,
            platform: "linkedin_ads",
            external_account_id: "LI-001",
            account_name: "LinkedIn B2B",
          },
        ],
      }
    );

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.ok).toBe(true);
    expect(data.configs).toHaveLength(1);
    expect(data.configs[0].name).toBe("Brand Comparison");
    expect(data.accounts).toHaveLength(3);
  });

  it("returns specific config by ID", async () => {
    mockDbResults.push({
      rows: [
        {
          id: "config-001",
          name: "Test Config",
          description: null,
          account_ids: [1, 2],
          metrics: ["spend", "leads"],
          date_range_preset: "30d",
          chart_type: "line",
          normalize_data: true,
          is_default: false,
          created_at: "2024-01-10T10:00:00Z",
        },
      ],
    });

    const { req, res } = createMocks({
      method: "GET",
      query: { configId: "config-001" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.ok).toBe(true);
    expect(data.config.name).toBe("Test Config");
  });

  it("returns 404 for non-existent config", async () => {
    mockDbResults.push({ rows: [] });

    const { req, res } = createMocks({
      method: "GET",
      query: { configId: "non-existent" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(404);
    const data = res._getJSONData();
    expect(data.error).toContain("not found");
  });
});

describe("POST /api/comparisons", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
  });

  it("creates new comparison config", async () => {
    mockDbResults.push(
      // Verify accounts belong to org
      { rows: [{ id: 1 }, { id: 2 }, { id: 3 }] },
      // Create config
      {
        rows: [
          {
            id: "new-config-001",
            name: "New Comparison",
            description: "Testing comparison",
            account_ids: [1, 2, 3],
            metrics: ["spend", "leads", "cost_per_lead", "roas"],
            date_range_preset: "7d",
            chart_type: "bar",
            normalize_data: false,
            is_default: false,
            created_at: "2024-01-15T10:00:00Z",
          },
        ],
      }
    );

    const { req, res } = createMocks({
      method: "POST",
      body: {
        name: "New Comparison",
        description: "Testing comparison",
        account_ids: [1, 2, 3],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(201);
    const data = res._getJSONData();
    expect(data.ok).toBe(true);
    expect(data.config.name).toBe("New Comparison");
  });

  it("requires name", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        account_ids: [1, 2],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("Name is required");
  });

  it("requires at least 2 accounts", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        name: "Single Account",
        account_ids: [1],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("At least 2 accounts");
  });

  it("limits to 10 accounts maximum", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        name: "Too Many Accounts",
        account_ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("Maximum 10 accounts");
  });

  it("validates account IDs belong to org", async () => {
    mockDbResults.push({ rows: [{ id: 1 }] }); // Only 1 of 2 accounts found

    const { req, res } = createMocks({
      method: "POST",
      body: {
        name: "Invalid Accounts",
        account_ids: [1, 999], // 999 doesn't exist
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("account IDs are invalid");
  });

  it("unsets existing default when creating new default", async () => {
    mockDbResults.push(
      // Verify accounts
      { rows: [{ id: 1 }, { id: 2 }] },
      // Unset existing default
      { rows: [] },
      // Create new config
      {
        rows: [
          {
            id: "default-config",
            name: "Default Comparison",
            description: null,
            account_ids: [1, 2],
            metrics: ["spend", "leads"],
            date_range_preset: "7d",
            chart_type: "bar",
            normalize_data: false,
            is_default: true,
            created_at: "2024-01-15T10:00:00Z",
          },
        ],
      }
    );

    const { req, res } = createMocks({
      method: "POST",
      body: {
        name: "Default Comparison",
        account_ids: [1, 2],
        is_default: true,
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(201);
    const data = res._getJSONData();
    expect(data.config.is_default).toBe(true);
  });
});

describe("Method handling", () => {
  it("rejects unsupported methods", async () => {
    const { req, res } = createMocks({
      method: "DELETE",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    const data = res._getJSONData();
    expect(data.error).toContain("Method not allowed");
  });
});

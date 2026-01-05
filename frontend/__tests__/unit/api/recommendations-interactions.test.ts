import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/recommendations/interactions";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("/api/recommendations/interactions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuth.mockReturnValue({
      userId: "user_123",
      orgId: "org_456",
    } as ReturnType<typeof getAuth>);
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("POST");
  });

  it("returns 401 when user is not authenticated", async () => {
    mockGetAuth.mockReturnValue({
      userId: null,
      orgId: null,
    } as unknown as ReturnType<typeof getAuth>);

    const { req, res } = createMocks({
      method: "POST",
      body: {
        recommendationId: "rec_123",
        recommendationType: "budget_reallocation",
        interactionType: "clicked",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "Unauthorized" });
  });

  it("validates single interaction request body", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        // Missing required fields
        interactionType: "clicked",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = JSON.parse(res._getData());
    expect(data.error).toBe("Invalid request body");
    expect(data.details).toBeDefined();
  });

  it("validates interaction type enum", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        recommendationId: "rec_123",
        recommendationType: "budget_reallocation",
        interactionType: "invalid_type",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = JSON.parse(res._getData());
    expect(data.error).toBe("Invalid request body");
  });

  it("records single interaction successfully", async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({
        rows: [{ id: "interaction_789" }],
      }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      body: {
        recommendationId: "rec_123",
        recommendationType: "budget_reallocation",
        recommendationCategory: "budget",
        platform: "google",
        interactionType: "acted_upon",
        contextMetrics: { cpa: 25.5, roas: 3.2 },
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.id).toBe("interaction_789");

    // Verify the INSERT query was called with correct params
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    const [query, params] = mockClient.query.mock.calls[0];
    expect(query).toContain("INSERT INTO recommendation_interactions");
    expect(params[0]).toBe("org_456"); // orgId
    expect(params[1]).toBe("rec_123"); // recommendationId
    expect(params[5]).toBe("acted_upon"); // interactionType
  });

  it("records batch interactions successfully", async () => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rowCount: 3 }),
    };
    mockWithPgClient.mockImplementation(async cb => cb(mockClient as never));

    const { req, res } = createMocks({
      method: "POST",
      body: {
        interactions: [
          {
            recommendationId: "rec_1",
            recommendationType: "pause_campaign",
            interactionType: "viewed",
          },
          {
            recommendationId: "rec_2",
            recommendationType: "increase_bid",
            interactionType: "clicked",
          },
          {
            recommendationId: "rec_3",
            recommendationType: "expand_audience",
            interactionType: "dismissed",
          },
        ],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.recorded).toBe(3);
  });

  it("limits batch size to 50", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {
        interactions: Array(51).fill({
          recommendationId: "rec_1",
          recommendationType: "test",
          interactionType: "viewed",
        }),
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = JSON.parse(res._getData());
    expect(data.error).toBe("Invalid request body");
  });

  it("handles database errors gracefully", async () => {
    mockWithPgClient.mockRejectedValue(new Error("Database connection failed"));

    const { req, res } = createMocks({
      method: "POST",
      body: {
        recommendationId: "rec_123",
        recommendationType: "budget_reallocation",
        interactionType: "clicked",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toEqual({
      error: "Failed to record interaction",
    });
  });
});

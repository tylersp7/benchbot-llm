import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/billing/index";
import { requireRole } from "../../../lib/server/auth";
import { handleOrgContextError } from "../../../lib/server/tenancy";
import { withPgClient } from "../../../lib/server/db";

jest.mock("../../../lib/server/auth", () => ({
  requireRole: jest.fn(),
}));

jest.mock("../../../lib/server/tenancy", () => ({
  handleOrgContextError: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockRequireRole = requireRole as jest.Mock;
const mockHandleOrgContextError = handleOrgContextError as jest.Mock;
const mockWithPgClient = withPgClient as jest.Mock;

describe("/api/billing", () => {
  const mockSubscription = {
    plan_id: "pro_monthly",
    status: "active",
    current_period_start: new Date("2025-12-01"),
    current_period_end: new Date("2025-12-31"),
    stripe_customer_id: "cus_test123",
    stripe_subscription_id: "sub_test456",
  };

  const mockUsage = {
    data_sources: "5",
    team_members: "3",
    reports_generated: "42",
    api_calls: "1250",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequireRole.mockResolvedValue({
      userId: "user_admin",
      orgId: "org_billing_test",
      role: "ADMIN",
    });
    mockWithPgClient.mockImplementation(async callback => {
      const mockClient = {
        query: jest
          .fn()
          .mockResolvedValueOnce({ rows: [mockSubscription] })
          .mockResolvedValueOnce({ rows: [mockUsage] }),
      };
      return callback(mockClient);
    });
  });

  describe("authentication", () => {
    it("requires admin/owner role", async () => {
      const authError = { status: 403, message: "Forbidden" };
      mockRequireRole.mockRejectedValue(authError);

      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(mockRequireRole).toHaveBeenCalledWith(req, ["ADMIN", "OWNER"]);
      expect(mockHandleOrgContextError).toHaveBeenCalledWith(authError, res);
    });
  });

  describe("GET requests", () => {
    it("returns billing data with subscription info", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.subscription).toEqual({
        planId: "pro_monthly",
        status: "active",
        currentPeriodStart: expect.any(String),
        currentPeriodEnd: expect.any(String),
        hasStripe: true,
      });
    });

    it("returns usage metrics", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      const data = JSON.parse(res._getData());
      expect(data.data.usage).toEqual({
        dataSources: 5,
        teamMembers: 3,
        reportsGenerated: 42,
        apiCalls: 1250,
      });
    });

    it("returns available plans", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      const data = JSON.parse(res._getData());
      expect(data.data.availablePlans).toBeInstanceOf(Array);
      expect(data.data.availablePlans.length).toBeGreaterThan(0);
      expect(data.data.availablePlans[0]).toHaveProperty("id");
      expect(data.data.availablePlans[0]).toHaveProperty("name");
      expect(data.data.availablePlans[0]).toHaveProperty("tier");
      expect(data.data.availablePlans[0]).toHaveProperty("price");
      expect(data.data.availablePlans[0]).toHaveProperty("features");
    });

    it("returns current plan details", async () => {
      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      const data = JSON.parse(res._getData());
      expect(data.data.currentPlan).toBeDefined();
      expect(data.data.currentPlan.id).toBe("pro_monthly");
      expect(data.data.currentPlan.tier).toBe("pro");
    });

    it("defaults to free plan when no subscription exists", async () => {
      mockWithPgClient.mockImplementation(async callback => {
        const mockClient = {
          query: jest
            .fn()
            .mockResolvedValueOnce({ rows: [] }) // No subscription
            .mockResolvedValueOnce({ rows: [mockUsage] }),
        };
        return callback(mockClient);
      });

      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      const data = JSON.parse(res._getData());
      expect(data.data.subscription.planId).toBe("free");
      expect(data.data.subscription.hasStripe).toBe(false);
    });

    it("handles database errors", async () => {
      mockWithPgClient.mockRejectedValue(new Error("Database error"));

      const { req, res } = createMocks({ method: "GET" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(JSON.parse(res._getData())).toEqual({
        error: "Failed to fetch billing information",
      });
    });
  });

  describe("POST requests", () => {
    describe("create_checkout action", () => {
      beforeEach(() => {
        process.env.STRIPE_SECRET_KEY = "sk_test_123";
      });

      afterEach(() => {
        delete process.env.STRIPE_SECRET_KEY;
      });

      it("creates checkout session for plan upgrade", async () => {
        const { req, res } = createMocks({
          method: "POST",
          body: {
            action: "create_checkout",
            planId: "pro_yearly",
          },
        });

        await handler(req, res);

        expect(res._getStatusCode()).toBe(200);
        const data = JSON.parse(res._getData());
        expect(data.success).toBe(true);
        expect(data.checkoutUrl).toContain("checkout.stripe.com");
      });

      it("fails without Stripe configuration", async () => {
        delete process.env.STRIPE_SECRET_KEY;

        const { req, res } = createMocks({
          method: "POST",
          body: {
            action: "create_checkout",
            planId: "pro_yearly",
          },
        });

        await handler(req, res);

        expect(res._getStatusCode()).toBe(500);
        expect(JSON.parse(res._getData())).toEqual({
          error: "Failed to create checkout session",
        });
      });
    });

    describe("create_portal action", () => {
      beforeEach(() => {
        process.env.STRIPE_SECRET_KEY = "sk_test_123";
      });

      afterEach(() => {
        delete process.env.STRIPE_SECRET_KEY;
      });

      it("creates billing portal session", async () => {
        const { req, res } = createMocks({
          method: "POST",
          body: { action: "create_portal" },
        });

        await handler(req, res);

        expect(res._getStatusCode()).toBe(200);
        const data = JSON.parse(res._getData());
        expect(data.success).toBe(true);
        expect(data.portalUrl).toContain("billing.stripe.com");
      });

      it("fails without Stripe configuration", async () => {
        delete process.env.STRIPE_SECRET_KEY;

        const { req, res } = createMocks({
          method: "POST",
          body: { action: "create_portal" },
        });

        await handler(req, res);

        expect(res._getStatusCode()).toBe(500);
        expect(JSON.parse(res._getData())).toEqual({
          error: "Failed to create billing portal",
        });
      });
    });

    it("rejects invalid action", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: { action: "invalid_action" },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toEqual({ error: "Invalid action" });
    });
  });

  describe("unsupported methods", () => {
    it("rejects PUT requests", async () => {
      const { req, res } = createMocks({ method: "PUT" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res.getHeader("Allow")).toEqual(["GET", "POST"]);
    });

    it("rejects DELETE requests", async () => {
      const { req, res } = createMocks({ method: "DELETE" });
      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });
});

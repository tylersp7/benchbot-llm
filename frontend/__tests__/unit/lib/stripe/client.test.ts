/**
 * Tests for Stripe client utilities
 */

import { isStripeConfigured, STRIPE_PRICES, PLAN_TO_TIER } from "@/lib/stripe/client";

describe("stripe/client", () => {
  describe("isStripeConfigured", () => {
    const originalEnv = process.env;

    beforeEach(() => {
      jest.resetModules();
      process.env = { ...originalEnv };
    });

    afterAll(() => {
      process.env = originalEnv;
    });

    it("returns false when STRIPE_SECRET_KEY is not set", () => {
      delete process.env.STRIPE_SECRET_KEY;
      // Re-import to get fresh module state
      jest.isolateModules(() => {
        const { isStripeConfigured: check } = require("@/lib/stripe/client");
        expect(check()).toBe(false);
      });
    });
  });

  describe("STRIPE_PRICES", () => {
    it("has all plan price IDs defined", () => {
      expect(STRIPE_PRICES).toHaveProperty("essentials_monthly");
      expect(STRIPE_PRICES).toHaveProperty("essentials_yearly");
      expect(STRIPE_PRICES).toHaveProperty("pro_monthly");
      expect(STRIPE_PRICES).toHaveProperty("pro_yearly");
    });

    it("price IDs are strings (possibly empty if not configured)", () => {
      Object.values(STRIPE_PRICES).forEach(priceId => {
        expect(typeof priceId).toBe("string");
      });
    });
  });

  describe("PLAN_TO_TIER", () => {
    it("maps free plan to free tier", () => {
      expect(PLAN_TO_TIER.free).toBe("free");
    });

    it("maps essentials plans to essentials tier", () => {
      expect(PLAN_TO_TIER.essentials_monthly).toBe("essentials");
      expect(PLAN_TO_TIER.essentials_yearly).toBe("essentials");
    });

    it("maps pro plans to pro tier", () => {
      expect(PLAN_TO_TIER.pro_monthly).toBe("pro");
      expect(PLAN_TO_TIER.pro_yearly).toBe("pro");
    });

    it("maps enterprise plan to enterprise tier", () => {
      expect(PLAN_TO_TIER.enterprise).toBe("enterprise");
    });

    it("covers all expected plan IDs", () => {
      const expectedPlans = [
        "free",
        "essentials_monthly",
        "essentials_yearly",
        "pro_monthly",
        "pro_yearly",
        "enterprise",
      ];

      expectedPlans.forEach(planId => {
        expect(PLAN_TO_TIER[planId]).toBeDefined();
      });
    });
  });
});

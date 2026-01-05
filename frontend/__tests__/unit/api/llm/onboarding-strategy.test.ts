/**
 * Tests for /api/llm/onboarding-strategy endpoint
 */

import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import handler from "../../../../pages/api/llm/onboarding-strategy";

// Mock Clerk auth
jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(() => ({
    userId: "user_test123",
    orgId: "org_test123",
  })),
}));

// Mock the LLM orchestrator
jest.mock("../../../../lib/llm", () => ({
  getLlmOrchestrator: jest.fn(() => ({
    resetCallCounter: jest.fn(),
    getOnboardingStrategy: jest.fn().mockResolvedValue({
      layoutTemplateId: "default_simplified_v1",
      widgets: [
        {
          id: "kpi_strip",
          type: "kpi_strip",
          title: "Key Metrics",
          importance: "high",
        },
      ],
      uiTone: "plain",
      initialKpis: ["spend", "conversions"],
      recommendedDataSources: ["google_ads"],
    }),
  })),
}));

describe("/api/llm/onboarding-strategy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return 405 for non-POST requests", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(JSON.parse(res._getData())).toEqual({
      success: false,
      error: "Method not allowed",
    });
  });

  it("should return 400 for invalid request body", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: {
        // Missing required orgId
        business: { industryTags: ["ecommerce"] },
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(false);
    expect(data.error).toContain("Invalid request");
  });

  it("should return strategy for valid request", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: {
        orgId: "org_test123",
        tier: "simplified",
        business: {
          industryTags: ["ecommerce"],
          goals: ["ecommerce_sales"],
        },
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.data.layoutTemplateId).toBeDefined();
    expect(data.data.widgets).toBeDefined();
    expect(data.data.uiTone).toBeDefined();
  });

  it("should handle tier parameter correctly", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: {
        orgId: "org_test123",
        tier: "pro",
        business: {
          industryTags: ["home_services"],
          goals: ["lead_generation"],
        },
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
  });

  it("should accept connections parameter", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: {
        orgId: "org_test123",
        tier: "simplified",
        business: {
          industryTags: ["ecommerce"],
          goals: ["ecommerce_sales"],
        },
        connections: {
          connectedSources: [
            { source: "google_ads", connected: true, status: "connected" },
          ],
        },
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
  });
});

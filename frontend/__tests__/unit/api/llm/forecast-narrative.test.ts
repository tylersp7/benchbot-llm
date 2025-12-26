/**
 * Tests for /api/llm/forecast-narrative endpoint
 */

import { createMocks } from 'node-mocks-http';
import type { NextApiRequest, NextApiResponse } from 'next';
import handler from '../../../../pages/api/llm/forecast-narrative';

// Mock Clerk auth
jest.mock('@clerk/nextjs/server', () => ({
  getAuth: jest.fn(() => ({
    userId: 'user_test123',
    orgId: 'org_test123',
  })),
}));

// Mock the LLM orchestrator
jest.mock('../../../../lib/llm', () => ({
  getLlmOrchestrator: jest.fn(() => ({
    resetCallCounter: jest.fn(),
    getForecastNarrative: jest.fn().mockResolvedValue({
      intro: 'Based on your recent performance:',
      items: [
        {
          platform: 'Google Ads',
          narrative: 'Performance is trending positively.',
        },
      ],
      closing: 'Continue monitoring for best results.',
    }),
  })),
}));

describe('/api/llm/forecast-narrative', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return 405 for non-POST requests', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
  });

  it('should return 400 for missing forecasts', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        orgId: 'org_test123',
        business: { goals: ['lead_generation'] },
        // Missing forecasts array
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });

  it('should return narrative for valid request', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        orgId: 'org_test123',
        tier: 'simplified',
        business: {
          goals: ['lead_generation'],
        },
        forecasts: [
          {
            platform: 'Google Ads',
            horizonDays: 30,
            kpis: { spend: 5000, conversions: 50, cpa: 100 },
            confidence: 0.8,
          },
        ],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.data.intro).toBeDefined();
    expect(data.data.closing).toBeDefined();
  });

  it('should accept recommendations parameter', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        orgId: 'org_test123',
        tier: 'pro',
        business: {
          industryTags: ['ecommerce'],
          goals: ['ecommerce_sales'],
        },
        forecasts: [
          {
            platform: 'Google Ads',
            horizonDays: 30,
            kpis: { spend: 10000, conversions: 100, cpa: 100 },
            confidence: 0.85,
          },
        ],
        recommendations: [
          {
            platform: 'Google Ads',
            rank: 1,
            score: 0.9,
            confidence: 0.85,
            basis: 'user_data',
          },
        ],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
  });

  it('should accept globalWarnings parameter', async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        orgId: 'org_test123',
        tier: 'simplified',
        business: { goals: ['lead_generation'] },
        forecasts: [
          {
            platform: 'Google Ads',
            horizonDays: 7,
            kpis: { spend: 1000 },
            confidence: 0.6,
          },
        ],
        globalWarnings: ['Limited historical data available'],
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
  });
});

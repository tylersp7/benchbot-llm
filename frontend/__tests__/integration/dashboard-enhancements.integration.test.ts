/**
 * Integration Tests for Dashboard Enhancements
 * Tests Goal Progress, Smart Alerts, and Cohort Benchmarking API endpoints
 *
 * @see lib/server/goal-progress.ts
 * @see lib/server/smart-alerts.ts
 * @see lib/server/cohort-benchmarking.ts
 */

import { createMocks } from 'node-mocks-http';
import type { NextApiRequest, NextApiResponse } from 'next';

// Mock Supabase client
jest.mock('@/lib/supabase-client', () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(() => Promise.resolve({
            data: {
              industry: 'ecommerce',
              goals: ['leads', 'revenue'],
              mode: 'essentials',
            },
            error: null,
          })),
          gte: jest.fn(() => ({
            lte: jest.fn(() => Promise.resolve({
              data: [
                { date: '2025-12-18', metric_type: 'conversions', value: 100 },
                { date: '2025-12-19', metric_type: 'conversions', value: 110 },
                { date: '2025-12-20', metric_type: 'conversions', value: 105 },
                { date: '2025-12-21', metric_type: 'conversions', value: 115 },
                { date: '2025-12-22', metric_type: 'conversions', value: 120 },
                { date: '2025-12-23', metric_type: 'conversions', value: 125 },
                { date: '2025-12-24', metric_type: 'conversions', value: 130 },
              ],
              error: null,
            })),
          })),
        })),
      })),
    })),
  },
}));

// Mock auth
jest.mock('@clerk/nextjs/server', () => ({
  getAuth: jest.fn(() => ({
    userId: 'test-user-id',
    orgId: 'test-org-id',
  })),
}));

describe('Dashboard Enhancements Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Goal Progress API', () => {
    it('should return goal progress data for authenticated user', async () => {
      const goalProgressHandler = (await import('@/pages/api/dashboard/goal-progress')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'content-type': 'application/json',
        },
      });

      await goalProgressHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data).toHaveProperty('goals');
      expect(Array.isArray(data.goals)).toBe(true);
    });

    it('should reject non-GET requests', async () => {
      const goalProgressHandler = (await import('@/pages/api/dashboard/goal-progress')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      await goalProgressHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe('Smart Alerts API', () => {
    it('should return alerts for authenticated user', async () => {
      const smartAlertsHandler = (await import('@/pages/api/dashboard/smart-alerts')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'content-type': 'application/json',
        },
      });

      await smartAlertsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data).toHaveProperty('alerts');
      expect(data).toHaveProperty('summary');
      expect(Array.isArray(data.alerts)).toBe(true);
    });

    it('should reject non-GET requests', async () => {
      const smartAlertsHandler = (await import('@/pages/api/dashboard/smart-alerts')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'DELETE',
      });

      await smartAlertsHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe('Cohort Benchmarks API', () => {
    it('should return benchmark data for authenticated user', async () => {
      const cohortBenchmarksHandler = (await import('@/pages/api/dashboard/cohort-benchmarks')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'content-type': 'application/json',
        },
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data).toHaveProperty('industry');
      expect(data).toHaveProperty('metrics');
      expect(data).toHaveProperty('overallPerformance');
    });

    it('should accept industry query parameter', async () => {
      const cohortBenchmarksHandler = (await import('@/pages/api/dashboard/cohort-benchmarks')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          industry: 'saas',
        },
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.industry).toBe('saas');
    });

    it('should reject non-GET requests', async () => {
      const cohortBenchmarksHandler = (await import('@/pages/api/dashboard/cohort-benchmarks')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'PUT',
      });

      await cohortBenchmarksHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });

  describe('Cross-Feature Integration', () => {
    it('should handle missing user context gracefully', async () => {
      // Override mock to return no auth
      jest.doMock('@clerk/nextjs/server', () => ({
        getAuth: jest.fn(() => ({
          userId: null,
          orgId: null,
        })),
      }));

      const goalProgressHandler = (await import('@/pages/api/dashboard/goal-progress')).default;

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await goalProgressHandler(req, res);

      // Should either return 401 or handle gracefully with empty data
      expect([200, 401]).toContain(res._getStatusCode());
    });
  });
});
